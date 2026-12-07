import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { ReadingFlowItemPaneManager, READING_FLOW_PANE_ID, firstRecordedPDFActivity } from '../src/itemPaneManager';
import { ColumnManager } from '../src/columnManager';
import { createDashboardBridge } from '../src/bootstrap';
import { DataStore } from '../src/dataStore';
import { ResumeReader } from '../src/resumeReader';
import { DEFAULT_FLOW_DATA, FLOW_PREFIX, getLastActivityAt, getLocalDayKey, getNormalizedDisplayProgress, resolveReadingStatus } from '../src/flowData';
import { calculateStatisticsSnapshot, selectStatisticsPapers } from '../src/statistics';
import { ReadingFlowMenuManager } from '../src/menuManager';

class Element {
  children: Element[] = []; dataset: any = {}; attributes: any = {}; listeners: any = {};
  textContent = ''; value = ''; checked = false; disabled = false; type = ''; style = { setProperty() {} };
  constructor(public tag: string) {}
  append(...elements: Element[]) { this.children.push(...elements); }
  prepend(element: Element) { this.children.unshift(element); }
  replaceChildren() { this.children = []; }
  setAttribute(key: string, value: string) { this.attributes[key] = value; }
  addEventListener(key: string, fn: any) { this.listeners[key] = fn; }
  all(): Element[] { return this.children.flatMap(child => [child, ...child.all()]); }
  querySelectorAll(selector: string) { return this.all().filter(e => selector.split(',').includes(e.tag)); }
  querySelector(selector: string) { return this.all().find(e => selector.includes('target') ? e.dataset.readingFlowTarget : e.dataset.readingFlowError); }
  text(): string { return this.textContent + this.children.map(e => e.text()).join(' '); }
}
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture(extra = '', editable = true) {
  let saves = 0, setters = 0, hooks: any, registers = 0, unregisters = 0, observed = 0, removed = 0, refreshes = 0;
  const paper: any = { id: 1, isRegularItem: () => true, isEditable: () => editable,
    getField: (field: string) => field === 'extra' ? extra : 'Book',
    setField: (_field: string, next: string) => { setters++; extra = next; }, saveTx: async () => { saves++; },
    getBestAttachment: async () => pdf };
  const pdf: any = { id: 2, parentID: 1, attachmentFilename: 'chosen.pdf', isPDFAttachment: () => true, fileExists: async () => true };
  let selection = [paper]; const opens: any[] = [], scrolls: string[] = [], menus: any[] = [];
  const pane = { collapsed: true }; const details = { render: async () => {}, scrollToPane: async (id: string) => { if (pane.collapsed) return null; scrolls.push(id); return true; } };
  const win = { ZoteroPane: { itemPane: pane, toggleItemPane: () => { pane.collapsed = !pane.collapsed; }, getSelectedItems: () => selection }, document: { querySelector: () => details } };
  const items = new Map([[1, paper], [2, pdf]]); let observer: any;
  (globalThis as any).Zotero = { Items: { get: (id: number) => items.get(id) }, getMainWindow: () => win,
    getActiveZoteroPane: () => win.ZoteroPane, Reader: { open: async (...args: any[]) => { opens.push(args); } },
    ItemPaneManager: { registerSection: (options: any) => { hooks = options; registers++; return READING_FLOW_PANE_ID; }, unregisterSection: () => { unregisters++; } },
    Notifier: { registerObserver: (o: any) => { observer = o; observed++; return observed; }, unregisterObserver: () => { removed++; } },
    MenuManager: { registerMenu: (m: any) => { menus.push(m); return m.menuID; }, unregisterMenu() {} } };
  const store = new DataStore(), reader = new ResumeReader(store), manager = new ReadingFlowItemPaneManager(store, reader);
  manager.register();
  const body = new Element('body'), doc = { createElementNS: (_ns: string, tag: string) => new Element(tag) };
  const props: any = { body, doc, item: paper, editable, setEnabled: (value: boolean) => { props.enabled = value; }, refresh: () => { refreshes++; } };
  async function view(item = paper) { props.item = item; hooks.onItemChange({ ...props }); await hooks.onRender({ ...props }); await hooks.onAsyncRender?.({ ...props }); }
  hooks.onInit(props);
  return { store, reader, manager, paper, pdf, props, body, items, view, menus, opens, scrolls,
    pane, details, hooks: () => hooks, select: (items: any[]) => { selection = items; }, notify: () => observer.notify('modify', 'item', [1]),
    counts: () => ({ saves, setters, registers, unregisters, observed, removed, refreshes }) };
}
const payload = (updates: any) => FLOW_PREFIX + JSON.stringify({ ...DEFAULT_FLOW_DATA, ...updates });

