/// <mls fileReference="_102033_/l2/cbe/pageState/pageStateWindow.ts" enhancement="_blank" />
// Page state window (collabMyFiles/statePaginaIdeia.md). Loaded on demand by pageStateCore.
//
// Which keys: the ones the PAGE ELEMENT of the active nav3 tab is subscribed to in the collabState
// manager (read from its subscription map). Plan B, when it is subscribed to nothing: the keys under
// `ui.<module>.<page>.` taken from the route. Global keys (shell, other pages) are not shown.
//
// Live: the window subscribes a function to the same keys and redraws at most once per animation
// frame. It follows the tab on screen (`collab-nav3-tab-change`) and a page swap inside the same tab
// (a MutationObserver on the tab's host).
//
// Tabs: "Valores" (the values as a tree) and "Histórico" (the manager history of the page keys,
// previous → new). Snapshots ("Retratos"): 📷 keeps the values of every page key in localStorage
// (and the clipboard), 📋 applies one back with setState(key, value, true). Applying is the ONLY
// write this window does, and the banner stays up while a pasted value is in effect.
//
// One fixed layer on document.body, never inside the page: the shell remounts the screen when
// something is put between the region host and the page element (studioEditSlot.ts). Studio mode
// only; leaving studio mode (Ctrl+Alt+S) closes it. Dragged by the header, resized by the corner;
// position, size and theme are remembered in localStorage (convenience only, try/catch).

import { getCollabStateInstance, getState, setState, subscribe, unsubscribe } from '/_102029_/l2/collabState.js';
import { NAV3_TAB_CHANGE_EVENT } from '/_102033_/l2/shared/nav3ActiveTab.js';
import { siteProjectFromBoot } from '/_102033_/l2/shared/siteProject.js';
import {
  activeHost,
  button,
  el,
  isStudioMode,
  moveWindowTo,
  pageLang,
  placeWindow,
  prefsFromRect,
  readWindowPrefs,
  startWindowDrag,
  studioShell,
  writeClipboard,
  writeWindowPrefs,
  type IWindowPrefs,
} from '/_102033_/l2/cbe/floatingWindow.js';
import {
  changeNote,
  childEntries,
  copyAllText,
  copyText,
  filterKeys,
  formatTime,
  isStatusKey,
  keysUnderPrefix,
  pageHistory,
  pagePrefix,
  parseMemberComments,
  pasteLabel,
  projectOfTag,
  readComponentMap,
  routePrefix,
  shortKey,
  statusTone,
  subscribedKeys,
  summarizeValue,
  type IHistoryEntryLike,
  type IPasteMark,
} from '/_102033_/l2/cbe/pageState/pageStateKeys.js';
import {
  addSnapshot,
  browserSnapshotStorage,
  buildSnapshot,
  checkedByDefault,
  defaultSnapshotName,
  formatBytes,
  parseSnapshotText,
  projectSnapshotBytes,
  readSnapshots,
  removeProjectSnapshots,
  removeSnapshot,
  renameSnapshot,
  samePage,
  snapshotBytes,
  splitSnapshotKeys,
  writeSnapshots,
  type ISnapshot,
  type ISnapshotPage,
} from '/_102033_/l2/cbe/pageState/pageStateSnapshots.js';

// ─── Copy ───────────────────────────────────────────────────────────────────

interface IPageStateCopy {
  title: string;
  filter: string;
  values: string;
  history: string;
  copyAll: string;
  reload: string;
  clear: string;
  expand: string;
  theme: string;
  close: string;
  copyValue: string;
  copyKey: string;
  copied: string;
  copyFailed: string;
  more: (n: number) => string;
  notStudio: string;
  noPage: string;
  searching: string;
  noKeys: string;
  noMatch: string;
  noManager: string;
  byRoute: string;
  noHistory: string;
  system: string;
  pasted: (name: string) => string;
  before: string;
  after: string;
  none: string;
  snapCopy: string;
  snapPaste: string;
  snapNoPage: string;
  snapNone: string;
  snapName: string;
  save: string;
  cancel: string;
  saved: (keys: number, size: string) => string;
  saveFailed: (size: string) => string;
  storageOff: string;
  skipped: (key: string, reason: string) => string;
  snapTitle: string;
  snapCount: (n: number, page: string, project: string) => string;
  snapKeys: (n: number) => string;
  keysToPaste: string;
  keysHint: string;
  missingHint: string;
  fromClipboard: string;
  rename: string;
  remove: string;
  paste: string;
  back: string;
  removeAllPage: string;
  removeAllProject: string;
  confirmRemove: (name: string) => string;
  confirmRemovePage: string;
  confirmRemoveProject: (project: number) => string;
  clipboardInvalid: string;
  clipboardOtherPage: (where: string) => string;
  clipboardAdded: (name: string) => string;
  clipboardOff: string;
  appliedMissing: (n: number, names: string) => string;
  nothingChecked: string;
  banner: (name: string) => string;
}

