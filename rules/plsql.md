---
description: Hard rules for Oracle PL/SQL in an APEX project
paths:
  - '**/*.pks'
  - '**/*.pkb'
  - '**/database/**/*.sql'
---

- Business rules live in packages. Page processes orchestrate one API call.
- The caller owns `commit`; a reusable API never commits.
- Lock before a state transition: `select ... for update`, then validate the
  current state inside the lock.
- `raise_application_error(-20001..-20999, ...)` with an actionable message. No
  `when others then null`.
- Bind every value. Dynamic SQL only with `dbms_assert`, and only when static SQL
  cannot do the job.
- Every accepted rule gets a test. A public subprogram with no caller is dead
  weight.
