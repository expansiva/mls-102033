/// <mls fileReference="_102033_/l2/cbe/pageState/pageStateKeys.ts" enhancement="_blank" />
// Page state window (collabMyFiles/statePaginaIdeia.md): the PURE part. Which state keys belong to the
// page on screen, how a value is summarized and opened as a tree, how it is copied. No DOM, no
// collabState import: the window (pageStateWindow.ts) passes in what it read.

/**
 * A subscription key of the collabState manager is `<prefix>;<path>` (`;ui.x.y`, `name/0;ui.x.y`,
 * `*id;ui.x.y`). The path is what `getState` reads.
 */
export function stateKeyPath(mapKey: string): string {
  const at = mapKey.indexOf(';');
  return at < 0 ? mapKey : mapKey.slice(at + 1);
}

/** The manager's subscription map, or null when it is not there (or not a Map: the field is private). */
export function readComponentMap(manager: unknown): ReadonlyMap<string, ReadonlySet<unknown>> | null {
  if (!manager || typeof manager !== 'object') return null;
  const map = (manager as { componentMap?: unknown }).componentMap;
  return map instanceof Map ? map as ReadonlyMap<string, ReadonlySet<unknown>> : null;
}

/** The state paths `subscriber` is subscribed to, sorted, without repeats. Does not depend on names. */
export function subscribedKeys(map: ReadonlyMap<string, ReadonlySet<unknown>>, subscriber: unknown): string[] {
  const keys = new Set<string>();
  for (const [mapKey, subscribers] of map) {
    if (!subscribers || typeof subscribers.has !== 'function' || !subscribers.has(subscriber)) continue;
    const path = stateKeyPath(mapKey);
    if (path) keys.add(path);
  }
  return [...keys].sort();
}

export interface IPagePrefix {
  /** `ui.<module>.<page>.` */
  prefix: string;
  module: string;
  page: string;
}

/** The `ui.<module>.<page>.` the keys share, or null when they do not all share one. */
export function pagePrefix(keys: readonly string[]): IPagePrefix | null {
  if (keys.length === 0) return null;
  const parts = keys[0].split('.');
  if (parts.length < 4 || parts[0] !== 'ui' || !parts[1] || !parts[2]) return null;
  const prefix = `ui.${parts[1]}.${parts[2]}.`;
  if (!keys.every((key) => key.startsWith(prefix) && key.length > prefix.length)) return null;
  return { prefix, module: parts[1], page: parts[2] };
}

/** The key as the window shows it: without the page prefix. */
export function shortKey(key: string, prefix: string): string {
  return prefix && key.startsWith(prefix) && key.length > prefix.length ? key.slice(prefix.length) : key;
}

/**
 * Plan B, when the page element is subscribed to nothing: the `ui.<module>.<page>.` taken from the
 * route (`/<module>/<page>/...`). Null when the route has fewer than two segments.
 */
export function routePrefix(pathname: string): string | null {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  return `ui.${parts[0]}.${parts[1]}.`;
}

/** The keys stored under `prefix` (`ui.a.b.`) in the state root, sorted. Empty when nothing is there. */
export function keysUnderPrefix(root: unknown, prefix: string): string[] {
  const path = prefix.replace(/\.$/u, '').split('.').filter(Boolean);
  let node: unknown = root;
  for (const part of path) {
    if (!node || typeof node !== 'object') return [];
    node = (node as Record<string, unknown>)[part];
  }
  if (!node || typeof node !== 'object' || Array.isArray(node)) return [];
  return Object.keys(node).sort().map((name) => `${prefix}${name}`);
}

/** Keeps the keys whose short name contains `filter` (case ignored). Empty filter keeps all. */
export function filterKeys(keys: readonly string[], prefix: string, filter: string): string[] {
  const needle = filter.trim().toLowerCase();
  if (!needle) return [...keys];
  return keys.filter((key) => shortKey(key, prefix).toLowerCase().includes(needle));
}

// ─── Values ─────────────────────────────────────────────────────────────────

