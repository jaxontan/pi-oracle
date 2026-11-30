// Two sources of syntax, both loaded one block at a time:
//
//   apex_patterns  APEX Forge's own brand regions (skills/apexlang/references/patterns.md)
//   apex_example   a real block cut from Oracle's example apps for the app's release
//
// Neither is ever dumped whole into context.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseApx, type ApxNode } from "./inventory.ts";
import { exampleAppDir, type OracleSkills } from "./oracle.ts";

const PATTERNS_URL = new URL("../skills/apexlang/references/patterns.md", import.meta.url);

export interface PatternSummary {
  name: string;
  summary: string;
}

function readSource(): string {
  try {
    return fs.readFileSync(fileURLToPath(PATTERNS_URL), "utf8").replace(/\r\n/g, "\n");
  } catch {
    return "";
  }
}

export function listPatterns(): PatternSummary[] {
  const lines = readSource().split("\n");
  const result: PatternSummary[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const heading = /^##\s+([a-z0-9-]+)\s*$/.exec(lines[i]);
    if (!heading) continue;
    const summary = lines.slice(i + 1, i + 6).map((line) => /^>\s*(.+)$/.exec(line)?.[1]).find(Boolean) ?? "";
    result.push({ name: heading[1], summary: summary.trim() });
  }
  return result;
}

export function renderPattern(name: string): string | undefined {
  const lines = readSource().split("\n");
  const start = lines.findIndex((line) => new RegExp(`^##\\s+${name}\\s*$`).test(line));
  if (start === -1) return undefined;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+[a-z0-9-]+\s*$/.test(lines[i])) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n").trim();
}

/** The `.apx` body of a pattern, without the markdown fence. */
export function patternCode(name: string): string | undefined {
  const body = renderPattern(name);
  const match = body ? /````apx\n([\s\S]*?)\n````/.exec(body) : null;
  return match?.[1];
}

// ------------------------------------------------------------ Oracle examples

export interface ExampleQuery {
  component: string; // componentType, e.g. region, pageItem, process
  type?: string; // value of its `type:` property, e.g. interactiveReport
  contains?: string; // optional text the block must contain
  maxLines?: number;
}

export interface ExampleHit {
  file: string;
  line: number;
  text: string;
  truncated: boolean;
  totalMatches: number;
}

function* walkApx(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walkApx(full);
    else if (entry.name.endsWith(".apx")) yield full;
  }
}

function* nodes(list: ApxNode[]): Generator<ApxNode> {
  for (const node of list) {
    yield node;
    yield* nodes(node.children);
  }
}

export function findExample(skills: OracleSkills, mmdVersion: string, query: ExampleQuery): ExampleHit | string {
  const roots = ["example-0", "example-1", "example-2"]
    .map((example) => exampleAppDir(skills, mmdVersion, example))
    .filter((dir): dir is string => Boolean(dir));
  if (roots.length === 0) {
    return skills.available
      ? `Oracle's skills have no example apps for ${mmdVersion}.`
      : (skills.reason ?? "Oracle's skills are not installed.");
  }
  const maxLines = query.maxLines ?? 80;
  const hits: { file: string; root: string; node: ApxNode; lines: string[] }[] = [];
  const typesSeen = new Map<string, number>();
  for (const root of roots) {
    for (const file of walkApx(root)) {
      const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
      const lines = text.split("\n");
      for (const node of nodes(parseApx(text).roots)) {
        if (node.type !== query.component) continue;
        const typeValue = node.props.find((prop) => prop.name === "type" && !prop.group)?.value;
        if (typeValue) typesSeen.set(typeValue, (typesSeen.get(typeValue) ?? 0) + 1);
        if (query.type && typeValue !== query.type) continue;
        const block = lines.slice(node.line - 1, node.endLine ?? node.line);
        if (query.contains && !block.join("\n").includes(query.contains)) continue;
        hits.push({ file, root, node, lines: block });
      }
    }
  }
  if (hits.length === 0) {
    const known = [...typesSeen.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([value]) => value)
      .slice(0, 30)
      .join(", ");
    return known
      ? `No ${query.component}${query.type ? ` of type ${query.type}` : ""} in Oracle's ${mmdVersion} examples. Types that exist: ${known}.`
      : `No ${query.component} component in Oracle's ${mmdVersion} examples. Check the componentType spelling in the inventory skill.`;
  }
  // Prefer the shortest complete block: least noise for the same shape.
  hits.sort((a, b) => a.lines.length - b.lines.length);
  const best = hits.find((hit) => hit.lines.length >= 6) ?? hits[0];
  const indent = Math.min(...best.lines.filter((line) => line.trim()).map((line) => /^ */.exec(line)![0].length));
  const dedented = best.lines.map((line) => line.slice(indent));
  const truncated = dedented.length > maxLines;
  return {
    file: path.relative(path.dirname(best.root), best.file).split(path.sep).join("/"),
    line: best.node.line,
    text: (truncated ? dedented.slice(0, maxLines) : dedented).join("\n"),
    truncated,
    totalMatches: hits.length,
  };
}