test('automatic Read is labelled separately and can be cleared without changing PDF or snapshot facts', async () => {
  const f = fixture(payload({ v: 7, important: true, snapshotOpenedAt: 100, automaticRead: { attachmentKey: 'AAAABBBB', at: 200 } }));
  await f.view();
  assert.match(f.body.querySelectorAll('select')[0].text(), /Automatic \(Read\)/);
  assert.match(f.body.text(), /Automatically marked Read/);
  const clear = f.body.querySelectorAll('button').find(b => b.textContent === 'Clear automatic Read')!;
  assert.equal(clear.disabled, false); clear.listeners.click(); await tick(); await tick();
  assert.equal(f.store.getData(f.paper).automaticRead, undefined);
  assert.equal(f.store.getData(f.paper).snapshotOpenedAt, 100);
  assert.equal(f.store.getData(f.paper).important, true);
  assert.match(f.body.querySelectorAll('select')[0].text(), /Automatic \(Reading\)/);
  f.manager.unregister();
});

test('read-only automatic completion can be inspected but not cleared', async () => {
  const f = fixture(payload({ v: 7, important: false, automaticRead: { attachmentKey: 'AAAABBBB', at: 200 } }), false);
  await f.view();
  const clear = f.body.querySelectorAll('button').find(b => b.textContent === 'Clear automatic Read')!;
  assert.equal(clear.disabled, true); assert.equal(f.counts().saves, 0); f.manager.unregister();
});

test('snapshot-only pane separates the opening timestamp from absent PDF activity and positions', async () => {
  const f = fixture(payload({ v: 6, important: false, snapshotOpenedAt: 100 }));
  f.pdf.isPDFAttachment = () => false;
  await f.view();
  assert.match(f.body.text(), /Last snapshot opened/);
  assert.match(f.body.text(), /Last PDF activity.*Not recorded/);
  assert.match(f.body.text(), /Snapshot activity can affect automatic status/);
  assert.equal(f.body.querySelectorAll('select')[0].value, '');
  assert.match(f.body.querySelectorAll('select')[0].text(), /Automatic \(Reading\)/);
  assert.equal(f.counts().saves, 0);
  f.manager.unregister();
});

test('the pane explains an existing To Read override without discarding snapshot activity', async () => {
  const f = fixture('Unrelated metadata\n' + payload({ s: 'to-read' }));
  f.pdf.isPDFAttachment = () => false;
  const openedAt = new Date(2026, 10, 20, 16, 13).getTime();

  await f.view();
  assert.doesNotMatch(f.body.text(), /Choose Automatic \(Reading\) to follow its reading activity/);
  assert.equal(await f.store.recordSnapshotOpening(f.paper, openedAt), true);
  await f.view();

  const select = f.body.querySelectorAll('select')[0];
  const visible = f.body.children.filter(e => e.tag !== 'details').map(e => e.text()).join(' ');
  assert.match(visible, /This item is set to To Read/);
  assert.match(visible, /Choose Automatic \(Reading\) to follow its reading activity/);
  assert.equal(select.value, 'to-read');
  assert.equal(f.counts().saves, 1);

  select.value = '';
  select.listeners.change();
  await tick(); await tick();

  const data = f.store.getData(f.paper);
  assert.equal(data.s, null);
  assert.equal(data.snapshotOpenedAt, openedAt);
  assert.equal(getLastActivityAt(data), null);
  assert.deepEqual(resolveReadingStatus(data), { status: 'reading', source: 'automatic' });
  assert.match(f.paper.getField('extra'), /Unrelated metadata/);
  assert.doesNotMatch(f.body.text(), /Choose Automatic \(Reading\) to follow its reading activity/);
  f.manager.unregister();
});

test('the pane lets a user pin To Read while the same status is a new-item default', async () => {
  const f = fixture();
  assert.equal(await f.store.initializeStatusIfUnowned(f.paper, 'to-read', 100), true);
  await f.view();
  const select = f.body.querySelectorAll('select')[0];
  const defaultOption = select.children.find(option => option.value === select.value)!;
  assert.equal(defaultOption.textContent, 'To Read (new-item default)');
  assert.equal(defaultOption.disabled, true);

  select.value = 'to-read';
  select.listeners.change();
  await tick(); await tick();
  assert.equal(f.store.getData(f.paper).defaultToRead, undefined);
  assert.equal(await f.store.recordSnapshotOpening(f.paper, 200), true);
  assert.deepEqual(resolveReadingStatus(f.store.getData(f.paper)), { status: 'to-read', source: 'manual' });
  f.manager.unregister();
});

test('a selected snapshot attachment shows its parent reading controls without PDF actions', async () => {
  const f = fixture(payload({ v: 6, important: false, snapshotOpenedAt: 100 }));
  f.pdf.isPDFAttachment = () => false;
  f.pdf.attachmentReaderType = 'snapshot';
  await f.view(f.pdf);
  assert.equal(f.props.enabled, true);
  assert.match(f.body.text(), /Last snapshot opened/);
  assert.match(f.body.text(), /No accessible PDF/);
  f.manager.unregister();
});

