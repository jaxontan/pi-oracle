# APEXLang Patterns

Load one of these with `apex_patterns` instead of guessing syntax. Every shape
here was observed in a SQLcl-exported APEX 26.1/26.2 application tree, so the
indentation, container names, and template references match what the compiler
accepts. Patterns are fragments: paste the block at the right nesting level.

Rules that apply to every pattern:

- `.apx` files are UTF-8 without BOM and LF endings. One stray CRLF and the
  parser reports a token error somewhere else.
- Hex colours, inline `style=`, `onclick=`, and `javascript:` links never appear
  in `.apx`. Styling lives in `brand.css`; behaviour lives in buttons, processes,
  and Dynamic Actions.
- `staticId` is stable kebab-case and never renamed after implementation.
- Page numbers in the file name and the declaration must agree.

## app-shell
> application.apx: name, navigation, the brand stylesheet. The smallest shell that imports cleanly.

```apx
app MY_APP (
    name: Time-Off Portal
    navigation {
        homeUrl: {
            page: 1
        }
        loginUrl: {
            page: LOGIN
        }
    }
    css {
        fileUrls: #APP_FILES#css/brand.css?v=#APP_VERSION#
    }
    runtime {
        allowFeedback: true
    }
)
```

- The token after `app` is the application identifier: uppercase, underscores.
- Load `brand.css` here once, then style pages with `brand-*` classes only.
- Register the file in `shared-components/static-files.apx` as well, or the
  runtime requests a 404.
- Do not add a logo block until the image files exist under `static-files/icons`.

## page
> Page header with a stable alias and the standard page template.

```apx
page 2 (
    name: Requests
    alias: REQUESTS
    title: Time-Off Requests
    appearance {
        pageTemplate: @/standard
        templateOptions: #DEFAULT#
    }
    navigation {
        cursorFocus: doNotFocusCursor
    }
)
```

- The alias is how links, tests, and exports address the page. Declare it.
- `page 2` lives in `pages/p00002-*.apx`.
- Add `security { formAutoComplete: false }` on pages with sensitive items.

## region-static
> Static content region for designed markup, with no inline styles.

```apx
    region intro (
        name: Requests
        type: staticContent
        source {
            htmlCode:
                ```html
                <section class="brand-hero">
                  <p class="brand-eyebrow">Time off</p>
                  <h1 class="brand-hero-title">Requests</h1>
                  <p class="brand-hero-lede">Approve or decline leave in one place.</p>
                </section>
                ```
        }
        layout {
            sequence: 10
            slot: body
        }
        appearance {
            staticId: p2-intro
            template: @/standard
            templateOptions: [
                #DEFAULT#
                t-Region--noPadding
            ]
        }
    )
```

- Use `t-Region--noPadding` when the content draws its own panel, otherwise the
  page shows two nested frames.
- Markup is allowed here. Styling is not: classes come from `brand.css`.
- Give it a `staticId` so JavaScript and Dynamic Actions have an anchor.

## region-report
> Interactive Report with a bound query and a declared column.

```apx
    region requests-report (
        name: Requests
        type: interactiveReport
        source {
            location: localDatabase
            type: sqlQuery
            sqlQuery:
                ```sql
                select r.request_id,
                       r.request_code,
                       e.employee_name,
                       r.status,
                       to_char(r.starts_on, 'DD Mon YYYY') as starts_on,
                       r.days
                  from ttr_requests r
                  join ttr_employees e on e.employee_id = r.employee_id
                 order by r.created_at desc
                ```
        }
        layout {
            sequence: 20
            slot: body
        }
        appearance {
            staticId: p2-requests-report
            template: @/standard
            templateOptions: [
                #DEFAULT#
                t-Region--noPadding
            ]
        }
        componentAppearance {
            template: @/standard
            templateOptions: [
                #DEFAULT#
                t-Report--stretch
                t-Report--rowHighlight
            ]
        }
        pagination {
            type: nextAndPreviousLinks
        }

        column STATUS (
            heading {
                heading: Status
            }
        )
    )
```

- Interactive Report by default. Interactive Grid only when inline editing is
  genuinely required.
- Select only displayed columns; bound the query on large tables.
- Declare column headings in the column block, not only as a query alias.

## form-item
> Page item bound to a region slot, with a real label.

```apx
    pageItem P2_DAYS (
        type: numberField
        label {
            label: Days requested
            alignment: right
        }
        layout {
            sequence: 20
            region: @request-form
            slot: regionBody
            alignment: left
        }
        appearance {
            staticId: p2-days
            width: 20
        }
        validation {
            maxLength: 3
        }
    )
```

