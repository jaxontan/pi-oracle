// Gate tests. Run with: npm test
// Exercises the rules against real scaffolded files, so a rule that silently
// stops firing fails here instead of in a deploy.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { contrastRatio, formatReport, lintApp, resolveAppDir } from "../src/lint.ts";
import { listPatterns, renderPattern } from "../src/patterns.ts";
import { scaffoldApp } from "../src/scaffold.ts";

let checks = 0;
let failures = 0;

function test(name: string, fn: () => void): void {
  checks += 1;
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${name}`);
    // On GitHub Actions, also raise an annotation: annotations are readable
    // without signing in, the raw log is not.
    if (process.env.GITHUB_ACTIONS) {
      const detail = String((error as Error).message ?? error).replace(/\r?\n/g, "%0A").slice(0, 1500);
      console.log(`::error title=${name.replace(/[:,]/g, " ")}::${detail}`);
    }
    console.log(`     ${(error as Error).message.split("\n")[0]}`);
  }
}

const tempDirs: string[] = [];

function freshApp(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pi-apex-"));
  tempDirs.push(root);
  const result = scaffoldApp({ directory: root, name: "time-off", title: "Time Off Portal" });
  if (result.problem) throw new Error(result.problem);
  return result.appDir;
}

function pagePath(root: string, name: string): string {
  return path.join(root, "pages", name);
}

test("scaffold produces a tree that passes the static gate", () => {
  const root = freshApp();
  const report = lintApp(root);
  assert.equal(report.errors, 0, JSON.stringify(report.findings, null, 2));
  assert.equal(report.warnings, 0, JSON.stringify(report.findings, null, 2));
  assert.equal(report.inventory.status, "checked", report.inventory.note);
  assert.deepEqual(
    report.pages.filter((page) => page.number > 0).map((page) => page.alias),
    ["HOME", "LOGIN"],
  );
  assert.ok(report.tokens.length >= 12, `expected a token system, got ${report.tokens.length}`);
  assert.ok(report.score >= 90, `score ${report.score}`);
});

test("scaffold files are UTF-8 without BOM and LF only", () => {
  const root = freshApp();
  for (const relative of [
    "application.apx",
    "pages/p00001-home.apx",
    "pages/p09999-login.apx",
    "shared-components/static-files.apx",
  ]) {
    const bytes = fs.readFileSync(path.join(root, relative));
    assert.ok(!bytes.includes(13), `${relative} contains CR`);
    const bom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    assert.ok(!bom, `${relative} starts with a BOM`);
  }
});

test("resolveAppDir walks up from a nested file", () => {
  const root = freshApp();
  const nested = path.join(root, "pages");
  assert.equal(resolveAppDir(nested), root);
  const file = pagePath(root, "p00001-home.apx");
  assert.equal(resolveAppDir(file), root);
});

test("resolveAppDir returns undefined when there is no app", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pi-apex-empty-"));
  tempDirs.push(root);
  assert.equal(resolveAppDir(root), undefined);
});

test("CRLF is a hard error", () => {
  const root = freshApp();
  const target = pagePath(root, "p00001-home.apx");
  fs.writeFileSync(target, fs.readFileSync(target, "utf8").replace(/\n/g, "\r\n"));
  const report = lintApp(root);
  assert.ok(
    report.findings.some((finding) => finding.rule === "line-endings" && finding.severity === "error"),
    "line-endings error missing",
  );
});

test("a UTF-8 BOM is a hard error", () => {
  const root = freshApp();
  const target = pagePath(root, "p00001-home.apx");
  const body = fs.readFileSync(target);
  fs.writeFileSync(target, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]));
  const report = lintApp(root);
  assert.ok(report.findings.some((finding) => finding.rule === "bom"));
});

test("inline style is an error", () => {
  const root = freshApp();
  const target = pagePath(root, "p00001-home.apx");
  fs.writeFileSync(
    target,
    fs
      .readFileSync(target, "utf8")
      .replace('<section class="brand-hero">', '<section class="brand-hero" style="color:red">'),
  );
  const report = lintApp(root);
  const finding = report.findings.find((item) => item.rule === "inline-style");
  assert.ok(finding, "inline-style finding missing");
  assert.equal(finding?.severity, "error");
});

test("a hex colour in .apx is a warning", () => {
  const root = freshApp();
  const target = pagePath(root, "p00001-home.apx");
  fs.writeFileSync(
    target,
    fs.readFileSync(target, "utf8").replace("title: Time Off Portal", "title: Time Off Portal #b0422b"),
  );
  const report = lintApp(root);
  assert.ok(report.findings.some((finding) => finding.rule === "hex-in-apx"));
});

test("page number drift is an error", () => {
  const root = freshApp();
  fs.writeFileSync(
    pagePath(root, "p00007-extra.apx"),
    "page 8 (\n    name: Extra\n    alias: EXTRA\n)\n",
  );
  const report = lintApp(root);
  assert.ok(report.findings.some((finding) => finding.rule === "page-number-mismatch"));
});

test("a missing page alias is a warning", () => {
  const root = freshApp();
  fs.writeFileSync(pagePath(root, "p00005-extra.apx"), "page 5 (\n    name: Extra\n)\n");
  const report = lintApp(root);
  assert.ok(report.findings.some((finding) => finding.rule === "page-alias-missing"));
});

test("brand.css that is not loaded by application.apx is reported", () => {
  const root = freshApp();
  const target = path.join(root, "application.apx");
  fs.writeFileSync(
    target,
    fs
      .readFileSync(target, "utf8")
      .replace("        fileUrls: #APP_FILES#css/brand.css?v=#APP_VERSION#\n", "        fileUrls:\n"),
  );
  const report = lintApp(root);
  assert.ok(report.findings.some((finding) => finding.rule === "brand-css-unlinked"));
});

test("low contrast primary ink is reported", () => {
  const root = freshApp();
  const target = path.join(root, "shared-components/static-files/css/brand.css");
  fs.writeFileSync(
    target,
    fs
      .readFileSync(target, "utf8")
      .replace("--brand-primary-ink: #ffffff;", "--brand-primary-ink: #8a6a60;"),
  );
  const report = lintApp(root);
  const finding = report.findings.find((item) => item.rule === "contrast");
  assert.ok(finding, "contrast finding missing");
  assert.equal(finding?.severity, "warn");
});

test("an undefined brand-* class is an error", () => {
  const root = freshApp();
  const target = pagePath(root, "p00001-home.apx");
  fs.writeFileSync(
    target,
    fs
      .readFileSync(target, "utf8")
      .replace('<section class="brand-hero">', '<section class="brand-hero brand-nope">'),
  );
  const report = lintApp(root);
  const finding = report.findings.find((item) => item.rule === "brand-class-undefined");
  assert.ok(finding, "brand-class-undefined missing");
  assert.equal(finding?.severity, "error");
});

test("a hex literal outside the token block is reported", () => {
  const root = freshApp();
  const target = path.join(root, "shared-components/static-files/css/brand.css");
  fs.appendFileSync(target, "\n.legacy-panel { color: #ffffff; background: #000000; }\n");
  const report = lintApp(root);
  assert.ok(report.findings.some((finding) => finding.rule === "hex-in-brand-css"));
});

test("a hard-coded KPI value is reported", () => {
  const root = freshApp();
  const target = pagePath(root, "p00001-home.apx");
  fs.writeFileSync(
    target,
    fs
      .readFileSync(target, "utf8")
      .replace(
        '<section class="brand-hero">',
        '<div class="brand-kpi-value">128</div><section class="brand-hero">',
      ),
  );
  const report = lintApp(root);
  assert.ok(report.findings.some((finding) => finding.rule === "hardcoded-stat"));
});

test("contrastRatio matches known WCAG values", () => {
  assert.equal(Number(contrastRatio("#000000", "#ffffff").toFixed(2)), 21);
  assert.equal(Number(contrastRatio("#ffffff", "#ffffff").toFixed(2)), 1);
});

test("pattern library exposes the brand patterns only", () => {
  const names = listPatterns().map((pattern) => pattern.name);
  assert.deepEqual(names, ["hero", "kpi-row", "card-grid", "empty-state", "status-pill"]);
  assert.match(renderPattern("kpi-row") ?? "", /brand-kpi-grid/);
  assert.equal(renderPattern("nope"), undefined);
});

test("formatReport leads with the verdict", () => {
  const report = lintApp(freshApp());
  const output = formatReport(report);
  assert.match(output, /^APEX LINT {2}PASS/);
  assert.match(output, /oracle inventory 26\.2: PASS/);
  assert.match(output, /This is not a compile/);
});

for (const dir of tempDirs) {
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures > 0) process.exit(1);
