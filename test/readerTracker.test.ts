import test from 'node:test';
import assert from 'node:assert/strict';
import { ReaderTracker } from '../src/readerTracker';
import { ColumnManager } from '../src/columnManager';
import { DataStore } from '../src/dataStore';
import { resolveReadingStatus } from '../src/flowData';

for (const tick of [1000, 0]) {
 test(`shutdown flush keeps the newest PDF observation after A-B-A navigation with ${tick}ms ticks`, async () => {
  const originalZotero = (globalThis as any).Zotero;
  const originalNow = Date.now;
  let extra = '';
  const parent = { id: 804, getField: () => extra, setField: (_: string, value: string) => { extra = value; }, saveTx: async () => {} };
  const pdfs = [901, 902].map((id, i) => ({ id, parentID: parent.id, key: ['AAAABBBB', 'CCCCDDDD'][i], isPDFAttachment: () => true }));
  const readers = pdfs.map((pdf, i) => ({ itemID: pdf.id, _type: 'pdf', PDFViewerApplication: { pdfViewer: { currentPageNumber: [2, 4][i] }, pdfDocument: { numPages: 10 } } }));
  const store = new DataStore(), tracker = new ReaderTracker(store);
  (globalThis as any).Zotero = {
    Items: { get: (id: number) => pdfs.find(pdf => pdf.id === id), getAsync: async () => parent },
    Reader: { _readers: readers }, ItemTreeManager: { refreshColumns() {} },
    Notifier: { registerObserver: () => 'qa', unregisterObserver() {}, trigger() {} }
  };
  const base = new Date(2026, 10, 11, 12).getTime();
  let at = base;
  Date.now = () => at;
  try {
    tracker.register();
    tracker.notify('pageChange', 'file', [901]);
    at += tick; tracker.notify('pageChange', 'file', [902]);
    at += tick; readers[0].PDFViewerApplication.pdfViewer.currentPageNumber = 8;
    tracker.notify('pageChange', 'file', [901]);
    await tracker.flushPending();
    const saved = store.getData(parent);
    assert.equal(saved.lastAttachmentId, 'key:AAAABBBB');
    assert.equal(saved.lastPage, 8);
    assert.equal(saved.lastReadAt, at);
    assert.deepEqual(saved.p, { 'key:AAAABBBB': .8, 'key:CCCCDDDD': .4 });
    assert.equal(saved.history?.days['2026-11-11'].lastReadAt, at);
  } finally {
    tracker.unregister(); Date.now = originalNow; (globalThis as any).Zotero = originalZotero;
  }
});

}

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function waitFor(condition: () => boolean) {
  for (let attempt = 0; attempt < 20 && !condition(); attempt++) {
    await Promise.resolve();
  }
  assert.equal(condition(), true);
}

test('ReaderTracker ignores a page-change notification when the private reader registry is unavailable', () => {
  const originalZotero = (globalThis as any).Zotero;
  const tracker = new ReaderTracker({} as any);
  let itemReads = 0;
  (globalThis as any).Zotero = {
    Items: {
      get() {
        itemReads += 1;
        return null;
      }
    },
    Notifier: {
      registerObserver() { return 'reader-tracker'; },
      unregisterObserver() {}
    }
  };

  try {
    tracker.register();
    assert.doesNotThrow(() => tracker.notify('pageChange', 'file', 10));
    assert.equal(itemReads, 0);
  } finally {
    tracker.unregister();
    (globalThis as any).Zotero = originalZotero;
  }
});

test('ReaderTracker ignores non-PDF reader locations instead of persisting them as page progress', () => {
  const originalZotero = (globalThis as any).Zotero;
  const originalSetTimeout = globalThis.setTimeout;
  const tracker = new ReaderTracker({} as any);
  let scheduled = 0;
  (globalThis as any).setTimeout = () => {
    scheduled += 1;
    return 1;
  };
  (globalThis as any).Zotero = {
    Reader: {
      _readers: [{ itemID: 10, _type: 'snapshot', _state: { scrollYPercent: 0.6 } }]
    },
    Items: {
      get(id: number) {
        assert.equal(id, 10);
        return {
          parentID: 20,
          isPDFAttachment() { return false; },
          getAttachmentLastPageIndex() { return 24; }
        };
      }
    },
    Notifier: {
      registerObserver() { return 'reader-tracker'; },
      unregisterObserver() {}
    }
  };

  try {
    tracker.register();
    tracker.notify('pageChange', 'file', 10);
    assert.equal(scheduled, 0);
  } finally {
    tracker.unregister();
    (globalThis as any).setTimeout = originalSetTimeout;
    (globalThis as any).Zotero = originalZotero;
  }
});

