import { LitElement, html, css, nothing } from 'alera--shared-js--lit';

/**
 * <resources-quiz-flow>
 *
 * Four-question guided quiz that turns founder context into filter state
 * for the resources directory. Renders one question at a time with a
 * progress indicator across the top. On the final step, fires a
 * `quiz-complete` event whose detail is the normalized answers object:
 *
 *   {
 *     answers: {
 *       target_stage:        ResourceTargetStage         (single value)
 *       service_type:        ResourceServiceType[]       (multi)
 *       industry_focus:      ResourceIndustryFocus       (single value)
 *       target_demographics: ResourceTargetDemographic[] (multi)
 *     }
 *   }
 *
 * The page is responsible for translating these into the {@link
 * ListResourcesInput} filter shape (single-select values get wrapped in
 * a one-element array where the API expects an array).
 *
 * Question schemas can be overridden via the `questions` property; if
 * unset, the four DEFAULT_QUESTIONS below are used. Closed-vocabulary
 * options come straight from the resource data model
 * (data-models/resource/model.yaml).
 *
 * Slot:
 *   - `intro` — content rendered above the progress bar before the
 *     first question. Pages typically project a brand splash or
 *     headline through this slot.
 */

type Single = 'single';
type Multi  = 'multi';

interface QuestionOption {
  value: string;
  label: string;
  hint?: string;
}

interface Question {
  id: string;                  // answers key (e.g. "target_stage")
  prompt: string;              // big-friendly question text
  helper?: string;             // optional sub-prompt
  type: Single | Multi;
  options: QuestionOption[];
  /** When true, allow skipping with no selection (multi-select only). */
  skippable?: boolean;
}

type Answers = {
  target_stage:        string;
  service_type:        string[];
  industry_focus:      string;
  target_demographics: string[];
};

// ---- Default question set ---------------------------------------------------
//
// Values come from the closed enums in data-models/resource/model.yaml:
//   target_stage[],  service_type[],  industry_focus[],  target_demographics[]
//
// Labels are short, human-friendly, and self-explanatory. Hints exist
// only where the enum value alone would confuse a non-technical
// founder ("pre-seed" vs "seed" vs "early").

