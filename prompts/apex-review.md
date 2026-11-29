---
description: Review an APEX app against the gates before delivery
argument-hint: "[path]"
---

Review this APEX app before delivery: ${1:-the current app}

Run the gates in order and report evidence, not impressions.

1. `apex_lint` verbose. Classify every finding: fix now, or justify as accepted
   debt with a reason.
2. `apex_validate`. Record the exact verdict. If SQLcl is unavailable, write
   `COMPILER NOT RUN` and stop short of claiming the tree builds.
3. `apex-patterns`/`apexlang` audit without reading the whole tree:
   - page numbers match file names and navigation
   - every page has an alias, every interactive region a `staticId`
   - no `select *`, no unbounded report query, no concatenated bind
   - every package subprogram is called; every rule has a test
   - trace rows are `DONE file:line` or `NOT DONE: reason`
4. Design audit with `apex-design`: one primary action per region, five type
   steps, spacing from tokens, status as text plus tint, empty states present,
   no stock-theme surface left unexplained.
5. Produce: PASS/FAIL per gate, the blocking list, the residual risks, and the
   one thing you could not verify.

Never edit the gate to make it pass. Fix the build.
