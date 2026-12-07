import test from 'node:test';
import assert from 'node:assert/strict';
import { DataStore } from '../src/dataStore';
import { ReaderTracker } from '../src/readerTracker';
import { resolveReadingStatus } from '../src/flowData';
import { calculateStatisticsSnapshot } from '../src/statistics';
import { readFileSync } from 'node:fs';

async function fixture(
  enabled: unknown = true, manual: any = null, nativeTab = false,
  options: { defaultToRead?: boolean; restoring?: boolean; background?: boolean; pending?: boolean } = {}
) {
  const old = (globalThis as any).Zotero;
  let extra = 'Custom: keep\nReadingFlow: ' + JSON.stringify({ v: options.defaultToRead ? 8 : 6, important: true,
    s: options.defaultToRead ? 'to-read' : manual,
    ...(options.defaultToRead ? { defaultToRead: true } : {}), p: {}, snapshotOpenedAt: 100 });
  const paper: any = { id: 20, getField: () => extra, setField: (_: string, value: string) => { extra = value; }, saveTx: async () => {} };
  const pdf = { id: 10, key: 'AAAABBBB', parentID: 20, deleted: false, isPDFAttachment: () => true };
  const app = { pdfViewer: { currentPageNumber: 10 }, pdfDocument: { numPages: 10 } };
  const reader = { itemID: 10, tabID: 'reader-tab', _isTabClosed: false, _type: 'pdf', _initPromise: Promise.resolve(), PDFViewerApplication: app };
  let hostCalls = 0, tabExists = true;
  const tab = { data: { itemID: 10 }, onClose() { assert.equal(this, tab); hostCalls++; reader._isTabClosed = true; } };
  const tabs = { selectedID: options.background ? 'library' : reader.tabID,
    _getTab: () => ({ tab: tabExists ? tab : undefined }) };
  if (nativeTab) Object.assign(reader, { _window: { Zotero_Tabs: tabs } });
  let toolbar!: (event: any) => void, priority: number | undefined;
  const store = new DataStore(), tracker = new ReaderTracker(store);
  const api = { _readers: [reader] as any[], registerEventListener: (_: string, listener: any) => { toolbar = listener; }, unregisterEventListener() {} };
  (globalThis as any).Zotero = {
    Prefs: { get: () => enabled }, Reader: api,
    Session: { state: { windows: [{ tabs: [{ type: 'reader', selected: true, data: tab.data }] }] } },
    Items: { get: (id: number) => id === 10 ? pdf : paper, getAsync: async () => paper },
    Notifier: { registerObserver: (_: any, _types: any, _id: any, p: number) => { priority = p; return 'tracker'; }, unregisterObserver() {}, trigger() {} },
    ItemTreeManager: { refreshColumns() {} }
  };
  tracker.register(options.restoring);
  toolbar({ reader });
  await new Promise(resolve => setImmediate(resolve));
  if (!options.pending) await tracker.flushPending();
  return { store, tracker, reader, paper, pdf, app, api, tab, tabs, get hostCalls() { return hostCalls; },
    notifyClose() {
      reader._isTabClosed = false;
      tracker.notify('close', 'tab', reader.tabID);
      reader._isTabClosed = true;
    },
    setTabExists(value: boolean) { tabExists = value; }, get priority() { return priority; },
    setEnabled(value: unknown) { enabled = value; },
    restore() { tracker.unregister(); (globalThis as any).Zotero = old; } };
}

test('opt-in final-page tab closure derives automatic Read without changing manual Read statistics', async () => {
  const f = await fixture();
  try {
    const before = f.store.getData(f.paper);
    assert.equal(resolveReadingStatus(before).status, 'reading');
    f.notifyClose();
    f.api._readers.length = 0;
    await f.tracker.flushPending();
    const after = f.store.getData(f.paper);
    assert.deepEqual(resolveReadingStatus(after), { status: 'read', source: 'automatic' });
    assert.equal(after.s, null);
    assert.equal(after.v, 7);
    assert.equal(after.automaticRead!.attachmentKey, 'AAAABBBB');
    for (const field of ['p', 'pageCount', 'lastPage', 'lastReadAt', 'history', 'snapshotOpenedAt', 'important'] as const) assert.deepEqual(after[field], before[field], field);
    const stats = calculateStatisticsSnapshot([{ id: 20, flowData: after, tracked: true }]);
    assert.equal(stats.read, 0);
    assert.equal(stats.automaticRead, 1);
    assert.equal(stats.statusCounts.read, 1);
    assert.ok(f.priority! > 0 && f.priority! < 100, 'capture the live page before Zotero destroys the reader');
  } finally { f.restore(); }
});

