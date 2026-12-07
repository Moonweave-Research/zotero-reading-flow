import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FLOW_DATA, FlowData } from '../src/flowData';
import { Logger } from '../src/Logger';
import { ReadingFlowMenuManager } from '../src/menuManager';

function flowData(updates: Partial<FlowData> = {}): FlowData {
  return { ...DEFAULT_FLOW_DATA, ...updates };
}

function makeRegularItem(id: number, editable = true) {
  return {
    id,
    isEditable() {
      return editable;
    },
    isRegularItem() {
      return true;
    },
    isPDFAttachment() {
      return false;
    }
  };
}

function makePdfAttachment(id: number, parentID: number) {
  return {
    id,
    parentID,
    isRegularItem() {
      return false;
    },
    isPDFAttachment() {
      return true;
    }
  };
}

function makeUnsupportedItem(id: number) {
  return {
    id,
    isRegularItem() {
      return false;
    },
    isPDFAttachment() {
      return false;
    }
  };
}

test('snapshot and parent selections share one manual-status action', async () => {
  const parent = makeRegularItem(20);
  const snapshot = { ...makeUnsupportedItem(21), parentID: 20, attachmentReaderType: 'snapshot' };
  const f = setupMenu([parent, snapshot], {}, [parent, snapshot]);
  await f.menuByL10nID('reading-flow-status-reading').onCommand(new Event('command'), { items: [parent, snapshot] });
  assert.deepEqual(f.mutationCalls, ['setStatus', 'refreshColumns', 'notifier']);
  const onlySnapshot = setupMenu([snapshot], {}, [parent, snapshot]);
  await onlySnapshot.menuByL10nID('reading-flow-status-reading').onCommand(new Event('command'), { items: [snapshot] });
  assert.deepEqual(onlySnapshot.mutationCalls, ['setStatus', 'refreshColumns', 'notifier']);
});

function enabledContext() {
  const menuElem: any = {
    label: undefined as string | undefined
  };
  menuElem.setAttribute = (name: string, value: string) => {
    if (name === 'label') {
      menuElem.label = value;
    }
  };

  return {
    enabled: undefined as boolean | undefined,
    l10nArgs: undefined as string | undefined,
    menuElem,
    setEnabled(value: boolean) {
      this.enabled = value;
    },
    setL10nArgs(value: string) {
      this.l10nArgs = value;
    }
  };
}

function setLabelContext() {
  return {
    enabled: undefined as boolean | undefined,
    l10nArgs: undefined as string | undefined,
    setEnabled(value: boolean) {
      this.enabled = value;
    },
    setL10nArgs(value: string) {
      this.l10nArgs = value;
    },
    setLabel(label: string) {
      this.label = label;
    }
  };
}

function setupMenu(
  selectedItems: any[],
  dataById: Record<number, FlowData | Error>,
  availableItems = selectedItems,
  dashboardManager?: { open(): void }
) {
  const registeredMenus: any[] = [];
  const unregisteredMenuIDs: string[] = [];
  const openCalls: any[] = [];
  const mutationCalls: string[] = [];

  (globalThis as any).Zotero = {
    MenuManager: {
      registerMenu(menu: any) {
        registeredMenus.push(menu);
        return `${menu.menuID}-registered`;
      },
      unregisterMenu(menuID: string) {
        unregisteredMenuIDs.push(menuID);
      }
    },
    getActiveZoteroPane() {
      return {
        getSelectedItems() {
          return selectedItems;
        }
      };
    },
    Items: {
      get(id: number) {
        return availableItems.find((item) => item.id === id) ?? null;
      }
    },
    Reader: {
      async open(...args: any[]) {
        openCalls.push(args);
      }
    },
    ItemTreeManager: {
      refreshColumns() {
        mutationCalls.push('refreshColumns');
      }
    },
    Notifier: {
      trigger() {
        mutationCalls.push('notifier');
      }
    },
    Prefs: {
      get() {
        return true;
      }
    },
    debug() {}
  };

  const dataStore = {
    canEdit: (item: any) => item.isEditable?.() !== false,
    invalidateCache() {},
    getData(item: any) {
      const data = dataById[item.id];
      if (data instanceof Error) {
        throw data;
      }
      return data ?? flowData();
    },
    async setImportant(_item: any, important: boolean) {
      mutationCalls.push(`setImportant:${important}`);
      return true;
    },
    async setStatus() {
      mutationCalls.push('setStatus');
      return true;
    },
    async clearManualStatus() {
      mutationCalls.push('clearManualStatus');
      return true;
    },
    async resetProgress() {
      mutationCalls.push('resetProgress');
      return true;
    },
    async restartAsToRead() {
      mutationCalls.push('restartAsToRead');
      return true;
    },
    async updateData() {
      mutationCalls.push('updateData');
    }
  };

  const manager = new ReadingFlowMenuManager(dataStore as any, dashboardManager as any);
  manager.register();
  const contextMenu = registeredMenus.find((menu) => menu.target === 'main/library/item');
  const globalMenu = registeredMenus.find((menu) => menu.target === 'main/menubar/tools');
  const submenu = contextMenu.menus[0];

  return {
    globalMenu,
    openCalls,
    manager,
    mutationCalls,
    registeredMenus,
    submenu,
    unregisteredMenuIDs,
    menuByL10nID(l10nID: string) {
      return submenu.menus.flatMap((menu: any) => [menu, ...(menu.menus ?? [])]).find((menu: any) => (menu.l10nID ?? menu.l10nId) === l10nID);
    }
  };
}

