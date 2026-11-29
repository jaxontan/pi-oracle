// Package contract tests: the manifest, skills, prompts, and themes must be
// loadable by Pi. A malformed skill or a theme with an unknown colour token is
// a startup warning in Pi, which is exactly the kind of defect that survives to
// a user. Catch it here.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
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
    console.log(`     ${(error as Error).message.split("\n")[0]}`);
  }
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as {
  name: string;
  keywords: string[];
  pi: { extensions: string[]; skills: string[]; prompts: string[]; themes: string[] };
};

test("manifest is a pi package", () => {
  assert.ok(manifest.keywords.includes("pi-package"));
  assert.equal(manifest.pi.extensions.length, 1);
  assert.ok(fs.existsSync(path.join(root, manifest.pi.extensions[0])));
});

test("every declared prompt exists and has a description", () => {
  const dir = path.join(root, "prompts");
  const files = fs.readdirSync(dir).filter((file) => file.endsWith(".md"));
  assert.ok(files.length >= 5, `expected at least five prompts, got ${files.length}`);
  for (const file of files) {
    const body = fs.readFileSync(path.join(dir, file), "utf8");
    assert.match(body, /^---\n[\s\S]*?description:\s*\S+/m, `${file} has no description`);
  }
});

test("every skill has valid Agent Skills frontmatter", () => {
  const dir = path.join(root, "skills");
  const skills = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  assert.ok(skills.length >= 4, `expected at least four skills, got ${skills.length}`);
  for (const skill of skills) {
    const file = path.join(dir, skill, "SKILL.md");
    assert.ok(fs.existsSync(file), `${skill}/SKILL.md missing`);
    const body = fs.readFileSync(file, "utf8");
    const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(body);
    assert.ok(frontmatter, `${skill} has no frontmatter`);
    const name = /^name:\s*(\S+)$/m.exec(frontmatter?.[1] ?? "")?.[1];
    const description = /^description:\s*(.+)$/m.exec(frontmatter?.[1] ?? "")?.[1];
    assert.equal(name, skill, `${skill} declares name ${name}`);
    assert.ok((description ?? "").length > 40, `${skill} description is too short to route on`);
    assert.ok((description ?? "").length <= 1024, `${skill} description exceeds 1024 chars`);
  }
});

const RECOGNISED_TOP_LEVEL = new Set(["$schema", "name", "appearance", "vars", "colors", "export"]);

test("themes use only documented top-level fields and a resolvable palette", () => {
  const dir = path.join(root, "themes");
  const files = fs.readdirSync(dir).filter((file) => file.endsWith(".json"));
  assert.ok(files.length >= 2);
  const names = new Set<string>();
  for (const file of files) {
    const theme = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as {
      name: string;
      appearance?: string;
      vars?: Record<string, string>;
      colors: Record<string, string>;
    };
    for (const key of Object.keys(theme)) {
      assert.ok(RECOGNISED_TOP_LEVEL.has(key), `${file}: unknown field ${key}`);
    }
    assert.ok(theme.name && !theme.name.includes("/"), `${file}: bad name`);
    assert.ok(!names.has(theme.name), `${file}: duplicate theme name ${theme.name}`);
    names.add(theme.name);
    assert.ok(["dark", "light"].includes(theme.appearance ?? ""), `${file}: bad appearance`);
    assert.equal(path.basename(file, ".json"), theme.name, `${file}: name must match the file`);

    const colorKeys = Object.keys(theme.colors);
    for (const required of ["accent", "text", "muted", "success", "error", "warning", "border"]) {
      assert.ok(colorKeys.includes(required), `${file}: missing colour ${required}`);
    }
    for (const [role, value] of Object.entries(theme.colors)) {
      if (typeof value !== "string") continue;
      const isVariable = (theme.vars ?? {})[value] !== undefined;
      const isColor =
        /^#[0-9a-f]{3,8}$/i.test(value) || /^ok(hsl|lch)\(/i.test(value) || value === "";
      assert.ok(isVariable || isColor, `${file}: ${role} = "${value}" is neither a var nor a colour`);
    }
  }
});

test("the Qwen manifest points at real resources", () => {
  const manifestPath = path.join(root, "qwen-extension.json");
  assert.ok(fs.existsSync(manifestPath), "qwen-extension.json missing");
  const qwen = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    name: string;
    contextFileName: string;
    mcpServers: Record<string, { command: string; args: string[] }>;
    commands: string;
    skills: string;
  };
  assert.ok(fs.existsSync(path.join(root, qwen.contextFileName)), "context file missing");
  for (const dir of [qwen.commands, qwen.skills]) {
    assert.ok(fs.existsSync(path.join(root, dir)), `${dir} is declared but missing`);
  }
  // Qwen has no `rules` manifest field: the directory is auto-discovered.
  assert.ok(fs.existsSync(path.join(root, "rules")), "rules/ directory missing");
  const manifestKeys = Object.keys(qwen);
  for (const key of manifestKeys) {
    assert.ok(
      [
        "name",
        "version",
        "displayName",
        "description",
        "mcpServers",
        "lspServers",
        "contextFileName",
        "commands",
        "skills",
        "skillStates",
        "agents",
        "workflows",
        "settings",
        "hooks",
        "channels",
      ].includes(key),
      `unknown qwen-extension.json field: ${key}`,
    );
  }
  const server = qwen.mcpServers["apex-forge"];
  assert.ok(server, "apex-forge MCP server missing");
  assert.equal(server.command, "node");
  const entry = server.args.find((arg) => arg.includes("mcp.ts"));
  assert.ok(entry, "MCP args do not reference mcp.ts");
  assert.ok(entry.includes("${extensionPath}"), "MCP entry must use ${extensionPath}");
  assert.ok(server.args.some((arg) => arg.includes("strip-types")), "TypeScript needs the loader flag");
});

test("every Qwen command and rule has usable frontmatter", () => {
  const commands = fs.readdirSync(path.join(root, "commands")).filter((file) => file.endsWith(".md"));
  assert.ok(commands.length >= 5, `expected at least five commands, got ${commands.length}`);
  for (const file of commands) {
    const body = fs.readFileSync(path.join(root, "commands", file), "utf8");
    assert.match(body, /^---\n[\s\S]*?description:\s*\S+/m, `${file} has no description`);
    assert.ok(body.includes("{{args}}"), `${file} does not use {{args}}`);
    assert.ok(!body.includes("${1"), `${file} uses Pi argument syntax`);
  }

  const rules = fs.readdirSync(path.join(root, "rules")).filter((file) => file.endsWith(".md"));
  assert.ok(rules.length >= 3, `expected at least three rules, got ${rules.length}`);
  for (const file of rules) {
    const body = fs.readFileSync(path.join(root, "rules", file), "utf8");
    assert.match(body, /^---\n[\s\S]*?description:\s*\S+/m, `${file} has no description`);
    assert.match(body, /^paths:\s*\n(\s+-\s*.+\n?)+/m, `${file} has no paths gate`);
  }
});

test("package files do not ship CRLF", () => {
  const offenders: string[] = [];
  function scan(dir: string): void {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scan(full);
        continue;
      }
      if (!/\.(ts|md|json|css|apx)$/.test(entry.name)) continue;
      if (fs.readFileSync(full).includes(13)) offenders.push(path.relative(root, full));
    }
  }
  scan(root);
  assert.deepEqual(offenders, []);
});

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures > 0) process.exit(1);