test('official section lifecycle, native menu focus, notifier refresh and reload release resources; viewing writes zero', async () => {
  const f = fixture(); f.manager.register(); await f.view(); await f.view();
  assert.equal(f.body.attributes.lang, 'en'); assert.match(f.body.text(), /Not recorded/);
  assert.equal(f.body.querySelectorAll('select').length, 1); assert.equal(f.body.querySelectorAll('input').length, 1);
  assert.equal(f.counts().saves, 0); assert.equal(f.counts().setters, 0); assert.equal(f.opens.length, 0);
  const menu = new ReadingFlowMenuManager(f.store, undefined, f.manager); menu.register();
  const entry = f.menus[0].menus[0].menus.find((e: any) => e.label === 'View Reading Flow');
  await entry.onCommand(); assert.deepEqual(f.scrolls, [READING_FLOW_PANE_ID]);
  f.select([f.paper, f.pdf]); assert.equal(await f.manager.focus(), false);
  f.notify(); assert.equal(f.counts().refreshes, 1);
  f.hooks().onDestroy(f.props); f.manager.unregister(); f.manager.unregister();
  assert.deepEqual(f.counts(), { saves: 0, setters: 0, registers: 1, unregisters: 1, observed: 1, removed: 1, refreshes: 1 });
  f.manager.register(); assert.equal(f.counts().registers, 2); f.manager.unregister();
});

test('first activity date uses retained activity days and legacy last activity, never status/reset/container timestamps', () => {
  const data: any = { ...DEFAULT_FLOW_DATA, history: { startedAt: 1, completedAt: 2, days: {
    '2026-01-01': { activity: false, reset: true, lastReadAt: 1 },
    '2026-03-05': { activity: true, lastReadAt: null }, '2026-04-01': { activity: true, lastReadAt: null }
  } } };
  assert.equal(firstRecordedPDFActivity(data), '2026-03-05');
  data.history.days = {}; assert.equal(firstRecordedPDFActivity(data), null);
  data.lastReadAt = new Date(2025, 11, 1, 12).getTime(); assert.equal(firstRecordedPDFActivity(data), '2025-12-01');
});

for (const [name, extra, reason] of [
  ['absent', '', /Not recorded/], ['corrupt', 'ReadingFlow: {bad', /damaged or invalid/],
  ['unsupported', 'ReadingFlow: {"v":99}', /unsupported version/],
  ['duplicate', payload({}) + '\n' + payload({}), /Multiple Reading Flow records/]
] as const) test(`${name} records stay unchanged during pane viewing`, async () => {
  const f = fixture(extra); await f.view(); assert.match(f.body.text(), reason);
  if (name !== 'absent') {
    assert.ok(f.body.querySelectorAll('select,input').every(e => e.disabled));
    assert.match((await f.reader.getResumeDisplayTarget(f.paper)).reason, /cannot be read/);
  }
  assert.equal(f.paper.getField('extra'), extra); assert.equal(f.counts().saves, 0); f.manager.unregister();
});

test('direct pane controls share queued stage/importance writes and preserve PDF state across all four PRs', async () => {
  const f = fixture(); await f.store.recordProgress(f.paper, { attachmentId: '2', lastPage: 100, pageCount: 100, progress: 1, at: 100 });
  await f.store.recordProgress(f.paper, { attachmentId: '2', lastPage: 1, pageCount: 100, progress: 0.01, at: 200 });
  await f.view(); assert.match(f.body.text(), /recorded PDF activity, or a loaded web snapshot opening/);
  let select = f.body.querySelectorAll('select')[0]; select.value = 'read'; select.listeners.change(); await tick();
  let check = f.body.querySelectorAll('input')[0]; check.checked = true; check.listeners.change(); await tick();
  let data = f.store.getData(f.paper); assert.equal(data.s, 'read'); assert.equal(data.important, true);
  assert.equal(data.lastPage, 1); assert.equal(getNormalizedDisplayProgress(data), 1); assert.equal(data.history?.completedAt, null);
  const papers = [{ id: 1, flowData: data }];
  assert.equal(calculateStatisticsSnapshot(papers).statusCounts.read, 1);
  assert.equal(selectStatisticsPapers(papers, { dataset: 'tracked', statusFilter: 'read', importantOnly: true }).length, 1);
  const target = await f.reader.getResumeDisplayTarget(f.paper); assert.equal(target.lastPage, 1);
  const button = f.body.querySelectorAll('button').find(b => /^(Continue from|Open PDF)/.test(b.textContent))!; await button.listeners.click(); assert.deepEqual(f.opens, [[2, { pageIndex: 0 }]]);
  await f.store.resetProgress(f.paper, 300); await f.view(); data = f.store.getData(f.paper);
  assert.equal(data.s, 'read'); assert.equal(data.important, true); assert.equal(getLastActivityAt(data), 200);
  assert.match(f.body.text(), /Open PDF/); assert.equal(firstRecordedPDFActivity(data), getLocalDayKey(200));
  select = f.body.querySelectorAll('select')[0]; select.value = ''; select.listeners.change(); await tick();
  assert.deepEqual(resolveReadingStatus(f.store.getData(f.paper)), { status: 'reading', source: 'automatic' });
  f.manager.unregister();
});