test('the batch pane shares status actions and applies only its explicit selection', async () => {
  const activeWindowItem = makeRegularItem(10);
  const editable = makeRegularItem(20);
  const alreadyRead = makeRegularItem(30);
  const readOnly = makeRegularItem(40, false);
  const attachment = makePdfAttachment(50, editable.id);
  const items = [editable, alreadyRead, readOnly, attachment];
  const { manager, mutationCalls } = setupMenu([activeWindowItem], {
    30: flowData({ s: 'read' })
  }, [activeWindowItem, ...items]);

  assert.equal(manager.statusSelectionCount(items), 2);
  await manager.applyStatus('read', { items });
  assert.deepEqual(mutationCalls, ['setStatus', 'refreshColumns', 'notifier']);

  assert.equal(manager.statusSelectionCount([]), 0);
  await manager.applyStatus('read', { items: [] });
  assert.deepEqual(mutationCalls, ['setStatus', 'refreshColumns', 'notifier']);
});

test('overlapping status batches complete in command order across both entry points', async () => {
  const first = makeRegularItem(20);
  const second = makeRegularItem(21);
  const { manager, menuByL10nID } = setupMenu([first, second], {});
  const writes: Array<[number, string]> = [];
  let finishFirst!: () => void;
  const pending = new Promise<void>(resolve => { finishFirst = resolve; });
  (manager as any).dataStore.setStatus = async (item: any, status: string) => {
    writes.push([item.id, status]);
    if (writes.length === 1) await pending;
    return true;
  };

  const fromPane = manager.applyStatus('read', { items: [first, second] });
  const fromMenu = menuByL10nID('reading-flow-status-skimmed')
    .onCommand(new Event('command'), { items: [second, first] });
  await Promise.resolve();
  await Promise.resolve();
  const writesWhilePaused = [...writes];
  finishFirst();
  await Promise.all([fromPane, fromMenu]);
  assert.deepEqual(writesWhilePaused, [[20, 'read']]);
  assert.deepEqual(writes, [[20, 'read'], [21, 'read'], [21, 'skimmed'], [20, 'skimmed']]);
});

test('submenu is enabled for a selected regular item', async () => {
  const item = makeRegularItem(20);
  const { submenu } = setupMenu([item], {
    20: flowData()
  });

  const context = enabledContext();
  await submenu.onShowing(new Event('showing'), context);

  assert.equal(context.enabled, true);
});

test('menus keep l10n IDs for Zotero MenuManager rendering', () => {
  const item = makeRegularItem(20);
  const { globalMenu, submenu, menuByL10nID } = setupMenu([item], { 20: flowData() }, [], { open() {} });

  assert.equal(submenu.l10nID, 'reading-flow-menu');
  assert.equal(globalMenu.menus[0].l10nID, 'reading-flow-reading-statistics');
  assert.equal(menuByL10nID('reading-flow-view-statistics').l10nID, 'reading-flow-view-statistics');
  assert.equal(menuByL10nID('reading-flow-resume-reading').l10nID, 'reading-flow-resume-reading');
  assert.equal(menuByL10nID('reading-flow-reset-progress').l10nID, 'reading-flow-reset-progress');
});

