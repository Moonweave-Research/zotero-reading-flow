import test from 'node:test';
import assert from 'node:assert/strict';
import { ColumnManager, READING_FLOW_DISPLAY_PREF, sortReadingFlowValues } from '../src/columnManager';

function fakeDocument() {
  return {
    createElement(tag: string) {
      return {
        tagName: tag.toUpperCase(),
        children: [] as any[],
        style: { cssText: '' } as any,
        className: '',
        textContent: '',
        title: '',
        setAttribute(name: string, value: string) { (this as any)[name] = value; },
        appendChild(child: any) { this.children.push(child); return child; }
      } as any;
    }
  } as any as Document;
}

function setupZotero(pref?: string) {
  const configuredPref = arguments.length === 0 ? 'compact' : pref;
  const registrations: any[] = [];
  const prefWrites: any[] = [];
  const forbiddenCalls: string[] = [];
  let refreshes = 0;
  let refreshThis: unknown;
  let refreshFailure: Error | undefined;
  (globalThis as any).Zotero = {
    Prefs: {
      get(name: string) { return name === READING_FLOW_DISPLAY_PREF ? configuredPref : undefined; },
      set(name: string, value: unknown) { prefWrites.push([name, value]); }
    },
    ItemTreeManager: {
      registerColumn(options: any) { registrations.push(options); return `registered-${registrations.length}`; },
      refreshColumns() { refreshThis = this; refreshes++; if (refreshFailure) throw refreshFailure; },
      unregisterColumn() { forbiddenCalls.push('unregisterColumn'); },
      resetColumns() { forbiddenCalls.push('resetColumns'); }
    },
    debug() {}, logError() {}
  };
  return { registrations, prefWrites, forbiddenCalls, get refreshes() { return refreshes; }, get refreshThis() { return refreshThis; }, failRefresh(error: Error) { refreshFailure = error; } };
}

function dataStoreFor(data: any) { return { getData() { return data; } } as any; }

const flow = { s: 'reading', p: { a: 0.42 }, lastReadAt: 1700000000000, lastAttachmentId: 'a', lastPage: 42, pageCount: { a: 100 } };

test('registers one composite public column idempotently without touching layout APIs', async () => {
  const zotero = setupZotero();
  const manager = new ColumnManager(dataStoreFor(flow));
  await manager.register();
  await manager.register();
  const composite = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');
  assert.ok(composite);
  assert.equal(zotero.registrations.filter((entry) => entry.dataKey === 'readingFlowDisplay').length, 1);
  assert.equal(composite.pluginID, 'readingflow@moon.com');
  assert.equal(typeof composite.dataProvider, 'function');
  assert.equal(typeof composite.renderCell, 'function');
  assert.equal(composite.sortReverse, true);
  for (const dataKey of ['readingFlowProgress', 'readingFlowStatus', 'readingFlowLastRead']) {
    assert.deepEqual(zotero.registrations.find((entry) => entry.dataKey === dataKey)?.defaultIn, ['default']);
  }
  assert.equal(composite.defaultIn, undefined);
  assert.equal(zotero.registrations.length, 4);
  await manager.ensureColumnsVisibleOnFirstRun();
  manager.unregister();
  assert.deepEqual(zotero.forbiddenCalls, []);
});

test('clean default visibility keeps Detailed columns visible and composite hidden without layout writes', async () => {
  const zotero = setupZotero(undefined);
  const manager = new ColumnManager(dataStoreFor(flow));
  await manager.register();
  const visibilityGroup = 'default';
  const initialHidden = (entry: any) => !(entry.defaultIn && entry.defaultIn.includes(visibilityGroup));
  for (const dataKey of ['readingFlowProgress', 'readingFlowStatus', 'readingFlowLastRead']) {
    const entry = zotero.registrations.find((candidate) => candidate.dataKey === dataKey);
    assert.equal(initialHidden(entry), false);
    assert.deepEqual(entry.enabledTreeIDs, ['main']);
  }
  const composite = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');
  assert.equal(initialHidden(composite), true);
  assert.deepEqual(zotero.prefWrites, [[READING_FLOW_DISPLAY_PREF, 'compact']]);
  assert.deepEqual(zotero.forbiddenCalls, []);
});