test('ReaderTracker uses the live PDF viewer page while Reader and asynchronous synced setting are stale', () => {
  const tracker = new ReaderTracker({} as any);
  let savedCall: any[] | null = null;
  (tracker as any).debounceSave = (...args: any[]) => {
    savedCall = args;
  };

  (globalThis as any).Zotero = {
    Reader: {
      _readers: [
        {
          itemID: 10,
          _type: 'pdf',
          _state: { pageIndex: 399 },
          _internalReader: {
            _state: { pageIndex: 399 },
            _primaryView: {
              _iframeWindow: {
                wrappedJSObject: {
                  PDFViewerApplication: {
                    pdfDocument: { numPages: 5 }, pdfViewer: { currentPageNumber: 2 }
                  }
                }
              }
            }
          }
        }
      ]
    },
    Items: {
      get(id: number) {
        assert.equal(id, 10);
        return {
          parentID: 20,
          isPDFAttachment() {
            return true;
          },
          getAttachmentLastPageIndex() {
            return 399;
          }
        };
      }
    }
  };

  (tracker as any).handlePageChange(10);

  assert.deepEqual(savedCall, [20, '10', 0.4, 2, 5, false]);
});

test('ReaderTracker uses attachment numPages field when PDF viewer count is unavailable', () => {
  const tracker = new ReaderTracker({} as any);
  let savedCall: any[] | null = null;
  (tracker as any).debounceSave = (...args: any[]) => {
    savedCall = args;
  };

  (globalThis as any).Zotero = {
    Reader: {
      _readers: [
        {
          itemID: 10,
          _type: 'pdf',
          _state: { pageIndex: 1 },
          _internalReader: {
            _state: { pageIndex: 1 },
            _primaryView: {
              _iframeWindow: {
                wrappedJSObject: {
                  PDFViewerApplication: {
                    // no explicit page count on app object
                  }
                }
              }
            }
          }
        }
      ]
    },
    Items: {
      get(id: number) {
        assert.equal(id, 10);
        return {
          parentID: 20,
          isPDFAttachment() {
            return true;
          },
          getField(fieldName: string) {
            if (fieldName === 'numPages') return '5';
            return null;
          }
        };
      }
    }
  };

  (tracker as any).handlePageChange(10);

  assert.deepEqual(savedCall, [20, '10', 0.4, 2, 5, false]);
});

test('ReaderTracker prefers attachment metadata when open-reader page count conflicts', () => {
  const tracker = new ReaderTracker({} as any);
  let savedCall: any[] | null = null;
  (tracker as any).debounceSave = (...args: any[]) => {
    savedCall = args;
  };

  (globalThis as any).Zotero = {
    Reader: {
      _readers: [
        {
          itemID: 10,
          _type: 'pdf',
          _state: { pageIndex: 1 },
          _internalReader: {
            _state: { pageIndex: 1 },
            _primaryView: {
              _iframeWindow: {
                wrappedJSObject: {
                  PDFViewerApplication: {
                    pdfDocument: {
                      numPages: 400
                    }
                  }
                }
              }
            }
          }
        }
      ]
    },
    Items: {
      get(id: number) {
        assert.equal(id, 10);
        return {
          parentID: 20,
          isPDFAttachment() {
            return true;
          },
          getField(fieldName: string) {
            if (fieldName === 'numPages') return '5';
            return null;
          }
        };
      }
    }
  };

  (tracker as any).handlePageChange(10);

  assert.deepEqual(savedCall, [20, '10', 0.4, 2, 5, false]);
});

test('ReaderTracker does not emit synthetic page number when page count is unavailable', () => {
  const tracker = new ReaderTracker({} as any);
  let savedCall: any[] | null = null;
  (tracker as any).debounceSave = (...args: any[]) => {
    savedCall = args;
  };

  (globalThis as any).Zotero = {
    Reader: {
      _readers: [
        {
          itemID: 10,
          _type: 'pdf',
          _state: { pageIndex: 399 }
        }
      ]
    },
    Items: {
      get(id: number) {
        assert.equal(id, 10);
        return {
          parentID: 20,
          isPDFAttachment() {
            return true;
          },
          getField() {
            return null;
          }
        };
      }
    }
  };

  (tracker as any).handlePageChange(10);

  assert.equal(savedCall, null);
});

