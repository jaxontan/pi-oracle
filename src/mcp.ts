// MCP stdio server for APEX Forge.
//
// One engine, two hosts: the Pi extension and this server both call
// src/actions.ts. Qwen Code (or any MCP client) gets the same lint gate and the
// same patterns without a second implementation to keep in sync.
//
// No dependencies: newline-delimited JSON-RPC 2.0 over stdio, per the MCP stdio
// transport. stdout carries protocol messages only; diagnostics go to stderr.

import { createInterface } from "node:readline";

import {
  deployPreview,
  inspectApp,
  lintTree,
  patternsText,
  scaffoldTree,
  validateTree,
} from "./actions.ts";

interface ToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const STRING = { type: "string" } as const;
const BOOLEAN = { type: "boolean" } as const;

const TOOLS: ToolSpec[] = [
  {
    name: "apex_inspect",
    description:
      "Summarise an Oracle APEXLang app tree: version lock, pages with aliases, brand layer, and static gate score. Cheap first call.",
    inputSchema: {
      type: "object",
      properties: { path: { ...STRING, description: "Project or app directory. Defaults to cwd." } },
      additionalProperties: false,
    },
  },
  {
    name: "apex_lint",
    description:
      "Deterministic static gate: CRLF/BOM, inline styles and handlers, javascript: links, hex in .apx, page drift, brand wiring, undefined brand classes, hard-coded KPIs, contrast. No database needed.",
    inputSchema: {
      type: "object",
      properties: {
        path: { ...STRING, description: "Project or app directory. Defaults to cwd." },
        verbose: { ...BOOLEAN, description: "Show every finding instead of the first twelve." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "apex_validate",
    description:
      "Compile the tree with SQLcl `apex validate`. Reports the real verdict, or NOT VERIFIED when SQLcl is unavailable.",
    inputSchema: {
      type: "object",
      properties: { path: STRING },
      additionalProperties: false,
    },
  },
  {
    name: "apex_patterns",
    description:
      "List proven APEXLang patterns, or load one: app-shell, page, region-static, region-report, form-item, button, process-plsql, authorization-scheme, kpi-row, empty-state.",
    inputSchema: {
      type: "object",
      properties: { name: { ...STRING, description: "Pattern name. Omit to list." } },
      additionalProperties: false,
    },
  },
  {
    name: "apex_scaffold",
    description:
      "Create an APEXLang app tree: shell, designed home page, login page, brand.css design system, requirement template. Will not overwrite unless force is true.",
    inputSchema: {
      type: "object",
      properties: {
        name: { ...STRING, description: "Lowercase hyphenated app name." },
        title: STRING,
        directory: STRING,
        version: STRING,
        force: BOOLEAN,
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  {
    name: "apex_deploy",
    description:
      "Preview an APEX import (default) or refuse it. This server never imports: an import needs a human approval path that a tool call cannot provide. Use the Pi extension or SQLcl directly.",
    inputSchema: {
      type: "object",
      properties: { path: STRING, workspace: STRING },
      additionalProperties: false,
    },
  },
];

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

const HANDLERS: Record<string, (args: Record<string, unknown>) => string> = {
  apex_inspect: (args) => inspectApp(optionalString(args.path)),
  apex_lint: (args) => lintTree(optionalString(args.path), args.verbose === true),
  apex_validate: (args) => validateTree(optionalString(args.path)),
  apex_patterns: (args) => patternsText(optionalString(args.name)),
  apex_scaffold: (args) =>
    scaffoldTree({
      name: typeof args.name === "string" ? args.name : "",
      title: optionalString(args.title),
      directory: optionalString(args.directory),
      version: optionalString(args.version),
      force: args.force === true,
      baseDir: process.cwd(),
    }),
  apex_deploy: (args) =>
    `${deployPreview(optionalString(args.path), optionalString(args.workspace))}\n\nMCP note: this server does not import. Run the import through the Pi extension, which has a confirmation step.`,
};

function send(message: unknown): void {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function reply(id: unknown, result: unknown): void {
  send({ jsonrpc: "2.0", id, result });
}

function fail(id: unknown, code: number, message: string): void {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

async function handle(message: Record<string, unknown>): Promise<void> {
  const id = message.id;
  const method = typeof message.method === "string" ? message.method : "";
  const isNotification = id === undefined || id === null;

  if (method === "initialize") {
    reply(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "apex-forge", version: "0.1.0" },
      instructions:
        "Oracle APEX builder. Call apex_inspect first, load one snippet with apex_patterns, " +
        "keep apex_lint clean, and never claim a compile pass without apex_validate output.",
    });
    return;
  }

  if (method.startsWith("notifications/")) return;

  if (method === "ping") {
    if (!isNotification) reply(id, {});
    return;
  }

  if (method === "tools/list") {
    reply(id, { tools: TOOLS });
    return;
  }

  if (method === "tools/call") {
    const params = (message.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
    const name = params.name ?? "";
    const handler = HANDLERS[name];
    if (!handler) {
      fail(id, -32602, `Unknown tool: ${name}`);
      return;
    }
    try {
      const output = handler(params.arguments ?? {});
      reply(id, { content: [{ type: "text", text: output }] });
    } catch (error) {
      reply(id, {
        content: [{ type: "text", text: `Tool ${name} failed: ${(error as Error).message}` }],
        isError: true,
      });
    }
    return;
  }

  if (!isNotification) fail(id, -32601, `Unsupported method: ${method}`);
}

const input = createInterface({ input: process.stdin, crlfDelay: Number.POSITIVE_INFINITY });
input.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message: Record<string, unknown>;
  try {
    message = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    process.stderr.write("apex-forge: ignoring a non-JSON line on stdin\n");
    return;
  }
  void handle(message);
});