test('menus include direct labels as a fallback for nested native menu rendering', () => {
  const item = makeRegularItem(20);
  const { globalMenu, submenu, menuByL10nID } = setupMenu([item], { 20: flowData() }, [], { open() {} });

  assert.equal(submenu.label, 'Reading Flow');
  assert.equal(globalMenu.menus[0].label, 'Reading Statistics');
  assert.equal(menuByL10nID('reading-flow-view-statistics').label, 'View Current View Statistics');
  assert.equal(menuByL10nID('reading-flow-resume-reading').label, 'Resume Reading');
  assert.equal(menuByL10nID('reading-flow-status-to-read').label, 'Mark as To Read');
  assert.equal(menuByL10nID('reading-flow-status-reading').label, 'Mark as Reading');
  assert.equal(menuByL10nID('reading-flow-status-skimmed').label, 'Mark as Skimmed');
  assert.equal(menuByL10nID('reading-flow-status-read').label, 'Mark as Read');
  assert.equal(menuByL10nID('reading-flow-status-important').label, 'Mark as Important');
  assert.equal(menuByL10nID('reading-flow-status-automatic').label, 'Clear Manual Status (Use Automatic)');
  assert.equal(menuByL10nID('reading-flow-reset-progress').label, 'Reset tracked PDF positions');
  assert.equal(menuByL10nID('reading-flow-restart-to-read'), undefined);
});

test('dashboard menu keeps the submenu available without an item selection and opens modeless UI', async () => {
  let opens = 0;
  const { submenu, menuByL10nID, mutationCalls } = setupMenu([], {}, [], {
    open() { opens += 1; }
  });
  const context = enabledContext();

  await submenu.onShowing(new Event('showing'), context);
  menuByL10nID('reading-flow-view-statistics').onCommand();

  assert.equal(context.enabled, true);
  assert.equal(opens, 1);
  assert.deepEqual(mutationCalls, []);
});

test('dashboard entries are omitted when the dashboard runtime is unavailable', () => {
  const { globalMenu, submenu, menuByL10nID, registeredMenus } = setupMenu([]);

  assert.equal(globalMenu, undefined);
  assert.equal(menuByL10nID('reading-flow-view-statistics'), undefined);
  assert.equal(registeredMenus.length, 1);
  assert.equal(submenu.menus.some((menu: any) => menu.l10nID === 'reading-flow-resume-reading'), true);
});

test('global and context entries use one dashboard manager and registration lifecycle', async () => {
  let opens = 0;
  const {
    globalMenu,
    manager,
    menuByL10nID,
    registeredMenus,
    unregisteredMenuIDs
  } = setupMenu([], {}, [], {
    open() { opens += 1; }
  });

  manager.register();
  assert.equal(registeredMenus.length, 2);
  assert.equal(globalMenu.target, 'main/menubar/tools');

  globalMenu.menus[0].onCommand();
  menuByL10nID('reading-flow-view-statistics').onCommand();
  assert.equal(opens, 2);

  manager.unregister();
  assert.deepEqual(unregisteredMenuIDs.sort(), [
    'readingflow-library-item-menu-registered',
    'readingflow-tools-menu-registered'
  ]);
});

test('resume menu is disabled for a non-resumable selected item', async () => {
  const item = makeRegularItem(20);
  const { menuByL10nID } = setupMenu([item], {
    20: flowData({ lastAttachmentId: '10', lastPage: 3 })
  });

  const context = enabledContext();
  await menuByL10nID('reading-flow-resume-reading').onShowing(new Event('showing'), context);

  assert.equal(context.enabled, false);
});

test('resume menu updates dynamic label and l10n args for resumable page state', async () => {
  const parent = makeRegularItem(20);
  const attachment = makePdfAttachment(10, 20);
  const { menuByL10nID } = setupMenu([parent], {
    20: flowData({ lastAttachmentId: '10', lastPage: 4, pageCount: { '10': 7 } })
  }, [parent, attachment]);

  const context = enabledContext();
  await menuByL10nID('reading-flow-resume-reading').onShowing(new Event('showing'), context);

  assert.equal(context.enabled, true);
  assert.equal(context.l10nArgs, JSON.stringify({ mode: 'page-total', page: 4, total: 7 }));
  assert.equal(context.menuElem.label, 'Last viewed: page 4 / 7 — PDF 10');
});