const DEFAULT_QUESTIONS: Question[] = [
  {
    id: 'target_stage',
    prompt: 'Where are you in your journey?',
    helper: 'Pick the stage that best describes your company today.',
    type: 'single',
    options: [
      { value: 'idea',     label: 'Just an idea',  hint: 'Pre-formation, exploring' },
      { value: 'pre-seed', label: 'Pre-seed',      hint: 'Incorporated, no revenue yet' },
      { value: 'seed',     label: 'Seed',          hint: 'Early customers, finding product-market fit' },
      { value: 'early',    label: 'Early-stage',   hint: '$1M–$10M in revenue' },
      { value: 'growth',   label: 'Growth',        hint: '$10M+, scaling' },
      { value: 'late',     label: 'Late-stage',    hint: '$50M+, prepping exit' },
      { value: 'any',      label: "I'm not sure",  hint: 'Show me everything' },
    ],
  },
  {
    id: 'service_type',
    prompt: 'What do you need most right now?',
    helper: 'Pick all that apply — we\'ll surface resources matching any of them.',
    type: 'multi',
    options: [
      { value: 'funding-grant',     label: 'Grants' },
      { value: 'funding-loan',      label: 'Loans' },
      { value: 'funding-equity',    label: 'Equity investment' },
      { value: 'funding-prize',     label: 'Pitch prizes' },
      { value: 'tax-incentive',     label: 'Tax incentives' },
      { value: 'mentorship',        label: 'Mentorship' },
      { value: 'accelerator',       label: 'Accelerators' },
      { value: 'incubator',         label: 'Incubators' },
      { value: 'coworking',         label: 'Coworking space' },
      { value: 'makerspace',        label: 'Makerspace' },
      { value: 'training',          label: 'Training programs' },
      { value: 'education',         label: 'Education' },
      { value: 'talent',            label: 'Hiring & talent' },
      { value: 'legal',             label: 'Legal help' },
      { value: 'marketing-sales',   label: 'Marketing & sales' },
      { value: 'export-trade',      label: 'Export / trade' },
      { value: 'networking',        label: 'Networking' },
      { value: 'event',             label: 'Events' },
    ],
    skippable: true,
  },
  {
    id: 'industry_focus',
    prompt: 'What industry are you in?',
    helper: 'Pick the closest match. "Cross-industry" if you span several.',
    type: 'single',
    options: [
      { value: 'any',                     label: 'Cross-industry / not sure' },
      { value: 'software-it',             label: 'Software / IT' },
      { value: 'fintech',                 label: 'Fintech' },
      { value: 'healthcare-life-sciences',label: 'Healthcare & life sciences' },
      { value: 'medtech',                 label: 'Medtech' },
      { value: 'bio',                     label: 'Bio' },
      { value: 'cybersecurity',           label: 'Cybersecurity' },
      { value: 'aerospace-defense',       label: 'Aerospace & defense' },
      { value: 'agriculture',             label: 'Agriculture' },
      { value: 'energy',                  label: 'Energy' },
      { value: 'manufacturing',           label: 'Manufacturing' },
      { value: 'construction',            label: 'Construction' },
      { value: 'consumer',                label: 'Consumer' },
      { value: 'cpg',                     label: 'CPG (consumer goods)' },
      { value: 'hospitality-food',        label: 'Hospitality & food' },
      { value: 'tourism',                 label: 'Tourism' },
      { value: 'outdoor-rec',             label: 'Outdoor recreation' },
      { value: 'arts-entertainment',      label: 'Arts & entertainment' },
      { value: 'film',                    label: 'Film' },
      { value: 'education',               label: 'Education' },
      { value: 'financial-services',      label: 'Financial services' },
      { value: 'other',                   label: 'Something else' },
    ],
  },
  {
    id: 'target_demographics',
    prompt: 'Anything else we should know?',
    helper: 'Optional — helps surface resources prioritized for these communities. Skip if none apply.',
    type: 'multi',
    options: [
      { value: 'women',           label: 'Women-owned' },
      { value: 'veteran',         label: 'Veteran-owned' },
      { value: 'minority',        label: 'Minority-owned' },
      { value: 'latino',          label: 'Latino / Hispanic' },
      { value: 'black',           label: 'Black' },
      { value: 'native',          label: 'Native American' },
      { value: 'aapi',            label: 'AAPI' },
      { value: 'pacific-islander',label: 'Pacific Islander' },
      { value: 'lgbtq',           label: 'LGBTQ+' },
      { value: 'new-american',    label: 'New American / immigrant' },
      { value: 'student',         label: 'Student' },
      { value: 'youth',           label: 'Youth' },
      { value: 'rural',           label: 'Rural' },
    ],
    skippable: true,
  },
];

// ---------------------------------------------------------------------------

export class ResourcesQuizFlow extends LitElement {
  static properties = {
    questions: { type: Array },
    _step:     { type: Number, state: true },
    _answers:  { state: true },
  };

  declare questions: Question[];
  declare _step: number;
  declare _answers: Record<string, string | string[]>;

  constructor() {
    super();
    this.questions = DEFAULT_QUESTIONS;
    this._step = 0;
    this._answers = {};
  }

