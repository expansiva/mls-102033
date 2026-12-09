/// <mls fileReference="_102033_/l2/shared/nav3TabsOverflow.ts" enhancement="_blank" />
// How the content tab bar fits its tabs: the tab on screen always shows its name; the others share the space down to
// a clickable minimum, and what still does not fit goes to a "+N" menu at the end of the bar. On a phone — or when
// not even one other tab fits beside the active one and the menu — the bar becomes a single picker with every tab.
// Pure rules: the shell measures the bar and the active tab, and renders what these return.

/** Narrowest an inactive tab gets: a few letters and the close mark (the bar's `min-width`). */
export const TAB_MIN_WIDTH = 84;
/** The `gap` between tabs. */
export const TAB_GAP = 2;
/** The bar's horizontal padding, both sides. */
export const TAB_BAR_PADDING = 16;
/** The "▾ +N" button. */
export const TAB_MORE_WIDTH = 56;
/** Width assumed for the active tab before it is measured: the name's 220 px cap plus padding and close mark. */
export const TAB_ACTIVE_FALLBACK = 276;

export type TabBarLayout = { mode: 'single' } | { mode: 'bar'; capacity: number };

export interface TabBarInput {
  /** The bar's width; 0 when not measured yet. */
  barWidth: number;
  /** The active tab's rendered width; 0 when not measured. */
  activeWidth: number;
  /** How many tabs besides the active one. */
  others: number;
  /** A phone: always the single picker. */
  mobile: boolean;
}

/** How many inactive tabs stay on the bar, or the single picker. */
export function tabBarLayout(input: TabBarInput): TabBarLayout {
  const others = Math.max(0, Math.floor(input.others));
  if (input.mobile && others > 0) return { mode: 'single' };
  // Not measured yet (first paint) or nothing to fit: every tab on the bar, as before.
  if (input.barWidth <= 0 || others === 0) return { mode: 'bar', capacity: others };
  const active = input.activeWidth > 0 ? input.activeWidth : TAB_ACTIVE_FALLBACK;
  const available = input.barWidth - TAB_BAR_PADDING - active;
  const perTab = TAB_MIN_WIDTH + TAB_GAP;
  if (others * perTab <= available) return { mode: 'bar', capacity: others };
  const capacity = Math.floor((available - TAB_MORE_WIDTH - TAB_GAP) / perTab);
  return capacity >= 1 ? { mode: 'bar', capacity } : { mode: 'single' };
}

/**
 * Which tabs the bar shows and which go to the menu. The active tab is always on the bar; the others keep their
 * order, and the first `capacity` of them stay.
 */
export function splitTabs(ids: readonly string[], activeId: string, capacity: number): { visible: string[]; hidden: string[] } {
  const visible: string[] = [];
  const hidden: string[] = [];
  let kept = 0;
  for (const id of ids) {
    if (id === activeId) visible.push(id);
    else if (kept < capacity) { visible.push(id); kept++; }
    else hidden.push(id);
  }
  return { visible, hidden };
}

/** The menu's search: case and accents ignored. */
export function matchesTabQuery(label: string, query: string): boolean {
  const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const wanted = fold(query.trim());
  return !wanted || fold(label).includes(wanted);
}

const overflowLabels: Record<'en' | 'pt', { more: string; search: string; tabs: string; none: string }> = {
  en: { more: 'More tabs', search: 'Search tabs…', tabs: 'Open tabs', none: 'No tab matches' },
  pt: { more: 'Mais abas', search: 'Buscar aba…', tabs: 'Abas abertas', none: 'Nenhuma aba encontrada' },
};

export function tabOverflowLabels(language: string): { more: string; search: string; tabs: string; none: string } {
  return overflowLabels[language.toLowerCase().startsWith('pt') ? 'pt' : 'en'];
}
