/// <mls fileReference="_102033_/l2/shared/menuText.ts" enhancement="_blank" />
// The text of a menu item or a page title in the language on screen (rt363). Same rule as the help
// (`pickHelpText`); with no map, or a map that gives nothing, the plain field (main language) stays.

import { pickHelpText } from '/_102033_/l2/shared/onboardingHelp.js';
import { readSavedUserLanguage } from '/_102033_/l2/shared/languageRuntime.js';

export function pickMenuText(
  record: Record<string, string> | undefined,
  fallback: string,
  languages: readonly string[],
  documentLanguage: string,
  userLanguage?: string,
): string {
  return pickHelpText(record, languages, documentLanguage, userLanguage) ?? fallback;
}

function readUserSettings(): string | null {
  try {
    return globalThis.localStorage?.getItem('userSettings') ?? null;
  } catch (error) {
    console.error('[menuText] localStorage read', error instanceof Error ? error.message : String(error));
    return null;
  }
}

/** `pickMenuText` for the document language and the user's saved language. Read at render time. */
export function menuText(record: Record<string, string> | undefined, fallback: string, languages: readonly string[]): string {
  if (!record) return fallback;
  const documentLanguage = globalThis.document?.documentElement?.lang ?? '';
  return pickMenuText(record, fallback, languages, documentLanguage, readSavedUserLanguage(readUserSettings()));
}

/** A value read from JSON: the map when it is an object of strings, else nothing. */
export function asTextMap(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entries = Object.entries(value as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}
