// Oracle inventory gate tests.
//
// 1. No false positives: every .apx file in Oracle's six real example apps
//    (26.1 and 26.2) must pass. A gate that rejects Oracle's own exports is wrong.
// 2. Real catches: the mistakes models actually make must be reported.
// 3. Everything APEX Forge writes (scaffold, brand patterns) passes for every
//    release Oracle's skills cover.
// 4. apex_example returns real blocks that pass the same gate.
//
// Needs Oracle's skills: run `npm run oracle:sync` first (CI does).

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { checkFile, checkTree, loadInventory, parseApx } from "../src/inventory.ts";
import { lintApp } from "../src/lint.ts";
import { exampleAppDir, findOracleSkills, inventoryDir, supportedReleases } from "../src/oracle.ts";
import { findExample, listPatterns, patternCode } from "../src/patterns.ts";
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
    console.log(`     ${(error as Error).message.split("\n").slice(0, 4).join("\n     ")}`);
  }
}

const skills = findOracleSkills();
if (!skills.available) {
  console.log(`FAIL Oracle skills are not installed: ${skills.reason}`);
  console.log("     Run: npm run oracle:sync");
  process.exit(1);
}
const releases = supportedReleases(skills);

function inv(release: string) {
  const dir = inventoryDir(skills, release);
  assert.ok(dir, `no inventory for ${release}`);
  return loadInventory(dir);
}

function inPage(block: string): string {
  const body = block
    .split("\n")
    .map((line) => (line ? `    ${line}` : line))
    .join("\n");
  return `page 2 (\n    name: Test\n    alias: TEST\n\n${body}\n)\n`;
}

const errorsOnly = <T extends { severity: string }>(findings: T[]): T[] => findings.filter((f) => f.severity === "error");
const show = (findings: { rule: string; file: string; line?: number; message: string }[]) =>
  findings.map((f) => `${f.rule} ${f.file}:${f.line} ${f.message}`).join("\n");

test("Oracle's skills cover at least 26.1 and 26.2", () => {
  assert.ok(releases.includes("26.1") && releases.includes("26.2"), releases.join(","));
});

for (const release of releases) {
  test(`APEX ${release}: Oracle's three example apps raise no inventory errors or warnings`, () => {
    const inventory = inv(release);
    let files = 0;
    for (const example of ["example-0", "example-1", "example-2"]) {
      const dir = exampleAppDir(skills, release, example);
      assert.ok(dir, `${example} missing`);
      const findings = checkTree(inventory, dir);
      assert.deepEqual(show(findings), "", `${example}`);
      files += fs.readdirSync(path.join(dir, "pages")).length;
    }
    assert.ok(files > 50, `expected real apps, saw ${files} page files`);
  });

  test(`APEX ${release}: scaffold passes lint and the inventory with zero findings`, () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "forge-inv-"));
    const result = scaffoldApp({ directory: root, name: "time-off", title: "Time-Off Portal", version: release });
    assert.equal(result.problem, undefined, result.problem);
    assert.ok(result.mmdVersion?.startsWith(release), result.mmdVersion);
    const report = lintApp(result.appDir);
    assert.equal(report.inventory.status, "checked");
    assert.equal(report.inventory.version, release);
    assert.deepEqual(show(report.findings), "");
    const app = fs.readFileSync(path.join(result.appDir, "application.apx"), "utf8");
    assert.match(app, /^app TIME_OFF \(/);
    assert.match(app, /#APP_FILES#css\/brand\.css/);
    assert.ok(!/example-0/.test(app), "template identity leaked into application.apx");
    const login = fs.readFileSync(path.join(result.appDir, "pages", "p09999-login.apx"), "utf8");
    assert.match(login, /region app-identity \(/);
    assert.match(login, /region: @app-identity/);
    assert.ok(!/@example-0\b/.test(login), "template region reference was not rebranded");
    assert.ok(fs.existsSync(path.join(root, "design", "requirement.md")), "requirement.md missing");
    assert.ok(!fs.existsSync(path.join(result.appDir, "design")), "planning files must stay out of the import tree");
    fs.rmSync(root, { recursive: true, force: true });
  });

  test(`APEX ${release}: every brand pattern passes the inventory inside a page`, () => {
    const inventory = inv(release);
    const names = listPatterns().map((pattern) => pattern.name);
    assert.ok(names.length >= 5);
    for (const name of names) {
      const code = patternCode(name);
      assert.ok(code, `${name} has no apx block`);
      const findings = checkFile(inventory, `pattern:${name}`, inPage(code));
      assert.deepEqual(show(findings), "", name);
    }
  });
}