test('read-only books can open PDF; EPUB-only books keep independent manual controls without PDF tracking', async () => {
  const f = fixture(payload({ s: 'read', important: true, v: 3 }), false); await f.view();
  assert.ok(f.body.querySelectorAll('select,input').every(e => e.disabled));
  const select = f.body.querySelectorAll('select')[0]; select.value = 'skimmed'; select.listeners.change(); await tick();
  await f.body.querySelectorAll('button').find(b => /^(Continue from|Open PDF)/.test(b.textContent))!.listeners.click(); assert.equal(f.opens.length, 1); assert.equal(f.counts().saves, 0);
  f.manager.unregister();
  const book = fixture(); book.paper.getBestAttachment = async () => ({ id: 3, parentID: 1, isPDFAttachment: () => false });
  await book.view(); assert.equal(book.body.querySelectorAll('select')[0].disabled, false);
  assert.match(book.body.text(), /No accessible PDF/); assert.match(book.body.text(), /EPUB positions are not tracked/);
  assert.equal(book.body.querySelectorAll('button').length, 0); book.manager.unregister();
});

test('selection changes and destroy invalidate delayed results and detached controls', async () => {
  const f = fixture(); let resolve!: (value: any) => void;
  f.paper.getBestAttachment = () => new Promise(r => { resolve = r; });
  const pending = f.view(); const oldSelect = f.body.querySelectorAll('select')[0];
  const other = { ...f.paper, id: 5, getBestAttachment: async () => null }; await f.view(other);
  oldSelect.value = 'read'; oldSelect.listeners.change(); resolve(f.pdf); await pending; await tick();
  assert.equal(f.body.querySelectorAll('button').length, 0); assert.equal(f.counts().saves, 0);
  f.paper.getBestAttachment = () => new Promise(r => { resolve = r; }); const destroyed = f.view();
  f.manager.unregister(); resolve(f.pdf); await destroyed; assert.equal(f.body.querySelectorAll('button').length, 0);
});

test('multiple/deleted PDFs never transfer a saved page; changed targets and failed writes show plain errors', async () => {
  const f = fixture(payload({ lastAttachmentId: '2', lastPage: 37, p: { '2': 0.37 }, pageCount: { '2': 100 } }));
  await f.view(); assert.match(f.body.text(), /37 \/ 100/);
  const button = f.body.querySelectorAll('button').find(b => /^(Continue from|Open PDF)/.test(b.textContent))!; f.pdf.deleted = true;
  const replacement: any = { id: 3, parentID: 1, attachmentFilename: 'alternative.pdf', isPDFAttachment: () => true };
  f.items.set(3, replacement); f.paper.getBestAttachment = async () => replacement;
  await button.listeners.click(); assert.equal(f.opens.length, 0); assert.match(f.body.text(), /no longer available/);
  await f.view(); assert.match(f.body.text(), /alternative.pdf/); assert.match(f.body.text(), /Open PDF/); assert.doesNotMatch(f.body.text(), /Resume at Page 37/);
  f.store.setStatus = async () => { throw new Error('disk'); };
  const select = f.body.querySelectorAll('select')[0]; select.value = 'read'; select.listeners.change(); await tick();
  assert.match(f.body.text(), /could not be saved/); assert.equal(f.body.querySelectorAll('select')[0].disabled, false);
  f.manager.unregister();
});


test('menu, dashboard and pane expose the same file/page action; dashboard filters reflect direct pane edits without read writes', async () => {
  const f = fixture(payload({ lastAttachmentId: '2', lastPage: 12, pageCount: { '2': 30 }, p: { '2': 40 }, s: 'read', v: 3, important: true }));
  const registrations: any[] = [];
  (globalThis as any).Zotero.Prefs = { get: () => 'compact' };
  (globalThis as any).Zotero.ItemTreeManager = { registerColumn: (options: any) => { registrations.push(options); return options.dataKey; } };
  await new ColumnManager(f.store).register();
  assert.equal(registrations.find(c => c.label === 'Status').dataProvider(f.paper), 'read|manual|important');
  const bridge = createDashboardBridge({ scopeAdapter: { getItems: async () => [f.paper] }, dataStore: f.store, resumeReader: f.reader });
  await f.view();
  const target = await bridge.getPDFTarget!(1);
  const menu = new ReadingFlowMenuManager(f.store, undefined, f.manager); menu.register();
  const entry = f.menus[0].menus[0].menus.find((e: any) => e.l10nID === 'reading-flow-resume-reading');
  let label = ''; const context = { items: [f.paper], setEnabled() {}, menuElem: { setAttribute: (key: string, value: string) => { if (key === 'label') label = value; }, removeAttribute() {} } };
  await entry.onShowing(undefined, context);
  assert.equal(label, target.fallbackLabel); assert.equal(f.body.querySelectorAll('button').find(b => /^(Continue from|Open PDF)/.test(b.textContent))!.attributes['aria-label'], label);
  assert.equal(f.body.querySelectorAll('button').find(b => /^(Continue from|Open PDF)/.test(b.textContent))!.textContent, 'Continue from last viewed · page 12');
  const snapshot = await bridge.getSnapshot('current-view', 'all-time', 'read', 'tracked', true);
  assert.equal(snapshot.statusCounts.read, 1); assert.equal(f.counts().saves, 0); assert.equal(f.opens.length, 0);
  const check = f.body.querySelectorAll('input')[0]; check.checked = false; check.listeners.change(); await tick();
  const filtered = await bridge.getSnapshot('current-view', 'all-time', 'read', 'tracked', true);
  assert.equal(filtered.statusCounts.read, 0);
  assert.equal(registrations.find(c => c.label === 'Status').dataProvider(f.paper), 'read|manual');
  assert.equal((await bridge.getSnapshot('current-view', 'all-time', 'read', 'tracked', false)).statusCounts.read, 1);
  assert.equal((await bridge.getPDFTarget!(1)).lastPage, 12);
  f.manager.unregister(); menu.unregister();
});