test('compact and icons render full accessible text while changing only composite DOM', async () => {
  const zotero = setupZotero('compact');
  const manager = new ColumnManager(dataStoreFor(flow));
  await manager.register();
  const column = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');
  const item = { id: 7, isRegularItem: () => true };
  const compact = column.renderCell(0, column.dataProvider(item), {}, false, fakeDocument());
  assert.match(compact.getAttribute?.('aria-label') ?? compact['aria-label'], /Reading, manual status, Last viewed: page 42 \/ 100, No reading bookmark, last PDF activity/);
  assert.doesNotMatch(JSON.stringify(compact), /42%/);
  assert.equal(compact.children.length, 2);
  assert.equal(compact.children[1]['data-progress'], undefined);
  (globalThis as any).Zotero.Prefs.get = () => 'icons';
  const icons = column.renderCell(0, column.dataProvider(item), {}, false, fakeDocument());
  assert.match(icons['aria-label'], /Reading, manual status, Last viewed: page 42 \/ 100, No reading bookmark, last PDF activity/);
  assert.equal(icons.children.length, 1);
});

test('Zotero 11 can render a row before column values are available', async () => {
  const zotero = setupZotero();
  await new ColumnManager(dataStoreFor({ p: {}, c: null })).register();
  assert.equal(zotero.registrations.length, 4);
  for (const column of zotero.registrations) {
    for (const absent of [undefined, null]) {
      const cell = column.renderCell(0, absent, {}, false, fakeDocument());
      assert.equal(cell.tagName, 'SPAN');
      assert.equal(cell.textContent, '');
      assert.equal(cell.children.length, 0);
    }
  }
});

test('narrow status cells leave room for the label and clip only at the end', async () => {
  const zotero = setupZotero();
  await new ColumnManager(dataStoreFor(flow)).register();
  const status = zotero.registrations.find(entry => entry.dataKey === 'readingFlowStatus');
  assert.equal(status.flex, 2);
  const cell = status.renderCell(0, 'to-read|manual', {}, false, fakeDocument());
  assert.match(cell.style.cssText, /padding:0;/);
  assert.equal(cell.children[0].textContent, 'To Read');
  assert.match(cell.children[0].style.cssText, /display:block/);
  assert.match(cell.children[0].style.cssText, /text-overflow:ellipsis/);
  assert.equal(cell['aria-label'], 'To Read — manual status');
});

test('empty PDF cells stay quiet and narrow cells retain accessible positions', async () => {
  const zotero = setupZotero();
  await new ColumnManager(dataStoreFor({ p: {}, c: null })).register();
  const progress = zotero.registrations.find(entry => entry.dataKey === 'readingFlowProgress');
  const render = (data: string) => progress.renderCell(0, data, {}, false, fakeDocument());
  const empty = render(progress.dataProvider({ id: 8, isRegularItem: () => true }));
  assert.equal(empty.textContent, '');
  assert.equal(empty['aria-label'], 'No last viewed position');
  const saved = render('0|No last viewed position|Reading bookmark: page 9 / 12');
  assert.equal(saved.textContent, 'Bookmark 9/12');
  assert.match(saved.title, /Reading bookmark: page 9 .*No last viewed position/);
  assert.match(saved.style.cssText, /text-overflow:ellipsis/);
  assert.equal(render('0|Reading Flow record unavailable|').textContent, 'Reading Flow record unavailable');
  assert.equal(render('0|Last viewed position unknown|').textContent, 'Last position unknown');
});

