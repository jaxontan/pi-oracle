---
description: Hard rules for the APEX brand stylesheet
paths:
  - '**/brand.css'
---

- This file is the only place a brand hex value may live. Every literal sits on a
  `--brand-*` declaration line.
- Everything else references `var(--brand-*)` or `color-mix(in srgb, var(--brand-*) N%, white)`.
- Do not import a second CSS framework. Universal Theme plus this file.
- Keep `--brand-ink`, `--brand-muted`, and `--brand-primary-ink` at 4.5:1 against
  their grounds. Keep the hue; adjust lightness.
- One depth language: border plus one shadow, or border only.
- Restate `.t-Button--hot` when the palette changes; Vita hard-codes it.