test('retained history date changes only when a real write prunes evidence; viewing never backfills startedAt', async () => {
  const old = new Date(2024, 0, 1, 12).getTime(), retained = new Date(2026, 5, 3, 12).getTime();
  const day = (at: number) => ({ activity: true, lastReadAt: at, progress: { '2': 20 }, status: 'reading', reset: false, completed: false });
  const f = fixture(payload({ v: 2, history: { startedAt: old - 1000, completedAt: null, activeDaysTotal: 2,
    days: { [getLocalDayKey(old)]: day(old), [getLocalDayKey(retained)]: day(retained) } } }));
  await f.view(); assert.equal(firstRecordedPDFActivity(f.store.getData(f.paper)), getLocalDayKey(old));
  assert.match(f.body.text(), /retains at most 366 days/); assert.equal(f.counts().saves, 0);
  await f.store.recordProgress(f.paper, { attachmentId: '2', lastPage: 3, pageCount: 10, progress: 0.3, at: retained + 86400000 });
  await f.view(); assert.equal(firstRecordedPDFActivity(f.store.getData(f.paper)), getLocalDayKey(retained));
  assert.equal(f.store.getData(f.paper).history?.startedAt, old - 1000);
  assert.match(f.body.text(), /Existing records are not backfilled/); f.manager.unregister();
});


test('save-time notifier refresh does not leave controls disabled', async () => {
  const f = fixture(); await f.view();
  const save = f.paper.saveTx;
  f.paper.saveTx = async () => { f.notify(); f.hooks().onRender({ ...f.props }); await save(); };
  const select = f.body.querySelectorAll('select')[0]; select.value = 'read'; select.listeners.change(); await tick();
  assert.equal(f.body.querySelectorAll('select')[0].disabled, false);
  assert.equal(f.store.getData(f.paper).s, 'read'); assert.equal(f.counts().saves, 1);
  f.manager.unregister();
});

test('manual status changes refresh the library row after the new value is persisted', async () => {
 const f = fixture();
 let refreshValue = '', refreshedIDs: number[] = [];
 (globalThis as any).Zotero.ItemTreeManager = { refreshColumns: async () => { refreshValue = resolveReadingStatus(f.store.getData(f.paper)).status; } };
 (globalThis as any).Zotero.Notifier.trigger = async (_event: string, _type: string, ids: number[]) => { refreshedIDs = ids; };
 await f.view();
 const select = f.body.querySelectorAll('select')[0]; select.value = 'skimmed'; select.listeners.change();
 await new Promise(resolve => setTimeout(resolve, 0));
 assert.equal(refreshValue, 'skimmed');
 assert.deepEqual(refreshedIDs, [f.paper.id]);
 assert.equal(f.store.getData(f.paper).s, 'skimmed');
 f.manager.unregister();
});


test('an already-achieved native command is not reported as a failed save', async () => {
 const f=fixture(); await f.view(); const original=f.store.setStatus.bind(f.store);
 f.store.setStatus=async (item, status) => { await original(item,status); return false; };
 const select=f.body.querySelectorAll('select')[0]; select.value='read'; select.listeners.change(); await tick();
 assert.equal(f.store.getData(f.paper).s,'read'); assert.doesNotMatch(f.body.text(),/No change was saved/);
 f.manager.unregister();
});


