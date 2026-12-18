/// <mls fileReference="_102033_/l2/cbe/floatingWindow.ts" enhancement="_blank" />
// What the studio's floating windows share (pageState/pageStateWindow.ts, pageAbout/pageAboutWindow.ts):
// where the page on screen is, studio mode, small DOM helpers, and the fixed layer's place, drag and
// remembered position. Each window keeps its own look and its own localStorage key.
//
// The layer always goes on document.body, never inside the page region: the shell remounts the screen
// when something is put between the region host and the page element (studioEditSlot.ts).

// ─── Environment ────────────────────────────────────────────────────────────

export function studioShell(): Element | null {
  return document.querySelector('collab-aura-shell');
}

export function isStudioMode(): boolean {
  return studioShell()?.getAttribute('data-studio-mode') === 'true';
}

/** The host of the nav3 tab on screen; the app region host while the tab's element is not there yet. */
export function activeHost(): HTMLElement | null {
  const nav = window.collabRuntimeNav3;
  const active = nav?.activeTabElement?.();
  if (active instanceof HTMLElement) return active;
  if (nav && nav.activeTab() !== 'app') return null;
  return document.querySelector('[data-region-host="content"]');
}

export function pageLang(): string {
  return document.documentElement?.lang || 'en';
}

export function isPortuguese(): boolean {
  return pageLang().toLowerCase().startsWith('pt');
}

export async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function button(text: string, title = '', className = ''): HTMLButtonElement {
  const node = el('button', className, text);
  node.type = 'button';
  if (title) node.title = title;
  return node;
}

// ─── Remembered position, size and theme ───────────────────────────────────

export interface IWindowPrefs {
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  theme?: 'light' | 'dark';
}

export function readWindowPrefs(storageKey: string): IWindowPrefs {
  try {
    const raw = localStorage.getItem(storageKey);
    const data: unknown = raw ? JSON.parse(raw) : null;
    if (!data || typeof data !== 'object') return {};
    const record = data as Record<string, unknown>;
    const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
    return {
      left: num(record.left),
      top: num(record.top),
      width: num(record.width),
      height: num(record.height),
      theme: record.theme === 'dark' || record.theme === 'light' ? record.theme : undefined,
    };
  } catch {
    return {};
  }
}

export function writeWindowPrefs(storageKey: string, prefs: IWindowPrefs): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(prefs));
  } catch {
    // storage unavailable: the window just opens at the default place next time
  }
}

// ─── Place and drag ─────────────────────────────────────────────────────────

export interface IWindowSize {
  width: number;
  height: number;
}

/** Keeps the header reachable: the window never leaves the viewport. */
export function moveWindowTo(root: HTMLElement, left: number, top: number, fallback: IWindowSize): void {
  const width = root.offsetWidth || fallback.width;
  const height = root.offsetHeight || fallback.height;
  const x = Math.max(0, Math.min(left, window.innerWidth - Math.min(width, window.innerWidth)));
  const y = Math.max(0, Math.min(top, window.innerHeight - Math.min(height, window.innerHeight)));
  root.style.left = `${x}px`;
  root.style.top = `${y}px`;
}

/**
 * Size and place from the remembered prefs. Without prefs: `compact` size, at the right edge;
 * `corner` says whether it starts at the bottom (pageState) or the top (pageAbout).
 */
export function placeWindow(root: HTMLElement, prefs: IWindowPrefs, compact: IWindowSize, min: IWindowSize, corner: 'bottom' | 'top' = 'bottom'): void {
  const width = Math.max(min.width, Math.min(prefs.width ?? compact.width, window.innerWidth));
  const height = Math.max(min.height, Math.min(prefs.height ?? compact.height, window.innerHeight));
  root.style.width = `${width}px`;
  root.style.height = `${height}px`;
  const left = prefs.left ?? window.innerWidth - width - 16;
  const top = prefs.top ?? (corner === 'bottom' ? window.innerHeight - height - 16 : 64);
  moveWindowTo(root, left, top, compact);
}

/** Drags the window by its header; buttons inside the header still click. `onEnd` runs on release. */
export function startWindowDrag(root: HTMLElement, ev: PointerEvent, fallback: IWindowSize, onEnd: () => void): void {
  if (ev.button !== 0 || (ev.target instanceof Element && ev.target.closest('button,input,select,textarea'))) return;
  ev.preventDefault();
  const rect = root.getBoundingClientRect();
  const dx = ev.clientX - rect.left;
  const dy = ev.clientY - rect.top;
  const move = (e: PointerEvent) => moveWindowTo(root, e.clientX - dx, e.clientY - dy, fallback);
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    onEnd();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

/** The prefs with the window's current place and size. */
export function prefsFromRect(root: HTMLElement, prefs: IWindowPrefs): IWindowPrefs {
  const rect = root.getBoundingClientRect();
  return {
    ...prefs,
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}
