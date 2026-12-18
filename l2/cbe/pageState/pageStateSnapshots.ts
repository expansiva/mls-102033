/// <mls fileReference="_102033_/l2/cbe/pageState/pageStateSnapshots.ts" enhancement="_blank" />
// Page state window (collabMyFiles/statePaginaIdeia.md), "Retratos do state": the PURE part. Building
// a snapshot of the page keys, keeping a list per page in localStorage (every access in try/catch),
// checking a snapshot belongs to the page on screen, and which keys can still be applied.
//
// A page is project + module + page, WITHOUT route params: /x/detalhe/42 and /x/detalhe/7 share
// their snapshots. The full href is kept only as information.

export const SNAPSHOT_VERSION = 1;

export interface ISnapshotPage {
  project: number;
  module: string;
  page: string;
}

export interface ISnapshot extends ISnapshotPage {
  id: string;
  version: number;
  name: string;
  createdAt: string;
  href: string;
  /** Full state key → value, as JSON can hold it. */
  keys: Record<string, unknown>;
}

/** The subset of Storage the snapshots use. Lets the tests pass a fake, or a throwing one. */
export interface ISnapshotStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

export function snapshotStorageKey(page: ISnapshotPage): string {
  return `collab:pageState:${page.project}:${page.module}:${page.page}`;
}

function projectStoragePrefix(project: number): string {
  return `collab:pageState:${project}:`;
}

export function samePage(a: ISnapshotPage, b: ISnapshotPage): boolean {
  return a.project === b.project && a.module === b.module && a.page === b.page;
}

// ─── JSON safety ────────────────────────────────────────────────────────────

/**
 * Why a value cannot be kept as JSON, or null when it can. JSON.stringify does not fail on a Map or a
 * Set (they become `{}`), so they are looked for. A Date is accepted: it becomes text.
 */
export function jsonProblem(value: unknown): string | null {
  const seen = new WeakSet<object>();
  const visit = (item: unknown): string | null => {
    if (item === null || item === undefined) return null;
    const type = typeof item;
    if (type === 'function') return 'function';
    if (type === 'symbol') return 'symbol';
    if (type === 'bigint') return 'bigint';
    if (type === 'number') return Number.isFinite(item as number) ? null : 'number';
    if (type !== 'object') return null;
    if (item instanceof Date) return null;
    if (item instanceof Map) return 'Map';
    if (item instanceof Set) return 'Set';
    if (seen.has(item as object)) return 'cycle';
    seen.add(item as object);
    const children = Array.isArray(item) ? item : Object.values(item as object);
    for (const child of children) {
      const problem = visit(child);
      if (problem) return problem;
    }
    seen.delete(item as object);
    return null;
  };
  return visit(value);
}

// ─── Building ───────────────────────────────────────────────────────────────