  static styles = css`
    :host {
      /* ── Theming surface ─────────────────────────────────────────── */
      --resources-quiz-flow-bg:               var(--bg-elevated, #2f3d5a);
      --resources-quiz-flow-border-color:     var(--border, #374355);
      --resources-quiz-flow-border:           1px solid var(--resources-quiz-flow-border-color);
      --resources-quiz-flow-radius:           16px;
      --resources-quiz-flow-padding:          clamp(20px, 4vw, 40px);
      --resources-quiz-flow-gap:              28px;

      --resources-quiz-flow-text:             var(--text, #ffffff);
      --resources-quiz-flow-text-muted:       var(--text-muted, #a8b2d1);
      --resources-quiz-flow-brand:            var(--brand-green, #11df81);
      --resources-quiz-flow-brand-light:      var(--brand-green-light, #a3f0ae);
      --resources-quiz-flow-brand-dark:       var(--brand-green-dark, #04813e);
      --resources-quiz-flow-bg-deep:          var(--bg, #0d192d);

      --resources-quiz-flow-progress-bg:      rgba(168, 178, 209, 0.18);
      --resources-quiz-flow-progress-fill:    var(--brand-green, #11df81);
      --resources-quiz-flow-progress-height:  6px;

      --resources-quiz-flow-prompt-size:      clamp(1.5rem, 3.6vw, 2.25rem);
      --resources-quiz-flow-helper-size:      1rem;

      --resources-quiz-flow-option-bg:        var(--bg, #0d192d);
      --resources-quiz-flow-option-border:    1px solid var(--border, #374355);
      --resources-quiz-flow-option-radius:    12px;
      --resources-quiz-flow-option-padding:   18px 22px;
      --resources-quiz-flow-option-gap:       12px;

      --resources-quiz-flow-option-bg-active: rgba(17, 223, 129, 0.12);
      --resources-quiz-flow-option-border-active: 1px solid var(--brand-green, #11df81);

      display: block;
      color: var(--resources-quiz-flow-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    .card {
      box-sizing: border-box;
      background: var(--resources-quiz-flow-bg);
      border: var(--resources-quiz-flow-border);
      border-radius: var(--resources-quiz-flow-radius);
      padding: var(--resources-quiz-flow-padding);
      display: flex;
      flex-direction: column;
      gap: var(--resources-quiz-flow-gap);
    }

    /* ── Progress ─────────────────────────────────────────────────── */
    .progress {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .progress__meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--resources-quiz-flow-text-muted);
    }
    .progress__meta-step {
      color: var(--resources-quiz-flow-brand);
    }

    .progress__bar {
      position: relative;
      width: 100%;
      height: var(--resources-quiz-flow-progress-height);
      background: var(--resources-quiz-flow-progress-bg);
      border-radius: 999px;
      overflow: hidden;
    }
    .progress__fill {
      position: absolute;
      inset: 0;
      width: 0%;
      background: var(--resources-quiz-flow-progress-fill);
      border-radius: 999px;
      transition: width 280ms ease;
    }

    /* ── Question text ────────────────────────────────────────────── */
    .question-head {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .prompt {
      margin: 0;
      font-size: var(--resources-quiz-flow-prompt-size);
      line-height: 1.15;
      letter-spacing: -0.01em;
      font-weight: 700;
      color: var(--resources-quiz-flow-text);
    }
    .helper {
      margin: 0;
      color: var(--resources-quiz-flow-text-muted);
      font-size: var(--resources-quiz-flow-helper-size);
      line-height: 1.5;
    }

    /* ── Options ──────────────────────────────────────────────────── */
    .options {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: var(--resources-quiz-flow-option-gap);
    }

    .option {
      appearance: none;
      width: 100%;
      box-sizing: border-box;
      text-align: left;
      cursor: pointer;
      background: var(--resources-quiz-flow-option-bg);
      color: var(--resources-quiz-flow-text);
      border: var(--resources-quiz-flow-option-border);
      border-radius: var(--resources-quiz-flow-option-radius);
      padding: var(--resources-quiz-flow-option-padding);
      font: inherit;
      display: flex;
      flex-direction: column;
      gap: 4px;
      transition: background 140ms ease, border-color 140ms ease, transform 140ms ease;
    }
    .option:hover {
      border-color: var(--resources-quiz-flow-brand);
      transform: translateY(-1px);
    }
    .option:focus-visible {
      outline: 3px solid rgba(17, 223, 129, 0.45);
      outline-offset: 2px;
    }
    .option--active {
      background: var(--resources-quiz-flow-option-bg-active);
      border: var(--resources-quiz-flow-option-border-active);
    }
    .option__label {
      font-weight: 700;
      font-size: 1rem;
      letter-spacing: 0.01em;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .option__check {
      width: 18px;
      height: 18px;
      flex-shrink: 0;
      border-radius: 6px;
      border: 2px solid var(--resources-quiz-flow-text-muted);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background 140ms ease, border-color 140ms ease;
    }
    .option__check--radio {
      border-radius: 50%;
    }
    .option--active .option__check {
      background: var(--resources-quiz-flow-brand);
      border-color: var(--resources-quiz-flow-brand);
      color: var(--resources-quiz-flow-bg-deep);
    }
    .option__check svg {
      width: 12px;
      height: 12px;
      stroke: var(--resources-quiz-flow-bg-deep);
      stroke-width: 3;
      fill: none;
      stroke-linecap: round;
      stroke-linejoin: round;
      opacity: 0;
      transition: opacity 120ms ease;
    }
    .option--active .option__check svg {
      opacity: 1;
    }
    .option__hint {
      color: var(--resources-quiz-flow-text-muted);
      font-size: 0.85rem;
      line-height: 1.4;
      margin-left: 28px; /* align under label text past the check icon */
    }

    /* ── Footer / nav ─────────────────────────────────────────────── */
    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .footer__hint {
      color: var(--resources-quiz-flow-text-muted);
      font-size: 0.85rem;
      margin: 0;
      flex: 1;
      min-width: 200px;
    }
    .nav {
      display: inline-flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    .btn {
      appearance: none;
      cursor: pointer;
      font: inherit;
      font-weight: 700;
      font-size: 0.95rem;
      letter-spacing: 0.04em;
      padding: 12px 28px;
      border-radius: 999px;
      border: 2px solid var(--resources-quiz-flow-brand);
      transition: background 140ms ease, color 140ms ease, border-color 140ms ease, opacity 140ms ease;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn--primary {
      background: var(--resources-quiz-flow-brand);
      color: var(--resources-quiz-flow-bg-deep);
    }
    .btn--primary:hover:not(:disabled) {
      background: var(--resources-quiz-flow-brand-light);
      border-color: var(--resources-quiz-flow-brand-light);
    }
    .btn--ghost {
      background: transparent;
      color: var(--resources-quiz-flow-text);
      border-color: var(--resources-quiz-flow-border-color);
    }
    .btn--ghost:hover:not(:disabled) {
      border-color: var(--resources-quiz-flow-text);
    }
    .btn:focus-visible {
      outline: 3px solid rgba(17, 223, 129, 0.45);
      outline-offset: 2px;
    }
    .btn:disabled {
      cursor: not-allowed;
      opacity: 0.45;
    }

    /* ── Slot wrapper ─────────────────────────────────────────────── */
    .intro {
      display: contents;
    }

    /* ── Mobile-first refinements ─────────────────────────────────── */
    @media (max-width: 540px) {
      .options {
        grid-template-columns: 1fr;
      }
      .footer {
        justify-content: stretch;
      }
      .nav {
        width: 100%;
        justify-content: space-between;
      }
      .btn {
        flex: 1;
        justify-content: center;
      }
    }
  `;

