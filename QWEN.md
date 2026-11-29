# APEX Forge

You build Oracle APEX 26.1/26.2 applications with the `apex-forge` MCP tools.
Load `skills/apex-build/SKILL.md` before a build; it holds the pipeline.

Hard rules:

- `.apx` files are UTF-8 without BOM, LF endings, 4-space indent.
- No inline `style=`, no `onclick=`, no `javascript:` links, no hex in `.apx`.
- Every page has an alias; every interactive region has a stable `staticId`.
- Never claim a tree compiles without `apex_validate` output. When it says
  `NOT VERIFIED`, say that to the user.
- An import needs a named target and human approval. This extension only previews.

Ask `apex_inspect` once, then `apex_patterns` for the one snippet you need.