test('bookmark and last viewed locations use a short list label while retaining full accessible detail', async () => {
  const zotero = setupZotero('compact');
  const data = { ...flow, bookmark: { attachmentKey: 'a', page: 12, pageCount: 30 } };
  const manager = new ColumnManager(dataStoreFor(data));
  await manager.register();
  const item = { id: 7, isRegularItem: () => true };
  const progress = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowProgress');
  const progressCell = progress.renderCell(0, progress.dataProvider(item), {}, false, fakeDocument());
  assert.equal(progressCell.textContent, 'Bookmark 12/30 · Last 42/100');
  assert.equal(progressCell.title, 'Reading bookmark: page 12 / 30 · Last viewed: page 42 / 100');
  const composite = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');
  const compositeCell = composite.renderCell(0, composite.dataProvider(item), {}, false, fakeDocument());
  assert.match(compositeCell.children[1].textContent, /^Bookmark 12\/30 · Last 42\/100 · /);
  assert.match(compositeCell.title, /Reading bookmark: page 12 \/ 30/);
  assert.match(compositeCell.title, /Last viewed: page 42 \/ 100/);
});

test('composite status icons use the approved eye-free mapping in both densities', async () => {
  const expected = {
    'to-read': '📙', reading: '📖', skimmed: '📘', read: '📗'
  } as const;
  for (const [status, icon] of Object.entries(expected)) {
    const zotero = setupZotero('compact');
    const manager = new ColumnManager(dataStoreFor({ s: status, p: { a: 0.42 }, lastReadAt: 1700000000000, lastAttachmentId: 'a' }));
    await manager.register();
    const column = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');
    const compact = column.renderCell(0, column.dataProvider({ id: 8, isRegularItem: () => true }), {}, false, fakeDocument());
    assert.equal(compact.children[0].textContent, icon);
    assert.doesNotMatch(compact.children[0].textContent, /👁|👀/u);
    (globalThis as any).Zotero.Prefs.get = () => 'icons';
    const icons = column.renderCell(0, column.dataProvider({ id: 8, isRegularItem: () => true }), {}, false, fakeDocument());
    assert.equal(icons.children[0].textContent, icon);
    assert.equal(icons.children.length, 1);
    assert.equal(icons.title, icons['aria-label']);
  }
});

test('compact never-read To Read state renders one Not started phrase without unknown text', async () => {
  const zotero = setupZotero('compact');
  const manager = new ColumnManager(dataStoreFor({ s: 'to-read', p: {}, lastReadAt: null }));
  await manager.register();
  const column = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');
  const cell = column.renderCell(0, column.dataProvider({ id: 8, isRegularItem: () => true }), {}, false, fakeDocument());
  assert.equal(cell.children.length, 2);
  assert.equal(cell.children.filter((child: any) => child.textContent === 'No PDF activity recorded').length, 1);
  assert.equal(cell['aria-label'], 'To Read, manual status, No last viewed position, no PDF activity recorded');
  assert.equal(cell.title, 'To Read, manual status, No last viewed position, no PDF activity recorded');
  assert.doesNotMatch(JSON.stringify(cell), /never read|% read/i);
});

test('untouched papers render an empty status surface with an accessible unassigned meaning', async () => {
  const zotero = setupZotero('compact');
  const manager = new ColumnManager(dataStoreFor({ s: null, p: {}, lastReadAt: null }));
  await manager.register();
  const item = { id: 18, isRegularItem: () => true };
  const status = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowStatus');
  const composite = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');

  assert.equal(status.dataProvider(item), 'unassigned');
  assert.equal(status.renderCell(0, status.dataProvider(item), {}, false, fakeDocument()).children.length, 0);
  const cell = composite.renderCell(0, composite.dataProvider(item), {}, false, fakeDocument());
  assert.equal(cell.children.length, 0);
  assert.equal(cell['aria-label'], 'Unassigned, no status assigned, No last viewed position, No reading bookmark, no PDF activity recorded');
  assert.equal(cell.title, 'Unassigned, no status assigned, No last viewed position, No reading bookmark, no PDF activity recorded');
});