test('resume menu updates dynamic label through setLabel when menuElem is unavailable', async () => {
  const parent = makeRegularItem(20);
  const attachment = makePdfAttachment(10, 20);
  const { menuByL10nID } = setupMenu([parent], {
    20: flowData({ lastAttachmentId: '10', lastPage: 4, pageCount: { '10': 7 } })
  }, [parent, attachment]);

  const context = setLabelContext();
  await menuByL10nID('reading-flow-resume-reading').onShowing(new Event('showing'), context);

  assert.equal(context.enabled, true);
  assert.equal(context.l10nArgs, JSON.stringify({ mode: 'page-total', page: 4, total: 7 }));
  assert.equal(context.label, 'Last viewed: page 4 / 7 — PDF 10');
});

test('resume menu keeps fallback label when resume is not available', async () => {
  const parent = makeRegularItem(20);
  const attachment = makePdfAttachment(10, 20);
  const { menuByL10nID } = setupMenu([parent], {
    20: flowData({ lastAttachmentId: '10' })
  }, [parent, attachment]);

  const context = enabledContext();
  await menuByL10nID('reading-flow-resume-reading').onShowing(new Event('showing'), context);

  assert.equal(context.enabled, true);
  assert.equal(context.l10nArgs, '{}');
  assert.equal(context.menuElem.label, 'Open PDF — PDF 10');
});

test('resume menu clears stale args when selection is not resumable', async () => {
  const parent = makeRegularItem(20);
  const attachment = makePdfAttachment(10, 20);
  const { menuByL10nID } = setupMenu([parent], {
    20: flowData({ lastAttachmentId: '10', lastPage: 4, pageCount: { '10': 7 } })
  }, [parent, attachment]);

  const context = enabledContext();
  const resumeMenu = menuByL10nID('reading-flow-resume-reading');
  await resumeMenu.onShowing(new Event('showing'), context);

  assert.equal(context.l10nArgs, JSON.stringify({ mode: 'page-total', page: 4, total: 7 }));

  const { menuByL10nID: getNoPageResumeMenu } = setupMenu([parent], {
    20: flowData({ lastAttachmentId: '10' })
  }, [parent, attachment]);
  await getNoPageResumeMenu('reading-flow-resume-reading').onShowing(new Event('showing'), context);

  assert.equal(context.l10nArgs, '{}');
  assert.equal(context.menuElem.label, 'Open PDF — PDF 10');
  assert.equal(context.enabled, true);
});

test('submenu is enabled for exactly one resumable PDF attachment', async () => {
  const parent = makeRegularItem(20);
  const attachment = makePdfAttachment(10, 20);
  const { submenu } = setupMenu([attachment], {
    20: flowData({ lastAttachmentId: '10', lastPage: 5 })
  }, [parent, attachment]);

  const context = enabledContext();
  await submenu.onShowing(new Event('showing'), context);

  assert.equal(context.enabled, true);
});

test('submenu is disabled for a single non-regular non-resumable item', async () => {
  const item = makeUnsupportedItem(99);
  const { submenu } = setupMenu([item], {});

  const context = enabledContext();
  await submenu.onShowing(new Event('showing'), context);

  assert.equal(context.enabled, false);
});

test('resume menu is registered and disabled for multi-select', async () => {
  const first = makeRegularItem(20);
  const second = makeRegularItem(21);
  const { menuByL10nID } = setupMenu([first, second], {
    20: flowData({ lastAttachmentId: '10', lastPage: 3 }),
    21: flowData({ lastAttachmentId: '11', lastPage: 4 })
  });

  const resumeMenu = menuByL10nID('reading-flow-resume-reading');
  const context = enabledContext();
  await resumeMenu.onShowing(new Event('showing'), context);

  assert.equal(resumeMenu.menuType, 'menuitem');
  assert.equal(context.enabled, false);
});

test('resume menu is disabled when the single selected item has no resumable PDF', async () => {
  const item = makeRegularItem(20);
  const { menuByL10nID } = setupMenu([item], {
    20: flowData()
  });

  const context = enabledContext();
  await menuByL10nID('reading-flow-resume-reading').onShowing(new Event('showing'), context);

  assert.equal(context.enabled, false);
});

test('resume menu command opens the selected resumable item', async () => {
  const parent = makeRegularItem(20);
  const attachment = makePdfAttachment(10, 20);
  const { menuByL10nID, openCalls } = setupMenu([parent], {
    20: flowData({ lastAttachmentId: '10', lastPage: 5 })
  }, [parent, attachment]);

  await menuByL10nID('reading-flow-resume-reading').onCommand();

  assert.deepEqual(openCalls, [[10, { pageIndex: 4 }]]);
});

