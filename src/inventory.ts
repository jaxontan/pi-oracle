// Offline structural check of an APEXLang tree against Oracle's own component
// inventory (github.com/oracle/skills, apex/apexlang-MAJOR-MINOR-inventory).
//
// SQLcl `apex validate` is still the only authority on whether a tree compiles.
// This gate catches the most common model mistakes before that: a component
// type that does not exist, a property group that does not exist on that
// component, a property that is not in that group, an enum value that is not
// in the documented list. It needs no Java, no SQLcl, and no database, so it
// runs after every write.

import fs from "node:fs";
import path from "node:path";

import type { Finding } from "./lint.ts";

function walk(dir: string, filter: (file: string) => boolean, out: string[] = []): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      walk(full, filter, out);
    } else if (entry.isFile() && filter(full)) {
      out.push(full);
    }
  }
  return out;
}

export interface PropSpec {
  kind: string; // STRING, BOOLEAN, NUMBER, INTEGER, COMPLEX, @ref ...
  enums: Set<string> | null; // null = free value somewhere in the docs
}

export interface ComponentSpec {
  type: string;
  docs: string[];
  /** Properties emitted directly on the component (from "direct" groups). */
  direct: Map<string, PropSpec>;
  /** Named property groups: group -> property -> spec. */
  groups: Map<string, Map<string, PropSpec>>;
  children: Set<string>;
}

export interface Inventory {
  version: string; // "26.2"
  dir: string;
  components: Map<string, ComponentSpec>;
}

// ---------------------------------------------------------------- inventory

function mergeProp(target: Map<string, PropSpec>, name: string, spec: PropSpec): void {
  const existing = target.get(name);
  if (!existing) {
    target.set(name, { kind: spec.kind, enums: spec.enums ? new Set(spec.enums) : null });
    return;
  }
  if (existing.enums === null || spec.enums === null) {
    existing.enums = null;
  } else {
    for (const value of spec.enums) existing.enums.add(value);
  }
  if (existing.kind !== spec.kind) existing.kind = "MIXED";
}

function parseEnum(cell: string): Set<string> | null {
  const match = /<enum:\[(.*)\]>/.exec(cell);
  if (!match) return null;
  const values = new Set<string>();
  // Entries look like  key:"Label", key, @/template  and labels may contain commas.
  const body = match[1];
  let i = 0;
  while (i < body.length) {
    while (body[i] === " " || body[i] === ",") i += 1;
    let token = "";
    while (i < body.length && body[i] !== "," && body[i] !== ":") {
      token += body[i];
      i += 1;
    }
    if (body[i] === ":" && body[i + 1] === '"') {
      i += 2;
      while (i < body.length && !(body[i] === '"' && (body[i + 1] === "," || i + 1 >= body.length))) i += 1;
      i += 1;
    }
    token = token.trim();
    if (token) values.add(token);
  }
  return values;
}

function parseDoc(file: string): { type: string; direct: Map<string, PropSpec>; groups: Map<string, Map<string, PropSpec>> } | undefined {
  const text = fs.readFileSync(file, "utf8");
  const type = /^- componentType: `([^`]+)`/m.exec(text)?.[1];
  if (!type) return undefined;
  const direct = new Map<string, PropSpec>();
  const groups = new Map<string, Map<string, PropSpec>>();
  let current: Map<string, PropSpec> | undefined;
  for (const line of text.split("\n")) {
    const heading = /^### (\S+)( \(direct group\))?\s*$/.exec(line);
    if (heading) {
      if (heading[2]) {
        current = direct;
      } else {
        current = groups.get(heading[1]) ?? new Map();
        groups.set(heading[1], current);
      }
      continue;
    }
    if (/^#{1,2} /.test(line)) {
      current = undefined;
      continue;
    }
    const prop = /^- `([^`]+)` — `<([^>]+)>`;(.*)$/.exec(line);
    if (prop && current) {
      const cells = prop[3].split("; ");
      // columns after kind: description; required; default; enum; constraints; condition
      const enumCell = cells.find((cell) => cell.includes("<enum:[")) ?? "";
      mergeProp(current, prop[1], { kind: prop[2], enums: parseEnum(enumCell) });
    }
  }
  return { type, direct, groups };
}

