// Deterministic static gate for an Oracle APEXLang app tree.
//
// No dependencies, no network, no database. Every rule below exists because a
// real APEX build failed on it: CRLF and BOM break the SQLcl parser, inline
// styles and hex literals rot the brand layer, and page-number drift breaks
// navigation. The report stays compact on purpose - it is fed back to a model.

import fs from "node:fs";
import path from "node:path";

import { checkTree, loadInventory } from "./inventory.ts";
import { findOracleSkills, inventoryDir } from "./oracle.ts";

export type Severity = "error" | "warn";

export interface Finding {
  rule: string;
  severity: Severity;
  file: string;
  line?: number;
  message: string;
  fix: string;
}

export interface PageInfo {
  number: number;
  file: string;
  alias?: string;
  name?: string;
  regions: number;
  staticIds: number;
}

export interface Token {
  name: string;
  value: string;
}

export interface ContrastCheck {
  foreground: string;
  background: string;
  ratio: number;
  pass: boolean;
}

export interface LintReport {
  appDir: string;
  apxFiles: number;
  pages: PageInfo[];
  findings: Finding[];
  errors: number;
  warnings: number;
  checks: number;
  /** Oracle component-inventory gate: checked, or why it could not run. */
  inventory: { status: "checked" | "unavailable"; version?: string; errors: number; note?: string };
  score: number;
  grade: "designed" | "shippable" | "draft" | "unshippable";
  tokens: Token[];
  brandCss: string | null;
  contrast: ContrastCheck[];
}

const SKIP_DIRS = new Set(["node_modules", ".git", "design-preview", "archive", "dist", "build"]);

export function walk(dir: string, filter: (file: string) => boolean, out: string[] = []): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(full, filter, out);
    } else if (entry.isFile() && filter(full)) {
      out.push(full);
    }
  }
  return out;
}

export function isAppDir(dir: string): boolean {
  try {
    if (fs.existsSync(path.join(dir, ".apex", "apexlang.json"))) return true;
    const pages = path.join(dir, "pages");
    if (fs.existsSync(pages) && fs.statSync(pages).isDirectory()) {
      return fs.readdirSync(pages).some((name) => name.toLowerCase().endsWith(".apx"));
    }
  } catch {
    return false;
  }
  return false;
}

