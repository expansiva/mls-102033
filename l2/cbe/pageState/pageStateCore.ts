/// <mls fileReference="_102033_/l2/cbe/pageState/pageStateCore.ts" enhancement="_blank" />
// Page state window (collabMyFiles/statePaginaIdeia.md): the part that loads EARLY with
// serviceClientApp. Only the menu text and the toggle; the window itself (pageStateWindow.ts) is
// imported the first time it is opened.

export function pageStateMenuText(): string {
  return (document.documentElement?.lang || 'en').toLowerCase().startsWith('pt') ? 'State da página' : 'Page state';
}

/** Loads the window on first use, then opens or closes it. */
export async function togglePageStateWindow(): Promise<void> {
  try {
    const win = await import('/_102033_/l2/cbe/pageState/pageStateWindow.js');
    win.togglePageStateWindow();
  } catch (error) {
    console.error('[pageState] window failed to load', error);
  }
}
