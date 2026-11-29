// Shared APEX actions.
//
// This module has no Pi imports. The Pi extension and the MCP server (used by
// Qwen Code and any other MCP host) call the same functions, so the gate, the
// report format, and the wording can never drift between hosts.

import path from "node:path";

import { formatReport, lintApp, readApxVersion, resolveAppDir } from "./lint.ts";
import { listPatterns, renderPattern } from "./patterns.ts";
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
  const supported = /^26\.(1|2)/.test(version);
  return supported
    ? `${version} (locked)`
    : `${version} (UNSUPPORTED: this pack targets 26.1 and 26.2)`;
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
    `gate     ${report.errors === 0 ? "PASS" : "FAIL"} static, ${report.score}/100 ${report.grade}`,
    "",
    "next     apex_patterns to load one proven snippet, apex_lint before edits, apex_validate before claiming it builds",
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
      "VERDICT  NOT VERIFIED. The app may still be correct, but nothing here observed a compile.",
      "Do not tell the user the tree builds. Either install SQLcl 26.3+ and set SQLCL_BIN,",
      "or hand over the app tree and say the compiler run is pending.",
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
      .map((pattern) => `${pattern.name.padEnd(20)} ${pattern.summary}`)
      .join("\n");
    return `APEX PATTERNS\n${list}\n\nCall apex_patterns with one name to load it.`;
  }
  const body = renderPattern(name);
  if (body) return body;
  const names = listPatterns()
    .map((pattern) => pattern.name)
    .join(", ");
  return `Unknown pattern "${name}". Available: ${names}.`;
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
  const version = options.version ?? "26.2.0";
  if (!/^26\.(1|2)(\.|$)/.test(version)) {
    return `Unsupported version "${version}". This pack carries patterns for 26.1 and 26.2 only; pick one of those.`;
  }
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
  const report = lintApp(result.appDir);
  return [
    `APEX SCAFFOLD  ${result.appDir}`,
    `created  ${result.created.length ? result.created.join(", ") : "none"}`,
    `skipped  ${result.skipped.length ? `${result.skipped.join(", ")} (already present; pass force to overwrite)` : "none"}`,
    `version  ${version}`,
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