- The region reference is the region token (`@request-form`), not its display name.
- `slot: regionBody` inside a form region; `next` places buttons below it.
- A label is not a placeholder. Placeholders do not satisfy accessibility.

## button
> Hot button with a stable staticId and a declarative template.

```apx
    button submit-request (
        buttonName: SUBMIT_REQUEST
        label: Submit request
        layout {
            sequence: 30
            region: @request-form
            slot: next
        }
        appearance {
            staticId: p2-submit-request
            buttonTemplate: @/text-with-icon
            hot: true
            templateOptions: [
                #DEFAULT#
                t-Button--iconLeft
            ]
            icon: fa-paper-plane-o
        }
        behavior {
            warnOnUnsavedChanges: doNotCheck
        }
    )
```

- One hot button per screen region. Everything else is normal or link weight.
- Processes bind to `whenButtonPressed: SUBMIT_REQUEST`; never wire `onclick`.
- If a button has text, do not give it an icon-only template.

## process-plsql
> Thin page process that calls exactly one package API.

```apx
    process submit (
        name: Submit request
        type: executeCode
        source {
            plsqlCode:
                ```plsql
                ttr_request_api.submit(
                    p_employee_id => :APP_USER_ID,
                    p_starts_on   => :P2_STARTS_ON,
                    p_days        => :P2_DAYS
                );
                ```
        }
        execution {
            sequence: 10
            whenButtonPressed: SUBMIT_REQUEST
        }
    )
```

- Page processes orchestrate. Multi-table writes, locking, and status
  transitions belong in the package.
- Bind variables only. Never concatenate page items into SQL.
- Surface package errors through one app-level error handler, not per page.

## authorization-scheme
> Shared authorization backed by a PL/SQL function, plus how a page binds it.

```apx
# shared-components/authorizations.apx
authorization planner-role (
    name: Planning Lead Rights
    type: plSqlFunctionBody
    settings {
        plsqlFunctionBody: return app_security_api.has_role(:APP_USER, 'PLANNING_LEAD') or app_security_api.is_admin(:APP_USER);
    }
    error {
        errorMessage: Insufficient privileges, Planning Lead role required.
    }
)
```

Bind it in the page (or region) security block:

```apx
    security {
        authorizationScheme: @planner-role
    }
```

- Authorize from a package function, never from a page-item comparison. The
  package also gates the operation itself, so the UI and the API agree.
- The error message names the role a person needs, not the internal scheme name.
- One scheme per role family; do not create a scheme per page.
- A page that hides a region still needs the API to refuse the call. Hiding is
  not security.

## kpi-row
> KPI strip built from brand classes and page items, with no inline CSS.

```apx
    region kpi-row (
        name: Snapshot
        type: staticContent
        source {
            htmlCode:
                ```html
                <div class="brand-kpi-grid">
                  <div class="brand-kpi">
                    <div class="brand-kpi-label">Pending</div>
                    <div class="brand-kpi-value">&P2_PENDING_COUNT.</div>
                    <div class="brand-kpi-delta">Awaiting approval</div>
                  </div>
                  <div class="brand-kpi">
                    <div class="brand-kpi-label">Approved this month</div>
                    <div class="brand-kpi-value">&P2_APPROVED_COUNT.</div>
                  </div>
                </div>
                ```
        }
        layout {
            sequence: 15
            slot: body
        }
        appearance {
            staticId: p2-kpi-row
            template: @/standard
            templateOptions: [
                #DEFAULT#
                t-Region--noPadding
            ]
        }
    )
```

- Compute the values in a page process or query into real page items. Hard-coded
  statistics are a delivery defect.
- One visual row of cards, not one region per metric.
- The grid in `brand.css` reflows to one column below 640px.

## empty-state
> Empty state with a next action, instead of "No data found".

```apx
    region requests-empty (
        name: No requests yet
        type: staticContent
        source {
            htmlCode:
                ```html
                <div class="brand-empty">
                  <div class="brand-empty-title">No requests yet</div>
                  <p>When someone asks for time off, it appears here for approval.</p>
                  <a class="brand-button" href="f?p=&APP_ID.:3:&SESSION.">Request time off</a>
                </div>
                ```
        }
        layout {
            sequence: 21
            slot: body
        }
        appearance {
            staticId: p2-requests-empty
            template: @/standard
            templateOptions: [
                #DEFAULT#
                t-Region--noPadding
            ]
        }
    )
```

- Design the empty state before the populated one; it is the first screen a new
  user sees.
- Gate the region with a conditional display based on a real count item.
- Do not invent a template option for "show when empty"; use a condition.
