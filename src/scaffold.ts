// Scaffold a new APEXLang app tree from the same shapes a real export uses.
// The output is deliberately small: an app shell, a designed home page, a login
// page, the brand layer, and a requirement template the user owns.

import fs from "node:fs";
import path from "node:path";

const FENCE = "```";

export interface ScaffoldOptions {
  directory: string;
  name: string;
  title?: string;
  version?: string;
  force?: boolean;
}

export interface ScaffoldResult {
  appDir: string;
  created: string[];
  skipped: string[];
}

function identifier(name: string): string {
  const id = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return id.length > 0 ? id : "APEX_APP";
}

function applicationApk(name: string, title: string): string {
  return [
    `app ${identifier(name)} (`,
    `    name: ${title}`,
    "    navigation {",
    "        homeUrl: {",
    "            page: 1",
    "        }",
    "        loginUrl: {",
    "            page: LOGIN",
    "        }",
    "    }",
    "    css {",
    "        fileUrls: #APP_FILES#css/brand.css?v=#APP_VERSION#",
    "    }",
    "    runtime {",
    "        allowFeedback: true",
    "    }",
    ")",
    "",
  ].join("\n");
}

function homePage(name: string, title: string): string {
  return [
    "page 1 (",
    "    name: Home",
    "    alias: HOME",
    `    title: ${title}`,
    "    appearance {",
    "        pageTemplate: @/standard",
    "        templateOptions: #DEFAULT#",
    "    }",
    "    navigation {",
    "        cursorFocus: doNotFocusCursor",
    "    }",
    "",
    "    region hero (",
    "        name Welcome",
    "        type: staticContent",
    "        source {",
    "            htmlCode:",
    `                ${FENCE}html`,
    '                <section class="brand-hero">',
    `                  <p class="brand-eyebrow">${name}</p>`,
    `                  <h1 class="brand-hero-title">${title}</h1>`,
    '                  <p class="brand-hero-lede">',
    "                    Replace this line with the one job this app does for its user.",
    "                  </p>",
    '                  <a class="brand-button" href="f?p=&APP_ID.:1:&SESSION.">Start here</a>',
    "                </section>",
    `                ${FENCE}`,
    "        }",
    "        layout {",
    "            sequence: 10",
    "            slot: body",
    "        }",
    "        appearance {",
    "            staticId: p1-hero",
    "            template: @/standard",
    "            templateOptions: [",
    "                #DEFAULT#",
    "                t-Region--noPadding",
    "            ]",
    "        }",
    "    )",
    "",
    "    region start (",
    "        name First steps",
    "        type: staticContent",
    "        source {",
    "            htmlCode:",
    `                ${FENCE}html`,
    '                <div class="brand-card-grid">',
    '                  <article class="brand-card">',
    '                    <h2 class="brand-card-title">Model the data</h2>',
    '                    <p class="brand-card-body">Tables, constraints, and one package per business capability. Rules live in PL/SQL, not on pages.</p>',
    "                  </article>",
    '                  <article class="brand-card">',
    '                    <h2 class="brand-card-title">Design the screens</h2>',
    '                    <p class="brand-card-body">Write the page map and the look into design/requirement.md, then approve design/application-design.md.</p>',
    "                  </article>",
    '                  <article class="brand-card">',
    '                    <h2 class="brand-card-title">Pass the gates</h2>',
    '                    <p class="brand-card-body">apex_lint for the static rules, apex_validate for the compiler, apex_deploy for a previewed import.</p>',
    "                  </article>",
    "                </div>",
    `                ${FENCE}`,
    "        }",
    "        layout {",
    "            sequence: 20",
    "            slot: body",
    "        }",
    "        appearance {",
    "            staticId: p1-first-steps",
    "            template: @/standard",
    "            templateOptions: [",
    "                #DEFAULT#",
    "                t-Region--noPadding",
    "            ]",
    "        }",
    "    )",
    ")",
    "",
  ].join("\n");
}

