/// <mls fileReference="_102033_/l2/cbe/pageAbout/pageAboutCore.ts" enhancement="_blank" />
// "Sobre esta página" (collabMyFiles/sobrePaginaIdeia.md): the part that loads EARLY with
// serviceClientApp. Only the menu text and the toggle; the window (pageAboutWindow.ts) and the file
// reading are imported the first time it is opened.

export function pageAboutMenuText(): string {
  return (document.documentElement?.lang || 'en').toLowerCase().startsWith('pt') ? 'Sobre esta página' : 'About this page';
}

/** Loads the window on first use, then opens or closes it. */
export async function togglePageAboutWindow(): Promise<void> {
  try {
    const win = await import('/_102033_/l2/cbe/pageAbout/pageAboutWindow.js');
    win.togglePageAboutWindow();
  } catch (error) {
    console.error('[pageAbout] window failed to load', error);
  }
}