test('ReaderTracker delegates with one captured timestamp and refreshes after a persisted write', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalDateNow = Date.now;
  const callbacks: Array<() => Promise<void>> = [];
  const calls: any[] = [];
  let refreshes = 0;
  let notifications = 0;
  const dataStore = {
    async recordProgressUnlessResetAfter(...args: any[]) {
      calls.push(args);
      return true;
    }
  };
  const tracker = new ReaderTracker(dataStore as any);

  (globalThis as any).setTimeout = (callback: () => Promise<void>) => {
    callbacks.push(callback);
    return 1;
  };
  Date.now = () => 3000;
  (globalThis as any).Zotero = {
    Items: {
      async getAsync(id: number) {
        assert.equal(id, 20);
        return { id: 20 };
      }
    },
    ItemTreeManager: {
      refreshColumns() {
        refreshes += 1;
      }
    },
    Notifier: {
      trigger() {
        notifications += 1;
      }
    }
  };
  (tracker as any).active = true;
  (tracker as any).generation = 1;

  try {
    (tracker as any).debounceSave(20, '10', 0.5, 2, 4);
    Date.now = () => 9000;
    await callbacks[0]();

    assert.deepEqual(calls, [[
      { id: 20 },
      { attachmentId: '10', progress: 0.5, pageCount: 4, lastPage: 2, at: 3000 },
      3000,
      { allowDuringShutdown: true }
    ]]);
    assert.equal(refreshes, 1);
    assert.equal(notifications, 1);
  } finally {
    (globalThis as any).setTimeout = originalSetTimeout;
    Date.now = originalDateNow;
  }
});

test('ReaderTracker flushes the latest debounced PDF position before shutdown', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const originalServices = (globalThis as any).Services;
  const calls: any[] = [];
  const cleared: unknown[] = [];
  const tracker = new ReaderTracker({
    async recordProgressUnlessResetAfter(...args: any[]) {
      calls.push(args);
      return true;
    }
  } as any);
  (globalThis as any).setTimeout = () => 99;
  (globalThis as any).clearTimeout = (id: unknown) => { cleared.push(id); };
  (globalThis as any).Zotero = {
    Items: { async getAsync() { return { id: 20 }; } },
    ItemTreeManager: { refreshColumns() {} },
    Notifier: { trigger() {} }
  };
  (globalThis as any).Services = { startup: { shuttingDown: true } };
  (tracker as any).active = true;
  (tracker as any).generation = 1;

  try {
    (tracker as any).debounceSave(20, '10', 0.75, 3, 4);
    await tracker.flushPending();

    assert.deepEqual(cleared, [99]);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0][1], {
      attachmentId: '10', progress: 0.75, pageCount: 4, lastPage: 3, at: calls[0][2]
    });
    assert.deepEqual(calls[0][3], { allowDuringShutdown: true });
  } finally {
    (globalThis as any).setTimeout = originalSetTimeout;
    (globalThis as any).clearTimeout = originalClearTimeout;
    (globalThis as any).Services = originalServices;
  }
});

test('a shutdown flush promotes and awaits a PDF save already in flight', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalServices = (globalThis as any).Services;
  const callbacks: Array<() => Promise<void>> = [];
  const parent = deferred<any>();
  const persisted = deferred<boolean>();
  const calls: any[] = [];
  const tracker = new ReaderTracker({
    recordProgressUnlessResetAfter(...args: any[]) {
      calls.push(args);
      return persisted.promise;
    }
  } as any);
  (globalThis as any).setTimeout = (callback: () => Promise<void>) => {
    callbacks.push(callback);
    return 1;
  };
  (globalThis as any).Zotero = {
    Items: { getAsync() { return parent.promise; } },
    ItemTreeManager: { refreshColumns() {} },
    Notifier: { trigger() {} }
  };
  (globalThis as any).Services = { startup: { shuttingDown: false } };
  (tracker as any).active = true;
  (tracker as any).generation = 1;

  try {
    (tracker as any).debounceSave(20, '10', 0.5, 2, 4);
    const timedSave = callbacks[0]();
    await Promise.resolve();
    (globalThis as any).Services.startup.shuttingDown = true;

    let flushSettled = false;
    const flush = tracker.flushPending().then(() => { flushSettled = true; });
    await Promise.resolve();
    assert.equal(flushSettled, false);

    parent.resolve({ id: 20 });
    await waitFor(() => calls.length === 1);
    assert.deepEqual(calls[0][3], { allowDuringShutdown: true });
    assert.equal(flushSettled, false);

    persisted.resolve(true);
    await Promise.all([timedSave, flush]);
    assert.equal(flushSettled, true);
  } finally {
    (globalThis as any).setTimeout = originalSetTimeout;
    (globalThis as any).Services = originalServices;
  }
});

