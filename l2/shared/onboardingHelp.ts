/// <mls fileReference="_102033_/l2/shared/onboardingHelp.ts" enhancement="_blank" />
// Pure rules of the onboarding help tab (rt362): which text to show and whether the tab is open.
// No DOM here, so the shell's decisions are testable.

import { getRuntimeLanguage } from '/_102033_/l2/shared/languageRuntime.js';

/** One localStorage key for every module: JSON `{ [moduleId]: true }` for the modules whose help was closed. */
export const HELP_CLOSED_KEY = 'collab_help_closed';

export type HelpLabel = 'help' | 'continue' | 'close';

const LABELS: Record<string, Record<HelpLabel, string>> = {
  en: { help: 'Help', continue: 'Continue', close: 'Close' },
  'pt-br': { help: 'Ajuda', continue: 'Continuar', close: 'Fechar' },
};

/** The tab labels in the document language (pt* gives Portuguese); English by default. */
export function helpLabel(label: HelpLabel, documentLanguage: string): string {
  const key = documentLanguage.trim().toLowerCase().startsWith('pt') ? 'pt-br' : 'en';
  return LABELS[key][label];
}

/**
 * The text of a `Record<language, text>` for the language on screen: the module language that matches
 * the document language (exact or by prefix), else the user's saved language, else the first key.
 */
export function pickHelpText(
  record: Record<string, string> | undefined,
  languages: readonly string[],
  documentLanguage: string,
  userLanguage?: string,
): string | undefined {
  if (!record) return undefined;
  const keys = Object.keys(record);
  if (keys.length === 0) return undefined;
  const wanted = getRuntimeLanguage(languages, documentLanguage);
  if (wanted && wanted in record) return record[wanted];
  if (userLanguage && userLanguage in record) return record[userLanguage];
  return record[keys[0]];
}

/** Paragraphs of a help text: separated by a blank line, empty ones dropped. Always plain text. */
export function helpParagraphs(text: string): string[] {
  return text.split(/\n[ \t]*\n/u).map((part) => part.trim()).filter((part) => part.length > 0);
}

function parseClosed(raw: string | null | undefined): Record<string, true> | undefined {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    return parsed as Record<string, true>;
  } catch {
    return undefined;
  }
}

/** Whether the help of `moduleId` is open. No record for the module is the first visit: open. Unreadable: open, with a warning. */
export function readHelpOpen(raw: string | null | undefined, moduleId: string): boolean {
  const closed = parseClosed(raw);
  if (!closed) {
    console.warn(`[onboardingHelp] ${HELP_CLOSED_KEY} is unreadable; showing the help open`);
    return true;
  }
  return closed[moduleId] !== true;
}

/** The new stored value after opening or closing the help of `moduleId`. An unreadable stored value starts over. */
export function writeHelpOpen(raw: string | null | undefined, moduleId: string, open: boolean): string {
  const closed = { ...(parseClosed(raw) ?? {}) };
  if (open) delete closed[moduleId];
  else closed[moduleId] = true;
  return JSON.stringify(closed);
}
