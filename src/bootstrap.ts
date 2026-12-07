import { BatchStatusPane, type BatchStatusLibraryView } from './batchStatusPane';
import { ReadingFlowItemPaneManager } from './itemPaneManager';
import { DataStore } from './dataStore';
import { ReaderTracker } from './readerTracker';
import { ColumnManager } from './columnManager';
import { StyleManager } from './styleManager';
import { NotifierManager } from './notifierManager';
import { Logger } from './Logger';
import { ReadingFlowMenuManager } from './menuManager';
import { DashboardManager } from './dashboardManager';
import {
  calculateActivityDayDetail,
  calculateStatisticsSnapshot,
  selectStatisticsPapers,
  type HistoryRange,
  type StatisticsDataset,
  type StatisticsPaper
} from './statistics';
import type {
  ActivityDayDetailCacheLifecycleToken,
  ActivityDayDetailResult,
  DashboardBridge,
  DashboardStatusFilter
} from './dashboard';
import {
  createStatisticsScopeAdapter,
  type StatisticsScopeAdapter
} from './statisticsScope';
import { ResumeReader } from './resumeReader';
import { SidebarSearchManager } from './sidebarSearchManager';
import {
  clearLegacyReadingFlowPreferenceAliases,
  getAutomaticReadMode,
  setAutomaticReadMode,
  setNewItemStatusPreference
} from './preferences';

const DASHBOARD_CHROME_URI = 'chrome://readingflow/content/';

export function runWhenUIReady(
  runtime: any,
  task: () => void | Promise<void>
): Promise<void> {
  const ready = runtime?.uiReadyPromise;
  const gate = ready && typeof ready.then === 'function' ? Promise.resolve(ready) : Promise.resolve();
  return gate
    .then(() => waitForMountedMainItemTree(runtime))
    .then(() => task());
}

function waitForMountedMainItemTree(runtime: any): Promise<void> {
  const currentView = () => runtime?.getActiveZoteroPane?.()?.itemsView;
  const view = currentView();
  // Zotero can resolve uiReadyPromise before the item tree's VirtualizedTable ref mounts.
  if (!view || view.tree) return Promise.resolve();

  const schedule = runtime?.getMainWindow?.()?.setTimeout;
  if (typeof schedule !== 'function') return Promise.resolve();

  return new Promise((resolve, reject) => {
    let attempts = 0;
    const check = () => {
      const candidate = currentView();
      if (!candidate || candidate.tree) {
        resolve();
        return;
      }
      attempts += 1;
      if (attempts >= 100) {
        reject(new Error('Zotero main item tree did not finish mounting'));
        return;
      }
      schedule.call(runtime.getMainWindow(), check, 50);
    };
    schedule.call(runtime.getMainWindow(), check, 50);
  });
}

export class Bootstrap {
  public dataStore?: DataStore;
  private readerTracker?: ReaderTracker;
  private columnManager?: ColumnManager;
  private styleManager: StyleManager;
  private notifierManager?: NotifierManager;
  private menuManager?: ReadingFlowMenuManager;
  private batchStatusPane?: BatchStatusPane;
  private itemPaneManager?: ReadingFlowItemPaneManager;
  private dashboardManager?: DashboardManager;
  private preferencePaneID: string | null = null;
  private started = false;
  private lifecycle = 0;
  private columnRegistration?: Promise<void>;
  private shutdownPending?: Promise<void>;
  private rootURI: string | null = null;
  private dashboardChromeHandle: { destruct?: () => void } | null = null;

  constructor() {
    this.styleManager = new StyleManager();
  }

  install() {}