for (const option of [undefined, false, 'true']) {
  test(`automatic completion stays off for preference ${String(option)}`, async () => {
    const f = await fixture(option === undefined ? null : option);
    try {
      f.notifyClose(); await f.tracker.flushPending();
      assert.equal(resolveReadingStatus(f.store.getData(f.paper)).status, 'reading');
      assert.equal(f.store.getData(f.paper).v, 6);
    } finally { f.restore(); }
  });
}

for (const manual of ['to-read', 'reading', 'skimmed', 'read']) {
  test(`automatic completion never overwrites manual ${manual}`, async () => {
    const f = await fixture(true, manual);
    try {
      f.notifyClose(); await f.tracker.flushPending();
      assert.deepEqual(resolveReadingStatus(f.store.getData(f.paper)), { status: manual, source: 'manual' });
      assert.equal(f.store.getData(f.paper).automaticRead, undefined);
    } finally { f.restore(); }
  });
}

for (const scenario of ['back-from-end', 'unknown-page-count', 'other-reader-open', 'snapshot', 'epub', 'preference-disabled', 'late-manual-choice', 'shutdown', 'unregister'] as const) {
  test(`final-page closure guard: ${scenario}`, async () => {
    const f = await fixture(); const services = (globalThis as any).Services;
    try {
      if (scenario === 'back-from-end') f.app.pdfViewer.currentPageNumber = 3;
      if (scenario === 'unknown-page-count') f.app.pdfDocument.numPages = 0;
      if (scenario === 'other-reader-open') f.api._readers.push({ itemID: 10, tabID: 'other-tab' });
      if (scenario === 'snapshot' || scenario === 'epub') f.reader._type = scenario;
      if (scenario === 'shutdown') (globalThis as any).Services = { startup: { shuttingDown: true } };
      f.notifyClose();
      if (scenario === 'preference-disabled') f.setEnabled(false);
      if (scenario === 'late-manual-choice') await f.store.setStatus(f.paper, 'to-read');
      if (scenario === 'unregister') f.tracker.unregister();
      await f.tracker.flushPending();
      assert.equal(f.store.getData(f.paper).automaticRead, undefined);
      assert.equal(f.store.getData(f.paper).snapshotOpenedAt, 100);
    } finally { (globalThis as any).Services = services; f.restore(); }
  });
}

test('focused split closing page wins over the primary pane and historical maximum', async () => {
  const f = await fixture();
  try {
    (f.reader as any)._internalReader = { _lastViewPrimary: false,
      _primaryView: { _iframeWindow: { PDFViewerApplication: f.app } },
      _secondaryView: { _iframeWindow: { PDFViewerApplication: { pdfViewer: { currentPageNumber: 2 }, pdfDocument: { numPages: 10 } } } } };
    f.notifyClose(); await f.tracker.flushPending();
    assert.equal(f.store.getData(f.paper).automaticRead, undefined);
    (f.reader as any)._internalReader._secondaryView._iframeWindow.PDFViewerApplication.pdfViewer.currentPageNumber = 10;
    f.notifyClose(); await f.tracker.flushPending();
    assert.equal(f.store.getData(f.paper).automaticRead!.attachmentKey, 'AAAABBBB');
  } finally { f.restore(); }
});

test('clear automatic Read preserves manual choices and every other record field after reload', async () => {
  const f = await fixture();
  try {
    f.notifyClose(); await f.tracker.flushPending();
    await f.store.setStatus(f.paper, 'reading');
    const before = f.store.getData(f.paper);
    assert.equal(before.v, 7);
    assert.equal(await f.store.clearAutomaticRead(f.paper), true);
    const after = new DataStore().getData(f.paper);
    const { automaticRead: _removed, ...retained } = before;
    assert.deepEqual(after, { ...retained, ts: after.ts });
    assert.deepEqual(resolveReadingStatus(after), { status: 'reading', source: 'manual' });
    await f.store.clearManualStatus(f.paper);
    assert.deepEqual(resolveReadingStatus(f.store.getData(f.paper)), { status: 'reading', source: 'automatic' });
    assert.equal(await f.store.clearAutomaticRead(f.paper), false);
  } finally { f.restore(); }
});

