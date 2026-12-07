/// <mls fileReference="_102033_/l2/shared/onboardingHelpPanel.ts" enhancement="_102027_/l2/enhancementLit" />
// The onboarding help tab (rt362): the explain steps of the page on screen, beside it (desktop) or over it (phone).
// The text comes from the module's L2 through the route (`route.help`); the runtime only reads it.
// Light DOM (CollabLitElement, no Shadow DOM). The CSS is onboardingHelpPanel.less: the build injects it through
// CollabLitElement.loadStyle, so the class must extend CollabLitElement or the styles never arrive.

import { html, nothing } from 'lit';
import { CollabLitElement } from '/_102029_/l2/collabLitElement.js';
import type { ProjectPageHelpStep } from '/_102029_/l2/runtimeConfigTypes.js';
import { readSavedUserLanguage } from '/_102033_/l2/shared/languageRuntime.js';
import {
  HELP_CLOSED_KEY,
  helpLabel,
  helpParagraphs,
  pickHelpText,
  readHelpOpen,
  writeHelpOpen,
} from '/_102033_/l2/shared/onboardingHelp.js';

function readStorage(key: string): string | null {
  try {
    return window.localStorage?.getItem(key) ?? null;
  } catch (error) {
    console.error('[onboardingHelp] localStorage read', error instanceof Error ? error.message : String(error));
    return null;
  }
}

export class OnboardingHelpPanel extends CollabLitElement {
  static properties = {
    help: { attribute: false },
    moduleId: { attribute: false },
    languages: { attribute: false },
    device: { attribute: false },
    open: { state: true },
  };

  help: ProjectPageHelpStep[] = [];
  moduleId = '';
  languages: string[] = [];
  device: 'desktop' | 'mobile' | string = 'desktop';
  open = true;
  private openFor?: string;

  willUpdate() {
    if (this.openFor !== this.moduleId) {
      this.openFor = this.moduleId;
      this.open = readHelpOpen(readStorage(HELP_CLOSED_KEY), this.moduleId);
    }
  }

  private setOpen(open: boolean) {
    this.open = open;
    try {
      window.localStorage?.setItem(HELP_CLOSED_KEY, writeHelpOpen(readStorage(HELP_CLOSED_KEY), this.moduleId, open));
    } catch (error) {
      console.error('[onboardingHelp] localStorage write', error instanceof Error ? error.message : String(error));
    }
  }

  private renderSteps(documentLanguage: string) {
    const userLanguage = readSavedUserLanguage(readStorage('userSettings'));
    return this.help.map((step) => {
      const title = pickHelpText(step.title, this.languages, documentLanguage, userLanguage);
      const text = pickHelpText(step.text, this.languages, documentLanguage, userLanguage);
      return html`
        <section class="help-step" data-step=${step.stepId}>
          ${title ? html`<h3>${title}</h3>` : nothing}
          ${text ? helpParagraphs(text).map((paragraph) => html`<p>${paragraph}</p>`) : nothing}
        </section>`;
    });
  }

  render() {
    if (!this.help || this.help.length === 0) return nothing;
    const lang = document.documentElement?.lang ?? 'en';
    const mobile = this.device === 'mobile';
    this.setAttribute('data-device', mobile ? 'mobile' : 'desktop');
    this.setAttribute('data-open', String(this.open));
    if (!this.open) {
      return html`<button type="button" class="help-handle" @click=${() => this.setOpen(true)}>${mobile ? '?' : helpLabel('help', lang)}</button>`;
    }
    return html`
      <aside class="help-body" role="complementary" aria-label=${helpLabel('help', lang)}>
        ${mobile ? nothing : html`<button type="button" class="help-close" aria-label=${helpLabel('close', lang)} @click=${() => this.setOpen(false)}>&times;</button>`}
        <div class="help-steps">${this.renderSteps(lang)}</div>
        ${mobile ? html`<button type="button" class="help-continue" @click=${() => this.setOpen(false)}>${helpLabel('continue', lang)}</button>` : nothing}
      </aside>`;
  }
}

if (!customElements.get('collab-onboarding-help-102033')) {
  customElements.define('collab-onboarding-help-102033', OnboardingHelpPanel);
}