test('ReaderTracker does not refresh when conditional progress is rejected', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const callbacks: Array<() => Promise<void>> = [];
  let refreshes = 0;
  let notifications = 0;
  const tracker = new ReaderTracker({
    async recordProgressUnlessResetAfter() {
      return false;
    }
  } as any);
  (globalThis as any).setTimeout = (callback: () => Promise<void>) => {
    callbacks.push(callback);
    return 1;
  };
  (globalThis as any).Zotero = {
    Items: { async getAsync() { return { id: 20 }; } },
    ItemTreeManager: { refreshColumns() { refreshes += 1; } },
    Notifier: { trigger() { notifications += 1; } }
  };
  (tracker as any).active = true;
  (tracker as any).generation = 1;

  try {
    (tracker as any).debounceSave(20, '10', 0.5, 2, 4);
    await callbacks[0]();
    assert.equal(refreshes, 0);
    assert.equal(notifications, 0);
  } finally {
    (globalThis as any).setTimeout = originalSetTimeout;
  }
});

test('ReaderTracker skips delegation when generation changes while getAsync is pending', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const callbacks: Array<() => Promise<void>> = [];
  const parent = deferred<any>();
  let calls = 0;
  const tracker = new ReaderTracker({
    async recordProgressUnlessResetAfter() {
      calls += 1;
      return true;
    }
  } as any);
  (globalThis as any).setTimeout = (callback: () => Promise<void>) => {
    callbacks.push(callback);
    return 1;
  };
  (globalThis as any).Zotero = {
    Items: { getAsync() { return parent.promise; } },
    ItemTreeManager: { refreshColumns() {} },
    Notifier: { trigger() {} }
  };
  (tracker as any).active = true;
  (tracker as any).generation = 1;

  try {
    (tracker as any).debounceSave(20, '10', 0.5, 2, 4);
    const callback = callbacks[0]();
    (tracker as any).generation = 2;
    parent.resolve({ id: 20 });
    await callback;
    assert.equal(calls, 0);
  } finally {
    (globalThis as any).setTimeout = originalSetTimeout;
  }
});

test('ReaderTracker skips refresh when generation changes while queued progress is pending', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const callbacks: Array<() => Promise<void>> = [];
  const queued = deferred<boolean>();
  let calls = 0;
  let refreshes = 0;
  const tracker = new ReaderTracker({
    recordProgressUnlessResetAfter() {
      calls += 1;
      return queued.promise;
    }
  } as any);
  (globalThis as any).setTimeout = (callback: () => Promise<void>) => {
    callbacks.push(callback);
    return 1;
  };
  (globalThis as any).Zotero = {
    Items: { async getAsync() { return { id: 20 }; } },
    ItemTreeManager: { refreshColumns() { refreshes += 1; } },
    Notifier: { trigger() { refreshes += 1; } }
  };
  (tracker as any).active = true;
  (tracker as any).generation = 1;

  try {
    (tracker as any).debounceSave(20, '10', 0.5, 2, 4);
    const callback = callbacks[0]();
    await waitFor(() => calls === 1);
    (tracker as any).generation = 2;
    queued.resolve(true);
    await callback;
    assert.equal(refreshes, 0);
  } finally {
    (globalThis as any).setTimeout = originalSetTimeout;
  }
});