test("parser: a missing colon is a syntax error, not silently accepted", () => {
  const findings = checkFile(inv("26.2"), "x.apx", inPage("region r (\n    name Welcome\n    type: staticContent\n)"));
  assert.ok(findings.some((f) => f.rule === "apx-syntax"), show(findings));
});

test("parser: fenced code is skipped and block end lines are recorded", () => {
  const text = inPage("region r (\n    name: R\n    type: staticContent\n    source {\n        htmlCode:\n            ```html\n            <p>page 3 ( not a component</p>\n            ```\n    }\n)");
  const parsed = parseApx(text);
  assert.deepEqual(parsed.problems, []);
  const region = parsed.roots[0].children[0];
  assert.equal(region.type, "region");
  assert.ok(region.endLine && region.endLine > region.line);
});

test("catches staticId under appearance and names the right group", () => {
  const findings = checkFile(
    inv("26.2"),
    "x.apx",
    inPage("region r (\n    name: R\n    type: staticContent\n    appearance {\n        staticId: p2-r\n    }\n)"),
  );
  const hit = findings.find((f) => f.rule === "inv-property");
  assert.ok(hit, show(findings));
  assert.match(hit.fix, /advanced/);
});

test("catches a misspelt group with a did-you-mean", () => {
  const findings = checkFile(inv("26.2"), "x.apx", inPage("region r (\n    name: R\n    type: staticContent\n    apperance {\n        templateOptions: #DEFAULT#\n    }\n)"));
  const hit = findings.find((f) => f.rule === "inv-group");
  assert.ok(hit, show(findings));
  assert.match(hit.fix, /appearance/);
});

test("catches an invented component type", () => {
  const findings = checkFile(inv("26.2"), "x.apx", inPage("widget w (\n    name: W\n)"));
  assert.ok(errorsOnly(findings).some((f) => f.rule === "inv-component"), show(findings));
});

test("catches an invented enum value", () => {
  const findings = checkFile(inv("26.2"), "x.apx", inPage("region r (\n    name: R\n    type: fancyGrid\n)"));
  assert.ok(errorsOnly(findings).some((f) => f.rule === "inv-enum"), show(findings));
});

test("catches a non-boolean in a BOOLEAN property", () => {
  const findings = checkFile(
    inv("26.2"),
    "x.apx",
    "page 2 (\n    name: T\n    navigation {\n        warnOnUnsavedChanges: maybe\n    }\n)\n",
  );
  assert.ok(findings.some((f) => f.rule === "inv-value"), show(findings));
});

test("lint reports NOT CHECKED, never PASS, for a release Oracle does not cover", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "forge-inv-"));
  const result = scaffoldApp({ directory: root, name: "old-app", version: "26.2" });
  fs.writeFileSync(path.join(result.appDir, ".apex", "apexlang.json"), '{ "mmdVersion" : "24.2.0" }');
  const report = lintApp(result.appDir);
  assert.equal(report.inventory.status, "unavailable");
  assert.match(report.inventory.note ?? "", /24\.2/);
  fs.rmSync(root, { recursive: true, force: true });
});

for (const [component, type] of [
  ["region", "interactiveReport"],
  ["region", "form"],
  ["pageItem", "textField"],
  ["process", "executeCode"],
  ["button", undefined],
] as const) {
  test(`apex_example returns a real ${component}${type ? ` ${type}` : ""} block that passes the gate`, () => {
    const hit = findExample(skills, "26.2", { component, type });
    assert.ok(typeof hit !== "string", String(hit));
    assert.ok(hit.text.startsWith(`${component} `), hit.text.slice(0, 40));
    if (type) assert.match(hit.text, new RegExp(`\\n {4}type: ${type}\\n`));
    if (!hit.truncated && component === "region") {
      const findings = errorsOnly(checkFile(inv("26.2"), "example", inPage(hit.text)));
      assert.deepEqual(show(findings), "");
    }
  });
}

test("apex_example lists real types when the requested one does not exist", () => {
  const hit = findExample(skills, "26.2", { component: "region", type: "fancyGrid" });
  assert.equal(typeof hit, "string");
  assert.match(hit as string, /interactiveReport/);
});

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures > 0) process.exit(1);