test('completion writes preserve unsupported and read-only records', async () => {
  const f = await fixture();
  try {
    const completion = { attachmentKey: 'AAAABBBB', at: Date.now() };
    f.paper.isEditable = () => false;
    assert.equal(await f.store.recordAutomaticRead(f.paper, completion), false);
    f.paper.isEditable = () => true;
    for (const payload of [{ v: 99 }, { v: 6, important: false, automaticRead: completion },
      { v: 7, important: false, automaticRead: { attachmentKey: 'bad', at: 1 } }]) {
      f.paper.setField('extra', 'ReadingFlow: ' + JSON.stringify(payload));
      const before = f.paper.getField();
      assert.equal(await f.store.recordAutomaticRead(f.paper, completion), false);
      assert.equal(f.paper.getField(), before);
    }
  } finally { f.restore(); }
});

test('automatic completion keeps both packaged defaults off behind one accessible control', () => {
  const prefs = readFileSync('addon/prefs.js', 'utf8');
  assert.match(prefs, /pref\("extensions\.readingflow\.autoComplete", false\)/);
  assert.match(prefs, /pref\("extensions\.readingflow\.autoCompleteSnapshot", false\)/);
  const panel = readFileSync('addon/prefs.xhtml', 'utf8');
  assert.match(panel, /<html:select id="readingflow-pref-auto-complete"[^>]*aria-describedby="readingflow-pref-auto-complete-help"/);
  for (const mode of ['off', 'pdf', 'snapshot', 'both']) assert.ok(panel.includes(`value="${mode}"`));
});

for (const scenario of ['foreground', 'pending-close', 'background', 'restore', 'manual'] as const) {
  test(`only deliberate PDF viewing releases default To Read (${scenario})`, async () => {
    const f = await fixture(true, scenario === 'manual' ? 'to-read' : null, true, {
      defaultToRead: scenario !== 'manual',
      restoring: scenario === 'restore',
      background: scenario === 'background',
      pending: scenario === 'pending-close'
    });
    try {
      const stage = () => resolveReadingStatus(f.store.getData(f.paper));
      if (scenario !== 'pending-close') {
        assert.equal(stage().status, scenario === 'foreground' ? 'reading' : 'to-read');
      }
      if (scenario === 'restore' || scenario === 'background') {
        if (scenario === 'restore') {
          f.tabs.selectedID = 'library';
          f.tracker.notify('select', 'tab', 'library');
        }
        f.tabs.selectedID = f.reader.tabID;
        f.tracker.notify('select', 'tab', f.reader.tabID);
        await f.tracker.flushPending();
        assert.deepEqual(stage(), { status: 'reading', source: 'automatic' });
      }
      f.setTabExists(false);
      f.tab.onClose();
      f.tracker.notify('close', 'tab', f.reader.tabID);
      await f.tracker.flushPending();
      assert.deepEqual(stage(), scenario === 'manual'
        ? { status: 'to-read', source: 'manual' } : { status: 'read', source: 'automatic' });
      const data = f.store.getData(f.paper);
      assert.equal(data.lastPage, 10);
      assert.equal(data.important, true);
      if (scenario !== 'manual') assert.equal(data.v, 8);
    } finally { f.restore(); }
  });
}

for (const scenario of ['trashed', 'reopened'] as const) {
  test(`a final-page PDF close cancels completion if ${scenario}`, async () => {
    const f = await fixture(true, null, true);
    try {
      if (scenario === 'trashed') f.pdf.deleted = true;
      f.setTabExists(false);
      f.tab.onClose();
      f.tracker.notify('close', 'tab', f.reader.tabID);
      if (scenario === 'reopened') f.api._readers.push({ ...f.reader, _isTabClosed: false, tabID: 'reopened' });
      await f.tracker.flushPending();
      assert.equal(f.store.getData(f.paper).automaticRead, undefined);
      assert.equal(f.store.getData(f.paper).lastPage, 10);
    } finally { f.restore(); }
  });
}