  async startup({ id, version, rootURI }: { id: string; version: string; rootURI: string }, reason?: number) {
    const lifecycle = ++this.lifecycle;
    await this.shutdownPending;
    await Zotero.initializationPromise;
    if (lifecycle !== this.lifecycle) return;
    this.rootURI = rootURI;
    this.started = true;
    clearLegacyReadingFlowPreferenceAliases();
    const sidebarSearchManager = new SidebarSearchManager();
    (Zotero as any).ReadingFlowPreferences = {
      getAutomaticReadMode,
      setAutomaticReadMode,
      setNewItemStatus: (value: string) => setNewItemStatusPreference(value),
      createSidebarSearch: () => sidebarSearchManager.create(),
      removeSidebarSearch: () => sidebarSearchManager.remove(),
      refreshSidebarSearchStatus: () => sidebarSearchManager.status()
    };
    Logger.log('startup begin');

    try {
      this.dataStore = new DataStore();
      await this.dataStore.initialize();
      if (lifecycle !== this.lifecycle) return;
      Logger.log('dataStore OK');
    } catch (e) { Logger.error('dataStore FAIL', e); return; }

    try {
      await this.registerPreferencePane(id, rootURI, lifecycle);
    } catch (e) { Logger.error('preferencePane FAIL', e); }
    if (lifecycle !== this.lifecycle) return;

    try {
      this.dashboardChromeHandle = this.registerDashboardChrome(rootURI);
      const windows: Window[] = (Zotero as any).getMainWindows?.() ?? [Zotero.getMainWindow()];
      for (const win of windows) {
        if (!win?.document) continue;
        this.styleManager.injectCSS(win.document);
        this.styleManager.injectLocale(win, rootURI);
      }
      Logger.log('CSS OK');
    } catch (e) { Logger.error('CSS FAIL', e); }

    try {
      this.readerTracker = new ReaderTracker(this.dataStore!);
      this.readerTracker.register(typeof reason === 'number' && reason === (globalThis as any).APP_STARTUP);
      Logger.log('readerTracker OK');
    } catch (e) { Logger.error('readerTracker FAIL', e); }

    const dataStore = this.dataStore;
    const isCurrent = () => this.started && lifecycle === this.lifecycle;
    void runWhenUIReady(Zotero, async () => {
      if (!isCurrent()) return;
      try {
        await sidebarSearchManager.migrateTrackedSearches();
      } catch (error) {
        Logger.warn(`ReadingFlow: sidebar search migration skipped: ${String(error)}`);
      }
      if (!isCurrent()) return;
      const manager = new ColumnManager(dataStore);
      this.columnManager = manager;
      const registration = manager.register();
      this.columnRegistration = registration;
      try {
        await registration;
      } finally {
        if (this.columnRegistration === registration) this.columnRegistration = undefined;
      }
      if (!isCurrent()) return;
      Logger.log('columnManager OK');
    }).catch((e) => Logger.error('columnManager FAIL', e));

    try {
      this.notifierManager = new NotifierManager(this.dataStore!);
      this.notifierManager.register();
      Logger.log('notifierManager OK');
    } catch (e) { Logger.error('notifierManager FAIL', e); }

    try {
      const scopeAdapter = createStatisticsScopeAdapter();
      const dataStore = this.dataStore!;
      const resumeReader = new ResumeReader(dataStore);
      const dashboardBridge = createDashboardBridge({ scopeAdapter, dataStore, resumeReader });
      if (this.dashboardChromeHandle) {
        this.dashboardManager = new DashboardManager(
          () => Zotero.getMainWindow(),
          DASHBOARD_CHROME_URI,
          dashboardBridge
        );
      }
      this.itemPaneManager = new ReadingFlowItemPaneManager(dataStore, resumeReader);
      this.itemPaneManager.register();
      this.menuManager = new ReadingFlowMenuManager(this.dataStore!, this.dashboardManager, this.itemPaneManager);
      this.menuManager.register();
      this.batchStatusPane = new BatchStatusPane(this.menuManager);
      void runWhenUIReady(Zotero, () => {
        if (!isCurrent()) return;
        const windows: Window[] = (Zotero as any).getMainWindows?.() ?? [Zotero.getMainWindow()];
        for (const win of windows) {
          if (!win) continue;
          const libraryViews = (win as any).ZoteroPane?.libraryViews;
          if (Array.isArray(libraryViews)) {
            for (const view of libraryViews) if (view.loaded) this.batchStatusPane?.attach(win, view);
          } else {
            this.batchStatusPane?.attach(win);
          }
        }
      }).catch(error => Logger.error('Reading Flow batch status initialization failed', error));
      Logger.log('menuManager OK');
    } catch (e) { Logger.error('menuManager FAIL', e); }

    Logger.log('startup complete');
  }

