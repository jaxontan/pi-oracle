---
description: Preview an APEX import and stop before anything is written
---

Deploy the APEX app to workspace {{args}}

1. `apex_lint` must be zero errors.
2. `apex_validate` and quote the verdict. An unverified compile does not deploy.
3. `apex_deploy` without a real-import flag. Show the exact SQL and the target.
4. Ask the user to approve that named target. Do not infer approval from an
   earlier message about a different environment.
5. Stop there. This extension has no import path by design: a tool call cannot
   provide the human confirmation an import needs. Point the user at the Pi
   extension or SQLcl for the actual import.
6. Say which pages were opened and by which role, and which were not checked. A
   clean import is not a working app.
