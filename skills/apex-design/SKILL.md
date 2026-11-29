---
name: apex-design
description: Design an Oracle APEX screen that looks intentional rather than stock. Use before writing page markup, when choosing colours, type, spacing, density, page composition, KPI strips, status badges, empty states, or when reviewing whether a page looks designed. Includes the token system, component recipes, anti-patterns, and the review checklist.
---

# APEX design system

Stock Universal Theme is the floor. A good business app looks like someone
decided the colours, the type, the spacing, and the one thing worth
remembering. If the page only differs from the default by an accent colour, it
is not designed yet.

## 1. Ten levers, in priority order

Work them top-down. The first five carry most of the look.

| # | Lever | Default tell | Fix |
| --- | --- | --- | --- |
| 1 | Header / nav | Generic coloured bar | Brand ground or neutral, real height, one border or shadow |
| 2 | Ground vs surface | Flat grey body, grey-bordered regions | Deliberate ground/surface contrast, one depth language |
| 3 | Type | System font, thin small headings | One family, five steps, 650-700 headings, -0.02em tracking |
| 4 | Primary action | Default hot button | `--brand-primary` pill, 44px target, one per region |
| 5 | Region chrome | Every region has header, border, icon | `t-Region--noPadding` when content draws its own panel |
| 6 | Navigation | Dense tree, default icons | Fewer entries, clear labels |
| 7 | Reports | Grey header row, tight cells | Quieter header, 40px rows, right-aligned numbers |
| 8 | Status | Coloured text only | Pill: text + tint + border, never colour alone |
| 9 | Empty states | "No data found" | A sentence and a next action |
| 10 | Home page | Equal-width region stack | Title zone, KPI row, then the work |

## 2. Tokens

The scaffold writes this block into `shared-components/static-files/css/brand.css`.
It is the only file allowed to contain a brand hex value.

```css
:root {
  --brand-ground: #f5f4f0;      /* page behind everything */
  --brand-surface: #ffffff;     /* cards, panels, reports */
  --brand-surface-sunken: #eceae3;
  --brand-border: #dcd8cf;
  --brand-border-strong: #b9b3a5;

  --brand-ink: #16181c;         /* primary text, near-black not pure black */
  --brand-muted: #5c6068;       /* secondary text, still 4.5:1 on ground */

  --brand-primary: #b0422b;     /* brand + primary action */
  --brand-primary-strong: #8f3220;
  --brand-primary-ink: #ffffff; /* text on primary */
  --brand-accent: #1d6b5f;      /* focus ring, links, one secondary accent */

  --brand-success: #1e6b3f;
  --brand-warning: #8a5a00;
  --brand-danger: #a3242b;

  --brand-radius-sm: 6px; --brand-radius: 10px; --brand-radius-lg: 18px;
  --brand-shadow: 0 1px 2px rgb(22 24 28 / 6%), 0 16px 32px -20px rgb(22 24 28 / 25%);

  --brand-text-xs: .75rem; --brand-text-sm: .875rem; --brand-text-base: 1rem;
  --brand-text-lg: 1.125rem; --brand-text-xl: 1.375rem;
  --brand-text-2xl: 1.875rem; --brand-text-3xl: 2.5rem;

  --brand-space-1: 4px; --brand-space-2: 8px; --brand-space-3: 12px;
  --brand-space-4: 16px; --brand-space-5: 24px; --brand-space-6: 32px; --brand-space-7: 48px;
}
```

Map only variables the APEX theme CSS actually reads:

```css
:root {
  --ut-palette-primary: var(--brand-primary);
  --ut-body-background-color: var(--brand-ground);
  --a-base-font-family: var(--brand-font-ui);
}
```

Vita hard-codes the hot button and selected nav colours on selectors, so restate
`.t-Button--hot` (and its hover) using the tokens. A `:root` override alone
leaves primary buttons stock blue.

When the user gives a colour, that value is a requirement. Derive a darker
text-safe shade if it fails contrast; never substitute a different brand colour.

## 3. Colour

- **60/30/10.** 60% ground, 30% surfaces and neutrals, 10% brand. Brand is for
  wayfinding, the primary action, and status - never every region.