function loginPage(title: string): string {
  return [
    "page 9999 (",
    "    name: Login Page",
    "    alias: LOGIN",
    `    title: ${title} - Sign In`,
    "    appearance {",
    "        pageTemplate: @/login",
    "        templateOptions: #DEFAULT#",
    "    }",
    "    navigation {",
    "        warnOnUnsavedChanges: false",
    "    }",
    "    security {",
    "        authentication: public",
    "        formAutoComplete: false",
    "    }",
    "",
    "    region login-region (",
    "        name Sign in",
    "        type: staticContent",
    "        layout {",
    "            sequence: 10",
    "            slot: contentBody",
    "        }",
    "        appearance {",
    "            staticId: p9999-login-region",
    "            template: @/login",
    "            templateOptions: #DEFAULT#",
    "        }",
    "        settings {",
    "            outputAs: text",
    "        }",
    "    )",
    "",
    "    pageItem P9999_USERNAME (",
    "        type: textField",
    "        label {",
    "            label: Username",
    "            alignment: right",
    "        }",
    "        settings {",
    "            trimSpaces: none",
    "        }",
    "        layout {",
    "            sequence: 10",
    "            region: @login-region",
    "            slot: regionBody",
    "            alignment: left",
    "        }",
    "        appearance {",
    "            staticId: p9999-username",
    "            template: @/hidden",
    "            templateOptions: #DEFAULT#",
    "            icon: fa-user",
    "            width: 40",
    "            valuePlaceholder: Username",
    "        }",
    "        validation {",
    "            maxLength: 100",
    "        }",
    "        sessionState {",
    "            storage: request",
    "        }",
    "    )",
    "",
    "    pageItem P9999_PASSWORD (",
    "        type: password",
    "        label {",
    "            label: Password",
    "            alignment: right",
    "        }",
    "        layout {",
    "            sequence: 20",
    "            region: @login-region",
    "            slot: regionBody",
    "            alignment: left",
    "        }",
    "        appearance {",
    "            staticId: p9999-password",
    "            template: @/hidden",
    "            templateOptions: #DEFAULT#",
    "            icon: fa-key",
    "            width: 40",
    "            valuePlaceholder: Password",
    "        }",
    "        validation {",
    "            maxLength: 100",
    "        }",
    "        sessionState {",
    "            storage: request",
    "        }",
    "    )",
    "",
    "    button login (",
    "        buttonName: LOGIN",
    "        label: Sign In",
    "        layout {",
    "            sequence: 30",
    "            region: @login-region",
    "            slot: next",
    "        }",
    "        appearance {",
    "            staticId: p9999-login-button",
    "            buttonTemplate: @/text-with-icon",
    "            hot: true",
    "            templateOptions: [",
    "                #DEFAULT#",
    "                t-Button--iconLeft",
    "            ]",
    "            icon: fa-sign-in",
    "        }",
    "        behavior {",
    "            warnOnUnsavedChanges: doNotCheck",
    "        }",
    "    )",
    "",
    "    process login (",
    "        name: Login",
    "        type: executeCode",
    "        source {",
    "            plsqlCode:",
    `                ${FENCE}plsql`,
    "                apex_authentication.login(",
    "                    p_username => :P9999_USERNAME,",
    "                    p_password => :P9999_PASSWORD",
    "                );",
    `                ${FENCE}`,
    "        }",
    "        execution {",
    "            sequence: 10",
    "        }",
    "    )",
    ")",
    "",
  ].join("\n");
}