/** Find the app root from a project dir, an app dir, or any nested path. */
export function resolveAppDir(start: string): string | undefined {
  let current = path.resolve(start);
  if (fs.existsSync(current) && fs.statSync(current).isFile()) current = path.dirname(current);

  for (let depth = 0; depth < 8; depth += 1) {
    if (isAppDir(current)) return current;
    if (isAppDir(path.join(current, "app"))) return path.join(current, "app");
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return undefined;
}

function toPosix(value: string): string {
  return value.split(path.sep).join("/");
}

function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

export function readApxVersion(appDir: string): string | undefined {
  try {
    const raw = fs.readFileSync(path.join(appDir, ".apex", "apexlang.json"), "utf8");
    const parsed = JSON.parse(raw) as { mmdVersion?: string };
    return parsed.mmdVersion;
  } catch {
    return undefined;
  }
}

/** Parse the header block of a page file (everything above the first component). */
function pageHeader(text: string): string {
  const match = /\n {4,8}(?:region|pageItem|button|process|dynamicAction|pageItem)\s/.exec(text);
  return match ? text.slice(0, match.index) : text;
}

function firstMatch(text: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(text);
  return match ? match[1].trim() : undefined;
}

const HEX_TOKEN = /--brand-[a-z0-9-]+\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g;

function parseTokens(css: string): Token[] {
  const seen = new Map<string, string>();
  let match: RegExpExecArray | null;
  HEX_TOKEN.lastIndex = 0;
  while ((match = HEX_TOKEN.exec(css)) !== null) {
    const name = /--brand-[a-z0-9-]+/.exec(match[0])?.[0];
    if (name && !seen.has(name)) seen.set(name, match[1].toLowerCase());
  }
  return [...seen.entries()].map(([name, value]) => ({ name, value }));
}

function hexToRgb(hex: string): [number, number, number] | undefined {
  let value = hex.replace("#", "").trim();
  if (value.length === 3) value = value.split("").map((c) => c + c).join("");
  if (value.length === 8) value = value.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(value)) return undefined;
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function contrastRatio(foreground: string, background: string): number {
  const fg = hexToRgb(foreground);
  const bg = hexToRgb(background);
  if (!fg || !bg) return 0;
  const l1 = 0.2126 * channel(fg[0]) + 0.7152 * channel(fg[1]) + 0.0722 * channel(fg[2]);
  const l2 = 0.2126 * channel(bg[0]) + 0.7152 * channel(bg[1]) + 0.0722 * channel(bg[2]);
  const [light, dark] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (light + 0.05) / (dark + 0.05);
}

export function lintApp(appDir: string): LintReport {
  const root = path.resolve(appDir);
  const findings: Finding[] = [];
  const apxFiles = walk(root, (file) => file.toLowerCase().endsWith(".apx"));
  const cssFiles = walk(root, (file) => file.toLowerCase().endsWith(".css"));
  const brandCssPath =
    cssFiles.find((file) => toPosix(file).endsWith("static-files/css/brand.css")) ?? null;
  const brandCss = brandCssPath ? fs.readFileSync(brandCssPath, "utf8") : null;
  const appFile = path.join(root, "application.apx");
  const appText = fs.existsSync(appFile) ? fs.readFileSync(appFile, "utf8") : "";

  const pageNumbers = new Map<number, string>();
  const pages: PageInfo[] = [];
  const usedBrandClasses = new Map<string, { file: string; line: number }>();
  const seenRules = new Set<string>();
  const add = (
    rule: string,
    severity: Severity,
    file: string,
    message: string,
    fix: string,
    line?: number,
  ) => {
    const key = `${rule}:${file}:${line ?? 0}`;
    if (seenRules.has(key)) return;
    seenRules.add(key);
    findings.push({ rule, severity, file: toPosix(path.relative(root, file)), message, fix, line });
  };

  for (const file of apxFiles) {
    const bytes = fs.readFileSync(file);
    const relative = toPosix(path.relative(root, file));
    const text = bytes.toString("utf8");

    if (bytes.includes(13)) {
      add(
        "line-endings",
        "error",
        file,
        "File contains a carriage return. The SQLcl APEX parser rejects CRLF with misleading token errors.",
        "Rewrite the file with LF endings. pi-apex writes LF by default; an editor or PowerShell redirect usually added this.",
      );
    }

    const utf8Bom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    const utf16Bom =
      bytes.length >= 2 &&
      ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff));
    if (utf8Bom || utf16Bom) {
      add(
        "bom",
        "error",
        file,
        "File has a byte-order mark. The parser treats it as source text.",
        "Save as UTF-8 without BOM.",
      );
    }

    const inlineStyle = /\bstyle\s*=\s*["']/g;
    let styleMatch: RegExpExecArray | null;
    while ((styleMatch = inlineStyle.exec(text)) !== null) {
      add(
        "inline-style",
        "error",
        file,
        "Inline style attribute in deployable markup.",
        "Move the declaration into static-files/css/brand.css and apply a brand-* class through cssClasses.",
        lineOf(text, styleMatch.index),
      );
      break;
    }

    const inlineHandler = /\bon(?:click|change|input|submit|load|blur|focus)\s*=\s*["']/g;
    let handlerMatch: RegExpExecArray | null;
    while ((handlerMatch = inlineHandler.exec(text)) !== null) {
      add(
        "inline-handler",
        "error",
        file,
        "Inline event handler in deployable markup.",
        "Use a button with a declarative action or a Dynamic Action instead.",
        lineOf(text, handlerMatch.index),
      );
      break;
    }

    const jsUrl = /javascript\s*:/gi;
    const jsMatch = jsUrl.exec(text);
    if (jsMatch) {
      add(
        "javascript-url",
        "error",
        file,
        "javascript: URL in markup.",
        "Use a button action, a Dynamic Action, or a URL built by a page process.",
        lineOf(text, jsMatch.index),
      );
    }

    const hexLiteral = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F#\w-])/g;
    let hexMatch: RegExpExecArray | null;
    while ((hexMatch = hexLiteral.exec(text)) !== null) {
      add(
        "hex-in-apx",
        "warn",
        file,
        `Colour literal ${hexMatch[0]} in an APEXLang file.`,
        "Brand hex belongs in brand.css only; reference var(--brand-*) there.",
        lineOf(text, hexMatch.index),
      );
      break;
    }

    const brandUse = /\b(brand-[a-z0-9-]+)\b/g;
    let brandMatch: RegExpExecArray | null;
    while ((brandMatch = brandUse.exec(text)) !== null) {
      if (!usedBrandClasses.has(brandMatch[1])) {
        usedBrandClasses.set(brandMatch[1], { file, line: lineOf(text, brandMatch.index) });
      }
    }

    const statValue = /brand-kpi-value[^>]*>([^<\n]*)</g;
    let statMatch: RegExpExecArray | null;
    while ((statMatch = statValue.exec(text)) !== null) {
      const value = statMatch[1].trim();
      if (value.length > 0 && /\d/.test(value) && !/&[A-Z0-9_]+\./.test(value)) {
        add(
          "hardcoded-stat",
          "warn",
          file,
          `KPI value "${value}" is hard-coded in markup.`,
          "Compute it into a page item and substitute it, for example &P1_PENDING_COUNT.; a fake number is a delivery defect.",
          lineOf(text, statMatch.index),
        );
        break;
      }
    }

    const inPages = toPosix(path.relative(root, file)).startsWith("pages/");
    if (!inPages) continue;

    const declared = /^\s*page\s+(\d+)\s*\(/m.exec(text);
    const fileNumber = /^p(\d{5})-/i.exec(path.basename(file));
    if (fileNumber && declared && Number(fileNumber[1]) !== Number(declared[1])) {
      add(
        "page-number-mismatch",
        "error",
        file,
        `Filename says page ${Number(fileNumber[1])} but the declaration says page ${declared[1]}.`,
        "Rename the file to match the page number, or fix the page declaration. Imports key off both.",
        1,
      );
    }

    if (!declared) continue;
    const number = Number(declared[1]);
    const previous = pageNumbers.get(number);
    if (previous) {
      add(
        "duplicate-page-number",
        "error",
        file,
        `Page ${number} is also declared in ${previous}.`,
        "Renumber one page and every reference to it.",
        1,
      );
    } else {
      pageNumbers.set(number, relative);
    }

    if (number !== 0) {
      const header = pageHeader(text);
      const alias = firstMatch(header, /^\s*alias:\s*(\S+)/m);
      const name = firstMatch(header, /^\s*name:\s*(.+)$/m);
      const regions = (text.match(/\n\s{4,8}region\s+[\w-]+\s*\(/g) ?? []).length;
      const staticIds = (text.match(/\bstaticId:/g) ?? []).length;
      pages.push({ number, file: relative, alias, name, regions, staticIds });

      if (!alias) {
        add(
          "page-alias-missing",
          "warn",
          file,
          `Page ${number} has no alias, so links, tests, and exports cannot address it by name.`,
          `Add alias: PAGE_${number} directly under the page declaration.`,
          1,
        );
      }
      // No staticId rule: in APEXLang the component identifier (`region orders (`)
      // is the static ID. A `staticId:` property under appearance does not exist
      // and fails Oracle's inventory, so the old rule pushed models into errors.
    }
  }

  pages.sort((a, b) => a.number - b.number);

  if (brandCss) {
    const definedClasses = new Set<string>();
    for (const match of brandCss.matchAll(/\.(brand-[a-z0-9-]+)/g)) definedClasses.add(match[1]);
    for (const [className, firstUse] of usedBrandClasses) {
      if (definedClasses.has(className)) continue;
      add(
        "brand-class-undefined",
        "error",
        firstUse.file,
        `Class .${className} is used in a page but is not defined in brand.css.`,
        "Define it in brand.css, or use a class that exists. An undefined class renders unstyled with no error.",
        firstUse.line,
      );
    }

    const cssLines = brandCss.split("\n");
    cssLines.forEach((line, index) => {
      if (!/#[0-9a-fA-F]{3,8}\b/.test(line)) return;
      if (/^\s*--brand-[a-z0-9-]+\s*:/.test(line)) return;
      add(
        "hex-in-brand-css",
        "warn",
        brandCssPath as string,
        "Colour literal outside a brand token declaration.",
        "Keep literals on --brand-* lines and reference var(--brand-*) or color-mix() everywhere else.",
        index + 1,
      );
    });
  }

  if (apxFiles.length > 0 && !brandCss) {
    add(
      "brand-css-missing",
      "warn",
      root,
      "No shared-components/static-files/css/brand.css. The app will render as stock Universal Theme.",
      "Run apex_scaffold in a new app, or add the brand layer before styling pages.",
    );
  }

  if (brandCss && !appText.includes("css/brand.css")) {
    add(
      "brand-css-unlinked",
      "warn",
      appFile,
      "brand.css exists but application.apx does not load it.",
      "Add css { fileUrls: #APP_FILES#css/brand.css?v=#APP_VERSION# } to application.apx and register the file in static-files.apx.",
    );
  }

  if (brandCss && !/css\/brand\.css/.test(
    (() => {
      try {
        return fs.readFileSync(path.join(root, "shared-components", "static-files.apx"), "utf8");
      } catch {
        return "";
      }
    })(),
  )) {
    add(
      "brand-css-unregistered",
      "warn",
      path.join(root, "shared-components", "static-files.apx"),
      "brand.css is not registered as a static application file.",
      'Add file "css/brand.css" ( mimeType: text/css charSet: utf-8 ) to shared-components/static-files.apx.',
    );
  }

  const tokens = brandCss ? parseTokens(brandCss) : [];
  if (brandCss && tokens.length < 8) {
    add(
      "brand-tokens-thin",
      "warn",
      brandCssPath as string,
      `brand.css defines ${tokens.length} brand hex token(s). A usable system needs ground, surface, ink, muted, primary, and primary ink.`,
      "Re-scaffold or extend the token block before styling pages.",
    );
  }

  const contrast: ContrastCheck[] = [];
  const value = (name: string) => tokens.find((token) => token.name === name)?.value;
  const ground = value("--brand-ground") ?? value("--brand-surface");
  const pairs: Array<[string, string | undefined]> = [
    ["--brand-ink", ground],
    ["--brand-muted", ground],
    ["--brand-primary-ink", value("--brand-primary")],
  ];
  for (const [fgName, bg] of pairs) {
    const fg = value(fgName);
    if (!fg || !bg) continue;
    const ratio = contrastRatio(fg, bg);
    const pass = ratio >= 4.5;
    contrast.push({ foreground: fgName, background: bg, ratio: Number(ratio.toFixed(2)), pass });
    if (!pass) {
      add(
        "contrast",
        "warn",
        brandCssPath as string,
        `${fgName} on ${bg} is ${ratio.toFixed(2)}:1, below WCAG 2.2 AA 4.5:1 for normal text.`,
        "Darken the foreground token (keep the hue) or lighten the ground. Do not swap the brand colour.",
      );
    }
  }

  // Correctness against Oracle's own component inventory.
  let inventory: LintReport["inventory"] = { status: "unavailable", errors: 0 };
  const mmd = readApxVersion(root);
  const skills = findOracleSkills();
  const invDir = mmd ? inventoryDir(skills, mmd) : undefined;
  if (!skills.available) {
    inventory.note = skills.reason;
  } else if (!mmd) {
    inventory.note = "No .apex/apexlang.json, so the APEX release is unknown.";
  } else if (!invDir) {
    inventory.note = `Oracle's skills have no inventory for ${mmd}. Do not substitute another release.`;
  } else {
    const inv = loadInventory(invDir);
    const invFindings = checkTree(inv, root);
    for (const finding of invFindings) {
      add(finding.rule, finding.severity, path.join(root, finding.file), finding.message, finding.fix, finding.line);
    }
    inventory = {
      status: "checked",
      version: inv.version,
      errors: invFindings.filter((finding) => finding.severity === "error").length,
    };
  }

  const errors = findings.filter((finding) => finding.severity === "error").length;
  const warnings = findings.filter((finding) => finding.severity === "warn").length;
  const score = Math.max(0, Math.min(100, 100 - errors * 15 - warnings * 5));
  const grade: LintReport["grade"] =
    score >= 90 ? "designed" : score >= 75 ? "shippable" : score >= 60 ? "draft" : "unshippable";

  return {
    appDir: root,
    apxFiles: apxFiles.length,
    pages,
    findings,
    errors,
    warnings,
    checks: inventory.status === "checked" ? 20 : 15,
    inventory,
    score,
    grade,
    tokens,
    brandCss: brandCssPath ? toPosix(path.relative(root, brandCssPath)) : null,
    contrast,
  };
}

const RULE_ORDER: Severity[] = ["error", "warn"];

export function formatReport(report: LintReport, options: { verbose?: boolean } = {}): string {
  const lines: string[] = [];
  const verdict = report.errors === 0 ? "PASS" : "FAIL";
  lines.push(
    `APEX LINT  ${verdict}  ${report.score}/100 ${report.grade}` +
      `  (${report.errors} error, ${report.warnings} warn, ${report.checks} rules)`,
  );
  lines.push(`app    ${report.appDir}`);
  lines.push(
    report.inventory.status === "checked"
      ? `oracle inventory ${report.inventory.version}: ${report.inventory.errors === 0 ? "PASS" : `FAIL (${report.inventory.errors} error)`}`
      : `oracle inventory: NOT CHECKED - ${report.inventory.note ?? "unavailable"}`,
  );
  lines.push(
    `tree   ${report.apxFiles} .apx file(s) | ${report.pages.length} page(s) | ` +
      `${report.tokens.length} brand token(s) | ${report.brandCss ?? "no brand.css"}`,
  );
  if (report.pages.length > 0) {
    const pageList = report.pages
      .map((page) => `${page.number}:${page.alias ?? "NO-ALIAS"}`)
      .join("  ");
    lines.push(`pages  ${pageList}`);
  }

  const sorted = [...report.findings].sort(
    (a, b) => RULE_ORDER.indexOf(a.severity) - RULE_ORDER.indexOf(b.severity),
  );
  const shown = options.verbose ? sorted : sorted.slice(0, 12);

  if (shown.length > 0) {
    lines.push("");
    for (const finding of shown) {
      const where = finding.file + (finding.line ? `:${finding.line}` : "");
      lines.push(`${finding.severity.toUpperCase().padEnd(5)} ${finding.rule}  ${where}`);
      lines.push(`      ${finding.message}`);
      lines.push(`      fix: ${finding.fix}`);
    }
    if (shown.length < sorted.length) {
      lines.push(`... ${sorted.length - shown.length} more finding(s). Re-run with verbose to show all.`);
    }
  } else {
    lines.push("");
    lines.push(
      report.inventory.status === "checked"
        ? "No findings. Syntax shape, component types, groups, properties, and enums match Oracle's inventory; format, page identity, brand layer, and contrast are clean."
        : "No findings in the house rules. Component syntax was NOT checked against Oracle's inventory.",
    );
  }

  lines.push("");
  lines.push(
    verdict === "PASS"
      ? "Static gate passed. This is not a compile: run apex_validate (SQLcl) or the CI compile job before calling the app buildable."
      : "Fix every ERROR above, then re-run. Warnings are design debt, not style opinions.",
  );
  return lines.join("\n");
}
