---
description: Review an APEX app against the gates before delivery
---

Review this APEX app before delivery: {{args}}

1. `apex_lint` verbose. Classify every finding: fix now, or accept as debt with a
   reason.
2. `apex_validate`. Quote the verdict. If SQLcl is missing, write
   `COMPILER NOT RUN` and do not claim the tree builds.
3. Audit without dumping the tree: page numbers match file names and navigation,
   aliases present, `staticId` on interactive regions, no `select *`, no
   unbounded report query, every package API called, trace rows complete.
4. Design audit: one primary action per region, five type steps, spacing from
   tokens, status as text plus tint, empty states present.
5. Output: PASS/FAIL per gate, blocking items, residual risks, and what could not
   be verified.

Never edit the gate to make it pass.