  async shutdown(reason?: number) {
    this.lifecycle++;
    this.started = false;
    if (this.shutdownPending) return this.shutdownPending;
    const stopping = this.shutdownResources(reason);
    this.shutdownPending = stopping;
    try {
      await stopping;
    } finally {
      if (this.shutdownPending === stopping) this.shutdownPending = undefined;
    }
  }

  private async shutdownResources(reason?: number) {
    const batchMutations = this.menuManager?.stopMutations();
    this.batchStatusPane?.unregister();
    this.batchStatusPane = undefined;
    this.itemPaneManager?.unregister();
    this.itemPaneManager = undefined;
    this.dashboardManager?.close();
    this.dashboardManager = undefined;
    this.rootURI = null;
    await this.readerTracker?.flushPending();
    await this.columnRegistration?.catch(error => Logger.error('columnManager shutdown wait failed', error));
    this.readerTracker?.unregister();
    await batchMutations;
    await this.dataStore?.flush();
    this.dataStore?.close();
    this.notifierManager?.unregister();
    if (!this.isAppShutdown(reason)) {
      this.columnManager?.unregister();
      this.menuManager?.unregister();
      this.unregisterPreferencePane();
    }
    this.styleManager.unregister();
    delete (Zotero as any).ReadingFlowPreferences;
    this.dashboardChromeHandle?.destruct?.();
    this.dashboardChromeHandle = null;
  }

  uninstall() {}

  onMainWindowLoad({ window }: { window: Window }) {
    if (!this.started) return;
    try {
      this.readerTracker?.trackSnapshotWindow(window);
      if (!Array.isArray((window as any).ZoteroPane?.libraryViews)) this.batchStatusPane?.attach(window);
      this.styleManager.injectCSS(window.document);
      if (this.rootURI) {
        this.styleManager.injectLocale(window, this.rootURI);
      }
      void this.columnManager?.ensureColumnsVisibleOnFirstRun();
    } catch (e) {
      Logger.error('onMainWindowLoad failed', e);
    }
  }

  onLibraryViewLoad({ window, libraryView }: { window: Window; libraryView: BatchStatusLibraryView }) {
    this.batchStatusPane?.attach(window, libraryView);
  }

  onLibraryViewUnload({ libraryView }: { libraryView: BatchStatusLibraryView }) {
    this.batchStatusPane?.detach(libraryView);
  }

  async onMainWindowUnload({ window }: { window: Window }) {
    this.batchStatusPane?.detach(window);
    if (window?.document) this.styleManager.removeCSS(window.document);
    await this.readerTracker?.flushPending();
  }

  private async registerPreferencePane(pluginID: string, rootURI: string, lifecycle: number) {
    if (!Zotero.PreferencePanes?.register) return;
    const paneID = await Zotero.PreferencePanes.register({
      pluginID,
      src: `${rootURI}prefs.xhtml`,
      scripts: [`${rootURI}preference-pane.js`]
    });
    if (lifecycle !== this.lifecycle) {
      if (paneID) Zotero.PreferencePanes.unregister?.(paneID);
      return;
    }
    this.preferencePaneID = paneID ?? null;
    Logger.log('preferencePane OK');
  }