const COPY: Record<'pt' | 'en', IPageStateCopy> = {
  pt: {
    title: 'State',
    filter: 'filtrar chave',
    values: 'Valores',
    history: 'Histórico',
    copyAll: 'Copiar tudo',
    reload: 'Recarregar',
    clear: 'Limpar',
    expand: 'Aumentar / diminuir',
    theme: 'Claro / escuro',
    close: 'Fechar',
    copyValue: 'Copiar valor (JSON)',
    copyKey: 'Clique para copiar a chave completa',
    copied: 'Copiado.',
    copyFailed: 'Não foi possível copiar.',
    more: (n) => `+ ${n}`,
    notStudio: 'Disponível só no modo estúdio (Ctrl+Alt+S).',
    noPage: 'Esta aba não tem state de página.',
    searching: 'Procurando o state da página…',
    noKeys: 'Não encontrei chaves de state nesta página.',
    noMatch: 'Nenhuma chave com esse filtro.',
    noManager: 'O gerenciador de state não expõe as inscrições; não dá para saber as chaves da página.',
    byRoute: 'pela rota',
    noHistory: 'Nenhuma mudança registrada para esta página.',
    system: 'sistema',
    pasted: (name) => `colado: ${name}`,
    before: 'Antes',
    after: 'Depois',
    none: '—',
    snapCopy: 'Copiar state (guardar um retrato)',
    snapPaste: 'Colar state (aplicar um retrato)',
    snapNoPage: 'Os retratos precisam das chaves no padrão ui.<módulo>.<página>.',
    snapNone: 'Nenhum retrato desta página.',
    snapName: 'Nome do retrato',
    save: 'Salvar',
    cancel: 'Cancelar',
    saved: (keys, size) => `Retrato salvo · ${keys} chave${keys === 1 ? '' : 's'} · ${size}`,
    saveFailed: (size) => `Não foi possível salvar: o retrato tem ${size} e o navegador recusou.`,
    storageOff: 'O armazenamento do navegador está bloqueado; os retratos não podem ser lidos nem salvos.',
    skipped: (key, reason) => `A chave ${key} não pôde ser guardada (${reason}).`,
    snapTitle: 'Retratos',
    snapCount: (n, page, project) => `${n} retrato${n === 1 ? '' : 's'} · ${page} nesta página · ${project} no projeto`,
    snapKeys: (n) => `${n} chave${n === 1 ? '' : 's'}`,
    keysToPaste: 'Chaves a colar',
    keysHint: 'status e erros desmarcados por padrão',
    missingHint: 'não existe mais nesta página',
    fromClipboard: 'Colar da área de transferência',
    rename: 'Renomear',
    remove: 'Apagar',
    paste: 'Colar',
    back: '← Voltar',
    removeAllPage: 'Apagar todos desta página',
    removeAllProject: 'Apagar todos do projeto',
    confirmRemove: (name) => `Apagar o retrato "${name}"?`,
    confirmRemovePage: 'Apagar todos os retratos desta página?',
    confirmRemoveProject: (project) => `Apagar todos os retratos do projeto ${project}, de todas as páginas?`,
    clipboardInvalid: 'A área de transferência não tem um retrato.',
    clipboardOtherPage: (where) => `Este retrato é de outra página (${where}); não foi colado.`,
    clipboardAdded: (name) => `Retrato "${name}" recebido. Escolha as chaves e clique em Colar.`,
    clipboardOff: 'O navegador não deixou ler a área de transferência.',
    appliedMissing: (n, names) => `${n} chave${n === 1 ? '' : 's'} do retrato não existe${n === 1 ? '' : 'm'} mais nesta página: ${names}.`,
    nothingChecked: 'Marque pelo menos uma chave.',
    banner: (name) => `State colado: ${name} · as ações continuam indo para o backend real`,
  },
  en: {
    title: 'State',
    filter: 'filter key',
    values: 'Values',
    history: 'History',
    copyAll: 'Copy all',
    reload: 'Reload',
    clear: 'Clear',
    expand: 'Enlarge / shrink',
    theme: 'Light / dark',
    close: 'Close',
    copyValue: 'Copy value (JSON)',
    copyKey: 'Click to copy the full key',
    copied: 'Copied.',
    copyFailed: 'Could not copy.',
    more: (n) => `+ ${n}`,
    notStudio: 'Available only in studio mode (Ctrl+Alt+S).',
    noPage: 'This tab has no page state.',
    searching: 'Looking for the page state…',
    noKeys: 'No state keys found on this page.',
    noMatch: 'No key matches this filter.',
    noManager: 'The state manager does not expose its subscriptions; the page keys cannot be found.',
    byRoute: 'by route',
    noHistory: 'No change recorded for this page.',
    system: 'system',
    pasted: (name) => `pasted: ${name}`,
    before: 'Before',
    after: 'After',
    none: '—',
    snapCopy: 'Copy state (keep a snapshot)',
    snapPaste: 'Paste state (apply a snapshot)',
    snapNoPage: 'Snapshots need keys named ui.<module>.<page>.',
    snapNone: 'No snapshot for this page.',
    snapName: 'Snapshot name',
    save: 'Save',
    cancel: 'Cancel',
    saved: (keys, size) => `Snapshot saved · ${keys} key${keys === 1 ? '' : 's'} · ${size}`,
    saveFailed: (size) => `Could not save: the snapshot is ${size} and the browser refused it.`,
    storageOff: 'Browser storage is blocked; snapshots cannot be read or saved.',
    skipped: (key, reason) => `Key ${key} could not be kept (${reason}).`,
    snapTitle: 'Snapshots',
    snapCount: (n, page, project) => `${n} snapshot${n === 1 ? '' : 's'} · ${page} on this page · ${project} in the project`,
    snapKeys: (n) => `${n} key${n === 1 ? '' : 's'}`,
    keysToPaste: 'Keys to paste',
    keysHint: 'status and errors unchecked by default',
    missingHint: 'no longer on this page',
    fromClipboard: 'Paste from clipboard',
    rename: 'Rename',
    remove: 'Delete',
    paste: 'Paste',
    back: '← Back',
    removeAllPage: 'Delete all for this page',
    removeAllProject: 'Delete all for the project',
    confirmRemove: (name) => `Delete snapshot "${name}"?`,
    confirmRemovePage: 'Delete every snapshot of this page?',
    confirmRemoveProject: (project) => `Delete every snapshot of project ${project}, on every page?`,
    clipboardInvalid: 'The clipboard does not hold a snapshot.',
    clipboardOtherPage: (where) => `This snapshot is from another page (${where}); it was not pasted.`,
    clipboardAdded: (name) => `Snapshot "${name}" received. Pick the keys and click Paste.`,
    clipboardOff: 'The browser did not allow reading the clipboard.',
    appliedMissing: (n, names) => `${n} snapshot key${n === 1 ? '' : 's'} no longer exist${n === 1 ? 's' : ''} on this page: ${names}.`,
    nothingChecked: 'Check at least one key.',
    banner: (name) => `State pasted: ${name} · actions still go to the real backend`,
  },
};

function lang(): string {
  return pageLang();
}