test('resume menu command uses command context when current selection is unavailable', async () => {
  const parent = makeRegularItem(20);
  const attachment = makePdfAttachment(10, 20);
  const { menuByL10nID, openCalls } = setupMenu([], {
    20: flowData({ lastAttachmentId: '10', lastPage: 5 })
  }, [parent, attachment]);

  await menuByL10nID('reading-flow-resume-reading').onCommand(new Event('command'), { items: [parent] });

  assert.deepEqual(openCalls, [[10, { pageIndex: 4 }]]);
});

test('status, automatic, reset, and restart commands use command context', async () => {
  const item = makeRegularItem(20);
  const { menuByL10nID, mutationCalls } = setupMenu([], {
    20: flowData({ p: { '10': 0.5 }, s: 'read', important: true })
  }, [item]);
  const commandContext = { items: [item] };

  await menuByL10nID('reading-flow-status-reading').onCommand(new Event('command'), commandContext);
  await menuByL10nID('reading-flow-status-automatic').onCommand(new Event('command'), commandContext);
  (globalThis as any).Services = { prompt: { confirm: () => true } };
  await menuByL10nID('reading-flow-reset-progress').onCommand(new Event('command'), commandContext);


  assert.deepEqual(mutationCalls, [
    'setStatus',
    'refreshColumns',
    'notifier',
    'clearManualStatus',
    'refreshColumns',
    'notifier',
    'resetProgress',
    'refreshColumns',
    'notifier',

  ]);
});

test('status commands normalize PDF attachments to one editable parent and skip read-only parents', async () => {
  const editableParent = makeRegularItem(20);
  const readOnlyParent = makeRegularItem(21, false);
  const firstPdf = makePdfAttachment(10, 20);
  const duplicatePdf = makePdfAttachment(11, 20);
  const readOnlyPdf = makePdfAttachment(12, 21);
  const { menuByL10nID, mutationCalls } = setupMenu(
    [firstPdf, duplicatePdf, readOnlyPdf],
    { 20: flowData(), 21: flowData() },
    [editableParent, readOnlyParent, firstPdf, duplicatePdf, readOnlyPdf]
  );

  await menuByL10nID('reading-flow-status-reading').onCommand();

  assert.deepEqual(mutationCalls, ['setStatus', 'refreshColumns', 'notifier']);
});

test('a large batch requires confirmation and cancellation performs no writes', async () => {
  const items = Array.from({ length: 100 }, (_, index) => makeRegularItem(index + 100));
  const { menuByL10nID, mutationCalls } = setupMenu(items, {});
  let confirmations = 0;
  (globalThis as any).Services = {
    prompt: {
      confirm() {
        confirmations += 1;
        return false;
      }
    }
  };

  await menuByL10nID('reading-flow-status-reading').onCommand();

  assert.equal(confirmations, 1);
  assert.deepEqual(mutationCalls, []);
  delete (globalThis as any).Services;
});

test('a large batch fails closed when the confirmation service is unavailable', async () => {
  const items = Array.from({ length: 100 }, (_, index) => makeRegularItem(index + 300));
  const { menuByL10nID, mutationCalls } = setupMenu(items, {});
  delete (globalThis as any).Services;

  await menuByL10nID('reading-flow-status-reading').onCommand();

  assert.deepEqual(mutationCalls, []);
});

test('mixed bulk results disclose changed, read-only, and unsupported counts', async () => {
  const editable = makeRegularItem(200);
  const readOnly = makeRegularItem(201, false);
  const unsupported = makeUnsupportedItem(202);
  const { menuByL10nID, mutationCalls } = setupMenu([editable, readOnly, unsupported], {});
  const notifications: string[] = [];
  (globalThis as any).Zotero.ProgressWindow = class {
    changeHeadline(value: string) { notifications.push(value); }
    addDescription(value: string) { notifications.push(value); }
    show() {}
    startCloseTimer() {}
  };

  await menuByL10nID('reading-flow-status-reading').onCommand();

  assert.deepEqual(mutationCalls, ['setStatus', 'refreshColumns', 'notifier']);
  assert.deepEqual(notifications, [
    'Reading Flow update complete',
    '1 changed · 0 not changed · 2 skipped · 0 failed · Skipped items may be read-only, unsupported, incompatible, or concurrently changed.'
  ]);
});