test('pinning To Read during a PDF save preserves the bookmark and prior history', async () => {
  const f = await fixture(true, null, true, { defaultToRead: true, pending: true });
  try {
    const bookmark = { attachmentKey: 'AAAABBBB', page: 2, pageCount: 10, at: 200 };
    await f.store.setReadingBookmark(f.paper, bookmark);
    const yesterday = Date.now() - 86_400_000;
    await f.store.recordProgress(f.paper, { attachmentId: 'key:AAAABBBB', pageCount: 10, progress: .3, lastPage: 3, at: yesterday });
    const history = f.store.getData(f.paper).history!;
    await f.store.setStatus(f.paper, 'to-read');
    f.setTabExists(false);
    f.tab.onClose();
    f.tracker.notify('close', 'tab', f.reader.tabID);
    await f.tracker.flushPending();
    const data = f.store.getData(f.paper);
    assert.deepEqual(resolveReadingStatus(data), { status: 'to-read', source: 'manual' });
    assert.equal(data.automaticRead, undefined);
    assert.equal(data.lastPage, 10);
    assert.deepEqual(data.bookmark, bookmark);
    for (const [day, activity] of Object.entries(history.days)) assert.deepEqual(data.history?.days[day], activity);
  } finally { f.restore(); }
});

test('a preference change during a dirty-item wait cancels completion before it is persisted', async () => {
  const f = await fixture();
  try {
    let checks = 0;
    f.paper.isDirty = () => { checks++; if (checks === 1) { f.setEnabled(false); return true; } return false; };
    f.notifyClose(); await f.tracker.flushPending();
    assert.ok(checks >= 2);
    assert.equal(f.store.getData(f.paper).automaticRead, undefined);
  } finally { f.restore(); }
});

test('clearing automatic Read does not cancel an unrelated pending PDF position save', async () => {
  const f = await fixture();
  try {
    f.notifyClose(); await f.tracker.flushPending();
    f.app.pdfViewer.currentPageNumber = 3;
    f.tracker.notify('pageChange', 'file', [10]);
    await f.store.clearAutomaticRead(f.paper);
    await f.tracker.flushPending();
    const data = f.store.getData(f.paper);
    assert.equal(data.automaticRead, undefined);
    assert.equal(data.lastPage, 3);
    assert.equal(data.snapshotOpenedAt, 100);
  } finally { f.restore(); }
});

test('a tab closed under a manual stage cannot complete after that stage is cleared', async () => {
  const f = await fixture(true, 'to-read');
  try {
    f.notifyClose();
    await f.store.clearManualStatus(f.paper);
    await f.tracker.flushPending();
    assert.equal(f.store.getData(f.paper).automaticRead, undefined);
    assert.deepEqual(resolveReadingStatus(f.store.getData(f.paper)), { status: 'reading', source: 'automatic' });
  } finally { f.restore(); }
});

for (const order of ['snapshot-pending', 'snapshot-saved', 'manual-after-open', 'background-snapshot'] as const) {
  test(`final-page completion respects snapshot observation order (${order})`, async () => {
    const original = (globalThis as any).Zotero;
    let extra = '';
    const parent = { id: 20, getField: () => extra, setField: (_: string, value: string) => { extra = value; }, async saveTx() {} };
    const pdf = { id: 10, parentID: 20, key: 'ABCD2345', isPDFAttachment: () => true };
    const snapshot = { id: 11, parentID: 20 };
    const pdfReader = { itemID: 10, tabID: 'pdf', _type: 'pdf', _initPromise: Promise.resolve(),
      PDFViewerApplication: { pdfViewer: { currentPageNumber: 10 }, pdfDocument: { numPages: 10 } } };
    const snapshotReader = { itemID: 11, tabID: 'snapshot', _type: 'snapshot', _isTabClosed: false, _initPromise: Promise.resolve(),
      _window: { Zotero_Tabs: { selectedID: order === 'background-snapshot' ? 'pdf' : 'snapshot' } } };
    const readers = [pdfReader, snapshotReader];
    let toolbar!: (event: any) => void;
    (globalThis as any).Zotero = {
      Prefs: { get: () => true },
      Reader: { _readers: readers, registerEventListener: (_: string, callback: typeof toolbar) => { toolbar = callback; }, unregisterEventListener() {} },
      Items: { get: (id: number) => id === 10 ? pdf : id === 11 ? snapshot : parent, getAsync: async () => parent },
      Notifier: { registerObserver: () => 'tracker', unregisterObserver() {}, trigger() {} },
      ItemTreeManager: { refreshColumns() {} }
    };
    const store = new DataStore(), tracker = new ReaderTracker(store);
    try {
      await store.initializeStatusIfUnowned(parent, 'to-read');
      tracker.register();
      toolbar({ reader: pdfReader }); toolbar({ reader: snapshotReader });
      await new Promise(resolve => setImmediate(resolve));
      snapshotReader._isTabClosed = true;
      if (order === 'snapshot-saved') await tracker.flushPending();
      tracker.notify('close', 'tab', ['pdf']);
      readers.length = 0;
      if (order === 'manual-after-open') await store.setStatus(parent, 'to-read');
      await tracker.flushPending();
      const data = store.getData(parent);
      assert.ok(data.snapshotOpenedAt);
      const automatic = order === 'snapshot-pending' || order === 'snapshot-saved';
      assert.equal(resolveReadingStatus(data).status, automatic ? 'read' : 'to-read');
      assert.equal(Boolean(data.automaticRead), automatic);
    } finally { tracker.unregister(); (globalThis as any).Zotero = original; }
  });
}

