---
description: Redesign an APEX page so it looks intentional, not stock
---

Redesign this screen: {{args}}

1. `apex_inspect`, then read the page and `brand.css`. State in three lines what
   looks default.
2. Decide in writing: ground/surface contrast, type steps, the single primary
   action per region, the depth language, the memorable move. User-given colours
   or fonts are requirements.
3. Implement tokens in `brand.css` only; pages get `brand-*` classes. No inline
   style, no hex in `.apx`.
4. Fix levers in order: header, ground vs surface, typography, primary action,
   region chrome. Then spacing, report density, status pills, empty state.
5. Check ink, muted, and primary-ink contrast against their grounds.
6. `apex_lint`, then `apex_validate`.

Say what you did not see. Without a screenshot, you have not viewed the page.