test('pending failed reset followed by Reader callback eventually records progress', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalDateNow = Date.now;
  const callbacks: Array<() => Promise<void>> = [];
  let extra = 'ReadingFlow: {"v":1,"p":{"10":0.4},"s":null}';
  const saves: Array<ReturnType<typeof deferred<void>>> = [];
  const item = {
    id: 20,
    getField() { return extra; },
    setField(_field: string, value: string) { extra = value; },
    saveTx() {
      const save = deferred<void>();
      saves.push(save);
      return save.promise;
    }
  };
  const store = new DataStore();
  const tracker = new ReaderTracker(store);
  (globalThis as any).setTimeout = (callback: () => Promise<void>) => {
    callbacks.push(callback);
    return 1;
  };
  Date.now = () => 1000;
  (globalThis as any).Zotero = {
    Items: { async getAsync() { return item; } },
    ItemTreeManager: { refreshColumns() {} },
    Notifier: { trigger() {} }
  };
  (tracker as any).active = true;
  (tracker as any).generation = 1;

  try {
    const reset = store.resetProgress(item, 2000);
    const resetRejected = assert.rejects(reset, /reset failed/);
    await waitFor(() => saves.length === 1);
    (tracker as any).debounceSave(20, '10', 0.5, 2, 4);
    const readerSave = callbacks[0]();

    saves[0].reject(new Error('reset failed'));
    await resetRejected;
    await waitFor(() => saves.length === 2);
    saves[1].resolve();
    await readerSave;

    const line = extra.split('\n').find((value) => value.startsWith('ReadingFlow: '));
    assert.ok(line);
    assert.equal(JSON.parse(line.slice('ReadingFlow: '.length)).p['10'], 0.5);
  } finally {
    (globalThis as any).setTimeout = originalSetTimeout;
    Date.now = originalDateNow;
  }
});