test('native View Reading Flow command localizes its menu label attribute', () => {
 const ftl=readFileSync('addon/locale/en-US/reading-flow.ftl','utf8');
 assert.match(ftl,/reading-flow-view-pane =\n\s+\.label = View Reading Flow/);
});

 test('View Reading Flow expands a collapsed native item pane before scrolling and does not toggle an open pane closed', async () => {
  const f = fixture(); await f.view();
  assert.equal(await f.manager.focus(), true);
  assert.equal(f.pane.collapsed, false);
  assert.deepEqual(f.scrolls, [READING_FLOW_PANE_ID]);
  assert.equal(await f.manager.focus(), true);
  assert.equal(f.pane.collapsed, false);
  assert.equal(f.counts().saves, 0);
  f.manager.unregister();
});

test('View Reading Flow scrolls the active Zotero 11 library view', async () => {
  const f = fixture();
  await f.view();
  let scrolled = '';
  const libraryView = {
    itemsView: { getSelectedItems: () => [f.paper] },
    itemPane: { querySelector: () => ({
      async scrollToPane(id: string) { scrolled = id; return true; }
    }) }
  };
  const win = {
    ZoteroPane: { libraryView, getSelectedItems: () => [] },
    document: { querySelector: () => { throw new Error('Wrong library view'); } }
  };
  assert.equal(await f.manager.focus(win), true);
  assert.equal(scrolled, READING_FLOW_PANE_ID);
  f.manager.unregister();
});

test('compact pane shows the explicit start date separately from PDF activity and saved location, without writes', async () => {
  const at = new Date(2026, 9, 24, 14, 11).getTime();
  const f = fixture(payload({ v: 5, important: true, s: null, readingStartedAt: at - 86400000, lastAttachmentId: '2', lastPage: 3,
    pageCount: { '2': 10 }, p: { '2': 0.9 }, lastReadAt: at }));
  await f.view();
  const select = f.body.querySelectorAll('select')[0];
  assert.equal(select.children.find(e => e.value === '')!.textContent, 'Automatic (Reading)');
  assert.equal(select.children.find(e => e.value === 'read')!.textContent, 'Read (manual)');
  const visible = f.body.children.filter(e => e.tag !== 'details').map(e => e.text()).join(' ');
  assert.match(visible, /Reading started.*2026-10-23 14:11/);
  assert.match(visible, /Last PDF activity.*2026-10-24 14:11/);
  assert.match(visible, /Last viewed \(automatic\).*page 3 \/ 10/);
  assert.match(visible, /Reading bookmark.*No reading bookmark/);
  assert.doesNotMatch(visible, /Legacy Important|retains at most|clear manual status|Maximum recorded location/);
  assert.doesNotMatch(f.body.children.find(e => e.tag === 'details')!.text(), /Legacy Important/);
  assert.equal(f.counts().saves, 0); assert.equal(f.counts().setters, 0);
  f.manager.unregister();
});

test('legacy pane shows no inferred reading start and viewing leaves the record untouched', async () => {
  const f = fixture(payload({ v: 4, important: false, s: 'reading', lastReadAt: Date.parse('2026-10-24T14:11:00') }));
  await f.view();
  const visible = f.body.children.filter(e => e.tag !== 'details').map(e => e.text()).join(' ');
  assert.match(visible, /Reading started.*Not recorded/);
  assert.match(visible, /Last PDF activity.*2026-10-24 14:11/);
  assert.equal(f.counts().saves, 0);
  f.manager.unregister();
});

test('compact location facts keep ambiguous legacy maxima unknown instead of inventing a percentage', async () => {
  const f = fixture(payload({ p: { '2': 1 }, lastAttachmentId: '2', lastPage: 1, pageCount: { '2': 10 } }));
  await f.view();
  const visible = f.body.children.filter(e => e.tag !== 'details').map(e => e.text()).join(' ');
  assert.match(visible, /Last viewed \(automatic\).*page 1 \/ 10/);
  assert.match(visible, /Reading bookmark.*No reading bookmark/);
  assert.equal(f.counts().saves, 0);
  f.manager.unregister();
});


test('inaccessible PDF is unavailable, not an assertion that no PDF is attached', async () => {
  const f = fixture(); f.pdf.fileExists = async () => false;
  await f.view();
  assert.match(f.body.text(), /Last viewed \(automatic\).*No last viewed position/);
  assert.doesNotMatch(f.body.text(), /No PDF/);
  assert.equal(f.counts().saves, 0); f.manager.unregister();
});

test('alternative PDF never inherits the original maximum in summary or disclosure', async () => {
  const f = fixture(payload({ lastAttachmentId: '2', lastPage: 37, p: { '2': 0.37 }, pageCount: { '2': 100 } }));
  f.pdf.deleted = true;
  const alternative: any = { id: 3, parentID: 1, attachmentFilename: 'alternative.pdf', isPDFAttachment: () => true };
  f.items.set(3, alternative); f.paper.getBestAttachment = async () => alternative;
  await f.view();
  assert.match(f.body.text(), /Reading bookmark.*No reading bookmark.*Available PDF.*alternative.pdf/);
  assert.match(f.body.text(), /page 37.*recorded PDF unavailable/);
  assert.match(f.body.text(), /Available PDF.*alternative.pdf/);
  assert.doesNotMatch(f.body.text(), /37%|Recorded maximum/);
  assert.equal(f.counts().saves, 0); f.manager.unregister();
});

