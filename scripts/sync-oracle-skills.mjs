#!/usr/bin/env node
// Fetch Oracle's APEXLang skills (github.com/oracle/skills, UPL 1.0) at the
// pinned commit into vendor/oracle-skills. Only the apex/ domain is checked
// out. Needs git on PATH; works on Windows, macOS, and Linux.
//
//   node scripts/sync-oracle-skills.mjs            pinned commit (default)
//   node scripts/sync-oracle-skills.mjs --ref main  newest upstream (then run the tests)

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const oracleTs = fs.readFileSync(path.join(root, "src", "oracle.ts"), "utf8");
const pinned = /ORACLE_SKILLS_REF = "([0-9a-f]{40})"/.exec(oracleTs)?.[1];
const refFlag = process.argv.indexOf("--ref");
const ref = refFlag > 0 ? process.argv[refFlag + 1] : pinned;
const target = path.join(root, "vendor", "oracle-skills");
const url = "https://github.com/oracle/skills.git";

function git(args, cwd = target) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.error) {
    console.error(`git is not available: ${result.error.message}`);
    process.exit(2);
  }
  if (result.status !== 0) {
    console.error(`git ${args.join(" ")} failed:\n${result.stderr || result.stdout}`);
    process.exit(1);
  }
  return result.stdout.trim();
}

if (!ref) {
  console.error("No ref: pass --ref or set ORACLE_SKILLS_REF in src/oracle.ts");
  process.exit(2);
}

fs.mkdirSync(target, { recursive: true });
if (!fs.existsSync(path.join(target, ".git"))) {
  git(["init", "-q"]);
  git(["remote", "add", "origin", url]);
}
git(["config", "core.sparseCheckout", "true"]);
git(["sparse-checkout", "set", "--no-cone", "/apex/", "/LICENSE.txt", "/README.md"]);
git(["fetch", "-q", "--depth", "1", "origin", ref]);
git(["-c", "advice.detachedHead=false", "checkout", "-q", "--force", "FETCH_HEAD"]);
const head = git(["rev-parse", "HEAD"]);

const apex = path.join(target, "apex");
const releases = fs
  .readdirSync(apex)
  .map((name) => /^apexlang-(\d+-\d+)-inventory$/.exec(name)?.[1])
  .filter(Boolean)
  .map((slug) => slug.replace("-", "."));

console.log(`Oracle skills ${head.slice(0, 12)} -> ${path.relative(root, target)}`);
console.log(`APEX releases covered: ${releases.join(", ")}`);
if (pinned && head !== pinned) {
  console.log(`Note: not the pinned commit (${pinned.slice(0, 12)}). Run npm test before trusting it.`);
}