test('PDF position column retains full cell width and exposes the saved page without completion color', async () => {
  const registeredColumns: any[] = [];
  const fakeDoc = {
    createElement() {
      return {
        className: '',
        style: { cssText: '' },
        children: [] as any[],
        appendChild(child: any) {
          this.children.push(child);
        },
        textContent: '',
        title: '',
        setAttribute(name: string, value: string) { (this as any)[name] = value; }
      };
    }
  } as any;

  (globalThis as any).Zotero = {
    Prefs: {
      get(pref: string) {
        if (pref === 'extensions.readingflow.columnsInitialized') return true;
        return undefined;
      },
      set() {}
    },
    ItemTreeManager: {
      async registerColumn(config: any) {
        registeredColumns.push(config);
        return `${config.pluginID}-${config.dataKey}`;
      },
      unregisterColumn() {}
    }
  };

  const manager = new ColumnManager({
    getData() {
      return { p: { a: 0.5 }, lastAttachmentId: 'a' };
    }
  } as any);

  await manager.register();
  const progressColumn = registeredColumns.find((column) => column.dataKey === 'readingFlowProgress');
  const cell = progressColumn.renderCell(0, '0.5|50 / 100 PDF pages|Maximum PDF position 98%', { className: 'custom-progress', width: 128 }, false, fakeDoc);
  const trackRow = cell.children[0];
  const track = trackRow?.children?.[0];
  const label = trackRow?.children?.[1];

  assert.equal(cell.className, 'cell custom-progress');
  assert.match(cell.style.cssText, /padding:0/);
  assert.match(cell.style.cssText, /width:100%/);
  assert.equal(cell.textContent, '50 / 100 PDF pages');
  assert.doesNotMatch(cell.title, /Maximum PDF position 98%/);
  assert.doesNotMatch(JSON.stringify(cell), /% read|#4caf50/);
});

for (const manual of [null, 'to-read', 'reading', 'skimmed', 'read'] as const) {
  test(`opening a PDF at its saved page records automatic activity while preserving ${manual ?? 'automatic'} status`, async () => {
    const originalZotero = (globalThis as any).Zotero;
    let extra = manual ? `Unrelated: preserved\nReadingFlow: ${JSON.stringify({ v: 2, p: {}, s: manual })}` : 'Unrelated: preserved';
    let saves = 0;
    const paper = { id: 20, getField: () => extra, setField: (_name: string, value: string) => { extra = value; }, async saveTx() { saves++; } };
    const pdf = { key: 'ABCD2345', parentID: 20, isPDFAttachment: () => true, getAttachmentLastPageIndex: () => 0 };
    const reader = { itemID: 10, _type: 'pdf', _initPromise: Promise.resolve(),
      _internalReader: { _primaryView: { initializedPromise: Promise.resolve() } },
      PDFViewerApplication: { pdfDocument: { numPages: 10 }, pdfViewer: { currentPageNumber: 1 } } };
    let onToolbar: ((event: any) => void) | undefined;
    const store = new DataStore();
    const tracker = new ReaderTracker(store);
    (globalThis as any).Zotero = {
      Reader: { _readers: [reader], registerEventListener(type: string, listener: any) { if (type === 'renderToolbar') onToolbar = listener; }, unregisterEventListener() {} },
      Items: { get: () => pdf, getAsync: async () => paper },
      Notifier: { registerObserver: () => 'tracker', unregisterObserver() {}, trigger() {} },
      ItemTreeManager: { refreshColumns() {} }
    };
    try {
      tracker.register();
      assert.equal(typeof onToolbar, 'function', 'reader-open event must be observed without a pageChange');
      onToolbar!({ reader });
      onToolbar!({ reader });
      await waitFor(() => (tracker as any).pendingSaves.size === 1);
      await tracker.flushPending();
      const data = store.getData(paper);
      assert.equal(data.lastPage, 1);
      assert.equal(data.lastAttachmentId, 'key:ABCD2345');
      assert.equal(data.s, manual);
      assert.equal(resolveReadingStatus(data).status, manual ?? 'reading');
      assert.equal(saves, 1, 'toolbar rerenders must not record a second opening');
      assert.equal(data.history?.completedAt, null);
      assert.equal(extra.startsWith('Unrelated: preserved\n'), true);
    } finally { tracker.unregister(); (globalThis as any).Zotero = originalZotero; }
  });
}

test('restored PDFs ignore synthetic activity until deliberate PDF input', async () => {
  const originalZotero = (globalThis as any).Zotero;
  let extra = '';
  let saves = 0;
  const parent = { id: 20, getField: () => extra, setField: (_: string, value: string) => { extra = value; }, saveTx: async () => { saves++; } };
  const pdf = { parentID: 20, key: 'ABCD2345', isPDFAttachment: () => true };
  const data = { itemID: 10 };
  const listeners = new Map<string, (event: any) => void>();
  const iframe = {
    addEventListener(type: string, listener: (event: any) => void) { listeners.set(type, listener); },
    removeEventListener(type: string) { listeners.delete(type); },
    PDFViewerApplication: { pdfDocument: { numPages: 5 }, pdfViewer: { currentPageNumber: 5 } }
  };
  const reader = {
    itemID: 10, tabID: 'pdf', _type: 'pdf', _iframeWindow: iframe,
    _window: { document: { hasFocus: () => true }, Zotero_Tabs: { selectedID: 'pdf', _getTab: () => ({ tab: { data } }) } },
    _internalReader: { _onChangeViewState(_state: { pageIndex: number }, _primary: boolean) {}, _primaryView: { _iframeWindow: iframe } }
  };
  let opened!: (event: any) => void;
  const store = new DataStore();
  const tracker = new ReaderTracker(store);
  (globalThis as any).Zotero = {
    Session: { state: { windows: [{ tabs: [{ selected: true, type: 'reader', data }] }] } },
    Reader: { _readers: [reader], registerEventListener(_event: string, fn: typeof opened) { opened = fn; }, unregisterEventListener() {} },
    Items: { get: (id: number) => id === pdf.parentID ? parent : pdf, getAsync: async () => parent },
    Notifier: { registerObserver: () => 'tracker', unregisterObserver() {}, trigger() {} },
    ItemTreeManager: { refreshColumns() {} },
    Prefs: { get: () => true }
  };
  try {
    assert.equal(await store.initializeStatusIfUnowned(parent, 'to-read'), true);
    const originalExtra = extra;
    saves = 0;
    tracker.register(true);
    tracker.notify('pageChange', 'file', 10);
    opened({ reader });
    await waitFor(() => listeners.has('wheel'));
    reader._internalReader._onChangeViewState({ pageIndex: 4 }, true);
    tracker.notify('select', 'tab', ['pdf']);
    tracker.notify('close', 'tab', ['pdf']);
    listeners.get('wheel')!({ isTrusted: false, type: 'wheel' });
    await tracker.flushPending();
    assert.equal(saves, 0);
    assert.equal(extra, originalExtra);

    listeners.get('wheel')!({ isTrusted: true, type: 'wheel' });
    await tracker.flushPending();
    const record = store.getData(parent);
    assert.equal(saves, 1);
    assert.equal(record.lastPage, 5);
    assert.ok(record.lastReadAt);
    assert.equal(record.s, null);
    assert.equal(listeners.size, 0);
  } finally {
    tracker.unregister();
    (globalThis as any).Zotero = originalZotero;
  }
});

for (const exit of ['unregister', 'close-reader'] as const) {
  test(`PDF initialization finishing after ${exit} does not create activity`, async () => {
    const originalZotero = (globalThis as any).Zotero;
    const ready = deferred();
    const reader = { itemID: 10, _type: 'pdf', _initPromise: ready.promise };
    let onToolbar: any;
    let removed = 0;
    const api = { _readers: [reader], registerEventListener(_type: string, listener: any) { onToolbar = listener; }, unregisterEventListener() { removed++; } };
    (globalThis as any).Zotero = { Reader: api, Notifier: { registerObserver: () => 'tracker', unregisterObserver() {} } };
    const tracker = new ReaderTracker({} as any);
    try {
      tracker.register(); onToolbar({ reader });
      if (exit === 'unregister') tracker.unregister();
      else api._readers = [];
      ready.resolve();
      for (let i = 0; i < 8; i++) await Promise.resolve();
      assert.equal((tracker as any).pendingSaves.size, 0);
      if (exit === 'unregister') assert.equal(removed, 1);
    } finally { tracker.unregister(); (globalThis as any).Zotero = originalZotero; }
  });
}

test('a timer cancelled by shutdown cannot keep the flush pending', async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalServices = (globalThis as any).Services;
  let run!: () => Promise<void>;
  const tracker = new ReaderTracker({} as any);
  (tracker as any).active = true;
  (globalThis as any).setTimeout = (callback: typeof run) => { run = callback; return 1; };
  (globalThis as any).Services = { startup: { shuttingDown: false } };
  try {
    (tracker as any).debounceSave(20, '10', 0.5, 2, 4);
    (globalThis as any).Services.startup.shuttingDown = true;
    await run();
    // A retained, settled operation would starve the event loop during flush.
    assert.equal((tracker as any).inFlightSaves.size, 0);
    await tracker.flushPending();
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    (globalThis as any).Services = originalServices;
  }
});