export type ValueKind = 'string' | 'number' | 'boolean' | 'null' | 'undefined' | 'array' | 'object' | 'other';

export interface IValueSummary {
  kind: ValueKind;
  /** What the row shows: `"text"`, `12`, `Array(12)`, `Object`. */
  text: string;
  /** True when the value can be opened (a non-empty list or object). */
  expandable: boolean;
}

const MAX_TEXT = 120;

function clip(text: string): string {
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text;
}

export function summarizeValue(value: unknown): IValueSummary {
  if (value === null) return { kind: 'null', text: 'null', expandable: false };
  if (value === undefined) return { kind: 'undefined', text: 'undefined', expandable: false };
  if (typeof value === 'string') return { kind: 'string', text: clip(JSON.stringify(value)), expandable: false };
  if (typeof value === 'number' || typeof value === 'bigint') return { kind: 'number', text: String(value), expandable: false };
  if (typeof value === 'boolean') return { kind: 'boolean', text: String(value), expandable: false };
  if (Array.isArray(value)) return { kind: 'array', text: `Array(${value.length})`, expandable: value.length > 0 };
  if (value instanceof Date) return { kind: 'other', text: Number.isNaN(value.getTime()) ? 'Date(invalid)' : value.toISOString(), expandable: false };
  if (typeof value === 'object') {
    const name = (value as object).constructor?.name;
    const label = name && name !== 'Object' ? name : 'Object';
    return { kind: 'object', text: label, expandable: Object.keys(value as object).length > 0 };
  }
  if (typeof value === 'function') return { kind: 'other', text: 'ƒ()', expandable: false };
  return { kind: 'other', text: clip(String(value)), expandable: false };
}

export interface IChildEntries {
  entries: Array<{ name: string; value: unknown }>;
  /** Children left out by the limit. */
  rest: number;
}

/** The first `limit` children of a list or object (list indexes as names). */
export function childEntries(value: unknown, limit: number): IChildEntries {
  if (!value || typeof value !== 'object') return { entries: [], rest: 0 };
  const names = Array.isArray(value) ? value.map((_, i) => String(i)) : Object.keys(value as object);
  const shown = names.slice(0, Math.max(0, limit));
  return {
    entries: shown.map((name) => ({ name, value: (value as Record<string, unknown>)[name] })),
    rest: names.length - shown.length,
  };
}

/** Values of keys named `…Status` get a colored dot. */
export function isStatusKey(name: string): boolean {
  return /Status$/u.test(name);
}

export type StatusTone = 'idle' | 'loading' | 'success' | 'error' | 'other';

export function statusTone(value: unknown): StatusTone {
  if (value === 'idle' || value === 'loading' || value === 'success' || value === 'error') return value;
  return 'other';
}

/** JSON for copying. A cycle or a value JSON cannot hold is written as a marker, never a throw. */
export function copyText(value: unknown): string {
  if (value === undefined) return 'undefined';
  const seen = new WeakSet<object>();
  try {
    return JSON.stringify(value, (_key, item: unknown) => {
      if (typeof item === 'bigint') return item.toString();
      if (typeof item === 'function') return '[function]';
      if (item && typeof item === 'object') {
        if (seen.has(item)) return '[cycle]';
        seen.add(item);
      }
      return item;
    }, 2) ?? 'undefined';
  } catch {
    return String(value);
  }
}

/** Every key and its value, as one object keyed by the short name, for "copy all". */
export function copyAllText(keys: readonly string[], prefix: string, read: (key: string) => unknown): string {
  const all: Record<string, unknown> = {};
  for (const key of keys) all[shortKey(key, prefix)] = read(key);
  return copyText(all);
}

// ─── History (phase 2) ──────────────────────────────────────────────────────

export interface IHistoryEntryLike {
  timestamp: number;
  system: boolean;
  key: string;
  value: unknown;
}

export interface IPageHistoryLine {
  /** Position in the manager history: stable id while the window is open. */
  index: number;
  timestamp: number;
  system: boolean;
  /** Full key written (a page key, or a path inside one). */
  key: string;
  previous: unknown;
  /** False when the history has no earlier write of this key. */
  hasPrevious: boolean;
  value: unknown;
}