const BRAND_CSS = `/* Brand layer - the only place a brand hex value may live.
   Pages use brand-* classes. Universal Theme variables are mapped below.
   Generated by pi-apex; edit the decisions here, not the pages. */

:root {
  /* ground and surfaces */
  --brand-ground: #f5f4f0;
  --brand-surface: #ffffff;
  --brand-surface-sunken: #eceae3;
  --brand-border: #dcd8cf;
  --brand-border-strong: #b9b3a5;

  /* ink */
  --brand-ink: #16181c;
  --brand-muted: #5c6068;

  /* brand */
  --brand-primary: #b0422b;
  --brand-primary-strong: #8f3220;
  --brand-primary-ink: #ffffff;
  --brand-accent: #1d6b5f;

  /* status */
  --brand-success: #1e6b3f;
  --brand-warning: #8a5a00;
  --brand-danger: #a3242b;

  /* shape and depth: one depth language, shadows only */
  --brand-radius-sm: 6px;
  --brand-radius: 10px;
  --brand-radius-lg: 18px;
  --brand-shadow: 0 1px 2px rgb(22 24 28 / 6%), 0 16px 32px -20px rgb(22 24 28 / 25%);

  /* type: one family, five steps, tabular numbers in data */
  --brand-font-ui: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
  --brand-font-mono: ui-monospace, SFMono-Regular, "Cascadia Mono", monospace;
  --brand-text-xs: 0.75rem;
  --brand-text-sm: 0.875rem;
  --brand-text-base: 1rem;
  --brand-text-lg: 1.125rem;
  --brand-text-xl: 1.375rem;
  --brand-text-2xl: 1.875rem;
  --brand-text-3xl: 2.5rem;
  --brand-leading-tight: 1.15;
  --brand-leading: 1.5;

  /* spacing: 4px base, 8px rhythm */
  --brand-space-1: 4px;
  --brand-space-2: 8px;
  --brand-space-3: 12px;
  --brand-space-4: 16px;
  --brand-space-5: 24px;
  --brand-space-6: 32px;
  --brand-space-7: 48px;
}

/* Universal Theme mapping. Only variables the APEX theme CSS reads. */
:root {
  --ut-palette-primary: var(--brand-primary);
  --ut-body-background-color: var(--brand-ground);
  --a-base-font-family: var(--brand-font-ui);
}

body {
  color: var(--brand-ink);
  font-family: var(--brand-font-ui);
  font-size: var(--brand-text-base);
  line-height: var(--brand-leading);
  -webkit-font-smoothing: antialiased;
}

/* Vita hard-codes the hot button colour on selectors, so restate it. */
.t-Button--hot,
.t-Button--hot:focus {
  background-color: var(--brand-primary);
  border-color: var(--brand-primary);
  color: var(--brand-primary-ink);
}

.t-Button--hot:hover {
  background-color: var(--brand-primary-strong);
  border-color: var(--brand-primary-strong);
  color: var(--brand-primary-ink);
}

/* Hero: one clear entry point, a real type jump, 60ch measure. */
.brand-hero {
  padding: var(--brand-space-7) var(--brand-space-6);
  background: var(--brand-surface);
  border: 1px solid var(--brand-border);
  border-radius: var(--brand-radius-lg);
  box-shadow: var(--brand-shadow);
}

.brand-eyebrow {
  margin: 0 0 var(--brand-space-2);
  font-size: var(--brand-text-xs);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--brand-primary);
}

.brand-hero-title {
  margin: 0 0 var(--brand-space-3);
  font-size: var(--brand-text-3xl);
  line-height: var(--brand-leading-tight);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--brand-ink);
}

.brand-hero-lede {
  margin: 0 0 var(--brand-space-5);
  max-width: 60ch;
  font-size: var(--brand-text-lg);
  line-height: var(--brand-leading);
  color: var(--brand-muted);
}

/* Buttons carry the shape decision: pill, 44px target, unmistakable weight. */
.brand-button,
.brand-button:visited {
  display: inline-flex;
  align-items: center;
  gap: var(--brand-space-2);
  min-height: 44px;
  padding: 10px 20px;
  border-radius: 999px;
  background: var(--brand-primary);
  color: var(--brand-primary-ink);
  font-size: var(--brand-text-sm);
  font-weight: 600;
  text-decoration: none;
}

.brand-button:hover {
  background: var(--brand-primary-strong);
  color: var(--brand-primary-ink);
}

/* Cards: border plus one shadow, never border plus a second frame. */
.brand-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: var(--brand-space-4);
}

.brand-card {
  padding: var(--brand-space-5);
  background: var(--brand-surface);
  border: 1px solid var(--brand-border);
  border-radius: var(--brand-radius);
  box-shadow: var(--brand-shadow);
}

.brand-card-title {
  margin: 0 0 var(--brand-space-2);
  font-size: var(--brand-text-base);
  font-weight: 650;
  color: var(--brand-ink);
}

.brand-card-body {
  margin: 0;
  font-size: var(--brand-text-sm);
  color: var(--brand-muted);
}

/* KPI strip: one row, responsive, tabular figures. */
.brand-kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--brand-space-4);
}

.brand-kpi {
  padding: var(--brand-space-5);
  background: var(--brand-surface);
  border: 1px solid var(--brand-border);
  border-radius: var(--brand-radius);
  box-shadow: var(--brand-shadow);
}

.brand-kpi-label {
  font-size: var(--brand-text-xs);
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--brand-muted);
}

.brand-kpi-value {
  margin-top: var(--brand-space-2);
  font-size: var(--brand-text-2xl);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
  color: var(--brand-ink);
}

.brand-kpi-delta {
  margin-top: var(--brand-space-1);
  font-size: var(--brand-text-sm);
  color: var(--brand-muted);
}

/* Status is text plus shape, never colour alone. Tints are derived, not hex. */
.brand-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  border: 1px solid transparent;
  font-size: var(--brand-text-xs);
  font-weight: 600;
  white-space: nowrap;
}

.brand-pill--neutral {
  background: var(--brand-surface-sunken);
  border-color: var(--brand-border);
  color: var(--brand-muted);
}

.brand-pill--success {
  background: color-mix(in srgb, var(--brand-success) 12%, white);
  border-color: color-mix(in srgb, var(--brand-success) 32%, white);
  color: var(--brand-success);
}

.brand-pill--warn {
  background: color-mix(in srgb, var(--brand-warning) 12%, white);
  border-color: color-mix(in srgb, var(--brand-warning) 32%, white);
  color: var(--brand-warning);
}

.brand-pill--danger {
  background: color-mix(in srgb, var(--brand-danger) 12%, white);
  border-color: color-mix(in srgb, var(--brand-danger) 32%, white);
  color: var(--brand-danger);
}

/* Empty state: a sentence and a next action. */
.brand-empty {
  padding: var(--brand-space-6);
  text-align: center;
  background: var(--brand-surface);
  border: 1px dashed var(--brand-border-strong);
  border-radius: var(--brand-radius);
  color: var(--brand-muted);
}

.brand-empty-title {
  margin-bottom: var(--brand-space-2);
  font-size: var(--brand-text-lg);
  font-weight: 650;
  color: var(--brand-ink);
}

:focus-visible {
  outline: 2px solid var(--brand-accent);
  outline-offset: 2px;
}

@media (max-width: 640px) {
  .brand-hero {
    padding: var(--brand-space-5) var(--brand-space-4);
  }

  .brand-hero-title {
    font-size: var(--brand-text-2xl);
  }
}

@media (prefers-reduced-motion: reduce) {
  * {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
`;