for (const selection of ['last-view', 'focus-flag'] as const) {
  test(`automatic last viewed follows the active split pane using ${selection}`, async () => {
    const originalZotero = (globalThis as any).Zotero;
    let extra = '';
    const parent = { id: 20, getField: () => extra, setField: (_: string, value: string) => { extra = value; }, saveTx: async () => {} };
    const pdf = { parentID: 20, key: 'ABCD2345', isPDFAttachment: () => true, getField: () => null, getAttachmentLastPageIndex: () => 2 };
    const view = (page: number) => ({ _iframeWindow: { PDFViewerApplication: {
      pdfViewer: { currentPageNumber: page }, pdfDocument: { numPages: 30 }
    } } });
    const internal: any = { _primaryView: view(3), _secondaryView: view(17), _lastViewPrimary: false };
    if (selection === 'last-view') Object.defineProperty(internal, '_lastView', {
      get: () => internal._lastViewPrimary ? internal._primaryView : internal._secondaryView
    });
    const reader = { itemID: 10, _type: 'pdf', _internalReader: internal };
    (globalThis as any).Zotero = { Reader: { _readers: [reader] },
      Items: { get: () => pdf, getAsync: async () => parent },
      Notifier: { registerObserver: () => 'tracker', unregisterObserver() {}, trigger() {} },
      ItemTreeManager: { refreshColumns() {} } };
    const store = new DataStore(), tracker = new ReaderTracker(store);
    try {
      tracker.register(); tracker.notify('pageChange', 'file', 10); await tracker.flushPending();
      assert.equal(store.getData(parent).lastPage, 17);
      internal._lastViewPrimary = true;
      tracker.notify('pageChange', 'file', 10); await tracker.flushPending();
      assert.equal(store.getData(parent).lastPage, 3);
    } finally { tracker.unregister(); (globalThis as any).Zotero = originalZotero; }
  });
}