for (const [count, expected] of [[10, /Last viewed \(automatic\).*page 10 \/ 10/], [null, /Reading bookmark.*No reading bookmark/]] as const) {
  test(`end position with page count ${count} never looks like completion percentage`, async () => {
    const f = fixture(payload({ v: 3, important: false, lastAttachmentId: '2', lastPage: 10, p: { '2': 1 }, pageCount: count ? { '2': count } : {} }));
    await f.view();
    assert.match(f.body.text(), expected); assert.doesNotMatch(f.body.text(), /100%/);
    assert.equal(f.body.querySelectorAll('select')[0].value, '');
    assert.match(f.body.text(), /neither measures pages read/);
    assert.equal(f.counts().saves, 0); f.manager.unregister();
  });
}


test('unknown page count does not round a fractional PDF location up to 100 percent', async () => {
  const f = fixture(payload({ lastAttachmentId: '2', lastPage: 99, p: { '2': 0.999 } }));
  await f.view(); assert.match(f.body.text(), /Reading bookmark.*No reading bookmark/);
  assert.doesNotMatch(f.body.text(), /100%|End of PDF/);
  assert.equal(f.counts().saves, 0); f.manager.unregister();
});


test('a sync pane rerender resolves PDF details without another async hook or scroll and writes nothing', async () => {
  const original = payload({ lastAttachmentId: '2', lastPage: 3, p: { '2': 0.9 }, pageCount: { '2': 10 } });
  const f = fixture(original); await f.view();
  assert.match(f.body.text(), /page 3 \/ 10/);
  await f.hooks().onRender({ ...f.props }); await tick();
  assert.doesNotMatch(f.body.text(), /Checking PDF availability/);
  assert.match(f.body.text(), /page 3 \/ 10/);
  assert.match(f.body.text(), /Reading bookmark.*No reading bookmark/);
  assert.match(f.body.text(), /Continue from last viewed · page 3/);
  assert.equal(f.paper.getField('extra'), original);
  assert.equal(f.counts().saves, 0); assert.equal(f.counts().setters, 0); assert.equal(f.opens.length, 0);
  f.manager.unregister();
});

test('bookmark and automatic position in different PDFs show independent filenames', async () => {
  const f = fixture(); f.paper.libraryID = 1; f.pdf.key = 'ABCD2345';
  const other: any = {...f.pdf, id:3, key:'OTHER234', attachmentFilename:'supplement.pdf'}; f.items.set(3,other);
  (globalThis as any).Zotero.Items.getByLibraryAndKey = (_library: number, key: string) => [...f.items.values()].find(i => i.key === key);
  await f.store.recordProgress(f.paper, {attachmentId:'3',progress:.8,pageCount:10,lastPage:8,at:100});
  await f.store.setReadingBookmark(f.paper, {attachmentKey:'ABCD2345',page:4,pageCount:30,at:200});
  await f.view(other);
  assert.match(f.body.text(), /Reading bookmark.*page 4 \/ 30/);
  assert.match(f.body.text(), /Last viewed \(automatic\).*page 8 \/ 10/);
  assert.match(f.body.text(), /Bookmark PDF.*chosen.pdf.*Last viewed PDF.*supplement.pdf/);
  const main = f.body.querySelectorAll('button').find(b => /^Continue from bookmark/.test(b.textContent))!;
  await main.listeners.click(); assert.deepEqual(f.opens, [[2,{pageIndex:3}]]);
  other.deleted = true;
  const alternative = {...f.pdf, id:4, key:'THIRD234', attachmentFilename:'replacement.pdf'};
  f.items.set(4,alternative); f.paper.getBestAttachment = async () => alternative;
  await f.view();
  assert.match(f.body.text(), /page 8 \/ 10.*recorded PDF unavailable/);
  assert.match(f.body.text(), /Bookmark PDF.*chosen.pdf.*Available PDF.*replacement.pdf/);
  assert.doesNotMatch(f.body.text(), /Last viewed PDF.*replacement.pdf/);
  f.manager.unregister();
});

for (const outcome of ['changed-selection', 'failed-open'] as const) {
  test(`last-viewed action does not display ${outcome} errors on a newly selected paper`, async () => {
    const f = fixture(payload({ v: 5, important: false, bookmark: { attachmentKey: 'ABCD2345', page: 4, pageCount: 10, at: 100 } }));
    f.reader.getResumeDisplayTarget = async (paper, kind) => ({
      action: 'resume', sourceId: paper.id, attachmentId: 2,
      lastPage: kind === 'last-viewed' ? 3 : 4, positionKind: kind,
      canResume: true, filename: 'chosen.pdf', fallbackLabel: 'Resume', reason: ''
    });
    let finish!: (opened: boolean) => void, fail!: (error: Error) => void;
    f.reader.executeTarget = () => new Promise<boolean>((resolve, reject) => { finish = resolve; fail = reject; });
    await f.view();
    const button = f.body.querySelectorAll('button').find(b => b.textContent === 'Open last viewed · page 3')!;
    const opening = button.listeners.click();
    const other = { ...f.paper, id: 5 }; f.items.set(5, other);
    await f.view(other);
    if (outcome === 'changed-selection') finish(false); else fail(new Error('reader closed'));
    await opening;
    assert.equal(f.body.querySelector('[data-reading-flow-error]')!.textContent, '');
    f.manager.unregister();
  });
}