for (const scenario of ['final-page', 'earlier-page', 'manual-after-close', 'manual-at-close', 'unloaded'] as const) {
  test(`queued host tab-close notification uses only the captured live page (${scenario})`, async () => {
    const f = await fixture(true, scenario === 'manual-at-close' ? 'to-read' : null, true);
    try {
      if (scenario === 'earlier-page') f.app.pdfViewer.currentPageNumber = 9;
      f.setTabExists(false);
      f.tab.onClose();
      assert.equal(f.hostCalls, 1);
      if (scenario === 'unloaded') f.setTabExists(true);
      await Promise.resolve();
      // A transaction can delay the notifier until the reader DOM has been removed.
      Object.defineProperty(f.app, 'pdfViewer', { get() { throw new TypeError('dead reader'); } });
      f.api._readers.length = 0;
      if (scenario === 'manual-after-close') await f.store.setStatus(f.paper, 'to-read');
      if (scenario === 'manual-at-close') await f.store.clearManualStatus(f.paper);
      f.tracker.notify('close', 'tab', 'reader-tab');
      await f.tracker.flushPending();
      const data = f.store.getData(f.paper);
      assert.equal(Boolean(data.automaticRead), scenario === 'final-page');
      assert.equal(data.s, scenario === 'manual-after-close' ? 'to-read' : null);
    } finally { f.restore(); }
  });
}


test('disabling tracking restores the native tab-close callback', async () => {
  const f = await fixture(true, null, true);
  try {
    const wrapped = f.tab.onClose;
    f.tracker.unregister();
    assert.notEqual(f.tab.onClose, wrapped);
    f.tab.onClose();
    assert.equal(f.hostCalls, 1);
  } finally { f.restore(); }
});

