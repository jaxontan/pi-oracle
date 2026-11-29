---
description: Preview and, after approval, run an APEX import
argument-hint: "<workspace> [app path]"
---

Deploy the APEX app to workspace ${1:-DEV}.

1. `apex_lint`. Zero errors required. Any error stops the deploy.
2. `apex_validate` and quote the verdict. An unverified compile does not deploy.
3. `apex_deploy` with no arguments beyond the path. That is the preview: show the
   exact SQL and the target workspace. Nothing has been executed.
4. Ask the user to approve that named target. Do not infer approval from an
   earlier message about a different environment.
5. Only after approval, and with the user's go-ahead, run with `whatIf:false`.
   A real import also needs `APEX_DEPLOY_ALLOW=1` and a configured connection.
6. Report the exit status and the first `ORA-` line if any. A clean import is not
   a working app: say which pages were actually opened and by which role, and
   which were not checked.