function copy(): IPageStateCopy {
  return lang().toLowerCase().startsWith('pt') ? COPY.pt : COPY.en;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const LAYER_ID = 'collab-page-state';
const STYLE_ID = 'collab-page-state-style';
const PREFS_KEY = 'collab:pageStateWindow';
const CHILD_PAGE = 50;
/** The page may still be mounting after a tab change: try again for about 3 seconds. */
const RETRY_MS = 300;
const RETRY_MAX = 10;
const COMPACT = { width: 440, height: 400 };
const MIN = { width: 300, height: 200 };

const STYLE = `
#${LAYER_ID}{position:fixed;z-index:2147483000;display:flex;flex-direction:column;resize:both;
  min-width:${MIN.width}px;min-height:${MIN.height}px;max-width:100vw;max-height:100vh;
  font:12px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#1f2937;background:#fff;border:1px solid #d1d5db;
  border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.18);overflow:hidden}
#${LAYER_ID}.ps-dark{color:#e5e7eb;background:#111827;border-color:#374151}
#${LAYER_ID} button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:2px 6px;border-radius:4px}
#${LAYER_ID} button:hover:not(:disabled){background:rgba(127,127,127,.18)}
#${LAYER_ID} button:disabled{opacity:.35;cursor:default}
#${LAYER_ID} .ps-head{display:flex;align-items:center;gap:2px;padding:6px 8px;border-bottom:1px solid rgba(127,127,127,.25);font-weight:600;cursor:move;user-select:none}
#${LAYER_ID} .ps-title{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${LAYER_ID} .ps-sub{font-weight:400;opacity:.6;margin-left:6px}
#${LAYER_ID} .ps-banner{padding:4px 8px;background:#fef3c7;color:#92400e;display:flex;gap:6px;align-items:baseline}
#${LAYER_ID}.ps-dark .ps-banner{background:#78350f;color:#fde68a}
#${LAYER_ID} .ps-banner span{flex:1}
#${LAYER_ID} .ps-bar{display:flex;gap:6px;padding:6px 8px;border-bottom:1px solid rgba(127,127,127,.25);align-items:center}
#${LAYER_ID} input[type=search],#${LAYER_ID} input[type=text]{flex:1;min-width:0;font:inherit;color:inherit;background:transparent;border:1px solid rgba(127,127,127,.4);border-radius:4px;padding:2px 6px}
#${LAYER_ID} .ps-tab[aria-pressed=true]{background:rgba(59,130,246,.18);font-weight:600}
#${LAYER_ID} .ps-primary{background:#2563eb;color:#fff}
#${LAYER_ID} .ps-primary:hover:not(:disabled){background:#1d4ed8}
#${LAYER_ID} .ps-danger{color:#dc2626}
#${LAYER_ID} .ps-body{flex:1;overflow:auto;padding:4px 0;min-height:0}
#${LAYER_ID} .ps-msg{padding:12px;opacity:.75}
#${LAYER_ID} .ps-row{display:flex;align-items:baseline;gap:6px;padding:1px 8px;white-space:nowrap}
#${LAYER_ID} .ps-row:hover{background:rgba(127,127,127,.1)}
#${LAYER_ID} .ps-row .ps-copy{visibility:hidden;margin-left:auto;padding:0 4px}
#${LAYER_ID} .ps-row:hover .ps-copy{visibility:visible}
#${LAYER_ID} .ps-twisty{width:12px;flex:none;cursor:pointer;opacity:.7;user-select:none}
#${LAYER_ID} .ps-name{flex:none;cursor:pointer}
#${LAYER_ID} .ps-top>.ps-name{font-weight:600}
#${LAYER_ID} .ps-val{overflow:hidden;text-overflow:ellipsis}
#${LAYER_ID} .ps-string{color:#047857}#${LAYER_ID}.ps-dark .ps-string{color:#6ee7b7}
#${LAYER_ID} .ps-number{color:#1d4ed8}#${LAYER_ID}.ps-dark .ps-number{color:#93c5fd}
#${LAYER_ID} .ps-boolean{color:#7c3aed}#${LAYER_ID}.ps-dark .ps-boolean{color:#c4b5fd}
#${LAYER_ID} .ps-null,#${LAYER_ID} .ps-undefined{color:#9ca3af;font-style:italic}
#${LAYER_ID} .ps-array,#${LAYER_ID} .ps-object,#${LAYER_ID} .ps-other{opacity:.75}
#${LAYER_ID} .ps-dot{flex:none;width:8px;height:8px;border-radius:50%;align-self:center;background:#9ca3af}
#${LAYER_ID} .ps-tone-loading{background:#3b82f6}
#${LAYER_ID} .ps-tone-success{background:#10b981}
#${LAYER_ID} .ps-tone-error{background:#ef4444}
#${LAYER_ID} .ps-tone-other{background:transparent;border:1px solid #9ca3af}
#${LAYER_ID} .ps-arrow{flex:none;color:#f59e0b;font-weight:700}
#${LAYER_ID} .ps-more{margin-left:18px;opacity:.75}
#${LAYER_ID} .ps-flash{animation:ps-flash .9s ease-out}
@keyframes ps-flash{from{background:rgba(245,158,11,.45)}to{background:transparent}}
#${LAYER_ID} .ps-hist{cursor:pointer}
#${LAYER_ID} .ps-hist.ps-sel{background:rgba(59,130,246,.15)}
#${LAYER_ID} .ps-time{flex:none;opacity:.6}
#${LAYER_ID} .ps-note{opacity:.6}
#${LAYER_ID} .ps-badge{flex:none;font-size:10px;padding:0 5px;border-radius:8px;background:rgba(127,127,127,.2)}
#${LAYER_ID} .ps-badge-paste{background:#fde68a;color:#92400e}
#${LAYER_ID} .ps-detail{display:flex;gap:8px;padding:6px 8px;border-top:1px solid rgba(127,127,127,.25);max-height:45%;overflow:auto;flex:none}
#${LAYER_ID} .ps-detail>div{flex:1;min-width:0}
#${LAYER_ID} .ps-detail pre{margin:2px 0 0;white-space:pre-wrap;word-break:break-word;font:inherit}
#${LAYER_ID} .ps-section{padding:6px 8px}
#${LAYER_ID} .ps-section h4{margin:0 0 4px;font-size:12px}
#${LAYER_ID} .ps-snap{display:flex;gap:6px;align-items:baseline;padding:1px 0;cursor:pointer}
#${LAYER_ID} .ps-snap .ps-meta{margin-left:auto;opacity:.6;white-space:nowrap}
#${LAYER_ID} .ps-keys{display:flex;flex-wrap:wrap;gap:2px 12px}
#${LAYER_ID} .ps-keys label{white-space:nowrap}
#${LAYER_ID} .ps-missing{text-decoration:line-through;opacity:.5}
#${LAYER_ID} .ps-actions{display:flex;flex-wrap:wrap;gap:6px;padding:6px 8px;align-items:center}
#${LAYER_ID} .ps-actions .ps-gap{flex:1}
#${LAYER_ID} .ps-hint{opacity:.6;font-size:11px}
#${LAYER_ID} .ps-toast{position:absolute;left:8px;right:8px;bottom:8px;padding:4px 8px;border-radius:4px;background:#111827;color:#fff;opacity:.95;white-space:pre-line}
#${LAYER_ID}.ps-dark .ps-toast{background:#e5e7eb;color:#111827}
`;

// ─── Environment ────────────────────────────────────────────────────────────

function stateRoot(): unknown {
  return { ui: getState('ui') };
}

function managerHistory(): readonly IHistoryEntryLike[] {
  try {
    const history = getCollabStateInstance().getHistory();
    return Array.isArray(history) ? history : [];
  } catch {
    return [];
  }
}

async function readClipboard(): Promise<string | null> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return date.toLocaleString(lang(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

const readPrefs = (): IWindowPrefs => readWindowPrefs(PREFS_KEY);
const writePrefs = (prefs: IWindowPrefs): void => writeWindowPrefs(PREFS_KEY, prefs);

/** Member comments by page prefix, read once per window from the shared's source (studio files). */
const commentCache = new Map<string, Map<string, string>>();

async function memberComments(project: number, page: string, prefix: string): Promise<Map<string, string>> {
  const cached = commentCache.get(prefix);
  if (cached) return cached;
  const found = new Map<string, string>();
  commentCache.set(prefix, found);
  try {
    const files = (globalThis as { mls?: { stor?: { files?: Record<string, unknown> } } }).mls?.stor?.files;
    if (!files) return found;
    for (const file of Object.values(files)) {
      const info = file as { project?: unknown; shortName?: unknown; extension?: unknown; getContent?: () => Promise<unknown> } | null;
      if (!info || info.project !== project || info.shortName !== page || info.extension !== '.ts') continue;
      if (typeof info.getContent !== 'function') continue;
      const source = await info.getContent();
      if (typeof source !== 'string' || !source.includes(prefix)) continue;
      for (const [member, text] of parseMemberComments(source)) found.set(member, text);
      if (found.size) break;
    }
  } catch (error) {
    console.error('[pageState] member comments could not be read', error);
  }
  return found;
}

// ─── Window ─────────────────────────────────────────────────────────────────

type Message = 'notStudio' | 'noPage' | 'searching' | 'noKeys' | 'noManager' | null;
type View = 'values' | 'history' | 'snapshots';
type NameMode = 'save' | 'rename' | null;

interface IBanner {
  name: string;
  keys: Set<string>;
  page: Element | null;
}

class PageStateWindow {
  private root?: HTMLDivElement;
  private titleText?: HTMLSpanElement;
  private titleSub?: HTMLSpanElement;
  private snapCopyBtn?: HTMLButtonElement;
  private snapPasteBtn?: HTMLButtonElement;
  private bannerEl?: HTMLDivElement;
  private bar?: HTMLDivElement;
  private filterInput?: HTMLInputElement;
  private valuesTab?: HTMLButtonElement;
  private historyTab?: HTMLButtonElement;
  private copyAllBtn?: HTMLButtonElement;
  private reloadBtn?: HTMLButtonElement;
  private clearBtn?: HTMLButtonElement;
  private nameBar?: HTMLDivElement;
  private nameInput?: HTMLInputElement;
  private body?: HTMLDivElement;
  private detail?: HTMLDivElement;

  private view: View = 'values';
  private keys: string[] = [];
  private prefix = '';
  private byRoute = false;
  private message: Message = null;
  private filter = '';

  private host: HTMLElement | null = null;
  private page: Element | null = null;
  private subscribed: string[] = [];
  private hostObserver?: MutationObserver;
  private shellObserver?: MutationObserver;
  private sizeObserver?: ResizeObserver;
  private retries = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private toastTimer?: ReturnType<typeof setTimeout>;
  private prefsTimer?: ReturnType<typeof setTimeout>;
  private prefs: IWindowPrefs = readPrefs();

  private pending = new Set<string>();
  private frame = 0;
  private lastChanged: string | null = null;
  private expanded = new Set<string>();
  private limits = new Map<string, number>();
  /** Values of the rows on screen, by node id, so copy and "+ N" read what was drawn. */
  private nodeValues = new Map<string, unknown>();
  private comments = new Map<string, string>();
  private reportedNoManager = false;

  // history
  private historySince = 0;
  private selectedLine: number | null = null;
  private pasteMarks: IPasteMark[] = [];

  // snapshots
  private nameMode: NameMode = null;
  private selectedSnap: string | null = null;
  private checked = new Set<string>();
  private pasting = false;
  private banner: IBanner | null = null;

  /** Stable references: unsubscribe and removeEventListener go by identity. */
  private readonly onStateChange = (key: string): void => {
    if (!this.pasting && this.banner?.keys.has(key)) {
      // The page wrote a pasted key itself (a reload, a command): the pasted state is no longer in effect.
      this.banner = null;
      this.renderBanner();
    }
    this.pending.add(key);
    this.lastChanged = key;
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const flash = new Set(this.pending);
      this.pending.clear();
      if (this.view === 'values') this.renderValues(flash);
      else if (this.view === 'history') this.renderHistory();
    });
  };

  private readonly onTabChange = (): void => {
    this.retries = 0;
    this.resolve();
  };

  open(): void {
    this.build();
    window.addEventListener(NAV3_TAB_CHANGE_EVENT, this.onTabChange);
    const shellEl = studioShell();
    if (shellEl) {
      this.shellObserver = new MutationObserver(() => {
        if (!isStudioMode()) {
          closePageStateWindow();
          return;
        }
        this.onTabChange();
      });
      this.shellObserver.observe(shellEl, { attributes: true, attributeFilter: ['data-studio-mode'] });
    }
    this.resolve();
  }

  close(): void {
    window.removeEventListener(NAV3_TAB_CHANGE_EVENT, this.onTabChange);
    this.shellObserver?.disconnect();
    this.hostObserver?.disconnect();
    this.sizeObserver?.disconnect();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (this.prefsTimer) clearTimeout(this.prefsTimer);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.unsubscribeAll();
    this.root?.remove();
    this.root = undefined;
  }

  focusFilter(): void {
    this.filterInput?.focus();
  }

  // ─── Keys of the page on screen ───

  private unsubscribeAll(): void {
    if (this.subscribed.length) unsubscribe(this.subscribed, this.onStateChange);
    this.subscribed = [];
  }

  private watchHost(host: HTMLElement | null): void {
    if (host === this.host) return;
    this.hostObserver?.disconnect();
    this.host = host;
    if (!host) return;
    // A route change inside the same tab swaps the host's child (the page) without a tab event.
    this.hostObserver = new MutationObserver(() => {
      if (this.host?.firstElementChild === this.page) return;
      this.retries = 0;
      this.resolve();
    });
    this.hostObserver.observe(host, { childList: true });
  }

  private resolve(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    this.unsubscribeAll();
    const previousPrefix = this.prefix;
    this.keys = [];
    this.prefix = '';
    this.byRoute = false;
    this.lastChanged = null;
    this.pending.clear();

    if (!isStudioMode()) return this.show('notStudio');

    const host = activeHost();
    this.watchHost(host);
    if (!host || host.hasAttribute('data-studio-no-edit')) {
      this.page = null;
      return this.show('noPage');
    }
    this.page = host.firstElementChild;
    if (this.banner && this.banner.page !== this.page) this.banner = null;

    const map = readComponentMap(getCollabStateInstance());
    if (!map) {
      if (!this.reportedNoManager) {
        this.reportedNoManager = true;
        console.error('[pageState] collabState has no componentMap; page keys cannot be found');
      }
      return this.show('noManager');
    }

    let keys = this.page ? subscribedKeys(map, this.page) : [];
    if (keys.length === 0) {
      const fromRoute = routePrefix(window.location.pathname);
      const byRoute = fromRoute ? keysUnderPrefix(stateRoot(), fromRoute) : [];
      if (byRoute.length) {
        keys = byRoute;
        this.byRoute = true;
      }
    }

    if (keys.length === 0) {
      if (this.retries++ < RETRY_MAX) {
        this.retryTimer = setTimeout(() => this.resolve(), RETRY_MS);
        return this.show('searching');
      }
      return this.show('noKeys');
    }

    this.keys = keys;
    this.prefix = pagePrefix(keys)?.prefix ?? '';
    if (this.prefix !== previousPrefix) {
      this.selectedLine = null;
      this.selectedSnap = null;
      this.checked.clear();
      this.comments = new Map();
      this.loadComments();
    }
    this.subscribed = [...keys];
    subscribe(this.subscribed, this.onStateChange);
    this.message = null;
    this.renderAll();
  }

  private show(message: Message): void {
    this.message = message;
    this.renderAll();
  }

  private loadComments(): void {
    const page = this.snapshotPage();
    if (!page || !this.prefix) return;
    const prefix = this.prefix;
    void memberComments(page.project, page.page, prefix).then((found) => {
      if (this.prefix !== prefix || found.size === 0) return;
      this.comments = found;
      if (this.view === 'values') this.renderValues(new Set());
    });
  }

  /** Project + module + page of the page on screen, or null when its keys do not follow ui.<module>.<page>. */
  private snapshotPage(): ISnapshotPage | null {
    const pp = pagePrefix(this.keys);
    if (!pp) return null;
    const fromTag = projectOfTag(this.page?.tagName.toLowerCase() ?? '');
    const project = fromTag || siteProjectFromBoot((window as { collabBoot?: { projectId?: string | number; clientProjectId?: string | number } }).collabBoot);
    if (!project) return null;
    return { project, module: pp.module, page: pp.page };
  }

  // ─── DOM ───

  private build(): void {
    if (!document.getElementById(STYLE_ID)) {
      const style = el('style');
      style.id = STYLE_ID;
      style.textContent = STYLE;
      document.head.append(style);
    }
    const c = copy();
    const root = el('div');
    root.id = LAYER_ID;
    root.setAttribute('role', 'dialog');
    const dark = this.prefs.theme ? this.prefs.theme === 'dark' : document.documentElement.classList.contains('dark');
    root.classList.toggle('ps-dark', dark);

    // header
    const head = el('div', 'ps-head');
    const title = el('span', 'ps-title');
    this.titleText = el('span');
    this.titleSub = el('span', 'ps-sub');
    title.append(this.titleText, this.titleSub);
    this.snapCopyBtn = button('📷', c.snapCopy);
    this.snapCopyBtn.addEventListener('click', () => this.startSave());
    this.snapPasteBtn = button('📋', c.snapPaste);
    this.snapPasteBtn.addEventListener('click', () => this.setView(this.view === 'snapshots' ? 'values' : 'snapshots'));
    const theme = button('◐', c.theme);
    theme.addEventListener('click', () => {
      const next = !root.classList.contains('ps-dark');
      root.classList.toggle('ps-dark', next);
      this.prefs.theme = next ? 'dark' : 'light';
      writePrefs(this.prefs);
    });
    const expand = button('⤢', c.expand);
    expand.addEventListener('click', () => this.toggleSize());
    const close = button('✕', c.close);
    close.addEventListener('click', () => closePageStateWindow());
    head.append(title, this.snapCopyBtn, this.snapPasteBtn, theme, expand, close);
    head.addEventListener('pointerdown', (ev) => this.startDrag(ev));

    // banner
    this.bannerEl = el('div', 'ps-banner');
    this.bannerEl.hidden = true;

    // filter + tabs
    const bar = el('div', 'ps-bar');
    const input = el('input');
    input.type = 'search';
    input.placeholder = `🔍 ${c.filter}`;
    input.addEventListener('input', () => {
      this.filter = input.value;
      if (this.view === 'values') this.renderValues(new Set());
      else if (this.view === 'history') this.renderHistory();
    });
    this.valuesTab = button(c.values, '', 'ps-tab');
    this.valuesTab.addEventListener('click', () => this.setView('values'));
    this.historyTab = button(c.history, '', 'ps-tab');
    this.historyTab.addEventListener('click', () => this.setView('history'));
    this.copyAllBtn = button('⧉', c.copyAll);
    this.copyAllBtn.addEventListener('click', () => {
      void this.copy(copyAllText(this.keys, this.prefix, (key) => getState(key)));
    });
    this.reloadBtn = button('↻', c.reload);
    this.reloadBtn.addEventListener('click', () => this.onTabChange());
    this.clearBtn = button(c.clear);
    this.clearBtn.addEventListener('click', () => {
      this.historySince = Date.now() + 1;
      this.selectedLine = null;
      this.renderHistory();
    });
    bar.append(input, this.valuesTab, this.historyTab, this.copyAllBtn, this.reloadBtn, this.clearBtn);

    // name bar (save / rename)
    const nameBar = el('div', 'ps-bar');
    nameBar.hidden = true;
    const nameInput = el('input');
    nameInput.type = 'text';
    nameInput.placeholder = c.snapName;
    nameInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); this.confirmName(); }
      if (ev.key === 'Escape') { ev.preventDefault(); this.cancelName(); }
    });
    const saveBtn = button(c.save, '', 'ps-primary');
    saveBtn.addEventListener('click', () => this.confirmName());
    const cancelBtn = button(c.cancel);
    cancelBtn.addEventListener('click', () => this.cancelName());
    nameBar.append(nameInput, saveBtn, cancelBtn);

    const body = el('div', 'ps-body');
    body.addEventListener('click', (ev) => this.onBodyClick(ev));
    const detail = el('div', 'ps-detail');
    detail.hidden = true;

    root.append(head, this.bannerEl, bar, nameBar, body, detail);
    document.body.append(root);
    this.root = root;
    this.bar = bar;
    this.filterInput = input;
    this.nameBar = nameBar;
    this.nameInput = nameInput;
    this.body = body;
    this.detail = detail;

    this.placeWindow();
    this.sizeObserver = new ResizeObserver(() => this.rememberLater());
    this.sizeObserver.observe(root);
  }

  private setView(view: View): void {
    this.view = view;
    this.renderAll();
  }

  private renderAll(): void {
    this.renderTitle();
    this.renderBanner();
    this.renderChrome();
    if (this.view === 'values') this.renderValues(new Set());
    else if (this.view === 'history') this.renderHistory();
    else this.renderSnapshots();
  }

  private renderTitle(): void {
    if (!this.titleText || !this.titleSub) return;
    const c = copy();
    const pp = pagePrefix(this.keys);
    const tag = this.page?.tagName.toLowerCase() ?? '';
    this.titleText.textContent = pp ? `${c.title} · ${pp.module} › ${pp.page}` : (tag ? `${c.title} · ${tag}` : c.title);
    this.titleSub.textContent = this.byRoute ? `(${c.byRoute})` : '';
  }

  private renderBanner(): void {
    const node = this.bannerEl;
    if (!node) return;
    node.replaceChildren();
    node.hidden = !this.banner;
    if (!this.banner) return;
    const text = el('span', '', copy().banner(this.banner.name));
    const dismiss = button('✕', copy().close);
    dismiss.addEventListener('click', () => {
      this.banner = null;
      this.renderBanner();
    });
    node.append(text, dismiss);
  }

  private renderChrome(): void {
    const c = copy();
    const page = this.message ? null : this.snapshotPage();
    if (this.snapCopyBtn) {
      this.snapCopyBtn.disabled = !page;
      this.snapCopyBtn.title = page ? c.snapCopy : c.snapNoPage;
    }
    if (this.snapPasteBtn) {
      const count = page ? readSnapshots(browserSnapshotStorage(), page).list.length : 0;
      // Enabled with no snapshot too: the panel is also where a snapshot from the clipboard comes in.
      this.snapPasteBtn.disabled = !page;
      this.snapPasteBtn.title = !page ? c.snapNoPage : (count === 0 ? c.snapNone : c.snapPaste);
    }
    if (this.bar) this.bar.hidden = this.view === 'snapshots';
    this.valuesTab?.setAttribute('aria-pressed', String(this.view === 'values'));
    this.historyTab?.setAttribute('aria-pressed', String(this.view === 'history'));
    if (this.copyAllBtn) this.copyAllBtn.hidden = this.view !== 'values';
    if (this.reloadBtn) this.reloadBtn.hidden = this.view !== 'values';
    if (this.clearBtn) this.clearBtn.hidden = this.view !== 'history';
    if (this.detail && this.view !== 'history') this.detail.hidden = true;
  }

  private showMessage(text: string): boolean {
    if (!this.body) return true;
    if (!this.message) return false;
    this.body.append(el('div', 'ps-msg', text || copy()[this.message]));
    return true;
  }

  // ─── Values ───

  private renderValues(flash: ReadonlySet<string>): void {
    const body = this.body;
    if (!body) return;
    const c = copy();
    body.replaceChildren();
    this.nodeValues.clear();
    if (this.showMessage('')) return;
    const keys = filterKeys(this.keys, this.prefix, this.filter);
    if (keys.length === 0) {
      body.append(el('div', 'ps-msg', c.noMatch));
      return;
    }
    for (const key of keys) {
      const name = shortKey(key, this.prefix);
      this.renderNode(body, key, name, getState(key), 0, {
        fullKey: key,
        flash: flash.has(key),
        arrow: this.lastChanged === key,
      });
    }
  }

  private renderNode(
    parent: HTMLElement,
    id: string,
    name: string,
    value: unknown,
    depth: number,
    top?: { fullKey: string; flash: boolean; arrow: boolean },
  ): void {
    const c = copy();
    const summary = summarizeValue(value);
    const open = summary.expandable && this.expanded.has(id);
    this.nodeValues.set(id, value);

    const row = el('div', `ps-row${top ? ' ps-top' : ''}${top?.flash ? ' ps-flash' : ''}`);
    row.dataset.node = id;
    row.style.paddingLeft = `${8 + depth * 16}px`;
    const twisty = el('span', 'ps-twisty', summary.expandable ? (open ? '▾' : '▸') : '');
    twisty.dataset.toggle = '1';
    const label = el('span', 'ps-name', `${name}${top ? '' : ':'}`);
    if (top) {
      const comment = this.comments.get(name);
      label.title = `${top.fullKey}${comment ? `\n\n${comment}` : ''}\n\n${c.copyKey}`;
      label.dataset.copyKey = top.fullKey;
    } else if (summary.expandable) {
      label.dataset.toggle = '1';
    }
    const val = el('span', `ps-val ps-${summary.kind}`, summary.text);
    row.append(twisty, label, val);
    if (top && isStatusKey(name)) {
      row.append(el('span', `ps-dot ps-tone-${statusTone(value)}`));
    }
    if (top?.arrow) row.append(el('span', 'ps-arrow', '←'));
    const copyBtn = button('⧉', c.copyValue, 'ps-copy');
    copyBtn.dataset.copy = '1';
    row.append(copyBtn);
    parent.append(row);

    if (!open) return;
    const limit = this.limits.get(id) ?? CHILD_PAGE;
    const children = childEntries(value, limit);
    for (const child of children.entries) {
      this.renderNode(parent, `${id}\u0000${child.name}`, child.name, child.value, depth + 1);
    }
    if (children.rest > 0) {
      const more = button(c.more(children.rest), '', 'ps-more');
      more.dataset.more = id;
      more.style.marginLeft = `${8 + (depth + 1) * 16 + 18}px`;
      parent.append(more);
    }
  }

  // ─── History ───

  private renderHistory(): void {
    const body = this.body;
    if (!body) return;
    const c = copy();
    body.replaceChildren();
    if (this.showMessage('')) {
      if (this.detail) this.detail.hidden = true;
      return;
    }
    const language = lang();
    const all = pageHistory(managerHistory(), this.keys, this.historySince);
    const needle = this.filter.trim().toLowerCase();
    const lines = needle ? all.filter((line) => shortKey(line.key, this.prefix).toLowerCase().includes(needle)) : all;
    if (lines.length === 0) {
      body.append(el('div', 'ps-msg', all.length ? c.noMatch : c.noHistory));
    }
    for (const line of lines) {
      const row = el('div', `ps-row ps-hist${line.index === this.selectedLine ? ' ps-sel' : ''}`);
      row.dataset.line = String(line.index);
      row.append(el('span', 'ps-time', formatTime(line.timestamp)));
      row.append(el('span', 'ps-name', shortKey(line.key, this.prefix)));
      const before = line.hasPrevious ? summarizeValue(line.previous) : null;
      const after = summarizeValue(line.value);
      const val = el('span', 'ps-val');
      val.append(
        el('span', before ? `ps-${before.kind}` : 'ps-undefined', before ? before.text : c.none),
        document.createTextNode(' → '),
        el('span', `ps-${after.kind}`, after.text),
      );
      row.append(val);
      const note = line.hasPrevious ? changeNote(line.previous, line.value, language) : '';
      if (note) row.append(el('span', 'ps-note', `(${note})`));
      const pasted = pasteLabel(line, this.pasteMarks);
      if (pasted) row.append(el('span', 'ps-badge ps-badge-paste', c.pasted(pasted)));
      else if (line.system) row.append(el('span', 'ps-badge', c.system));
      body.append(row);
    }
    this.renderDetail(lines.find((line) => line.index === this.selectedLine) ?? null);
  }

  private renderDetail(line: { previous: unknown; hasPrevious: boolean; value: unknown; key: string } | null): void {
    const detail = this.detail;
    if (!detail) return;
    detail.replaceChildren();
    detail.hidden = !line;
    if (!line) return;
    const c = copy();
    const side = (label: string, text: string) => {
      const box = el('div');
      box.append(el('strong', '', label), el('pre', '', text));
      return box;
    };
    detail.append(
      side(c.before, line.hasPrevious ? copyText(line.previous) : c.none),
      side(c.after, copyText(line.value)),
    );
  }

  // ─── Snapshots ───

  private storageList(page: ISnapshotPage): { list: ISnapshot[]; ok: boolean } {
    return readSnapshots(browserSnapshotStorage(), page);
  }

  private startSave(): void {
    const page = this.snapshotPage();
    if (!page || !this.nameBar || !this.nameInput) return;
    this.nameMode = 'save';
    this.nameBar.hidden = false;
    this.nameInput.value = defaultSnapshotName(page.page, new Date());
    this.nameInput.focus();
    this.nameInput.select();
  }

  private startRename(): void {
    const page = this.snapshotPage();
    if (!page || !this.selectedSnap || !this.nameBar || !this.nameInput) return;
    const snap = this.storageList(page).list.find((item) => item.id === this.selectedSnap);
    if (!snap) return;
    this.nameMode = 'rename';
    this.nameBar.hidden = false;
    this.nameInput.value = snap.name;
    this.nameInput.focus();
    this.nameInput.select();
  }

  private cancelName(): void {
    this.nameMode = null;
    if (this.nameBar) this.nameBar.hidden = true;
  }

  private confirmName(): void {
    const mode = this.nameMode;
    const name = this.nameInput?.value ?? '';
    this.cancelName();
    if (mode === 'save') void this.saveSnapshot(name);
    else if (mode === 'rename') this.renameSelected(name);
  }

  private async saveSnapshot(name: string): Promise<void> {
    const c = copy();
    const page = this.snapshotPage();
    if (!page) return;
    const storage = browserSnapshotStorage();
    const { snapshot, skipped } = buildSnapshot({
      page,
      name,
      href: `${window.location.pathname}${window.location.search}${window.location.hash}`,
      now: new Date(),
      entries: this.keys.map((key) => [key, getState(key)] as const),
    });
    const lines = skipped.map((item) => c.skipped(shortKey(item.key, this.prefix), item.reason));
    const size = formatBytes(snapshotBytes(snapshot), lang());
    const current = this.storageList(page);
    if (!current.ok) {
      lines.unshift(c.storageOff);
    } else {
      const written = writeSnapshots(storage, page, addSnapshot(current.list, snapshot));
      if (written.ok) {
        lines.unshift(c.saved(Object.keys(snapshot.keys).length, size));
        this.selectedSnap = snapshot.id;
        this.checked = this.defaultChecked(snapshot);
      } else {
        lines.unshift(c.saveFailed(size));
        console.error(`[pageState] snapshot was not saved: ${size}, storage refused`);
      }
    }
    // The clipboard copy is for sending the snapshot to someone else; a failure there is not fatal.
    await writeClipboard(JSON.stringify(snapshot, null, 2));
    this.toast(lines.join('\n'), lines.length > 1 ? 5000 : 2000);
    this.renderChrome();
    if (this.view === 'snapshots') this.renderSnapshots();
  }

  private renameSelected(name: string): void {
    const page = this.snapshotPage();
    if (!page || !this.selectedSnap) return;
    const current = this.storageList(page);
    if (!writeSnapshots(browserSnapshotStorage(), page, renameSnapshot(current.list, this.selectedSnap, name)).ok) {
      this.toast(copy().storageOff, 3000);
    }
    this.renderSnapshots();
  }

  private defaultChecked(snapshot: ISnapshot): Set<string> {
    const split = splitSnapshotKeys(snapshot, this.keys);
    return new Set(split.present.filter((key) => checkedByDefault(key)));
  }

  private selectSnapshot(id: string, list: readonly ISnapshot[]): void {
    const snap = list.find((item) => item.id === id);
    if (!snap) return;
    this.selectedSnap = id;
    this.checked = this.defaultChecked(snap);
  }

  private renderSnapshots(): void {
    const body = this.body;
    if (!body) return;
    body.replaceChildren();
    if (this.showMessage('')) return;
    const c = copy();
    const page = this.snapshotPage();
    if (!page) {
      body.append(el('div', 'ps-msg', c.snapNoPage));
      return;
    }
    const storage = browserSnapshotStorage();
    const { list, ok } = this.storageList(page);
    if (!ok) body.append(el('div', 'ps-msg', c.storageOff));
    if (this.selectedSnap && !list.some((item) => item.id === this.selectedSnap)) this.selectedSnap = null;
    if (!this.selectedSnap && list.length) this.selectSnapshot(list[0].id, list);
    const selected = list.find((item) => item.id === this.selectedSnap) ?? null;

    // list
    const head = el('div', 'ps-section');
    const pageBytes = list.reduce((sum, item) => sum + snapshotBytes(item), 0);
    head.append(
      el('h4', '', `${c.snapTitle} · ${page.module} › ${page.page}`),
      el('div', 'ps-hint', c.snapCount(list.length, formatBytes(pageBytes, lang()), formatBytes(projectSnapshotBytes(storage, page.project), lang()))),
    );
    if (list.length === 0 && ok) head.append(el('div', 'ps-msg', c.snapNone));
    for (const snap of list) {
      const row = el('label', 'ps-snap');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'ps-snap';
      radio.checked = snap.id === this.selectedSnap;
      radio.addEventListener('change', () => {
        this.selectSnapshot(snap.id, list);
        this.renderSnapshots();
      });
      row.title = snap.href;
      row.append(radio, el('span', '', snap.name), el('span', 'ps-meta', `${shortDate(snap.createdAt)} · ${c.snapKeys(Object.keys(snap.keys).length)} · ${formatBytes(snapshotBytes(snap), lang())}`));
      head.append(row);
    }
    body.append(head);

    // keys of the selected snapshot
    if (selected) {
      const split = splitSnapshotKeys(selected, this.keys);
      const keysBox = el('div', 'ps-section');
      keysBox.append(el('h4', '', c.keysToPaste), el('div', 'ps-hint', c.keysHint));
      const wrap = el('div', 'ps-keys');
      for (const key of split.present) {
        const label = el('label');
        const box = el('input');
        box.type = 'checkbox';
        box.checked = this.checked.has(key);
        box.addEventListener('change', () => {
          if (box.checked) this.checked.add(key);
          else this.checked.delete(key);
        });
        label.title = key;
        label.append(box, document.createTextNode(` ${shortKey(key, this.prefix)}`));
        wrap.append(label);
      }
      for (const key of split.missing) {
        const label = el('label', 'ps-missing', `☐ ${shortKey(key, this.prefix)}`);
        label.title = `${key} — ${c.missingHint}`;
        wrap.append(label);
      }
      keysBox.append(wrap);
      body.append(keysBox);
    }

    // actions
    const actions = el('div', 'ps-actions');
    const back = button(c.back);
    back.addEventListener('click', () => this.setView('values'));
    const fromClipboard = button(c.fromClipboard);
    fromClipboard.addEventListener('click', () => { void this.pasteFromClipboard(); });
    const gap = el('span', 'ps-gap');
    const remove = button(c.remove);
    remove.disabled = !selected;
    remove.addEventListener('click', () => {
      if (!selected || !window.confirm(c.confirmRemove(selected.name))) return;
      writeSnapshots(storage, page, removeSnapshot(this.storageList(page).list, selected.id));
      this.selectedSnap = null;
      this.renderChrome();
      this.renderSnapshots();
    });
    const rename = button(c.rename);
    rename.disabled = !selected;
    rename.addEventListener('click', () => this.startRename());
    const paste = button(c.paste, '', 'ps-primary');
    paste.disabled = !selected;
    paste.addEventListener('click', () => { if (selected) this.applySnapshot(selected); });
    actions.append(back, fromClipboard, gap, remove, rename, paste);
    body.append(actions);

    const footer = el('div', 'ps-actions');
    const removePage = button(c.removeAllPage, '', 'ps-danger');
    removePage.disabled = list.length === 0;
    removePage.addEventListener('click', () => {
      if (!window.confirm(c.confirmRemovePage)) return;
      writeSnapshots(storage, page, []);
      this.selectedSnap = null;
      this.renderChrome();
      this.renderSnapshots();
    });
    const removeProject = button(c.removeAllProject, '', 'ps-danger');
    removeProject.addEventListener('click', () => {
      if (!window.confirm(c.confirmRemoveProject(page.project))) return;
      if (removeProjectSnapshots(storage, page.project) < 0) this.toast(c.storageOff, 3000);
      this.selectedSnap = null;
      this.renderChrome();
      this.renderSnapshots();
    });
    footer.append(removePage, removeProject);
    body.append(footer);
  }

  private async pasteFromClipboard(): Promise<void> {
    const c = copy();
    const page = this.snapshotPage();
    if (!page) return;
    const text = await readClipboard();
    if (text === null) {
      this.toast(c.clipboardOff, 3000);
      return;
    }
    const snapshot = parseSnapshotText(text);
    if (!snapshot) {
      this.toast(c.clipboardInvalid, 3000);
      return;
    }
    if (!samePage(snapshot, page)) {
      this.toast(c.clipboardOtherPage(`${snapshot.project} · ${snapshot.module} › ${snapshot.page}`), 4000);
      return;
    }
    const current = this.storageList(page);
    const written = writeSnapshots(browserSnapshotStorage(), page, addSnapshot(current.list, snapshot));
    if (!written.ok) {
      this.toast(c.saveFailed(formatBytes(written.bytes, lang())), 4000);
      return;
    }
    this.selectedSnap = snapshot.id;
    this.checked = this.defaultChecked(snapshot);
    this.toast(c.clipboardAdded(snapshot.name), 3000);
    this.renderChrome();
    this.renderSnapshots();
  }

  /**
   * Writes the checked keys that still exist on the page, as system changes. The pages already react:
   * their `shared` gets the notification, sets its fields and redraws.
   */
  private applySnapshot(snapshot: ISnapshot): void {
    const c = copy();
    const split = splitSnapshotKeys(snapshot, this.keys);
    const keys = split.present.filter((key) => this.checked.has(key));
    if (keys.length === 0) {
      this.toast(c.nothingChecked, 2000);
      return;
    }
    // Fresh copies: two pastes of the same snapshot must not share objects with each other or with it.
    const values = JSON.parse(JSON.stringify(snapshot.keys)) as Record<string, unknown>;
    const start = Date.now();
    this.pasting = true;
    try {
      for (const key of keys) setState(key, values[key], true);
    } catch (error) {
      console.error('[pageState] snapshot paste failed', error);
    } finally {
      this.pasting = false;
    }
    this.pasteMarks.push({ name: snapshot.name, keys, start, end: Date.now() });
    if (this.pasteMarks.length > 50) this.pasteMarks.shift();
    this.banner = { name: snapshot.name, keys: new Set(keys), page: this.page };
    if (split.missing.length) {
      const names = split.missing.map((key) => shortKey(key, this.prefix)).join(', ');
      this.toast(c.appliedMissing(split.missing.length, names), 5000);
    }
    this.setView('values');
  }

  // ─── Clicks ───

  private onBodyClick(ev: MouseEvent): void {
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    if (this.view === 'history') {
      const line = target.closest<HTMLElement>('[data-line]');
      if (!line?.dataset.line) return;
      const index = Number(line.dataset.line);
      this.selectedLine = this.selectedLine === index ? null : index;
      this.renderHistory();
      return;
    }
    if (this.view !== 'values') return;
    const more = target.closest<HTMLElement>('[data-more]');
    if (more?.dataset.more) {
      const id = more.dataset.more;
      this.limits.set(id, (this.limits.get(id) ?? CHILD_PAGE) + CHILD_PAGE);
      this.renderValues(new Set());
      return;
    }
    const row = target.closest<HTMLElement>('[data-node]');
    const id = row?.dataset.node;
    if (!row || !id) return;
    if (target.closest('[data-copy]')) {
      void this.copy(copyText(this.nodeValues.get(id)));
      return;
    }
    const keyEl = target.closest<HTMLElement>('[data-copy-key]');
    if (keyEl?.dataset.copyKey) {
      void this.copy(keyEl.dataset.copyKey);
      return;
    }
    if (target.closest('[data-toggle]') && summarizeValue(this.nodeValues.get(id)).expandable) {
      if (this.expanded.has(id)) this.expanded.delete(id);
      else this.expanded.add(id);
      this.renderValues(new Set());
    }
  }

  private async copy(text: string): Promise<void> {
    const ok = await writeClipboard(text);
    const c = copy();
    this.toast(ok ? c.copied : c.copyFailed, 1200);
  }

  private toast(text: string, ms: number): void {
    if (!this.root) return;
    this.root.querySelector('.ps-toast')?.remove();
    const node = el('div', 'ps-toast', text);
    node.addEventListener('click', () => node.remove());
    this.root.append(node);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => node.remove(), ms);
  }

  // ─── Position and size ───

  private placeWindow(): void {
    if (this.root) placeWindow(this.root, this.prefs, COMPACT, MIN);
  }

  private moveTo(left: number, top: number): void {
    if (this.root) moveWindowTo(this.root, left, top, COMPACT);
  }

  private startDrag(ev: PointerEvent): void {
    if (this.root) startWindowDrag(this.root, ev, COMPACT, () => this.rememberLater());
  }

  private toggleSize(): void {
    const root = this.root;
    if (!root) return;
    const big = { width: Math.round(window.innerWidth / 2), height: Math.round(window.innerHeight * 0.7) };
    const isBig = root.offsetWidth >= big.width - 4;
    const next = isBig ? COMPACT : big;
    root.style.width = `${next.width}px`;
    root.style.height = `${next.height}px`;
    // Grow toward the top-left so the window stays on screen from where it is.
    const rect = root.getBoundingClientRect();
    this.moveTo(Math.min(rect.left, window.innerWidth - next.width - 16), Math.min(rect.top, window.innerHeight - next.height - 16));
    this.rememberLater();
  }

  private rememberLater(): void {
    if (this.prefsTimer) clearTimeout(this.prefsTimer);
    this.prefsTimer = setTimeout(() => {
      if (!this.root) return;
      this.prefs = prefsFromRect(this.root, this.prefs);
      writePrefs(this.prefs);
    }, 300);
  }
}

// ─── Toggle ─────────────────────────────────────────────────────────────────

let current: PageStateWindow | null = null;

function closePageStateWindow(): void {
  current?.close();
  current = null;
}

export function togglePageStateWindow(): void {
  if (current) {
    closePageStateWindow();
    return;
  }
  current = new PageStateWindow();
  current.open();
  current.focusFilter();
}