/** The component that owns a doc's directory, ignoring variant folders. */
function ownerDir(docDir: string): string {
  const parts = docDir.split(path.sep);
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (parts[i] === "plugin-variants" || parts[i] === "template-component") {
      return parts.slice(0, i).join(path.sep);
    }
  }
  return docDir;
}

const cache = new Map<string, Inventory>();

export function loadInventory(inventoryDir: string): Inventory {
  const hit = cache.get(inventoryDir);
  if (hit) return hit;
  const assets = path.join(inventoryDir, "assets");
  const skill = fs.readFileSync(path.join(inventoryDir, "SKILL.md"), "utf8");
  const version = /APEX Version:\s*(\d+\.\d+)/.exec(skill)?.[1] ?? "unknown";

  const components = new Map<string, ComponentSpec>();
  const typeByDir = new Map<string, string>();
  const docs = walk(assets, (file) => file.endsWith(".md"));

  for (const file of docs) {
    const parsed = parseDoc(file);
    if (!parsed) continue;
    const spec =
      components.get(parsed.type) ??
      ({ type: parsed.type, docs: [], direct: new Map(), groups: new Map(), children: new Set() } as ComponentSpec);
    spec.docs.push(path.relative(inventoryDir, file));
    for (const [name, prop] of parsed.direct) mergeProp(spec.direct, name, prop);
    for (const [group, props] of parsed.groups) {
      const target = spec.groups.get(group) ?? new Map();
      spec.groups.set(group, target);
      for (const [name, prop] of props) mergeProp(target, name, prop);
    }
    components.set(parsed.type, spec);
    const owner = ownerDir(path.dirname(file));
    if (owner === path.dirname(file)) typeByDir.set(owner, parsed.type);
  }

  // Containment: a component doc's owner directory sits under its parent's.
  for (const file of docs) {
    const type = /^- componentType: `([^`]+)`/m.exec(fs.readFileSync(file, "utf8"))?.[1];
    if (!type) continue;
    const owner = ownerDir(path.dirname(file));
    let parentDir = path.dirname(owner);
    while (parentDir.startsWith(assets) && parentDir !== assets) {
      const parentType = typeByDir.get(ownerDir(parentDir));
      if (parentType) {
        components.get(parentType)?.children.add(type);
        break;
      }
      parentDir = path.dirname(parentDir);
    }
  }

  const inventory: Inventory = { version, dir: inventoryDir, components };
  cache.set(inventoryDir, inventory);
  return inventory;
}

// ------------------------------------------------------------------ parser

export interface ApxNode {
  kind: "component";
  type: string;
  id?: string;
  line: number;
  endLine?: number;
  props: { name: string; value: string; line: number; group?: string }[];
  groups: { name: string; line: number }[];
  children: ApxNode[];
}

const KEY = "[A-Za-z0-9_][A-Za-z0-9_.\\-()$]*";
const PROP_RE = new RegExp(`^(${KEY}):\\s*(.*)$`);
const GROUP_RE = new RegExp(`^(${KEY})\\s*\\{$`);
const COMPONENT_RE = new RegExp(`^(${KEY})(?:\\s+(.+?))?\\s*\\($`);

export interface ParseResult {
  roots: ApxNode[];
  problems: { line: number; message: string }[];
}

export function parseApx(text: string): ParseResult {
  const lines = text.split("\n");
  const roots: ApxNode[] = [];
  const problems: { line: number; message: string }[] = [];
  const stack: ApxNode[] = [];
  let group: string | undefined;
  let i = 0;

  const skipMultiline = (start: number, rest: string): number => {
    // `rest` begins with ``` on line `start`; find the closing fence.
    const afterOpen = rest.slice(3);
    if (/(^|[^\\])```\s*$/.test(afterOpen)) return start; // single-line fenced value
    for (let j = start + 1; j < lines.length; j += 1) {
      if (/(^|[^\\])```\s*$/.test(lines[j].trim()) || lines[j].trim() === "```") return j;
    }
    problems.push({ line: start + 1, message: "unterminated ``` block" });
    return lines.length - 1;
  };

  const skipBlock = (start: number, open: string, close: string): number => {
    let depth = 1;
    for (let j = start + 1; j < lines.length; j += 1) {
      const t = lines[j].trim();
      if (t.startsWith("```")) {
        j = skipMultiline(j, t);
        continue;
      }
      if (t.endsWith(open)) depth += 1;
      if (t === close) depth -= 1;
      if (depth === 0) return j;
    }
    problems.push({ line: start + 1, message: `unterminated ${open} block` });
    return lines.length - 1;
  };

  while (i < lines.length) {
    const raw = lines[i];
    const t = raw.replace(/\/\/.*$/, (m) => (raw.includes("://") ? m : "")).trim();
    if (!t) {
      i += 1;
      continue;
    }
    if (t === ")") {
      if (group) problems.push({ line: i + 1, message: `group ${group} not closed before )` });
      group = undefined;
      const node = stack.pop();
      if (!node) problems.push({ line: i + 1, message: "unbalanced )" });
      else node.endLine = i + 1;
      i += 1;
      continue;
    }
    if (t === "}") {
      if (!group) problems.push({ line: i + 1, message: "unbalanced }" });
      group = undefined;
      i += 1;
      continue;
    }
    const groupMatch = GROUP_RE.exec(t);
    if (groupMatch && !t.includes(":")) {
      if (group) problems.push({ line: i + 1, message: `group ${groupMatch[1]} nested inside group ${group}` });
      if (!stack.length) problems.push({ line: i + 1, message: `group ${groupMatch[1]} outside a component` });
      group = groupMatch[1];
      stack[stack.length - 1]?.groups.push({ name: group, line: i + 1 });
      i += 1;
      continue;
    }
    const propMatch = PROP_RE.exec(t);
    if (propMatch) {
      const [, name, value] = propMatch;
      const node = stack[stack.length - 1];
      if (!node) problems.push({ line: i + 1, message: `property ${name} outside a component` });
      node?.props.push({ name, value, line: i + 1, group });
      if (value === "{") i = skipBlock(i, "{", "}");
      else if (value === "[") i = skipBlock(i, "[", "]");
      else if (value.startsWith("```")) i = skipMultiline(i, value);
      else if (value === "") {
        // value may be a fence on the following line(s)
        let j = i + 1;
        while (j < lines.length && !lines[j].trim()) j += 1;
        if (lines[j]?.trim().startsWith("```")) i = skipMultiline(j, lines[j].trim());
      }
      i += 1;
      continue;
    }
    const componentMatch = COMPONENT_RE.exec(t);
    if (componentMatch) {
      if (group) problems.push({ line: i + 1, message: `component ${componentMatch[1]} declared inside group ${group}` });
      const node: ApxNode = {
        kind: "component",
        type: componentMatch[1],
        id: componentMatch[2],
        line: i + 1,
        props: [],
        groups: [],
        children: [],
      };
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push(node);
      else roots.push(node);
      stack.push(node);
      group = undefined;
      i += 1;
      continue;
    }
    problems.push({ line: i + 1, message: `unrecognised line: ${t.slice(0, 60)}` });
    i += 1;
  }
  if (stack.length) problems.push({ line: lines.length, message: `${stack.length} component(s) not closed` });
  return { roots, problems };
}