  private registerDashboardChrome(rootURI: string) {
    const services = (globalThis as any).Services;
    const cc = (globalThis as any).Cc;
    const ci = (globalThis as any).Ci;
    const components = (globalThis as any).Components;
    const addonManagerStartup = cc?.['@mozilla.org/addons/addon-manager-startup;1']
      ?.getService?.(ci?.amIAddonManagerStartup)
      ?? components?.classes?.['@mozilla.org/addons/addon-manager-startup;1']
        ?.getService?.(components.interfaces.amIAddonManagerStartup);
    if (!addonManagerStartup || !services?.io?.newURI) {
      throw new Error('Zotero chrome registration APIs are unavailable');
    }

    const manifestURI = services.io.newURI(`${rootURI}manifest.json`);
    return addonManagerStartup.registerChrome(manifestURI, [
      ['content', 'readingflow', rootURI]
    ]);
  }

  private unregisterPreferencePane() {
    if (!this.preferencePaneID || !Zotero.PreferencePanes?.unregister) return;
    Zotero.PreferencePanes.unregister(this.preferencePaneID);
    this.preferencePaneID = null;
  }

  private isAppShutdown(reason?: number) {
    return typeof reason === 'number'
      && typeof (globalThis as any).APP_SHUTDOWN === 'number'
      && reason === (globalThis as any).APP_SHUTDOWN;
  }
}

type DashboardResumeReader = Pick<ResumeReader, 'resume'> & Partial<Pick<ResumeReader, 'getResumeDisplayTarget' | 'executeTarget'>>;

interface DashboardBridgeDataStore {
  hasReadingFlowData(item: unknown): boolean;
  getData(item: unknown): StatisticsPaper['flowData'];
}

export interface DashboardBridgeDependencies {
  scopeAdapter: Pick<StatisticsScopeAdapter, 'getItems'>;
  dataStore: DashboardBridgeDataStore;
  resumeReader: DashboardResumeReader;
}

export interface ActivityDayDashboardBridge extends DashboardBridge {
  getActivityDayDetail(snapshotId: string, day: string): Promise<ActivityDayDetailResult>;
  beginActivityDayDetailCacheLifecycle(): ActivityDayDetailCacheLifecycleToken;
  discardActivityDayDetailCache(token?: ActivityDayDetailCacheLifecycleToken): void;
}