test('non-regular rows use a deterministic unassigned composite without reading item metadata', async () => {
  const zotero = setupZotero('compact');
  let dataReads = 0;
  const manager = new ColumnManager({ getData() { dataReads++; throw new Error('must not read'); } } as any);
  await manager.register();
  const composite = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');

  const encoded = composite.dataProvider({ id: 23, isRegularItem: () => false });
  const value = JSON.parse(encoded.slice(encoded.indexOf('|') + 1));

  assert.equal(dataReads, 0);
  assert.deepEqual(value, {
    status: 'unassigned',
    source: 'unassigned',
    progress: null,
    lastReadAt: null,
    itemID: 23
  });
});

test('register initializes missing density to compact without layout writes', async () => {
  const zotero = setupZotero(undefined);
  const manager = new ColumnManager(dataStoreFor(flow));
  await manager.register();
  assert.deepEqual(zotero.prefWrites, [[READING_FLOW_DISPLAY_PREF, 'compact']]);
  assert.deepEqual(zotero.forbiddenCalls, []);
});

test('preserves Detailed renderer presentation independently of composite density', async () => {
  const zotero = setupZotero('icons');
  const originalGet = (globalThis as any).Zotero.Prefs.get;
  (globalThis as any).Zotero.Prefs.get = (name: string) => {
    if (name === 'extensions.readingflow.color-completed') return '#123456';
    if (name === 'extensions.readingflow.color-reading') return '#654321';
    return originalGet(name);
  };
  const manager = new ColumnManager(dataStoreFor(flow));
  await manager.register();
  const status = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowStatus');
  const progress = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowProgress');
  const lastRead = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowLastRead');
  const statusCell = status.renderCell(0, 'reading', {}, false, fakeDocument());
  const progressCell = progress.renderCell(0, '0.42|42 / 100 PDF pages|Farthest PDF position: Page 42 / 100', {}, false, fakeDocument());
  const completedProgressCell = progress.renderCell(0, '0.95|95 / 100 PDF pages|Maximum PDF position 95%', {}, false, fakeDocument());
  const lastReadCell = lastRead.renderCell(0, '1700000000000', {}, false, fakeDocument());
  assert.match(statusCell.children[0].style.cssText, /#2563eb/);
  assert.equal(progressCell.textContent, '42 / 100 PDF pages');
  assert.equal(completedProgressCell.textContent, '95 / 100 PDF pages');
  assert.doesNotMatch(JSON.stringify(completedProgressCell), /% read|#123456/);
  assert.ok(lastReadCell.title);
  assert.ok(lastReadCell.textContent);
});

test('Status column exposes whether a status is manual or automatic', async () => {
  const item = { id: 7, isRegularItem: () => true };
  const manualRuntime = setupZotero('compact');
  const manualManager = new ColumnManager(dataStoreFor({ s: 'reading', p: { a: 0.4 } }));
  await manualManager.register();
  const manualColumn = manualRuntime.registrations.find((entry) => entry.dataKey === 'readingFlowStatus');
  const manualData = manualColumn.dataProvider(item);
  const manualCell = manualColumn.renderCell(0, manualData, {}, false, fakeDocument());
  assert.equal(manualData, 'reading|manual');
  assert.match(manualCell['aria-label'], /manual status/);

  const automaticRuntime = setupZotero('compact');
  const automaticManager = new ColumnManager(dataStoreFor({ s: null, p: { a: 0.4 } }));
  await automaticManager.register();
  const automaticColumn = automaticRuntime.registrations.find((entry) => entry.dataKey === 'readingFlowStatus');
  const automaticData = automaticColumn.dataProvider(item);
  const automaticCell = automaticColumn.renderCell(0, automaticData, {}, false, fakeDocument());
  assert.equal(automaticData, 'reading|automatic');
  assert.match(automaticCell['aria-label'], /automatic reading status/);
});

test('other absent-progress states use plain non-technical wording without duplicate text', async () => {
  const zotero = setupZotero('compact');
  const manager = new ColumnManager(dataStoreFor({ s: 'reading', p: {}, lastReadAt: 1700000000000 }));
  await manager.register();
  const column = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');
  const cell = column.renderCell(0, column.dataProvider({ id: 9, isRegularItem: () => true }), {}, false, fakeDocument());
  assert.match(cell['aria-label'], /^Reading, manual status, No last viewed position, No reading bookmark, last PDF activity /);
  assert.equal(cell.children.filter((child: any) => /No last viewed position/.test(child.textContent)).length, 1);
  assert.doesNotMatch(JSON.stringify(cell), /never read|% read/i);
});

test('data-provider failures use the same never-read-last native sort class', async () => {
  const zotero = setupZotero('compact');
  const manager = new ColumnManager({ getData() { throw new Error('unavailable'); } } as any);
  await manager.register();
  const column = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');
  const failure = column.dataProvider({ id: 9, isRegularItem: () => true });
  const recent = '1700000000000:9999999990|{}';
  const firstClickDirection = column.sortReverse ? -1 : 1;
  assert.match(failure, /^0000000000000:/);
  assert.deepEqual([failure, recent].sort((left, right) => firstClickDirection * left.localeCompare(right)), [recent, failure]);
});

test('preference changes save valid density, refresh publicly, and report unavailable refresh honestly', () => {
  const zotero = setupZotero();
  const manager = new ColumnManager(dataStoreFor(flow));
  assert.equal(manager.getDisplayDensity(), 'compact');
  manager.setDisplayDensity('icons');
  assert.deepEqual(zotero.prefWrites, [[READING_FLOW_DISPLAY_PREF, 'icons']]);
  assert.equal(zotero.refreshes, 1);
  delete (globalThis as any).Zotero.ItemTreeManager.refreshColumns;
  assert.match(manager.setDisplayDensity('compact'), /restart or refresh/i);
  assert.equal(manager.setDisplayDensity('invalid' as any), undefined);
});

test('preference refresh preserves the public manager receiver and reports thrown refresh failures', () => {
  const zotero = setupZotero();
  const manager = new ColumnManager(dataStoreFor(flow));
  manager.setDisplayDensity('icons');
  assert.equal(zotero.refreshThis, (globalThis as any).Zotero.ItemTreeManager);
  let guidance = '';
  zotero.failRefresh(new Error('refresh unavailable'));
  manager.setDisplayDensity('compact', text => { guidance = text; });
  assert.match(guidance, /restart or refresh/i);
});

test('composite sorting is recent-first, never-read-last, and deterministic', () => {
  assert.ok(sortReadingFlowValues({ lastReadAt: 20, itemID: 2 }, { lastReadAt: 10, itemID: 1 }) < 0);
  assert.ok(sortReadingFlowValues({ lastReadAt: null, itemID: 1 }, { lastReadAt: 10, itemID: 2 }) > 0);
  assert.ok(sortReadingFlowValues({ lastReadAt: null, itemID: 1 }, { lastReadAt: null, itemID: 2 }) < 0);
});

test('composite registration uses native descending keys for recent-first deterministic sorting', async () => {
  const zotero = setupZotero('compact');
  const manager = new ColumnManager({ getData(item: any) {
    if (item.id === 3) return { ...flow, s: 'to-read', p: {}, lastReadAt: null };
    if (item.id === 4) return { ...flow, lastReadAt: 1600000000000 };
    return flow;
  } } as any);
  await manager.register();
  const column = zotero.registrations.find((entry) => entry.dataKey === 'readingFlowDisplay');
  const recent = column.dataProvider({ id: 2, isRegularItem: () => true });
  const old = column.dataProvider({ id: 4, isRegularItem: () => true });
  const never = column.dataProvider({ id: 3, isRegularItem: () => true });
  const tieLowID = column.dataProvider({ id: 1, isRegularItem: () => true });
  const tieHighID = column.dataProvider({ id: 2, isRegularItem: () => true });
  assert.equal(column.sortComparator, undefined);
  assert.equal(column.sortReverse, true);
  // Zotero's first-click ItemTree path uses -1 for a public sortReverse:true column.
  const firstClickDirection = column.sortReverse ? -1 : 1;
  const nativeOrder = [recent, old, never].sort((left, right) => firstClickDirection * left.localeCompare(right));
  assert.deepEqual(nativeOrder, [recent, old, never]);
  assert.ok(tieLowID > tieHighID);
  assert.match(recent, /\|\{/);
});

test('unavailable records stay unavailable in detailed and composite ARIA surfaces', async () => {
  const zotero = setupZotero('compact');
  const manager = new ColumnManager(dataStoreFor({ s: null, p: {}, availability: 'unavailable' }));
  await manager.register();
  for (const key of ['readingFlowProgress', 'readingFlowStatus', 'readingFlowLastRead', 'readingFlowDisplay']) {
    const column = zotero.registrations.find(entry => entry.dataKey === key);
    const cell = column.renderCell(0, column.dataProvider({ id: 1, isRegularItem: () => true }), {}, false, fakeDocument());
    assert.match(cell['aria-label'], /record unavailable/i);
    assert.doesNotMatch(cell['aria-label'], /Unassigned|never read|no PDF activity recorded/);
  }
});

test('page one without a total has no percentage bar or completion implication', async () => {
  const zotero = setupZotero('compact');
  const manager = new ColumnManager(dataStoreFor({ s: null, p: { a: 1 }, lastAttachmentId: 'a', lastPage: 1 }));
  await manager.register();
  const column = zotero.registrations.find(entry => entry.dataKey === 'readingFlowDisplay');
  const cell = column.renderCell(0, column.dataProvider({ id: 1, isRegularItem: () => true }), {}, false, fakeDocument());
  assert.equal(cell.children[1]['data-progress'], undefined);
  assert.match(cell['aria-label'], /Last viewed: page 1 \(page count unknown\)/);
  assert.doesNotMatch(cell['aria-label'], /100%|% read|Read,/);
});

test('manual To Read does not hide an unknown legacy position or invent an activity date', async () => {
  const zotero = setupZotero('compact');
  const manager = new ColumnManager(dataStoreFor({ s: 'to-read', p: { a: 1 }, lastReadAt: null }));
  await manager.register();
  const column = zotero.registrations.find(entry => entry.dataKey === 'readingFlowDisplay');
  const cell = column.renderCell(0, column.dataProvider({ id: 1, isRegularItem: () => true }), {}, false, fakeDocument());
  assert.match(cell['aria-label'], /Last viewed position unknown/);
  assert.match(cell['aria-label'], /PDF activity date unknown/);
  assert.doesNotMatch(cell['aria-label'], /No last viewed position|never read/);
});


test('all status densities show Read plus Important and importance-only Unassigned accessibly', async () => {
  for (const status of ['read', null]) {
    const zotero = setupZotero();
    const manager = new ColumnManager(dataStoreFor({ ...flow, s: status, p: {}, lastReadAt: null, lastAttachmentId: null, lastPage: null, important: true }));
    await manager.register();
    const paper = { id: 9, isRegularItem: () => true };
    for (const key of ['readingFlowStatus', 'readingFlowDisplay']) {
      const column = zotero.registrations.find(c => c.dataKey === key);
      for (const density of ['compact', 'icons']) {
        (globalThis as any).Zotero.Prefs.get = () => density;
        const cell = column.renderCell(0, column.dataProvider(paper), {}, false, fakeDocument());
        assert.match(cell['aria-label'], status ? /Read/ : /Unassigned/);
        assert.match(cell['aria-label'], /Important/);
        assert.match(JSON.stringify(cell.children), /⭐/);
        assert.equal(cell.title, cell['aria-label']);
      }
    }
  }
});
