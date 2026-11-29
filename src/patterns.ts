// Pattern access. Snippets live in skills/apexlang/references/patterns.md so
// they are readable prose for a human, lint-checkable on disk, and loaded one
// at a time by the tool - never dumped whole into context.

import fs from "node:fs";
import { fileURLToPath } from "node:url";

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
  const source = readSource();
  const result: PatternSummary[] = [];
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const heading = /^##\s+([a-z0-9-]+)\s*$/.exec(lines[i]);
    if (!heading) continue;
    let summary = "";
    for (let j = i + 1; j < lines.length && j < i + 6; j += 1) {
      const quoted = /^>\s*(.+)$/.exec(lines[j]);
      if (quoted) {
        summary = quoted[1].trim();
        break;
      }
    }
    result.push({ name: heading[1], summary });
  }
  return result;
}

export function renderPattern(name: string): string | undefined {
  const source = readSource();
  if (!source) return undefined;
  const lines = source.split("\n");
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