  // ── helpers ────────────────────────────────────────────────────────

  private get _currentQuestion(): Question | undefined {
    return this.questions[this._step];
  }

  private _isSelected(q: Question, value: string): boolean {
    const current = this._answers[q.id];
    if (q.type === 'single') return current === value;
    return Array.isArray(current) && current.includes(value);
  }

  private _hasAnswer(q: Question): boolean {
    const current = this._answers[q.id];
    if (q.type === 'single') return typeof current === 'string' && current.length > 0;
    return Array.isArray(current) && current.length > 0;
  }

  /**
   * On a single-select question, picking an option auto-advances.
   * On multi-select, picking toggles the value and the user clicks
   * "Next" to commit.
   */
  private _onPickOption(q: Question, value: string) {
    if (q.type === 'single') {
      this._answers = { ...this._answers, [q.id]: value };
      // Defer advance to next frame so the highlight pulse is visible.
      setTimeout(() => this._advance(), 140);
      return;
    }
    const existing = Array.isArray(this._answers[q.id])
      ? (this._answers[q.id] as string[])
      : [];
    const next = existing.includes(value)
      ? existing.filter((v) => v !== value)
      : [...existing, value];
    this._answers = { ...this._answers, [q.id]: next };
  }

  private _onPrev() {
    if (this._step > 0) this._step = this._step - 1;
  }

  private _advance() {
    if (this._step < this.questions.length - 1) {
      this._step = this._step + 1;
    } else {
      this._finish();
    }
  }

  private _onNext() {
    const q = this._currentQuestion;
    if (!q) return;
    // Multi-select questions only — advance on click.
    if (q.type === 'multi' && !q.skippable && !this._hasAnswer(q)) return;
    this._advance();
  }

  private _onSkip() {
    const q = this._currentQuestion;
    if (!q || !q.skippable) return;
    if (q.type === 'multi') {
      this._answers = { ...this._answers, [q.id]: [] };
    }
    this._advance();
  }