function requirementTemplate(title: string): string {
  return [
    "# Requirement",
    "",
    "You own this file. The agent reads it and never edits it.",
    "State pages, rules, and the look you want. Vague input produces stock output.",
    "",
    "## Pages",
    "",
    `- Page 1 Home: what the user sees first, and the one action available there (${title}).`,
    "- Page 2 <name>: who uses it, what they do, what is on screen.",
    "",
    "## Business rules",
    "",
    "- <rule>: the state change, who may trigger it, what must be validated.",
    "",
    "## Look and feel",
    "",
    "- Brand: <colour or mood>. Density: <compact or comfortable>.",
    "- Reference: <URL, or none>. Anything borrowed must be named.",
    "- Non-negotiables: accessible contrast, keyboard reachable, mobile at 390px.",
    "",
  ].join("\n");
}

function write(
  root: string,
  relative: string,
  content: string,
  force: boolean,
  result: ScaffoldResult,
): void {
  const target = path.join(root, relative);
  if (fs.existsSync(target) && !force) {
    result.skipped.push(relative);
    return;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, { encoding: "utf8" });
  result.created.push(relative);
}

export function scaffoldApp(options: ScaffoldOptions): ScaffoldResult {
  const appDir = path.resolve(options.directory);
  const version = options.version ?? "26.2.0";
  const title = options.title ?? options.name;
  const force = options.force === true;
  const result: ScaffoldResult = { appDir, created: [], skipped: [] };

  write(
    appDir,
    ".apex/apexlang.json",
    `${JSON.stringify({ mmdVersion: version }, null, 2)}\n`,
    force,
    result,
  );
  write(appDir, "application.apx", applicationApk(options.name, title), force, result);
  write(appDir, "pages/p00001-home.apx", homePage(options.name, title), force, result);
  write(appDir, "pages/p09999-login.apx", loginPage(title), force, result);
  write(
    appDir,
    "shared-components/static-files.apx",
    `file "css/brand.css" (\n    mimeType: text/css\n    charSet: utf-8\n)\n`,
    force,
    result,
  );
  write(appDir, "shared-components/static-files/css/brand.css", BRAND_CSS, force, result);
  write(appDir, "design/requirement.md", requirementTemplate(title), force, result);

  return result;
}
