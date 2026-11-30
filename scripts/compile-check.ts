// Real compiler gate: run SQLcl `apex validate` (no database needed).
//
//   node --experimental-strip-types scripts/compile-check.ts            self-test
//   node --experimental-strip-types scripts/compile-check.ts path/to/app [more apps]
//
// Self-test scaffolds one app per APEX release that Oracle's skills cover,
// adds a page holding every brand pattern, and compiles each. This is the
// check that turns "matches the inventory" into "compiles". It runs in CI
// (.github/workflows/ci.yml), so nobody needs SQLcl or Java on their laptop.
//
// Needs SQLCL_BIN (or `sql` on PATH) and Java 17+.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { formatReport, lintApp } from "../src/lint.ts";
import { findOracleSkills, supportedReleases } from "../src/oracle.ts";
import { listPatterns, patternCode } from "../src/patterns.ts";
import { scaffoldApp } from "../src/scaffold.ts";
import { findSqlcl, validateApp } from "../src/sqlcl.ts";

function patternPage(): string {
  const blocks = listPatterns()
    .map((pattern, index) => {
      const code = patternCode(pattern.name) ?? "";
      return code
        .replace(/^region ([a-z0-9-]+) \(/, `region $1-${index} (`)
        .replace(/sequence: \d+/, `sequence: ${(index + 1) * 10}`)
        .split("\n")
        .map((line) => (line ? `    ${line}` : line))
        .join("\n");
    })
    .join("\n\n");
  return [
    "page 2 (",
    "    name: Patterns",
    "    alias: PATTERNS",
    "    title: Patterns",
    "    appearance {",
    "        pageTemplate: @/standard",
    "        templateOptions: #DEFAULT#",
    "    }",
    "",
    blocks,
    "",
    ")",
    "",
  ].join("\n");
}

function selfTestApps(): string[] {
  const skills = findOracleSkills();
  if (!skills.available) {
    console.error(skills.reason);
    process.exit(2);
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "forge-compile-"));
  return supportedReleases(skills).map((release) => {
    const result = scaffoldApp({
      directory: path.join(root, `forge-${release.replace(".", "-")}`),
      name: `forge-${release.replace(".", "-")}`,
      title: `Forge ${release}`,
      version: release,
      skills,
    });
    if (result.problem) {
      console.error(result.problem);
      process.exit(2);
    }
    fs.writeFileSync(path.join(result.appDir, "pages", "p00002-patterns.apx"), patternPage(), "utf8");
    return result.appDir;
  });
}

const sqlcl = findSqlcl();
if (!sqlcl.available) {
  console.error(`NOT VERIFIED: ${sqlcl.reason}`);
  process.exit(2);
}

const apps = process.argv.slice(2).length ? process.argv.slice(2).map((dir) => path.resolve(dir)) : selfTestApps();
let failed = 0;
for (const app of apps) {
  const lint = lintApp(app);
  const run = validateApp(app);
  const verdict = run.ok ? "PASS" : "FAIL";
  console.log(`\n=== ${verdict}  apex validate  ${app}`);
  console.log(`lint ${lint.errors === 0 ? "PASS" : "FAIL"} | inventory ${lint.inventory.status === "checked" ? (lint.inventory.errors === 0 ? "PASS" : "FAIL") : "NOT CHECKED"}`);
  console.log(run.output || run.reason || "(no output)");
  if (lint.errors > 0) console.log(formatReport(lint, { verbose: true }));
  if (!run.ok) failed += 1;
  // Disagreement between the offline gate and the compiler is a bug in the gate.
  if (!run.ok && lint.errors === 0) {
    console.log("NOTE: the static gate passed but the compiler failed. Add a lint rule or a test for this case.");
  }
}
console.log(`\n${apps.length - failed}/${apps.length} app(s) compiled`);
process.exit(failed > 0 ? 1 : 0);