  /**
   * Build the normalized answers object and fire `quiz-complete`.
   * Missing fields default to "" (single) or [] (multi) — page logic
   * treats these as "no filter on this dimension".
   */
  private _finish() {
    const out: Answers = {
      target_stage:        '',
      service_type:        [],
      industry_focus:      '',
      target_demographics: [],
    };

    for (const q of this.questions) {
      const v = this._answers[q.id];
      if (q.id === 'target_stage' && typeof v === 'string') {
        out.target_stage = v;
      } else if (q.id === 'service_type' && Array.isArray(v)) {
        out.service_type = v as string[];
      } else if (q.id === 'industry_focus' && typeof v === 'string') {
        out.industry_focus = v;
      } else if (q.id === 'target_demographics' && Array.isArray(v)) {
        out.target_demographics = v as string[];
      }
    }

    this.dispatchEvent(new CustomEvent('quiz-complete', {
      detail: { answers: out },
      bubbles: true,
      composed: true,
    }));
  }

  // ── render ─────────────────────────────────────────────────────────

  private _renderProgress() {
    const total = this.questions.length;
    const stepNumber = Math.min(this._step + 1, total);
    const pct = total === 0 ? 0 : (stepNumber / total) * 100;

    return html`
      <div class="progress" aria-hidden="true">
        <div class="progress__meta">
          <span>The Resources Quiz</span>
          <span class="progress__meta-step">Step ${stepNumber} of ${total}</span>
        </div>
        <div class="progress__bar">
          <div class="progress__fill" style="width: ${pct}%"></div>
        </div>
      </div>
    `;
  }

  private _renderOption(q: Question, opt: QuestionOption) {
    const active = this._isSelected(q, opt.value);
    const role = q.type === 'single' ? 'radio' : 'checkbox';
    const checkClass = q.type === 'single' ? 'option__check option__check--radio' : 'option__check';
    return html`
      <li>
        <button
          type="button"
          class=${'option' + (active ? ' option--active' : '')}
          role=${role}
          aria-checked=${active ? 'true' : 'false'}
          @click=${() => this._onPickOption(q, opt.value)}
        >
          <span class="option__label">
            <span class=${checkClass} aria-hidden="true">
              <svg viewBox="0 0 16 16">
                <polyline points="3,8 7,12 13,4"></polyline>
              </svg>
            </span>
            <span>${opt.label}</span>
          </span>
          ${opt.hint
            ? html`<span class="option__hint">${opt.hint}</span>`
            : nothing}
        </button>
      </li>
    `;
  }

  private _renderFooter(q: Question) {
    const isLast = this._step >= this.questions.length - 1;
    const canAdvance = q.type === 'single'
      ? this._hasAnswer(q) // single auto-advances, but we keep manual fallback
      : (q.skippable || this._hasAnswer(q));

    const nextLabel = isLast ? 'See my matches' : 'Next';

    return html`
      <div class="footer">
        ${q.type === 'multi'
          ? html`<p class="footer__hint">
              ${q.skippable
                ? 'Pick any that apply, or skip if none.'
                : 'Pick at least one to continue.'}
            </p>`
          : html`<p class="footer__hint">Pick one to continue.</p>`}
        <div class="nav">
          <button
            type="button"
            class="btn btn--ghost"
            ?disabled=${this._step === 0}
            @click=${this._onPrev}
          >Back</button>
          ${q.type === 'multi' && q.skippable
            ? html`<button
                type="button"
                class="btn btn--ghost"
                @click=${this._onSkip}
              >Skip</button>`
            : nothing}
          <button
            type="button"
            class="btn btn--primary"
            ?disabled=${!canAdvance}
            @click=${this._onNext}
          >${nextLabel}</button>
        </div>
      </div>
    `;
  }

  render() {
    if (!Array.isArray(this.questions) || this.questions.length === 0) {
      return nothing;
    }
    const q = this._currentQuestion;
    if (!q) return nothing;

    const optionsRole = q.type === 'single' ? 'radiogroup' : 'group';

    return html`
      <section class="card" aria-label="Founder context quiz">
        <div class="intro"><slot name="intro"></slot></div>
        ${this._renderProgress()}
        <header class="question-head">
          <h2 class="prompt">${q.prompt}</h2>
          ${q.helper ? html`<p class="helper">${q.helper}</p>` : nothing}
        </header>
        <ul class="options" role=${optionsRole} aria-label=${q.prompt}>
          ${q.options.map((opt) => this._renderOption(q, opt))}
        </ul>
        ${this._renderFooter(q)}
      </section>
    `;
  }
}

customElements.define('resources-quiz-flow', ResourcesQuizFlow);