test('resume menu command logs outer resumeSelectedItem errors without rejecting', async () => {
  const originalError = Logger.error;
  const errors: any[][] = [];
  const item = makeRegularItem(20);
  const { manager, menuByL10nID } = setupMenu([item], {});

  Logger.error = (...args: any[]) => {
    errors.push(args);
  };
  (manager as any).resumeReader.executeTarget = async () => {
    throw new Error('outer resume failed');
  };

  try {
    await assert.doesNotReject(menuByL10nID('reading-flow-resume-reading').onCommand());

    assert.equal(errors.length, 1);
    assert.equal(errors[0][0], 'resume reading failed for item 20');
    assert.match(errors[0][1].message, /outer resume failed/);
  } finally {
    Logger.error = originalError;
  }
});

test('resume menu command catches reader failures through ResumeReader warnings', async () => {
  const originalWarn = Logger.warn;
  const originalError = Logger.error;
  const warnings: string[] = [];
  const errors: string[] = [];
  const parent = makeRegularItem(20);
  const attachment = makePdfAttachment(10, 20);
  const { menuByL10nID } = setupMenu([parent], {
    20: flowData({ lastAttachmentId: '10', lastPage: 5 })
  }, [parent, attachment]);

  Logger.warn = (message: string) => {
    warnings.push(message);
  };
  Logger.error = (message: string) => {
    errors.push(message);
  };
  (globalThis as any).Zotero.Reader.open = async () => {
    throw new Error('reader failed');
  };

  try {
    await assert.doesNotReject(menuByL10nID('reading-flow-resume-reading').onCommand());

    assert.equal(errors.length, 0);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /opening 10 at saved page failed/);

  } finally {
    Logger.warn = originalWarn;
    Logger.error = originalError;
  }
});

test('PR2 displayed target cannot be replaced by a different command selection', async () => {
  const parent = makeRegularItem(20);
  const other = makeRegularItem(21);
  const attachment = makePdfAttachment(10, 20);
  const { menuByL10nID, openCalls } = setupMenu([parent], {
    20: flowData({ lastAttachmentId: '10', lastPage: 4 })
  }, [parent, other, attachment]);
  const menu = menuByL10nID('reading-flow-resume-reading');
  await menu.onShowing(new Event('showing'), enabledContext());
  await menu.onCommand(new Event('command'), { items: [other] });
  assert.deepEqual(openCalls, []);
});

test('PR2 readonly PDF remains Open while status mutations are disabled', async () => {
  const parent = makeRegularItem(20);
  (parent as any).isEditable = () => false;
  const attachment = makePdfAttachment(10, 20);
  const { menuByL10nID, mutationCalls, openCalls } = setupMenu([parent], {
    20: flowData({ lastAttachmentId: '10' })
  }, [parent, attachment]);
  const viewContext = enabledContext();
  const menu = menuByL10nID('reading-flow-resume-reading');
  await menu.onShowing(new Event('showing'), viewContext);
  assert.equal(viewContext.enabled, true);
  assert.match(viewContext.menuElem.label, /Open PDF/);
  await menu.onCommand();
  assert.deepEqual(openCalls, [[10, undefined]]);
  const mutationContext = enabledContext();
  const status = menuByL10nID('reading-flow-status-read');
  status.onShowing(new Event('showing'), mutationContext);
  assert.equal(mutationContext.enabled, false);
  await status.onCommand();
  assert.deepEqual(mutationCalls, []);
});


test('importance menu uses independent commands, no-ops, parent deduplication and readonly eligibility', async () => {
  const parent = makeRegularItem(20);
  const attachment = makePdfAttachment(21, 20);
  const readonly = makeRegularItem(22, false);
  const fixture = setupMenu([parent, attachment, readonly], { 20: flowData({ s: 'read' }) }, [parent, attachment, readonly]);
  await fixture.menuByL10nID('reading-flow-status-important').onCommand(new Event('command'), {});
  assert.equal(fixture.mutationCalls.filter(c => c === 'setImportant:true').length, 1);
  assert.equal(fixture.mutationCalls.includes('setStatus'), false);
  const flagged = setupMenu([parent], { 20: flowData({ s: 'read', important: true }) });
  await flagged.menuByL10nID('reading-flow-status-important').onCommand(new Event('command'), {});
  assert.deepEqual(flagged.mutationCalls, []);
  await flagged.menuByL10nID('reading-flow-clear-important').onCommand(new Event('command'), {});
  assert.ok(flagged.mutationCalls.includes('setImportant:false'));
});
