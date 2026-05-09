# The plan

The shape of the resources page, decided through the chat in this
session. This is the spine — implementation details get worked out as
we build.

## The page, from top to bottom

### Above the fold: identity-by-posture

A full-screen-tall section with one decision in it. The user doesn't
have to commit, but they're invited to.

```
  Find what's right
  for your business

  Where are you?

  [ Just Starting ]
  Idea-stage, entity formation, business basics

  [ Growing ]
  Customers, hiring, working capital

  [ Raising ]
  Equity, investors, accelerators

  [ Scaling ]
  Late-stage, exports, growth capital

  ──── or ────

  [ Just Exploring ]
  Show me what's out there
```

- Five chips. Single-select. Tall, breathable, scrollable on mobile.
- Each chip has a one-line subhead — the subhead is the contract; the
  label is the vibe.
- "Just Exploring" is a peer chip, not a footnote. It's the honest
  answer for founders who don't have a posture yet, and the implicit
  default before any chip is tapped.
- Chips map to **hand-curated bundles**, not taxonomic facets. The
  editor decides what's in each bundle. The user doesn't need to know
  about `target_stage` or `service_type`.

### Below the fold: results, always there

- Default state (no chip tapped) = "Just Exploring" results — a
  curated browse view that spreads across demographics and regions so
  every persona sees themselves represented.
- Tap a chip → results re-render to that bundle. No navigation, no
  loading screen, no empty state.
- Scroll past chips without tapping = same thing as tapping "Just
  Exploring." Scroll *is* a path.

### Sticky at the bottom: chat

A slim, always-visible chat input pinned to the bottom of the screen.

```
  ┌─────────────────────────────────────────┐
  │ Tell us about you, or what you need...  │
  └─────────────────────────────────────────┘
```

The user can chat to refine the results further. Chat is the
primary differentiator of this page over every other state-government
resource portal.

## How chat works

**Architecture: structured-state chat.** The LLM doesn't generate
results. It generates **chip-filter state**. The page renders results
deterministically from the chip state via normal code.

The flow:

1. User types a message ("I'm a vet starting a manufacturing co in
   Ogden").
2. LLM reads the message + current chip state.
3. LLM updates the chip state — sets / unsets chips.
4. UI animates the chip changes, briefly highlighting what just
   moved.
5. Results re-render from the new chip state.
6. LLM emits a one-line receipt of what it did ("Set: Veteran,
   Manufacturing, Ogden").

The chips are visible at all times. The user can see exactly what
the LLM thought they meant, and tap to correct.

## What gets filtered

The chip-filter state is the union of:

- **The five primary chips** (Just Starting / Growing / Raising /
  Scaling / Just Exploring).
- **Identity / demographics chips** — multi-select, surfaced once the
  page knows which apply.
- **Region** — defaults from geolocation, overrideable.
- **Industry** — surfaced when relevant.
- **Specific goals** — surfaced when chat or refinement adds them.

These chips can be set by:

- **The user, manually**, by tapping.
- **The LLM**, in response to chat.

Both modes are equal. The chat is just another way to manipulate the
same state the chips already represent.

## Why this design

- **Identity-first** — the page meets the founder where they are
  emotionally, not where the taxonomy puts them. Maria, Marcus, Amir
  see themselves represented before they tap anything.
- **One tap to a curated shortlist** — the five chips collapse five
  taxonomic axes (stage, identity, region, goals, industry) into one
  decision. Editorial work, not user work.
- **Chat as power-user lane, not the critical path** — the page
  works fully without ever touching chat. Chat is for founders who
  want to express themselves more specifically than chips alone
  allow. When chat fails, chips still work.
- **Mobile-first** — tall scrollable chips above the fold, results
  below, chat pinned at bottom. Thumb-reachable, keyboard-friendly,
  no horizontal-cramped UI.
- **Demo-resilient** — the chip-mutation pattern means LLM mistakes
  are visible and one-tap-fixable. "Watch how easy it is to correct
  the AI" becomes a feature, not a failure.

## What we're explicitly *not* building

- Map view — `regions_served` is a set, not a coordinate. Not the
  primary view. Cut for v1.
- Side-by-side investor compare — different product. A well-designed
  investor card solves 80% of the need.
- A 7-question quiz — every persona's two-minute budget gets eaten
  by the funnel.
- Faceted filter sidebar as the primary UI — that's what every other
  state portal does, and it's the thing that's broken.
- Persona cards (the original "A" — six "I am a..." cards) — the
  bin-fitting problem is real and the page would lose the seventh
  founder.
</content>
</invoke>