for (const scenario of [
  'qualifying-close', 'brief', 'above-end', 'short', 'background-close',
  'background-time', 'window-inactive', 'restored', 'pdf-option-only',
  'manual-stage', 'default-became-automatic', 'another-reader', 'unloaded', 'disabled-before-save',
  'moved-before-reader-opens', 'reader-opened-before-save',
  'unloaded-sibling-tab', 'snapshot-trashed', 'reading-mode-away-from-end', 'reading-mode-at-end', 'reading-mode-loading',
  'restored-return-before-ready', 'restored-return-after-ready', 'prebound-close',
  'delayed-select', 'nested-unread', 'nested-at-end', 'nested-and-root-unread', 'trashed-before-save'
] as const) {
  test(`snapshot automatic Read: ${scenario}`, async () => {
    const global = globalThis as any;
    const oldZotero = global.Zotero;
    let now = 0;
    const store = new DataStore();
    const tracker = new ReaderTracker(store);
    const manual = scenario === 'manual-stage' ? 'reading' : null;
    const defaultToRead = scenario === 'default-became-automatic';
    let extra = 'ReadingFlow: ' + JSON.stringify({ v: 8, s: defaultToRead ? 'to-read' : manual,
      ...(defaultToRead ? { defaultToRead: true } : {}), p: {}, important: true });
    const parent = {
      id: 20, getField: () => extra,
      setField: (_: string, value: string) => { extra = value; }, saveTx: async () => {}
    };
    const attachment = { id: 10, key: 'AAAABBBB', parentID: 20, deleted: scenario === 'snapshot-trashed' };
    let closed = false, focused = true;
    const secondRead = scenario === 'another-reader';
    let notifyClose: () => void = () => {};
    const tab = { id: 'snapshot-tab', type: 'reader', data: {itemID: 10}, onClose() { closed = true; } };
    const tabs = {
      _selectedID: 'snapshot-tab',
      get selectedID() { return this._selectedID; },
      set selectedID(id: string) { this._selectedID = id; },
      _tabs: scenario === 'unloaded-sibling-tab'
        ? [tab, { ...tab, id: 'unloaded-sibling-tab', type: 'reader-unloaded' }] : [tab],
      tabHooks: {
        moveToNewWindow: {
          async reader(tab: { id: string }) {
            tabs.close(tab.id);
            await Promise.resolve();
            notifyClose();
            await tracker.flushPending();
          }
        }
      },
      _getTab(id: string) { return { tab: this._tabs.find(tab => tab.id === id) }; },
      close(_id?: string) {
        this.selectedID = 'library';
        this._tabs = this._tabs.filter(other => other !== tab);
        tab.onClose();
        readers.splice(readers.indexOf(reader), 1);
        tracker.notify('select', 'tab', 'library');
        if (scenario === 'unloaded') this._tabs.push({ ...tab, type: 'reader-unloaded' });
        notifyClose = () => tracker.notify('close', 'tab', 'snapshot-tab');
      }
    };
    const preboundClose = tabs.close.bind(tabs);
    const win = Object.assign(new EventTarget(), {
      Zotero_Tabs: tabs, document: { hasFocus: () => focused }, performance: { now: () => now }
    });
    const scroll = { clientHeight: 500, scrollHeight: scenario === 'short' || ['nested-unread', 'nested-at-end'].includes(scenario) ? 500 : 2500,
      clientWidth: 800,
      scrollTop: scenario === 'short' || ['nested-unread', 'nested-at-end'].includes(scenario) ? 0 : scenario === 'above-end' || scenario === 'reading-mode-at-end' ? 1500 : 2000 };
    const nested = { clientHeight: 200, scrollHeight: 2000, scrollTop: scenario === 'nested-at-end' ? 1800 : 0,
      getBoundingClientRect: () => ({ top: 0, bottom: 200, left: 0, right: 500, width: 500 }) };
    const doc = { scrollingElement: scroll,
      body: { querySelectorAll: () => scenario.startsWith('nested-') ? [nested] : [] },
      defaultView: { getComputedStyle: () => ({ overflowY: 'auto', visibility: 'visible' }) } };
    const primaryView = { get _iframeDocument() { return closed ? undefined : doc; } };
    const overlay = { initialized: scenario !== 'reading-mode-loading', _iframeDocument: { scrollingElement: { ...scroll,
      scrollTop: scenario === 'reading-mode-away-from-end' ? 500 : 2000 } } };
    let finishInit!: () => void;
    const initialLoad = scenario === 'restored-return-before-ready' ? new Promise<void>(resolve => {
      finishInit = resolve;
    }) : Promise.resolve();
    const reader = {
      _initPromise: initialLoad,
      itemID: 10, tabID: 'snapshot-tab', _type: 'snapshot', _window: win,
      _internalReader: { _primaryView: primaryView, get _lastView() {
        return scenario.startsWith('reading-mode-') ? overlay : primaryView;
      } }
    };
    const readers: Array<{ itemID: number; tabID?: string }> = secondRead
      ? [reader, { itemID: 10, tabID: 'other-tab' }] : [reader];
    let toolbar!: (event: any) => void;
    let enabled = scenario !== 'pdf-option-only';
    global.Zotero = {
      Prefs: { get: (name: string) => name === 'extensions.readingflow.autoCompleteSnapshot' ? enabled : true },
      Session: { state: { windows: [{ tabs: [{ type: 'reader', selected: true, data: tab.data }] }] } },
      Reader: { _readers: readers, registerEventListener: (_: string, listener: typeof toolbar) => { toolbar = listener; } },
      Items: { get: (id: number) => id === 10 ? attachment : parent, getAsync: async () => parent },
      Notifier: { registerObserver: () => 'tracker', unregisterObserver() {}, trigger() {} },
      ItemTreeManager: { refreshColumns() {} }
    };
    try {
      const originalClose = tabs.close;
      const originalMove = tabs.tabHooks.moveToNewWindow.reader;
      tracker.register(scenario.startsWith('restored'));
      toolbar({ reader });
      const reselect = () => {
        tabs.selectedID = 'library';
        tracker.notify('select', 'tab', 'library');
        tabs.selectedID = reader.tabID;
        tracker.notify('select', 'tab', reader.tabID);
      };
      if (scenario === 'restored-return-before-ready') {
        reselect();
        finishInit();
      }
      await new Promise(resolve => setImmediate(resolve));
      if (scenario === 'restored-return-after-ready') reselect();
      await tracker.flushPending();
      now = scenario === 'brief' ? 14_999 : 15_000;
      if (scenario === 'background-close' || scenario === 'background-time') {
        tabs.selectedID = 'library';
        tracker.notify('select', 'tab', 'library');
      }
      if (scenario === 'background-time') {
        now += 15_000;
        tabs.selectedID = reader.tabID;
        tracker.notify('select', 'tab', reader.tabID);
      }
      if (scenario === 'delayed-select') {
        now = 800;
        tabs.selectedID = 'library';
        now += 15_500;
        tabs.selectedID = reader.tabID;
      }
      if (scenario === 'window-inactive') {
        focused = false;
        win.dispatchEvent(new Event('deactivate'));
        now += 15_000;
        focused = true;
        win.dispatchEvent(new Event('activate'));
      }
      if (scenario === 'moved-before-reader-opens') {
        await tabs.tabHooks.moveToNewWindow.reader({ id: reader.tabID });
      } else {
        if (scenario === 'prebound-close') {
          const click = Object.assign(new Event('click'), { button: 0 });
          Object.defineProperty(click, 'target', { value: {
            closest: (selector: string) => selector === '.tab-close' ? {} : { getAttribute: () => reader.tabID }
          } });
          win.dispatchEvent(click);
          preboundClose();
        } else tabs.close();
        await Promise.resolve();
        notifyClose();
      }
      if (scenario === 'reader-opened-before-save') readers.push({ itemID: 10 });
      if (scenario === 'trashed-before-save') attachment.deleted = true;
      if (scenario === 'disabled-before-save') enabled = false;
      await tracker.flushPending();
      const after = store.getData(parent);
      const qualifies = scenario === 'qualifying-close' || scenario === 'short' || defaultToRead || scenario === 'reading-mode-at-end' || scenario.startsWith('restored-return')
        || scenario === 'prebound-close' || scenario === 'nested-at-end';
      assert.equal(after.automaticRead?.attachmentKey, qualifies ? attachment.key : undefined);
      assert.equal(after.defaultToRead, undefined);
      assert.ok(after.snapshotOpenedAt);
      assert.equal(after.s, manual);
      assert.equal(after.important, true);
      assert.equal(after.v, 8);
      assert.deepEqual(after.p, {});
      tracker.unregister();
      assert.equal(tabs.close, originalClose);
      assert.equal(Object.getOwnPropertyDescriptor(tabs, '_selectedID')?.value, 'library');
      assert.equal(tabs.tabHooks.moveToNewWindow.reader, originalMove);
    } finally {
      tracker.unregister();
      global.Zotero = oldZotero;
    }
  });
}

