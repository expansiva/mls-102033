/// <mls fileReference="_102033_/l2/cbe/libUpdate.ts" enhancement="_blank" />

/// **collab_i18n_start**
const message_en = {
  updated: 'Studio was updated. Enter it again.',
};
type MessageType = typeof message_en;
const messages: Record<string, MessageType> = {
  en: message_en,
  pt: {
    updated: 'O Studio foi atualizado. Entre de novo.',
  },
  es: {
    updated: 'El Studio se actualizó. Vuelva a entrar.',
  },
};
/// **collab_i18n_end**

const NOTICE_MS = 10000;
const NOTICE_STYLE = 'position:fixed;left:50%;bottom:56px;transform:translateX(-50%);max-width:min(90vw,640px);z-index:10000;padding:10px 14px;background:#5c1a1a;color:#fff;font:14px/1.4 sans-serif;border-radius:4px;pointer-events:none;';

export interface LibUpdate {
  project: number;
  files: number;
}

interface FileVersion {
  shortPath?: string;
  versionRef?: string;
}

interface PrjInfo {
  fileInfo?: FileVersion[];
}

interface VersionStore {
  getAllKeys: () => Promise<string[]>;
  readPrjInfo: (project: number) => Promise<PrjInfo>;
}

function noticeText(): string {
  const requested = typeof document !== 'undefined' ? document.documentElement.lang || 'en' : 'en';
  const primary = requested.trim().toLowerCase().split('-')[0];
  return (messages[primary] ?? messages.en).updated;
}

function projectIdFromKey(key: string): number | undefined {
  const match = /^Prj_(\d+)$/.exec(key);
  if (!match) return undefined;
  const id = Number(match[1]);
  if (!Number.isSafeInteger(id)) return undefined;
  return id;
}

function versionsOf(info: PrjInfo | undefined): Map<string, string> {
  const versions = new Map<string, string>();
  for (const file of info?.fileInfo ?? []) {
    if (!file.shortPath) continue;
    versions.set(file.shortPath, file.versionRef ?? '');
  }
  return versions;
}

async function readVersions(localDB: VersionStore, project: number): Promise<Map<string, string> | undefined> {
  try {
    return versionsOf(await localDB.readPrjInfo(project));
  } catch (err) {
    console.warn('[libUpdate] readPrjInfo failed for project', project, err);
    return undefined;
  }
}

/**
 * Files of a project that was already stored (`before`) whose `versionRef` changed, plus the files it gained:
 * a lib that grew a file the old list does not have is the likeliest cause of a service that does not load.
 * A whole new project (`before` undefined) has no old list, so it counts 0. A removed file does not count.
 */
export function countUpdatedFiles(
  before: ReadonlyMap<string, string> | undefined,
  after: readonly FileVersion[],
): number {
  if (!before) return 0;
  let count = 0;
  for (const file of after) {
    if (!file.shortPath) continue;
    const previous = before.get(file.shortPath);
    if (previous === undefined || previous !== (file.versionRef ?? '')) count += 1;
  }
  return count;
}

export async function snapshotProjectVersions(localDB: VersionStore): Promise<Map<number, Map<string, string>>> {
  const keys = await localDB.getAllKeys();
  const snapshot = new Map<number, Map<string, string>>();
  for (const key of keys) {
    const project = projectIdFromKey(key);
    if (project === undefined) continue;
    const versions = await readVersions(localDB, project);
    if (!versions) continue;
    snapshot.set(project, versions);
  }
  return snapshot;
}

export async function libsUpdatedSince(
  before: ReadonlyMap<number, ReadonlyMap<string, string>>,
  localDB: VersionStore,
  projects: readonly number[],
): Promise<LibUpdate[]> {
  const updates: LibUpdate[] = [];
  for (const project of projects) {
    const versions = await readVersions(localDB, project);
    if (!versions) continue;
    const files = countUpdatedFiles(before.get(project), [...versions].map(([shortPath, versionRef]) => ({ shortPath, versionRef })));
    if (files > 0) updates.push({ project, files });
  }
  return updates;
}

let settled: readonly LibUpdate[] | undefined;
let resolveBoot: (updates: readonly LibUpdate[]) => void = () => undefined;
const bootPromise: Promise<readonly LibUpdate[]> = new Promise((resolve) => {
  resolveBoot = resolve;
});

/** First call wins. A later call, including an empty one from a finally, does not replace it. */
export function settleLibUpdate(updates: readonly LibUpdate[]): void {
  if (settled !== undefined) return;
  settled = [...updates];
  resolveBoot(settled);
}

export function libUpdateAtBoot(): Promise<readonly LibUpdate[]> {
  return bootPromise;
}

export function bootModeAfterLogin(
  recorded: 'studio' | 'production',
  updates: readonly LibUpdate[],
): 'studio' | 'production' {
  if (recorded === 'studio' && updates.length > 0) return 'production';
  return recorded;
}

/** Same footer as the draft-enter failure: it must not cover the Studio bar or catch clicks. */
export function showLibUpdatedNotice(): void {
  const body = typeof document !== 'undefined' ? document.body : null;
  if (!body || typeof document.querySelector !== 'function' || typeof document.createElement !== 'function') {
    console.error('[libUpdate] Studio update notice has no document body');
    return;
  }
  document.querySelector('[data-lib-updated]')?.remove();
  const el = document.createElement('div');
  el.setAttribute('data-lib-updated', '');
  el.setAttribute('role', 'status');
  el.textContent = noticeText();
  el.style.cssText = NOTICE_STYLE;
  body.append(el);
  setTimeout(() => el.remove(), NOTICE_MS);
}