function belongsTo(key: string, pageKeys: ReadonlySet<string>): boolean {
  if (pageKeys.has(key)) return true;
  for (const pageKey of pageKeys) {
    if (key.startsWith(`${pageKey}.`) || key.startsWith(`${pageKey}[`)) return true;
  }
  return false;
}

/**
 * The writes of the page keys (or of paths inside them), newest first, each with the value the same
 * key had before. Writes older than `since` are hidden ("Limpar"); at most `limit` lines.
 */
export function pageHistory(
  history: readonly IHistoryEntryLike[],
  pageKeys: readonly string[],
  since = 0,
  limit = 500,
): IPageHistoryLine[] {
  const keys = new Set(pageKeys);
  const last = new Map<string, unknown>();
  const lines: IPageHistoryLine[] = [];
  history.forEach((entry, index) => {
    if (!entry || typeof entry.key !== 'string' || !belongsTo(entry.key, keys)) return;
    const hasPrevious = last.has(entry.key);
    const previous = last.get(entry.key);
    last.set(entry.key, entry.value);
    if (entry.timestamp < since) return;
    lines.push({
      index,
      timestamp: entry.timestamp,
      system: Boolean(entry.system),
      key: entry.key,
      previous,
      hasPrevious,
      value: entry.value,
    });
  });
  lines.reverse();
  return lines.length > limit ? lines.slice(0, limit) : lines;
}

function sameJson(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return a === b;
  }
}

/** A short note on what changed inside a list of the same size: `1 item mudou` / `1 item changed`. */
export function changeNote(previous: unknown, value: unknown, language = 'en'): string {
  if (!Array.isArray(previous) || !Array.isArray(value) || previous.length !== value.length) return '';
  let changed = 0;
  for (let i = 0; i < value.length; i++) if (!sameJson(previous[i], value[i])) changed++;
  const pt = language.toLowerCase().startsWith('pt');
  if (changed === 0) return pt ? 'sem mudança' : 'no change';
  if (pt) return `${changed} ${changed === 1 ? 'item mudou' : 'itens mudaram'}`;
  return `${changed} ${changed === 1 ? 'item changed' : 'items changed'}`;
}

/** `14:02:31.204` */
export function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const p = (n: number, size = 2) => String(n).padStart(size, '0');
  return `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}.${p(date.getMilliseconds(), 3)}`;
}

/** What the window wrote by "Colar": which keys, when, under which snapshot name. */
export interface IPasteMark {
  name: string;
  keys: readonly string[];
  start: number;
  end: number;
}

/** The snapshot name when the line is a write made by "Colar", else null. */
export function pasteLabel(line: { timestamp: number; system: boolean; key: string }, marks: readonly IPasteMark[]): string | null {
  if (!line.system) return null;
  for (let i = marks.length - 1; i >= 0; i--) {
    const mark = marks[i];
    if (line.timestamp < mark.start || line.timestamp > mark.end) continue;
    if (mark.keys.includes(line.key)) return mark.name;
  }
  return null;
}

// ─── Member comments (phase 3) ──────────────────────────────────────────────

/**
 * The member comments a generated `shared` declares: `/** state <member> — <text> *\/`.
 * Returns member → text; empty when the source has none.
 */
export function parseMemberComments(source: string): Map<string, string> {
  const comments = new Map<string, string>();
  const pattern = /\/\*\*\s*state\s+([A-Za-z_$][\w$]*)\s+[—–-]\s+([\s\S]*?)\s*\*\//gu;
  for (const match of source.matchAll(pattern)) {
    const text = match[2].replace(/\s*\n\s*\*?\s*/gu, ' ').trim();
    if (text && !comments.has(match[1])) comments.set(match[1], text);
  }
  return comments;
}

/** The project a page tag belongs to (`…-102047`), or 0. */
export function projectOfTag(tag: string): number {
  const match = /-(\d{6,})$/u.exec(tag);
  return match ? Number(match[1]) : 0;
}