for (const scenario of ['explicit-select', 'fallback-after-close', 'press-active-fallback-tab', 'keyboard-active-fallback-tab', 'selected-in-inactive-window', 'restore-duplicate-other-tab', 'ordinary-pdf-close', 'move-at-end', 'unloaded-pdf-sibling'] as const) {
  test(`PDF To Read selection intent: ${scenario}`, async () => {
    const old = (globalThis as any).Zotero;
    let extra = 'ReadingFlow: ' + JSON.stringify({ v: 8, s: 'to-read', defaultToRead: true, p: {}, important: true });
    const item = { id: 20, getField: () => extra,
      setField: (_: string, value: string) => { extra = value; }, saveTx: async () => {} };
    const pdf = { id: 10, key: 'ABABABAB', parentID: 20, isPDFAttachment: () => true };
    const store = new DataStore(), tracker = new ReaderTracker(store);
    const win: any = new EventTarget();
    win.document = { hasFocus: () => scenario !== 'selected-in-inactive-window' };
    win.performance = { now: () => 0 };
    const tabA = { id: 'A', type: 'reader', data: {itemID: 99}, onClose() {} };
    const tabB = { id: 'B', type: 'reader', data: {itemID: 10}, onClose() { readerB._isTabClosed = true; } };
    const startDuplicate = scenario === 'restore-duplicate-other-tab';
    const directAction = scenario === 'press-active-fallback-tab' || scenario === 'keyboard-active-fallback-tab';
    const completionCase = ['ordinary-pdf-close', 'move-at-end', 'unloaded-pdf-sibling'].includes(scenario);
    if (startDuplicate) tabA.data.itemID = 10;
    const tabs = {
      _selectedID: 'A',
      _tabs: [tabA, tabB],
      tabHooks: { moveToNewWindow: { async reader(tab: { id: string }) { tabs.close(tab.id); } } },
      _getTab(id: string) { return { tab: this._tabs.find(tab => tab.id === id) }; },
      get selectedID() { return this._selectedID; },
      select(id: string) {
        this._selectedID = id;
        tracker.notify('select', 'tab', id);
      },
      close(id: string) {
        const tab = this._getTab(id).tab!;
        if (this.selectedID === id) this.select(id === 'A' ? 'B' : 'A');
        this._tabs = this._tabs.filter(other => other !== tab);
        tab.onClose();
        tracker.notify('close', 'tab', id);
      }
    };
    win.Zotero_Tabs = tabs;
    const app = { pdfViewer: { currentPageNumber: completionCase ? 3 : 1 }, pdfDocument: { numPages: 3 } };
    let toolbar!: (event: any) => void;
    let initA!: () => void, initB!: () => void;
    const readerB = { _type:'pdf', itemID:10, tabID:'B', _isTabClosed: false, _window:win, PDFViewerApplication: app,
      _initPromise: startDuplicate ? new Promise<void>(r=>{initB=r;}) : Promise.resolve() };
    const readerA = { ...readerB, itemID:10, tabID:'A', _initPromise:new Promise<void>(r=>{initA=r;}) };
    (globalThis as any).Zotero = {
      getMainWindows: () => [win],
      Session: {state:{windows:[{tabs:[{type:'reader', selected:true, data:tabA.data}]}]}},
      Prefs: { get: () => completionCase },
      Reader: { _readers: startDuplicate ? [readerA,readerB] : [readerB], registerEventListener: (_:string, f:typeof toolbar) => {toolbar = f;} },
      Items: { get: (id: number) => id === 10 ? pdf : item, getAsync: async () => item },
      Notifier: { registerObserver: () => 'tracker', unregisterObserver() {}, trigger() {} },
      ItemTreeManager: { refreshColumns() {} }
    };
    try {
      tracker.register(startDuplicate);
      if (startDuplicate) toolbar({reader:readerA});
      toolbar({reader:readerB});
      if (startDuplicate) {
        tabs.select('B');
        initB();
        await new Promise(resolve=>setImmediate(resolve));
        initA();
      } else {
        await new Promise(resolve=>setImmediate(resolve));
        await tracker.flushPending();
        assert.equal(resolveReadingStatus(store.getData(item)).status, 'to-read');
        if (scenario === 'fallback-after-close' || directAction) tabs.close('A');
        else tabs.select('B');
        if (directAction) {
          await tracker.flushPending();
          assert.equal(resolveReadingStatus(store.getData(item)).status, 'to-read');
          const event = scenario === 'press-active-fallback-tab'
            ? Object.assign(new Event('mousedown'), { button: 0 })
            : Object.assign(new Event('keydown'), { key: 'Enter' });
          Object.defineProperty(event, 'target', {value: {
            closest: (selector: string) => selector.startsWith('#tab-bar-container') ? {getAttribute: () => 'B'} : null
          }});
          win.dispatchEvent(event);
        }
      }
      await new Promise(resolve=>setImmediate(resolve));
      await tracker.flushPending();
      if (completionCase) {
        assert.equal(resolveReadingStatus(store.getData(item)).status, 'reading');
        if (scenario === 'unloaded-pdf-sibling') {
          tabs._tabs.push({ ...tabB, id: 'sibling', type: 'reader-unloaded' });
        }
        if (scenario === 'move-at-end') await tabs.tabHooks.moveToNewWindow.reader(tabB);
        else tabs.close(tabB.id);
        await tracker.flushPending();
        assert.equal(Boolean(store.getData(item).automaticRead), scenario === 'ordinary-pdf-close');
      } else {
        assert.equal(resolveReadingStatus(store.getData(item)).status,
          scenario === 'explicit-select' || directAction || startDuplicate ? 'reading' : 'to-read');
      }
    } finally { tracker.unregister(); (globalThis as any).Zotero = old; }
  });
}
