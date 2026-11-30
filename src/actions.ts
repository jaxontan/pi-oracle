// Shared APEX actions.
//
// This module has no Pi imports, so the engine stays testable on its own and
// could be wrapped by another host later without a second implementation.

import path from "node:path";

import { formatReport, lintApp, readApxVersion, resolveAppDir } from "./lint.ts";
import { findOracleSkills, supportedReleases } from "./oracle.ts";
import { findExample, listPatterns, renderPattern } from "./patterns.ts";
import { scaffoldApp } from "./scaffold.ts";
import { findSqlcl, importSql, validateApp } from "./sqlcl.ts";

export const OUTPUT_LIMIT = 4000;

export function clamp(value: string, limit = OUTPUT_LIMIT): string {
  if (value.length <= limit) return value;
  return `${value.slice(0, limit)}\n... truncated (${value.length - limit} more characters)`;
}

export function resolveTarget(requested?: string): { dir: string; problem?: string } {
  const start = requested ? path.resolve(requested) : process.cwd();
  const dir = resolveAppDir(start);
  if (!dir) {
    return {
      dir: start,
      problem:
        `No APEXLang app found from ${start}. Looked for .apex/apexlang.json or pages/*.apx ` +
        `in that directory, an app/ child, and its parents. Pass path, or scaffold one with apex_scaffold.`,
    };
  }
  return { dir };
}

export function versionLine(appDir: string): string {
  const version = readApxVersion(appDir);
  if (!version) return "no version lock (.apex/apexlang.json missing)";
  const releases = supportedReleases(findOracleSkills());
  if (releases.length === 0) return `${version} (locked; Oracle skills not installed, release not checked)`;
  const release = /^(\d+\.\d+)/.exec(version)?.[1] ?? version;
  return releases.includes(release)
    ? `${version} (locked)`
    : `${version} (UNSUPPORTED: installed Oracle skills cover ${releases.join(", ")}; do not substitute another release)`;
}

export function skillsLine(): string {
  const skills = findOracleSkills();
  return skills.available
    ? `${skills.apexDir} (via ${skills.source}; releases ${supportedReleases(skills).join(", ")})`
    : `MISSING - ${skills.reason}`;
}

export function inspectApp(requested?: string): string {
  const { dir, problem } = resolveTarget(requested);
  if (problem) return problem;
  const report = lintApp(dir);
  const pages =
    report.pages.length > 0
      ? report.pages
          .map(
            (page) =>
              `${page.number} ${page.alias ?? "(no alias)"}${page.name ? ` - ${page.name}` : ""}`,
          )
          .join("\n         ")
      : "none";
  const lines = [
    `APEX PROJECT  ${path.basename(dir)}`,
    `dir      ${dir}`,
    `version  ${versionLine(dir)}`,
    `pages    ${pages}`,
    `apx      ${report.apxFiles} file(s), ${report.pages.reduce((total, page) => total + page.regions, 0)} region(s)`,
    `brand    ${report.brandCss ?? "missing - app renders as stock Universal Theme"} (${report.tokens.length} token(s))`,
    `oracle   ${skillsLine()}`,
    `inventory ${report.inventory.status === "checked" ? `${report.inventory.version} ${report.inventory.errors === 0 ? "PASS" : `FAIL (${report.inventory.errors})`}` : "NOT CHECKED"}`,
    `gate     ${report.errors === 0 ? "PASS" : "FAIL"} static, ${report.score}/100 ${report.grade}`,
    `compiler ${findSqlcl(dir).available ? "SQLcl found - apex_validate can compile" : "no SQLcl - compile happens in CI or on a machine with SQLcl"}`,
    "",
    "next     apex_example for a real Oracle block, apex_patterns for a brand region, apex_validate before claiming it builds",
  ];
  return lines.join("\n");
}

export function lintTree(requested?: string, verbose = false): string {
  const { dir, problem } = resolveTarget(requested);
  if (problem) return problem;
  return formatReport(lintApp(dir), { verbose });
}

export function validateTree(requested?: string): string {
  const { dir, problem } = resolveTarget(requested);
  if (problem) return problem;

  const report = lintApp(dir);
  const staticLine = `static   ${report.errors === 0 ? "PASS" : "FAIL"} ${report.score}/100 ${report.grade} (${report.errors} error, ${report.warnings} warn)`;
  const location = findSqlcl(dir);
  if (!location.available) {
    return [
      "APEX VALIDATE  BLOCKED",
      `dir      ${dir}`,
      staticLine,
      `compiler ${location.reason ?? "SQLcl not found."}`,
      "",
      `inventory ${report.inventory.status === "checked" ? `${report.inventory.version} ${report.inventory.errors === 0 ? "PASS" : "FAIL"}` : "NOT CHECKED"} (structure only, not a compile)`,
      "",
      "VERDICT  NOT VERIFIED. Nothing here observed a compile.",
      "Do not tell the user the tree builds. Options: install SQLcl 26.1.2+ and set SQLCL_BIN,",
      "or push the branch and let the `compile` GitHub Actions job run apex validate.",
    ].join("\n");
  }

  const run = validateApp(dir);
  return [
    `APEX VALIDATE  ${run.ok ? "PASS" : "FAIL"}`,
    `dir      ${dir}`,
    staticLine,
    `compiler ${location.bin}`,
    `exit     ${run.status ?? "n/a"}`,
    "",
    clamp(run.output || "(no output)"),
  ].join("\n");
}