export function createDashboardBridge({
  scopeAdapter,
  dataStore,
  resumeReader
}: DashboardBridgeDependencies): ActivityDayDashboardBridge {
  let nextSnapshotID = 0;
  let latestRequestSequence = 0;
  let currentLifecycle: ActivityDayDetailCacheLifecycleToken | null =
    createActivityDayDetailCacheLifecycleToken();
  let activityDayCache: {
    snapshotId: string;
    papers: StatisticsPaper[];
    query: {
      scope: 'current-view' | 'entire-library';
      historyRange: HistoryRange;
      statusFilter: DashboardStatusFilter;
      importantOnly: boolean;
      tagFilter: string;
      dataset: StatisticsDataset;
    };
    activeDays: Set<string>;
  } | null = null;

  return {
    async getSnapshot(
      scope,
      historyRange: HistoryRange = '7d',
      statusFilter: DashboardStatusFilter = 'all',
      dataset: StatisticsDataset = 'tracked',
      importantOnly = false,
      tagFilter = ''
    ) {
      const requestSequence = ++latestRequestSequence;
      const requestLifecycle = currentLifecycle;
      const items = await scopeAdapter.getItems(scope);
      const tags = new Map(items.map(item => [item.id, item.getTags?.().map(value => value.tag) ?? []]));
      const availableTags = [...new Set([...tags.values()].flat())].filter(Boolean).sort();
      const papers = items.filter(item => !tagFilter || tags.get(item.id)?.includes(tagFilter)).map((item) => ({
        id: item.id,
        title: item.getField?.('title') ?? undefined,
        tracked: dataStore.hasReadingFlowData(item),
        flowData: dataStore.getData(item)
      }));
      const snapshot = calculateStatisticsSnapshot(papers, {
        dataset,
        historyRange,
        importantOnly,
        statusFilter: statusFilter === 'all' ? undefined : statusFilter
      });
      const selectedPapers = selectStatisticsPapers(papers, {
        dataset,
        importantOnly,
        statusFilter: statusFilter === 'all' ? undefined : statusFilter
      });
      const snapshotId = `reading-flow-${Date.now().toString(36)}-${++nextSnapshotID}`;
      if (
        requestSequence === latestRequestSequence
        && requestLifecycle !== null
        && requestLifecycle === currentLifecycle
      ) {
        activityDayCache = {
          snapshotId,
          papers: selectedPapers,
          query: { scope, historyRange, statusFilter, dataset, importantOnly, tagFilter },
          activeDays: new Set(
            snapshot.history.days
              .filter((day) => day.activePapers > 0)
              .map((day) => day.day)
          )
        };
      }
      return { ...snapshot, snapshotId, availableTags };
    },
    async getActivityDayDetail(snapshotId, day): Promise<ActivityDayDetailResult> {
      const cache = activityDayCache;
      if (!cache || cache.snapshotId !== snapshotId || !cache.activeDays.has(day)) {
        return { snapshotId, day, state: 'unavailable' };
      }
      return {
        snapshotId,
        day,
        state: 'available',
        papers: calculateActivityDayDetail(cache.papers, day)
      };
    },
    beginActivityDayDetailCacheLifecycle() {
      latestRequestSequence += 1;
      activityDayCache = null;
      currentLifecycle = createActivityDayDetailCacheLifecycleToken();
      return currentLifecycle;
    },
    discardActivityDayDetailCache(token) {
      if (!token || token !== currentLifecycle) return;
      latestRequestSequence += 1;
      activityDayCache = null;
      currentLifecycle = null;
    },
    async focusItem(id) {
      const itemID = typeof id === 'number' ? id : Number(id);
      if (!Number.isInteger(itemID) || itemID <= 0) return false;

      const pane = Zotero.getActiveZoteroPane?.();
      if (!pane?.selectItem) return false;
      const selected = await pane.selectItem(itemID);
      if (selected) Zotero.getMainWindow()?.focus?.();
      return Boolean(selected);
    },
    async getPDFTarget(id) {
      const item = Zotero.Items?.get?.(Number(id));
      if (!resumeReader.getResumeDisplayTarget || !item || (item as any).deleted) {
        return { action: 'none', sourceId: Number(id), reason: 'Item unavailable.', canResume: false, fallbackLabel: 'PDF unavailable' };
      }
      return resumeReader.getResumeDisplayTarget(item);
    },
    async executePDFTarget(target) {
      return resumeReader.executeTarget?.(target) ?? false;
    },
    async resumeItem(id) {
      return resumeDashboardItem(id, resumeReader);
    }
  };
}

function createActivityDayDetailCacheLifecycleToken(): ActivityDayDetailCacheLifecycleToken {
  return {} as ActivityDayDetailCacheLifecycleToken;
}

export async function resumeDashboardItem(
  id: number | string,
  resumeReader: DashboardResumeReader
): Promise<boolean> {
  const itemID = typeof id === 'number' ? id : Number(id);
  if (!Number.isInteger(itemID) || itemID <= 0) return false;

  const item = Zotero.Items?.get?.(itemID);
  if (!item || item.parentID || !item.isRegularItem?.()) return false;
  return resumeReader.resume(item);
}

const BOOTSTRAP = new Bootstrap();

export function install() { BOOTSTRAP.install(); }
export async function startup(data: any, reason: any) { await BOOTSTRAP.startup(data, reason); }
export async function shutdown(data: any, reason: any) { await BOOTSTRAP.shutdown(reason); }
export function uninstall() { BOOTSTRAP.uninstall(); }
export function onMainWindowLoad(data: any) { BOOTSTRAP.onMainWindowLoad(data); }
export async function onMainWindowUnload(data: any) { await BOOTSTRAP.onMainWindowUnload(data); }
export function onLibraryViewLoad(data: { window: Window; libraryView: BatchStatusLibraryView }) { BOOTSTRAP.onLibraryViewLoad(data); }
export function onLibraryViewUnload(data: { libraryView: BatchStatusLibraryView }) { BOOTSTRAP.onLibraryViewUnload(data); }