// ------------------------------------------------------------------- check

function isDynamic(value: string): boolean {
  // Substitutions, component references (@x, @/x) and quoted strings are not
  // enum literals; the compiler resolves those against the app itself.
  return /^[&#:"]/.test(value) || /^@[^/]/.test(value) || /^@\/\d+\//.test(value) || value.includes("&") || value.includes("#");
}

// Plugin and template-component attributes live in `settings { }` and are only
// partly documented in the inventory, so unknown keys there are warnings.
const OPEN_GROUPS = new Set(["settings"]);

// Enum lists known to be incomplete in Oracle's inventory (real exports use
// values the docs omit). Checked against all six Oracle example apps.
const OPEN_ENUMS = new Set(["componentSetting.name"]);

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const saved = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = saved;
    }
  }
  return row[b.length];
}

/** Nearest documented name, if one is close enough to be a typo. */
export function closest(name: string, options: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestScore = Infinity;
  for (const option of options) {
    const score = distance(name.toLowerCase(), option.toLowerCase());
    if (score < bestScore) {
      best = option;
      bestScore = score;
    }
  }
  return best !== undefined && bestScore <= Math.max(2, Math.floor(name.length / 4)) ? best : undefined;
}

export function checkFile(
  inventory: Inventory,
  relFile: string,
  text: string,
): Finding[] {
  const findings: Finding[] = [];
  const add = (rule: string, severity: "error" | "warn", line: number, message: string, fix: string) =>
    findings.push({ rule, severity, file: relFile, line, message, fix });

  const { roots, problems } = parseApx(text);
  for (const problem of problems) {
    add("apx-syntax", "error", problem.line, problem.message, "Follow the APEXLang layout: one property per line, groups as `name {`, components as `type id (`.");
  }

  const visit = (node: ApxNode, parent?: ApxNode) => {
    const spec = inventory.components.get(node.type);
    if (!spec) {
      const near = closest(node.type, inventory.components.keys());
      add(
        "inv-component",
        "error",
        node.line,
        `"${node.type}" is not an APEX ${inventory.version} component type`,
        near
          ? `Did you mean "${near}"?`
          : "Look the component up in the apexlang inventory skill; copy its componentType exactly.",
      );
      for (const child of node.children) visit(child, undefined);
      return;
    }
    if (parent) {
      const parentSpec = inventory.components.get(parent.type);
      if (parentSpec && !parentSpec.children.has(node.type)) {
        add(
          "inv-nesting",
          "warn",
          node.line,
          `${node.type} is not documented as a child of ${parent.type}`,
          `Check ${parentSpec.docs[0]} for the components it can contain.`,
        );
      }
    }
    for (const g of node.groups) {
      if (!spec.groups.has(g.name) && !OPEN_GROUPS.has(g.name)) {
        const known = [...spec.groups.keys()].join(", ");
        const near = closest(g.name, spec.groups.keys());
        add(
          "inv-group",
          "error",
          g.line,
          `${node.type} has no "${g.name} { }" group`,
          near ? `Did you mean "${near} { }"? Known groups: ${known}.` : `Known groups: ${known}.`,
        );
      }
    }
    for (const prop of node.props) {
      const table = prop.group ? spec.groups.get(prop.group) : spec.direct;
      if (!table && !(prop.group && OPEN_GROUPS.has(prop.group))) continue; // group already reported
      const propSpec = table?.get(prop.name);
      // Unknown plugin settings are left to the compiler: the inventory is
      // incomplete there and real Oracle exports would fail this gate.
      if (!propSpec && prop.group && OPEN_GROUPS.has(prop.group)) continue;
      if (!propSpec) {
        const where = prop.group ? `${node.type}.${prop.group}` : `${node.type} (top level)`;
        const home = [...spec.groups.entries()].find(([, props]) => props.has(prop.name))?.[0];
        add(
          "inv-property",
          "error",
          prop.line,
          `"${prop.name}" is not a property of ${where}`,
          home
            ? `It belongs in the "${home} { }" group.`
            : spec.direct.has(prop.name) && prop.group
              ? "It is a direct property: write it outside any group."
              : (() => {
                  const near = closest(prop.name, table?.keys() ?? []);
                  return near ? `Did you mean "${near}"? See ${spec.docs[0]}.` : `See ${spec.docs[0]} in the inventory skill.`;
                })(),
        );
        continue;
      }
      const value = prop.value.trim();
      if (propSpec.kind === "BOOLEAN" && value && !/^(true|false)$/.test(value) && !isDynamic(value)) {
        add("inv-value", "warn", prop.line, `${prop.name} is BOOLEAN, got "${value}"`, "Use true or false.");
      }
      if (propSpec.enums && !OPEN_ENUMS.has(`${node.type}.${prop.name}`) && value && !["{", "[", ""].includes(value) && !value.startsWith("```") && !isDynamic(value)) {
        if (!propSpec.enums.has(value)) {
          const refs = [...propSpec.enums].some((v) => v.startsWith("@"));
          const sample = [...propSpec.enums].slice(0, 8).join(", ");
          add(
            "inv-enum",
            refs ? "warn" : "error",
            prop.line,
            `${prop.name}: "${value}" is not a documented value`,
            `Documented: ${sample}${propSpec.enums.size > 8 ? ", ..." : ""}`,
          );
        }
      }
    }
    for (const child of node.children) visit(child, node);
  };
  for (const root of roots) visit(root);
  return findings;
}

export function checkTree(inventory: Inventory, appDir: string): Finding[] {
  const files = walk(appDir, (file) => file.toLowerCase().endsWith(".apx"));
  const findings: Finding[] = [];
  for (const file of files) {
    const rel = path.relative(appDir, file).split(path.sep).join("/");
    findings.push(...checkFile(inventory, rel, fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n")));
  }
  return findings;
}
