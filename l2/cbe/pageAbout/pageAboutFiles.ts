/// <mls fileReference="_102033_/l2/cbe/pageAbout/pageAboutFiles.ts" enhancement="_blank" />
// "Sobre esta página": reading the files from the studio's file table (mls.stor.files). Loaded on demand.
//
// A file is found by its key (project, level, folder, short name, extension), not by its short name:
// `minhas_tarefas` exists in shared/, contracts/, desktop/ and mobile/. The extension is everything
// after the first dot (`.defs.ts`), the same split mls.stor uses.

import {
  buildPageSpec,
  findAboutTarget,
  pageAboutPaths,
  type IAboutPaths,
  type IAboutSources,
  type IAboutTarget,
  type IPageSpec,
} from '/_102033_/l2/cbe/pageAbout/pageAboutSpec.js';

interface IStorFile {
  status?: string;
  inLocalStorage?: boolean;
  getContent?: () => Promise<unknown>;
  getValueInfo?: () => Promise<{ content?: unknown } | null | undefined>;
}

interface IStor {
  files: Record<string, IStorFile | undefined>;
  getKeyToFiles: (project: number, level: number, shortName: string, folder: string, extension: string) => string;
}

function stor(): IStor | null {
  const value = (globalThis as { mls?: { stor?: Partial<IStor> } }).mls?.stor;
  if (!value?.files || typeof value.getKeyToFiles !== 'function') return null;
  return value as IStor;
}

/** True when the studio's file table is there (studio mode). */
export function hasStudioFiles(): boolean {
  return stor() !== null;
}

/** `l4/tarefas/rules.defs.ts` → its mls.stor key parts; null for a path with no `l<N>/` layer. */
export function storLocation(path: string): { level: number; folder: string; shortName: string; extension: string } | null {
  const match = /^l(\d)\/(.+)$/u.exec(path);
  if (!match) return null;
  const rest = match[2];
  const slash = rest.lastIndexOf('/');
  const folder = slash < 0 ? '' : rest.slice(0, slash);
  const filename = slash < 0 ? rest : rest.slice(slash + 1);
  const dot = filename.indexOf('.');
  if (!filename || dot === 0) return null;
  return {
    level: Number(match[1]),
    folder,
    shortName: dot < 0 ? filename : filename.slice(0, dot),
    extension: dot < 0 ? '' : filename.slice(dot),
  };
}

/** The text of a project file: the local edit when there is one, else the copy mls.stor resolved. Null when missing. */
export async function readProjectFile(project: number, path: string): Promise<string | null> {
  const table = stor();
  const loc = storLocation(path);
  if (!table || !loc) return null;
  try {
    const file = table.files[table.getKeyToFiles(project, loc.level, loc.shortName, loc.folder, loc.extension)];
    if (!file || file.status === 'deleted') return null;
    if (file.inLocalStorage && typeof file.getValueInfo === 'function') {
      const local = await file.getValueInfo();
      if (typeof local?.content === 'string') return local.content;
    }
    if (typeof file.getContent !== 'function') return null;
    const content = await file.getContent();
    return typeof content === 'string' ? content : null;
  } catch (error) {
    console.error(`[pageAbout] could not read ${path} of project ${project}`, error);
    return null;
  }
}

async function readConfig(project: number): Promise<unknown> {
  const text = await readProjectFile(project, 'l5/config.json');
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (error) {
    console.error(`[pageAbout] l5/config.json of project ${project} is not valid JSON`, error);
    return null;
  }
}

/**
 * The page on screen. The tag's project first; the boot project's config.json when the tag's project
 * does not list the page (a site whose config is kept in the boot project).
 */
export async function resolveTarget(tagProject: number, bootProject: number, tag: string, pathname: string): Promise<IAboutTarget | null> {
  const tried = new Set<number>();
  let fallback: IAboutTarget | null = null;
  for (const project of [tagProject, bootProject]) {
    if (!project || tried.has(project)) continue;
    tried.add(project);
    const target = findAboutTarget(await readConfig(project), project, tag, pathname);
    if (target?.source) return target;
    fallback ??= target;
  }
  return fallback;
}

export interface IAboutResult {
  target: IAboutTarget;
  paths: IAboutPaths;
  spec: IPageSpec;
}

/** Reads the five files of the page and builds its specification. */
export async function loadPageSpec(target: IAboutTarget): Promise<IAboutResult> {
  const paths = pageAboutPaths(target);
  const read = (path: string) => (path ? readProjectFile(target.project, path) : Promise.resolve(null));
  const [pageDefs, shared, contract, rules, access] = await Promise.all([
    read(paths.pageDefs),
    read(paths.shared),
    read(paths.contract),
    read(paths.rules),
    read(paths.access),
  ]);
  const sources: IAboutSources = { pageDefs, shared, contract, rules, access };
  if (pageDefs === null && paths.otherPageDefs) {
    const other = await read(paths.otherPageDefs);
    if (other !== null) {
      sources.pageDefs = other;
      sources.pageDefsFromOtherDevice = true;
    }
  }
  return { target, paths, spec: buildPageSpec(target, sources, paths) };
}