for (const outcome of ['changed-position', 'failed-open'] as const) {
  test(`last-viewed action still reports ${outcome} for the current paper`, async () => {
    const f = fixture(payload({ v: 5, important: false, bookmark: { attachmentKey: 'ABCD2345', page: 4, pageCount: 10, at: 100 } }));
    f.reader.getResumeDisplayTarget = async (paper, kind) => ({
      action: 'resume', sourceId: paper.id, attachmentId: 2,
      lastPage: kind === 'last-viewed' ? 3 : 4, positionKind: kind,
      canResume: true, filename: 'chosen.pdf', fallbackLabel: 'Resume', reason: ''
    });
    f.reader.executeTarget = async () => {
      if (outcome === 'failed-open') throw new Error('reader closed');
      return false;
    };
    await f.view();
    const button = f.body.querySelectorAll('button').find(b => b.textContent === 'Open last viewed · page 3')!;
    await button.listeners.click();
    assert.equal(f.body.querySelector('[data-reading-flow-error]')!.textContent,
      outcome === 'failed-open' ? 'The PDF could not be opened.' : 'The last viewed position changed. Refresh to try again.');
    assert.equal(button.disabled, false);
    f.manager.unregister();
  });
}

test('same-item native callbacks keep a pending PDF lookup alive without another render callback', async () => {
  const f = fixture(); let finish!: (pdf: any) => void;
  f.paper.getBestAttachment = () => new Promise(resolve => { finish = resolve; });
  const rendering = f.view(); await tick();
  f.hooks().onItemChange({ ...f.props });
  finish(f.pdf); await rendering;
  assert.doesNotMatch(f.body.text(), /Checking PDF availability/);
  assert.ok(f.body.querySelectorAll('button').find(button => button.textContent === 'Open PDF'));
  f.manager.unregister();
});

test('same-item native callbacks leave an already rendered PDF action usable', async () => {
  const f = fixture(); await f.view();
  const button = f.body.querySelectorAll('button').find(button => button.textContent === 'Open PDF')!;
  f.hooks().onItemChange({ ...f.props });
  await button.listeners.click();
  assert.equal(f.opens.length, 1);
  f.manager.unregister();
});

for (const reuseProps of [false, true]) {
  test(`a real selection change clears the previous mutation lock with ${reuseProps ? 'reused' : 'fresh'} native props`, async () => {
    const f = fixture(); const props = { ...f.props };
    await f.hooks().onRender(props);
    let finish!: (saved: boolean) => void;
    f.store.setStatus = () => new Promise<boolean>(resolve => { finish = resolve; });
    const select = f.body.querySelectorAll('select')[0]; select.value = 'reading'; select.listeners.change();
    assert.equal(select.disabled, true);
    const other = { ...f.paper, id: 5, getBestAttachment: async () => null }; f.items.set(5, other);
    const nextProps = reuseProps ? props : { ...props };
    nextProps.item = other;
    f.hooks().onItemChange(nextProps); await f.hooks().onRender(nextProps);
    assert.equal(f.body.querySelectorAll('select')[0].disabled, false);
    finish(false); await tick();
    assert.equal(f.body.querySelector('[data-reading-flow-error]')!.textContent, '');
    assert.equal(f.counts().saves, 0);
    f.manager.unregister();
  });
}

test('read-only group pane edits a private record, discloses its scope and never saves the shared item', async () => {
  const f = fixture(payload({ s: 'read' }), false);
  f.paper.libraryID = 2; f.paper.key = 'AAAABBBB';
  (globalThis as any).Zotero.Libraries = { get: () => ({ libraryType: 'group', groupID: 99 }) };
  (globalThis as any).PathUtils = { profileDir: '/profile', join: (...p: string[]) => p.join('/') };
  (globalThis as any).IOUtils = { exists: async () => false, writeUTF8: async () => {} };
  await f.store.initialize(); await f.view();
  assert.match(f.body.text(), /Your private group record/); assert.match(f.body.text(), /not shared with members or synced/);
  const select = f.body.querySelectorAll('select')[0]; assert.equal(select.value, ''); assert.equal(select.disabled, false);
  select.value = 'reading'; select.listeners.change(); await tick(); await tick();
  assert.equal(f.store.getData(f.paper).s, 'reading'); assert.equal(f.counts().saves, 0); assert.equal(f.counts().setters, 0);
  f.manager.unregister();
});