- **One primary action colour per screen.** A second brand colour gets a job
  (for example accent = links and focus), and keeps it everywhere.
- Neutrals carry the app. Borders barely visible, ink near-black, muted text at
  4.5:1 or better on its ground.
- Status tints are derived with `color-mix(in srgb, var(--brand-success) 12%, white)`
  so a palette change updates the pills too. No extra hex.
- Never encode state in colour alone: pill text says `Overdue`, the tint agrees.

## 4. Type

- One family. Two only with a real reason (`--brand-font-mono` for codes is one).
- Five steps suffice: 0.75 / 0.875 / 1 / 1.125-1.375 / 1.875-2.5rem.
- Headings 650-700, body 400, numbers `font-variant-numeric: tabular-nums`.
- Line height 1.5 body, 1.15 headings. Headings at -0.02em.
- 45-75 characters per paragraph; data can run wider. `max-width: 60ch` on ledes.
- Uppercase eyebrows: 0.75rem, 700, 0.08em tracking. Never uppercase a sentence.

## 5. Layout

- Page skeleton: title zone, optional KPI row, then one work surface. Not a stack
  of equal-weight regions.
- 8px rhythm. Everything spaced from `--brand-space-*`, nothing ad hoc.
- One depth language: border + one shadow, or border only. Two shadows plus a
  border reads as noise.
- Grid for repetition: `repeat(auto-fit, minmax(240px, 1fr))`. Break to one
  column below 640px without horizontal scroll.
- Reports: right-align numeric columns, keep row height near 40px, quiet header,
  select only displayed columns.

## 6. Component recipes

The classes below ship in scaffolded `brand.css`. Use them through `cssClasses`
or inside a static content region; never restyle inline.

- **Hero** - `.brand-hero` + `.brand-eyebrow` + `.brand-hero-title` +
  `.brand-hero-lede` + `.brand-button`. One entry point, 60ch lede.
- **KPI strip** - `.brand-kpi-grid` with `.brand-kpi`, `.brand-kpi-label`,
  `.brand-kpi-value`, `.brand-kpi-delta`. One row, values from page items.
- **Cards** - `.brand-card-grid` + `.brand-card` + `.brand-card-title` +
  `.brand-card-body`. Equal height, 240px minimum.
- **Status** - `.brand-pill` plus `--neutral`, `--success`, `--warn`, `--danger`.
- **Empty state** - `.brand-empty` + `.brand-empty-title` + a `.brand-button`.
  Always write the sentence and the next action.
- **Forms** - real labels, one column, primary button in the `next` slot,
  secondary actions as link buttons. Errors inline, never a single banner.
- **Dialogs** - title, one primary action, a cancel path, focus trapped by APEX.

## 7. Anti-patterns, rejected on sight

- Inline `style=`, `onclick=`, `javascript:` links, or hex in `.apx`.
- One region per metric, or a dashboard of equal-width boxes with no hierarchy.
- "No data found" as the whole empty state.
- Icons on text-only buttons, or icon-only buttons without an accessible name.
- Five fonts, three accent colours, or a gradient used as decoration.
- Hard-coded statistics presented as live numbers.
- Raw HTML layout in a Static Content region where native regions belong.
- A second CSS framework. Universal Theme plus `brand.css` only.

## 8. Review before handing off

- [ ] Could this sit next to a polished SaaS product without embarrassment?
- [ ] One primary action visible per screen region.
- [ ] Type scale is five steps or fewer and actually used consistently.
- [ ] Spacing comes from the tokens; no magic numbers.
- [ ] Text contrast 4.5:1, large text and UI boundaries 3:1. `apex_lint` checks
      ink/muted/primary-ink pairs.
- [ ] Status is text plus tint.
- [ ] Empty state, loading state, and error state exist for every data region.
- [ ] At 390px: no horizontal scroll, 44px targets, readable line lengths.
- [ ] Every `brand-*` class used exists in `brand.css`, and every class defined
      is used somewhere.
- [ ] No visual claim you have not seen. If nobody rendered the page, say so.
