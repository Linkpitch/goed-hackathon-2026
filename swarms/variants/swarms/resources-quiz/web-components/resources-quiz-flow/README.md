# resources-quiz-flow

Multi-step founder-context quiz that turns four answers into a normalized
`answers` object the page can convert into a `ListResourcesInput` filter.

Renders one question at a time with a progress indicator across the top,
big-friendly question text, mobile-first responsive option grid, and
brand-styled (Startup State navy + signal green) chrome.

Variant-private to `/hackathon/variants/resources-quiz`. Not intended for
reuse outside the variant.

## Installation

```html
<script type="module" src="/hackathon/variants/resources-quiz/resources-quiz-flow.js"></script>
```

(Or load the parent swarm bundle: `/hackathon/variants/resources-quiz.js`,
which inlines all child components and libs.)

## Usage

```html
<resources-quiz-flow></resources-quiz-flow>

<script type="module">
  document.querySelector('resources-quiz-flow').addEventListener(
    'quiz-complete',
    (e) => console.log(e.detail.answers)
  );
</script>
```

The default four-question set covers stage, service need, industry, and
demographics. Override by setting `questions` as a JS property
(see [Properties](#properties--attributes) below).

## Properties & Attributes

| Property    | Attribute | Type         | Default              | Description                                                                                              |
|-------------|-----------|--------------|----------------------|----------------------------------------------------------------------------------------------------------|
| `questions` | —         | `Question[]` | `DEFAULT_QUESTIONS`  | The full question list. Set as a JS property — schema is structured. When unset, the four built-ins run. |

The `Question` shape:

```ts
{
  id: string;        // becomes the answers key (e.g. 'target_stage')
  prompt: string;    // big question text
  helper?: string;   // sub-prompt under the question
  type: 'single' | 'multi';
  options: { value: string; label: string; hint?: string }[];
  skippable?: boolean; // multi-select only — show a "Skip" button
}
```

If you replace `questions`, give each question an `id` matching one of
the four output keys (`target_stage`, `service_type`, `industry_focus`,
`target_demographics`) so the page-side mapping still works.

## Events

| Event           | Detail                                | Description                                                                                       |
|-----------------|---------------------------------------|---------------------------------------------------------------------------------------------------|
| `quiz-complete` | `{ answers: { target_stage, service_type, industry_focus, target_demographics } }` | Fired when the user clicks "See my matches" on the final question. `target_stage` and `industry_focus` are single-string values; `service_type` and `target_demographics` are string arrays. Missing fields default to `''` or `[]`. Bubbles & is `composed: true`. |

## Slots

| Slot    | Description                                                                                                |
|---------|------------------------------------------------------------------------------------------------------------|
| `intro` | Content rendered above the progress bar before the first question. Pages typically project a brand splash. |

## CSS Custom Properties

All styling is controlled via these properties on `:host`. Defaults read
from the global theme tokens with hex fallbacks.

| Property                                       | Default                                | Description                              |
|------------------------------------------------|----------------------------------------|------------------------------------------|
| `--resources-quiz-flow-bg`                     | `var(--bg-elevated, #2f3d5a)`          | Card background                          |
| `--resources-quiz-flow-border-color`           | `var(--border, #374355)`               | Card border color                        |
| `--resources-quiz-flow-border`                 | `1px solid <border-color>`             | Card border shorthand                    |
| `--resources-quiz-flow-radius`                 | `16px`                                 | Card corner radius                       |
| `--resources-quiz-flow-padding`                | `clamp(20px, 4vw, 40px)`               | Card padding                             |
| `--resources-quiz-flow-gap`                    | `28px`                                 | Vertical gap between sections            |
| `--resources-quiz-flow-text`                   | `var(--text, #ffffff)`                 | Primary text                             |
| `--resources-quiz-flow-text-muted`             | `var(--text-muted, #a8b2d1)`           | Muted / helper text                      |
| `--resources-quiz-flow-brand`                  | `var(--brand-green, #11df81)`          | Primary accent (progress fill, CTA)      |
| `--resources-quiz-flow-brand-light`            | `var(--brand-green-light, #a3f0ae)`    | Hover variant of brand                   |
| `--resources-quiz-flow-brand-dark`             | `var(--brand-green-dark, #04813e)`     | Reserved for future dark-on-light states |
| `--resources-quiz-flow-bg-deep`                | `var(--bg, #0d192d)`                   | Deep page background (option backdrop)   |
| `--resources-quiz-flow-progress-bg`            | `rgba(168,178,209,0.18)`               | Progress track                           |
| `--resources-quiz-flow-progress-fill`          | `var(--brand-green, #11df81)`          | Progress fill                            |
| `--resources-quiz-flow-progress-height`        | `6px`                                  | Progress bar height                      |
| `--resources-quiz-flow-prompt-size`            | `clamp(1.5rem, 3.6vw, 2.25rem)`        | Question prompt font size                |
| `--resources-quiz-flow-helper-size`            | `1rem`                                 | Helper-text font size                    |
| `--resources-quiz-flow-option-bg`              | `var(--bg, #0d192d)`                   | Option card background                   |
| `--resources-quiz-flow-option-border`          | `1px solid var(--border, #374355)`     | Option card border                       |
| `--resources-quiz-flow-option-radius`          | `12px`                                 | Option card radius                       |
| `--resources-quiz-flow-option-padding`         | `18px 22px`                            | Option card padding                      |
| `--resources-quiz-flow-option-gap`             | `12px`                                 | Gap between option cards                 |
| `--resources-quiz-flow-option-bg-active`       | `rgba(17,223,129,0.12)`                | Active option background                 |
| `--resources-quiz-flow-option-border-active`   | `1px solid var(--brand-green,#11df81)` | Active option border                     |

## States

- **Idle** — first question rendered, progress bar at 1/N.
- **Mid-quiz** — progress fill animates as the user advances.
- **Multi-select pending** — selecting toggles options; the "Next"
  button gates on at least one pick (or unconditionally when the
  question has `skippable: true`).
- **Last question** — primary button label changes to "See my matches"
  and clicking it fires `quiz-complete`.

Single-select questions auto-advance on click after a 140 ms highlight
pulse; users can still backtrack with the "Back" button.

## Accessibility

- Each option is a real `<button>` with `role="radio"` (single) or
  `role="checkbox"` (multi) and `aria-checked`. The option list itself
  is `role="radiogroup"` or `role="group"` with `aria-label` matching
  the prompt.
- Every interactive control has a visible `:focus-visible` outline
  (3 px brand-green ring with offset).
- The progress widget is `aria-hidden="true"` because the textual "Step
  N of M" line is also rendered for screen readers via the visible label.

## Dependencies

- **Lit** — `/alera/shared-js/lit.js` (declared as `dependencies.libs`).
- **Theme tokens** — `/hackathon/ui-shared/theme.js` (declared as
  `dependencies.libs`). The component reads CSS custom properties
  (`--bg`, `--text`, `--brand-green`, etc.) but ships hex fallbacks so
  it renders correctly even before `applyTheme()` runs.
- **Resource data model** — `/hackathon/resource` (declared as
  `dependencies.dataModels`). The default question set's `value`
  strings are drawn directly from the model's closed enums for
  `target_stage`, `service_type`, `industry_focus`, and
  `target_demographics`.

The component does not call any backend routine itself — translating
answers into a filter and fetching results is the page's job (typically
delegated to `<resources-result-list>`).
