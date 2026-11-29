---
description: Hard rules for Oracle APEXLang files
paths:
  - '**/*.apx'
---

- UTF-8 without BOM, LF endings, 4-space indent. A CRLF produces a token error
  somewhere else in the file.
- No inline `style=`, no `onclick=`/`onchange=`, no `javascript:` URL, no hex
  colour. Styling lives in `brand.css`; behaviour lives in buttons, processes, and
  Dynamic Actions.
- Page numbers must match the file name (`page 2` in `pages/p00002-*.apx`).
- Every page declares an `alias`. Every interactive region declares a `staticId`.
- Template references use `@/standard`, `@/login`, `@/buttons-container` from the
  target export. Never invent a template or a template option.
- Report queries select only displayed columns, are bounded, and are ordered.
- After editing, run `apex_lint`; before claiming a build, run `apex_validate`.
