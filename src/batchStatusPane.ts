import { Logger } from './Logger';
import type { BatchReadingStatus, ReadingFlowMenuManager } from './menuManager';

const HTML = 'http://www.w3.org/1999/xhtml';
const STATUSES: ReadonlyMap<string, BatchReadingStatus> = new Map([
  ['To Read', 'to-read'],
  ['Reading', 'reading'],
  ['Skimmed', 'skimmed'],
  ['Read', 'read'],
  ['Use Automatic', 'automatic']
]);

export interface BatchStatusLibraryView {
  itemPane?: HTMLElement;
  itemsView?: { getSelectedItems(): any[] };
  tabID?: string;
  isVisible?: boolean;
}

export class BatchStatusPane {
  private panes = new Map<Window | BatchStatusLibraryView, () => void>();

  constructor(private menu: Pick<ReadingFlowMenuManager, 'statusSelectionCount' | 'applyStatus'>) {}

  attach(win: Window, view?: BatchStatusLibraryView) {
    const key = view ?? win;
    if (this.panes.has(key)) return;
    const doc = win.document;
    const deck = view
      ? view.itemPane?.querySelector('.zotero-item-pane-content')
      : doc.getElementById('zotero-item-pane-content');
    if (!deck) return;

    const element = <K extends keyof HTMLElementTagNameMap>(tag: K) => doc.createElementNS(HTML, tag) as HTMLElementTagNameMap[K];
    const root = element('div');
    const suffix = view?.tabID ? `-${view.tabID}` : '';
    root.id = `reading-flow-batch-status${suffix}`;
    root.className = 'reading-flow-batch-status';
    root.style.cssText = 'margin: .6em auto 0; width: min(calc(100% - 1.3em), 16em); text-align: center;';
    const trigger = element('button');
    trigger.textContent = 'Change Reading Status…';
    trigger.type = 'button';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', `reading-flow-batch-controls${suffix}`);
    trigger.style.cssText = 'font: inherit; box-sizing: border-box; max-width: 100%; min-height: 24px; height: auto; padding: .2em .65em; white-space: normal;';
    const form = element('div');
    form.id = `reading-flow-batch-controls${suffix}`;
    form.hidden = true;
    const countLabel = element('div');
    countLabel.style.margin = '.4em 0';
    const select = element('select');
    select.setAttribute('aria-label', 'Reading status');
    select.style.cssText = 'font: inherit; max-width: 100%;';
    const placeholder = element('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose a status';
    placeholder.disabled = true;
    select.append(placeholder);
    for (const label of STATUSES.keys()) {
      const option = element('option');
      option.value = label;
      option.textContent = label;
      select.append(option);
    }
    const apply = element('button');
    apply.type = 'button';
    apply.textContent = 'Apply';
    apply.style.cssText = 'font: inherit; margin-inline-start: .35em;';
    form.append(countLabel, select, apply);
    root.append(trigger, form);

    const selection = (): any[] => (
      view ? view.itemsView?.getSelectedItems() : (win as any).ZoteroPane?.getSelectedItems?.()
    ) ?? [];
    const isVisible = () => view?.isVisible !== false;
    const selectionKey = (items: any[]) => items.map(item => item.id).sort().join(',');
    const host = () => {
      const panel = (deck as any).selectedPanel as Element | null;
      if (panel?.id === 'batch-edit-prompt') return panel;
      if (panel?.id === 'zotero-item-message') return panel.querySelector('#zotero-item-pane-groupbox');
      return null;
    };
    let openedFor: string | undefined;
    let applying = false;
    let attached = true;

    const close = () => {
      if (openedFor === undefined) return;
      openedFor = undefined;
      trigger.setAttribute('aria-expanded', 'false');
      form.hidden = true;
      select.value = '';
      apply.disabled = true;
    };
    const refresh = () => {
      if (!attached) return;
      const target = host();
      const items = target ? selection() : [];
      const count = items.length > 1 && target ? this.menu.statusSelectionCount(items) : 0;
      if (!target || count === 0) {
        close();
        root.remove();
        return;
      }
      if (openedFor !== selectionKey(items) || root.parentElement !== target) close();
      if (root.parentElement !== target) target.append(root);
      if (openedFor !== undefined) {
        const label = count === 1 ? '1 paper can be updated' : `${count} papers can be updated`;
        if (countLabel.textContent !== label) countLabel.textContent = label;
      }
    };
    const observer = new (win as Window & typeof globalThis).MutationObserver(refresh);
    // Zotero reuses the deck across selections, including same-size selections.
    observer.observe(deck, { attributes: true, attributeFilter: ['selectedIndex'] });
    for (const panel of Array.from(deck.children)) {
      if (panel.id === 'batch-edit-prompt' || panel.id === 'zotero-item-message') {
        observer.observe(panel, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-l10n-args'] });
      }
    }
    this.panes.set(key, () => {
      attached = false;
      close();
      observer.disconnect();
      root.remove();
    });

    trigger.addEventListener('click', () => {
      if (!attached || !isVisible()) return;
      if (openedFor !== undefined) {
        close();
        return;
      }
      openedFor = selectionKey(selection());
      select.value = '';
      apply.disabled = true;
      form.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      refresh();
      if (openedFor !== undefined) select.focus();
    });
    form.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        close();
        trigger.focus();
        event.stopPropagation();
      }
    });
    select.addEventListener('change', () => { apply.disabled = !STATUSES.has(select.value); });
    apply.addEventListener('click', async () => {
      if (!attached) return;
      const items = selection();
      const status = STATUSES.get(select.value);
      if (applying || !isVisible() || openedFor === undefined || openedFor !== selectionKey(items) || root.parentElement !== host() || !status) {
        close();
        return;
      }
      applying = true;
      trigger.disabled = true;
      close();
      try {
        await this.menu.applyStatus(status, { items, window: win, reportResult: true });
      } catch (error) {
        Logger.error('Reading Flow could not apply the batch status', error);
      } finally {
        if (attached) {
          applying = false;
          trigger.disabled = false;
          refresh();
          if (trigger.isConnected && isVisible() && selectionKey(selection()) === selectionKey(items)) trigger.focus();
        }
      }
    });
    refresh();
  }

  detach(key: Window | BatchStatusLibraryView) {
    this.panes.get(key)?.();
    this.panes.delete(key);
  }

  unregister() {
    for (const key of this.panes.keys()) this.detach(key);
  }
}