export function patternsText(name?: string): string {
  if (!name) {
    const list = listPatterns()
      .map((pattern) => `${pattern.name.padEnd(14)} ${pattern.summary}`)
      .join("\n");
    return [
      "APEX FORGE BRAND PATTERNS",
      list,
      "",
      "Call apex_patterns with one name to load it. For anything else (reports, forms, items,",
      "buttons, processes, LOVs, authorizations) call apex_example: it cuts a real block from",
      "Oracle's example apps for this app's release.",
    ].join("\n");
  }
  const body = renderPattern(name);
  if (body) return body;
  const names = listPatterns()
    .map((pattern) => pattern.name)
    .join(", ");
  return `Unknown pattern "${name}". Available: ${names}.`;
}

export function exampleText(query: {
  component: string;
  type?: string;
  contains?: string;
  path?: string;
}): string {
  const skills = findOracleSkills();
  if (!skills.available) return `APEX EXAMPLE  UNAVAILABLE\n${skills.reason}`;
  const { dir, problem } = resolveTarget(query.path);
  const version = (!problem && readApxVersion(dir)) || "26.2";
  const hit = findExample(skills, version, query);
  if (typeof hit === "string") return `APEX EXAMPLE  NONE\n${hit}`;
  return [
    `APEX EXAMPLE  ${query.component}${query.type ? ` ${query.type}` : ""}  (APEX ${version}, ${hit.totalMatches} match(es))`,
    `source   oracle/skills ${hit.file}:${hit.line}`,
    "",
    "```apx",
    hit.text,
    "```",
    hit.truncated ? "(truncated - read the source file for the rest)" : "",
    "Rename identifiers, items, tables, and @references to this app's; keep the structure.",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

export interface ScaffoldRequest {
  name: string;
  title?: string;
  directory?: string;
  version?: string;
  force?: boolean;
  /** Directory used to resolve a relative target when `directory` is omitted. */
  baseDir?: string;
}

export function scaffoldTree(options: ScaffoldRequest): string {
  const slug = options.name.toLowerCase().trim().replace(/\s+/g, "-");
  if (!/^[a-z][a-z0-9-]{1,40}$/.test(slug)) {
    return `Invalid name "${options.name}". Use lowercase letters, digits, and hyphens, starting with a letter.`;
  }
  const version = options.version ?? "26.2";
  const target = options.directory
    ? path.resolve(options.directory)
    : path.join(options.baseDir ?? process.cwd(), slug);

  const result = scaffoldApp({
    directory: target,
    name: options.name,
    title: options.title,
    version,
    force: options.force === true,
  });
  if (result.problem) return `APEX SCAFFOLD  REFUSED\n${result.problem}`;
  const report = lintApp(result.appDir);
  return [
    `APEX SCAFFOLD  ${result.appDir}`,
    `base     Oracle example-0 (${result.mmdVersion}), compile-proven by Oracle`,
    `layered  application.apx identity + css, pages/p00001-home.apx, brand.css, ../design/requirement.md`,
    `files    ${result.created.length} created${result.skipped.length ? `, ${result.skipped.length} skipped (pass force to overwrite)` : ""}`,
    "",
    formatReport(report),
    "",
    "Next: read design/requirement.md, write design/application-design.md from it, and stop for approval before building pages.",
  ].join("\n");
}

export function deployPreview(requested?: string, workspace?: string): string {
  const { dir, problem } = resolveTarget(requested);
  if (problem) return problem;

  const report = lintApp(dir);
  if (report.errors > 0) {
    return [
      "APEX DEPLOY  REFUSED",
      `dir      ${dir}`,
      `lint     ${report.errors} error(s). A deploy now would ship a known-broken tree.`,
      "",
      formatReport(report),
    ].join("\n");
  }

  return [
    "APEX DEPLOY  PREVIEW (nothing executed)",
    `dir      ${dir}`,
    `lint     PASS ${report.score}/100 ${report.grade} (${report.warnings} warning)`,
    `workspace ${workspace ?? "(default)"}`,
    "",
    "SQLcl would run:",
    importSql(dir, workspace),
    "Real import needs: SQLCL_CONNECTION_STRING or SQLCL_CONNECTION_NAME, APEX_DEPLOY_ALLOW=1,",
    "and an explicit whatIf:false. Ask the user to approve the named target first.",
  ].join("\n");
}
