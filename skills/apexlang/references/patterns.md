# APEX Forge brand patterns

These are the only snippets APEX Forge carries itself: designed regions that use
the `brand.css` classes. Everything else (reports, forms, items, buttons,
processes, authorizations, shared components) comes from Oracle: use
`apex_example` to pull a real block from Oracle's example apps for the app's
release, and Oracle's inventory skill for properties.

Every block below is checked against Oracle's 26.1 and 26.2 component
inventories in `test/patterns.test.ts`. Paste a block one level under `page N (`.

- The identifier after `region` is the static ID. Keep it kebab-case and stable.
- No inline `style=`, no `onclick=`, no `javascript:` links, no hex in `.apx`.
- `@/blank-with-attributes` gives the brand markup the page without a second frame.

## hero
> Page opener: eyebrow, title, one-line purpose. Use once per page at most.

````apx
region requests-hero (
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
        template: @/blank-with-attributes
        templateOptions: #DEFAULT#
    }
)
````

- The lede states the job of the page, not the name of the app.

## kpi-row
> KPI strip bound to page items, with no hard-coded numbers.

````apx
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
        template: @/blank-with-attributes
        templateOptions: #DEFAULT#
    }
)
````

- Fill `P2_PENDING_COUNT` and friends from a computation or a before-header
  process (see `apex_example` with component `computation`). Hard-coded
  statistics are a delivery defect and `apex_lint` flags them.
- One row of cards, not one region per metric. The grid reflows below 640px.

## card-grid
> Three to six short cards that explain or route. Not a substitute for a report.

````apx
region overview-cards (
    name: Overview
    type: staticContent
    source {
        htmlCode:
            ```html
            <div class="brand-card-grid">
              <article class="brand-card">
                <h2 class="brand-card-title">Request</h2>
                <p class="brand-card-body">Ask for time off in under a minute.</p>
              </article>
              <article class="brand-card">
                <h2 class="brand-card-title">Approve</h2>
                <p class="brand-card-body">Managers see only their team's queue.</p>
              </article>
            </div>
            ```
    }
    layout {
        sequence: 20
        slot: body
    }
    appearance {
        template: @/blank-with-attributes
        templateOptions: #DEFAULT#
    }
)
````

## empty-state
> Shown only when the query has no rows: what this is, and the next action.

````apx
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
        template: @/blank-with-attributes
        templateOptions: #DEFAULT#
    }
    serverSideCondition {
        type: noRowsReturned
        sqlQuery:
            ```sql
            select 1 from ttr_requests
            ```
    }
)
````

- Pair it with the report region using the opposite condition (`rowsReturned`)
  so exactly one of the two renders.
- Design the empty state first; it is the first screen a new user sees.

## status-pill
> Status shown as a pill inside a report column, via a class, not a colour.

````apx
region status-legend (
    name: Status legend
    type: staticContent
    source {
        htmlCode:
            ```html
            <span class="brand-pill brand-pill--neutral">Draft</span>
            <span class="brand-pill brand-pill--warn">Pending</span>
            <span class="brand-pill brand-pill--success">Approved</span>
            <span class="brand-pill brand-pill--danger">Declined</span>
            ```
    }
    layout {
        sequence: 5
        slot: body
    }
    appearance {
        template: @/blank-with-attributes
        templateOptions: #DEFAULT#
    }
)
````

- In a report, derive a class column in SQL (`case status when 'APPROVED' then
  'brand-pill--success' ... end as status_class`) and render it with the column's
  HTML Expression (`<span class="brand-pill #STATUS_CLASS#">#STATUS#</span>`).
  Keep escaping on; never build markup from user data in SQL.