test('an initializing active secondary PDF view cannot save stale primary or synthetic page-one activity', async () => {
  const originalZotero = (globalThis as any).Zotero;
  let extra = '', saves = 0;
  const parent = { id: 20, getField: () => extra, setField: (_: string, value: string) => { extra = value; }, saveTx: async () => { saves++; } };
  const pdf = { parentID: 20, key: 'ABCD2345', isPDFAttachment: () => true, getField: () => null, getAttachmentLastPageIndex: () => 2 };
  const reader = { itemID: 10, _type: 'pdf', _state: { pageIndex: 2 }, _internalReader: {
    _lastViewPrimary: false, _primaryView: { _iframeWindow: { PDFViewerApplication: { pdfViewer: { currentPageNumber: 3 }, pdfDocument: { numPages: 30 } } } },
    _secondaryView: {}
  } };
  (globalThis as any).Zotero = { Reader: { _readers: [reader] }, Items: { get: () => pdf, getAsync: async () => parent },
    Notifier: { registerObserver: () => 'tracker', unregisterObserver() {}, trigger() {} }, ItemTreeManager: { refreshColumns() {} } };
  const tracker = new ReaderTracker(new DataStore());
  try {
    tracker.register(); tracker.notify('pageChange', 'file', 10); await tracker.flushPending();
    assert.equal(saves, 0);
    assert.equal(extra, '');
  } finally { tracker.unregister(); (globalThis as any).Zotero = originalZotero; }
});

test('native view-state changes track the exact PDF reader and focused split without secondary notifier events', async () => {
  const originalZotero = (globalThis as any).Zotero;
  let onToolbar!: (event: any) => void;
  let extra = '';
  const parent = { id: 20, getField: () => extra, setField: (_: string, value: string) => { extra = value; }, saveTx: async () => {} };
  const pdf = { parentID: 20, key: 'ABCD2345', isPDFAttachment: () => true, getField: () => null };
  const nativeCalls: Array<[number | undefined, boolean]> = [];
  const nativeChange = function (this: any, state: { pageIndex: number } | null, primary: boolean) {
    assert.ok(this._primaryView);
    nativeCalls.push([state?.pageIndex, primary]);
    return 'native result';
  };
  const makeReader = (page: number) => ({
    itemID: 10, _type: 'pdf', _internalReader: {
      _lastViewPrimary: true, _primaryView: { _iframeWindow: { PDFViewerApplication: {
        pdfViewer: { currentPageNumber: page }, pdfDocument: { numPages: 30 }
      } } },
      _onChangeViewState: nativeChange
    }
  });
  const first = makeReader(3), second = makeReader(3);
  const readers = [first, second];
  (globalThis as any).Zotero = {
    Reader: { _readers: readers, registerEventListener(_event: string, callback: typeof onToolbar) { onToolbar = callback; }, unregisterEventListener() {} },
    Items: { get: () => pdf, getAsync: async () => parent },
    Notifier: { registerObserver: () => 'tracker', unregisterObserver() {}, trigger() {} },
    ItemTreeManager: { refreshColumns() {} }
  };
  const store = new DataStore(), tracker = new ReaderTracker(store);
  try {
    tracker.register();
    onToolbar({ reader: first }); onToolbar({ reader: second });
    await waitFor(() => (tracker as any).readyReaders.has(second));
    await tracker.flushPending();
    assert.equal(store.getData(parent).lastPage, 3);
    const internal = second._internalReader;
    assert.equal(internal._onChangeViewState({ pageIndex: 6 }, false), 'native result');
    await tracker.flushPending();
    assert.equal(store.getData(parent).lastPage, 3, 'unfocused split must not replace the current page');
    internal._lastViewPrimary = false;
    assert.equal(internal._onChangeViewState({ pageIndex: 16 }, false), 'native result');
    await tracker.flushPending();
    assert.equal(store.getData(parent).lastPage, 17);
    const beforeZoom = store.getData(parent).lastReadAt;
    internal._onChangeViewState({ pageIndex: 16 }, false);
    assert.equal((tracker as any).pendingSaves.size, 0);
    assert.equal(store.getData(parent).lastReadAt, beforeZoom);
    internal._onChangeViewState(null, false);
    internal._lastViewPrimary = true;
    tracker.notify('pageChange', 'file', 10);
    await tracker.flushPending();
    assert.equal(store.getData(parent).lastPage, 17);
    internal._onChangeViewState({ pageIndex: 16 }, false);
    first._internalReader._onChangeViewState({ pageIndex: 8 }, true);
    await tracker.flushPending();
    assert.equal(store.getData(parent).lastPage, 9);
    assert.deepEqual(nativeCalls, [[6, false], [16, false], [16, false], [undefined, false], [16, false], [8, true]]);
    tracker.unregister();
    assert.equal(second._internalReader._onChangeViewState, nativeChange);
  } finally {
    tracker.unregister();
    (globalThis as any).Zotero = originalZotero;
  }
});
