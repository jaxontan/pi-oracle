---
name: apex-plsql
description: Write Oracle PL/SQL for an APEX app as packages, not page code. Use when implementing business rules, transactions, status transitions, validation that must hold outside the UI, bulk DML, row locking, error handling, or utPLSQL tests. Also use when a page process is getting long.
---

# PL/SQL for APEX

A rule enforced only on a page is not enforced. Every accepted business rule
gets one home in a package and a test that proves it.

## 1. Package shape

One package per business capability, spec first:

```plsql
create or replace package ttr_request_api as
  -- called by page processes and other packages
  procedure submit(
    p_employee_id in ttr_requests.employee_id%type,
    p_starts_on   in ttr_requests.starts_on%type,
    p_days        in ttr_requests.days%type
  );

  procedure approve(
    p_request_id in ttr_requests.request_id%type,
    p_actor      in ttr_requests.approver%type
  );

  function status_of(
    p_request_id in ttr_requests.request_id%type
  ) return ttr_requests.status%type;
end ttr_request_api;
/
```

- Parameters prefixed `p_`, locals `l_`, out values `r_`/`x_`, types anchored with
  `%type` or `%rowtype`.
- The spec exposes intent, not tables. No `select *` in the public surface.
- `create or replace` only. Never drop and recreate in a deployment script.

## 2. Transactions

- The **caller** owns `commit`. A package API does work and raises on failure.
- A page process calls exactly one API. If it calls three, the transaction
  boundary is wrong.
- Lock what you mutate: `select ... for update` on the row before a status change.
- Multi-row writes use `forall` with `save exceptions`, then handle the batch.
- A state transition validates the current state inside the lock, not before it.

## 3. Errors

- `raise_application_error(-20001 .. -20999, 'Specific message')` for rules the
  user must see. The message says what to do, not what failed internally.
- One app-level error handler. Do not write a `when others` that swallows; if you
  must log, log then re-raise.
- Never put a stack trace, table name, or SQL text in a user-facing message.
- Page-level validation is a convenience. The package re-checks every invariant.

## 4. Security

- Definer's rights packages, `authid definer` (default). Grant execute narrowly.
- No dynamic SQL for normal work. When it is unavoidable, use `dbms_assert`
  (`simple_sql_name`, `enquote_literal`) and bind every value.
- Never trust `:APP_USER` shape; resolve the employee row and authorise from data.
- Authorization schemes gate pages. The package gates operations. Both.
- Do not log personal data. Log ids.

## 5. Tests

- utPLSQL, one spec per package, one test per accepted rule.
- Each test sets up its own rows, asserts the state and the error, and rolls back.
- Test the refusal path (`status = 'APPROVED'` cannot be approved twice) as
  carefully as the happy path.
- A package subprogram nobody calls is dead weight; either call it or delete it.

## 6. What not to do

- Business logic in page processes, Dynamic Actions, or a report query.
- `commit` inside a reusable API.
- `when others then null`.
- `select *` into `%rowtype` across package boundaries.
- Number/date formatting in PL/SQL that duplicates the page's job.
- Hard-coded ids, role names, or status strings scattered across files. Define
  them once (constants in the spec) and reference them.

## 7. Done check

- [ ] Every rule has an enforcement point in a package and a test.
- [ ] Every public subprogram is called by a page or another package.
- [ ] Transaction boundary is the caller's, and it is explicit.
- [ ] Errors are specific, safe, and actionable.
- [ ] The page process is a handful of lines.