export interface IBuildResult {
  snapshot: ISnapshot;
  /** Keys left out because their value cannot be kept as JSON, with the reason. */
  skipped: Array<{ key: string; reason: string }>;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** `inicio · 14:02` */
export function defaultSnapshotName(page: string, date: Date): string {
  return `${page} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function newSnapshotId(random: () => number = Math.random): string {
  let id = '';
  for (let i = 0; i < 8; i++) id += Math.floor(random() * 16).toString(16);
  return `snap_${id}`;
}

/** A snapshot of the given keys. `undefined` values are left out (JSON cannot hold them). */
export function buildSnapshot(input: {
  page: ISnapshotPage;
  name: string;
  href: string;
  now: Date;
  id?: string;
  entries: ReadonlyArray<readonly [string, unknown]>;
}): IBuildResult {
  const keys: Record<string, unknown> = {};
  const skipped: Array<{ key: string; reason: string }> = [];
  for (const [key, value] of input.entries) {
    if (value === undefined) continue;
    const problem = jsonProblem(value);
    if (problem) {
      skipped.push({ key, reason: problem });
      continue;
    }
    keys[key] = JSON.parse(JSON.stringify(value));
  }
  return {
    snapshot: {
      id: input.id ?? newSnapshotId(),
      version: SNAPSHOT_VERSION,
      name: input.name.trim() || defaultSnapshotName(input.page.page, input.now),
      createdAt: input.now.toISOString(),
      project: input.page.project,
      module: input.page.module,
      page: input.page.page,
      href: input.href,
      keys,
    },
    skipped,
  };
}

// ─── Parsing ────────────────────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** One snapshot from untrusted JSON (storage edited by hand, the clipboard). */
export function parseSnapshot(value: unknown): ISnapshot | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.project !== 'number' || typeof value.module !== 'string' || typeof value.page !== 'string') return undefined;
  if (!value.module || !value.page || !isRecord(value.keys)) return undefined;
  const createdAt = typeof value.createdAt === 'string' ? value.createdAt : new Date(0).toISOString();
  return {
    id: typeof value.id === 'string' && value.id ? value.id : newSnapshotId(),
    version: typeof value.version === 'number' ? value.version : SNAPSHOT_VERSION,
    name: typeof value.name === 'string' && value.name.trim() ? value.name : value.page,
    createdAt,
    project: value.project,
    module: value.module,
    page: value.page,
    href: typeof value.href === 'string' ? value.href : '',
    keys: value.keys,
  };
}

/** A snapshot from text (the clipboard). Undefined when it is not JSON or not a snapshot. */
export function parseSnapshotText(text: string): ISnapshot | undefined {
  try {
    return parseSnapshot(JSON.parse(text));
  } catch {
    return undefined;
  }
}

export function parseSnapshotList(json: string | null): ISnapshot[] {
  if (!json) return [];
  let data: unknown;
  try { data = JSON.parse(json); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  const list: ISnapshot[] = [];
  for (const item of data) {
    const snapshot = parseSnapshot(item);
    if (!snapshot || seen.has(snapshot.id)) continue;
    seen.add(snapshot.id);
    list.push(snapshot);
  }
  return list;
}

// ─── Storage ────────────────────────────────────────────────────────────────

export function browserSnapshotStorage(): ISnapshotStorage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

export interface IReadResult {
  list: ISnapshot[];
  ok: boolean;
}

export function readSnapshots(storage: ISnapshotStorage | null, page: ISnapshotPage): IReadResult {
  if (!storage) return { list: [], ok: false };
  try {
    return { list: parseSnapshotList(storage.getItem(snapshotStorageKey(page))), ok: true };
  } catch {
    return { list: [], ok: false };
  }
}

export interface IWriteResult {
  ok: boolean;
  /** Size of what was (or would have been) written. */
  bytes: number;
}

/** Writes the page list; an empty list removes the entry. Never throws (quota, blocked storage). */
export function writeSnapshots(storage: ISnapshotStorage | null, page: ISnapshotPage, list: readonly ISnapshot[]): IWriteResult {
  const json = JSON.stringify(list);
  const bytes = byteSize(json);
  if (!storage) return { ok: false, bytes };
  try {
    if (list.length === 0) storage.removeItem(snapshotStorageKey(page));
    else storage.setItem(snapshotStorageKey(page), json);
    return { ok: true, bytes };
  } catch {
    return { ok: false, bytes };
  }
}

/** Newest first. */
export function addSnapshot(list: readonly ISnapshot[], snapshot: ISnapshot): ISnapshot[] {
  return [snapshot, ...list.filter((item) => item.id !== snapshot.id)];
}

export function renameSnapshot(list: readonly ISnapshot[], id: string, name: string): ISnapshot[] {
  const clean = name.trim();
  if (!clean) return [...list];
  return list.map((item) => (item.id === id ? { ...item, name: clean } : item));
}

export function removeSnapshot(list: readonly ISnapshot[], id: string): ISnapshot[] {
  return list.filter((item) => item.id !== id);
}

/** Removes every snapshot list of a project. Returns how many pages were cleared, -1 when storage failed. */
export function removeProjectSnapshots(storage: ISnapshotStorage | null, project: number): number {
  if (!storage) return -1;
  try {
    const prefix = projectStoragePrefix(project);
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
    return keys.length;
  } catch {
    return -1;
  }
}

/** Bytes used by all snapshot lists of a project. 0 when storage cannot be read. */
export function projectSnapshotBytes(storage: ISnapshotStorage | null, project: number): number {
  if (!storage) return 0;
  try {
    const prefix = projectStoragePrefix(project);
    let total = 0;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      total += byteSize(storage.getItem(key) ?? '');
    }
    return total;
  } catch {
    return 0;
  }
}

// ─── Applying ───────────────────────────────────────────────────────────────

export interface IKeySplit {
  /** Snapshot keys the page still has, in snapshot order. */
  present: string[];
  /** Snapshot keys the page no longer has (renamed or removed by a new generation). */
  missing: string[];
}

export function splitSnapshotKeys(snapshot: ISnapshot, pageKeys: readonly string[]): IKeySplit {
  const have = new Set(pageKeys);
  const present: string[] = [];
  const missing: string[] = [];
  for (const key of Object.keys(snapshot.keys)) (have.has(key) ? present : missing).push(key);
  return { present, missing };
}

/** Status and error keys start unchecked: a snapshot with `loading` would leave the screen stuck. */
export function checkedByDefault(key: string): boolean {
  return !/(Status|Error)$/u.test(key);
}

// ─── Size ───────────────────────────────────────────────────────────────────

/** UTF-8 size of a text. */
export function byteSize(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}

export function snapshotBytes(snapshot: ISnapshot): number {
  return byteSize(JSON.stringify(snapshot));
}

/** `512 B`, `42 KB`, `3,2 MB` (decimal comma in Portuguese). */
export function formatBytes(bytes: number, language = 'en'): string {
  const comma = language.toLowerCase().startsWith('pt');
  const fmt = (n: number) => (comma ? n.toFixed(1).replace('.', ',') : n.toFixed(1)).replace(/[.,]0$/u, '');
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${fmt(bytes / 1024)} KB`;
  return `${fmt(bytes / (1024 * 1024))} MB`;
}
