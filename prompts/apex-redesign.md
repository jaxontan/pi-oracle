---
description: Redesign an APEX page so it looks intentional, not stock
argument-hint: "[page] [look or reference]"
---

Redesign this APEX screen: $@

1. `apex_inspect`, then read the target page and `brand.css`. State in three
   lines what currently looks default, using the levers in `apex-design`.
2. Decide, in writing: ground/surface contrast, the type steps actually used,
   the single primary action per region, the depth language, and the one
   memorable move. If the user gave a colour, font, or radius, it is a
   requirement, not a suggestion.
3. Implement tokens in `brand.css` only. Pages get `brand-*` classes through
   `cssClasses` or a static content region. No inline style, no hex in `.apx`.
4. Fix the levers in order: header, ground vs surface, typography, primary
   action, region chrome. Then spacing, report density, status pills, empty
   state, and home-page hierarchy.
5. Check contrast of ink, muted, and primary-ink against their grounds. Keep the
   hue, adjust the lightness.
6. `apex_lint`, then `apex_validate`.

Be honest about verification: you cannot see the rendered page unless a
screenshot or browser check was actually run. Say what was not viewed.
