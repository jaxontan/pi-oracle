// SQLcl discovery and execution. SQLcl is the only authority on whether
// APEXLang compiles, so this module never claims a pass it did not observe.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export interface SqlclLocation {
  available: boolean;
  bin?: string;
  reason?: string;
}

export interface SqlclRun {
  ran: boolean;
  ok: boolean;
  status: number | null;
  output: string;
  reason?: string;
}

const isWindows = process.platform === "win32";

function executableNames(): string[] {
  return isWindows ? ["sql.exe", "sql.cmd", "sql"] : ["sql", "sqlcl"];
}

function usable(candidate: string): boolean {
  try {
    return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

/** The repo-local install first, then PATH. Never downloads anything. */
export function findSqlcl(startDir: string = process.cwd()): SqlclLocation {
  const configured = process.env.SQLCL_BIN;
  if (configured) {
    const resolved = path.resolve(configured);
    if (usable(resolved)) return { available: true, bin: resolved };
    return {
      available: false,
      reason: `SQLCL_BIN is set to ${configured}, but that file does not exist.`,
    };
  }

  let current = path.resolve(startDir);
  for (let depth = 0; depth < 6; depth += 1) {
    for (const name of executableNames()) {
      const candidate = path.join(current, "tools", "sqlcl", "bin", name);
      if (usable(candidate)) return { available: true, bin: candidate };
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  const pathEntries = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  for (const entry of pathEntries) {
    for (const name of executableNames()) {
      const candidate = path.join(entry, name);
      if (usable(candidate)) return { available: true, bin: candidate };
    }
  }

  return {
    available: false,
    reason:
      "SQLcl was not found. Install SQLcl 26.1.2+ (needs Java 17+) and set SQLCL_BIN, or put sql on PATH. " +
      "`apex validate` needs no database connection, only SQLcl and a JDK.",
  };
}

function run(bin: string, args: string[], input: string, timeoutMs: number): SqlclRun {
  const result = spawnSync(bin, args, {
    input,
    encoding: "utf8",
    timeout: timeoutMs,
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  if (result.error) {
    return { ran: false, ok: false, status: null, output, reason: result.error.message };
  }
  return { ran: true, ok: result.status === 0, status: result.status, output };
}

export function quote(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function validateSql(appDir: string): string {
  return `apex validate -input ${quote(appDir)}\nexit\n`;
}

export function validateApp(appDir: string): SqlclRun & { bin?: string } {
  const location = findSqlcl(appDir);
  if (!location.available || !location.bin) {
    return {
      ran: false,
      ok: false,
      status: null,
      output: "",
      reason: location.reason ?? "SQLcl is unavailable.",
    };
  }

  const result = run(location.bin, ["/nolog"], validateSql(appDir), 180_000);
  const text = result.output;
  const failed =
    !result.ok ||
    /\bORA-\d{3,5}\b/.test(text) ||
    /\bFILE_IGNORED\b/.test(text) ||
    /APEXlang Compile Errors/i.test(text) ||
    /^\s*Type:\s*[A-Z_]+/m.test(text) ||
    /^\s*Error:/m.test(text) ||
    /Validation failed/i.test(text) ||
    !/Validation successful/i.test(text);

  return { ...result, ok: !failed, bin: location.bin };
}

export function importSql(appDir: string, workspace?: string): string {
  const workspaceClause = workspace ? ` -workspace ${quote(workspace)}` : "";
  return [
    "begin",
    "  apex_application_install.set_auto_install_sup_obj(",
    "    p_auto_install_sup_obj => true",
    "  );",
    "end;",
    "/",
    `apex import -input ${quote(appDir)}${workspaceClause}`,
    "exit",
    "",
  ].join("\n");
}

export function connectionArgs(): string[] | undefined {
  const connection = process.env.SQLCL_CONNECTION_STRING;
  if (connection) {
    const saved = /^-name\s+(\S+)/.exec(connection);
    return saved ? ["-name", saved[1]] : [connection];
  }
  const savedName = process.env.SQLCL_CONNECTION_NAME;
  return savedName ? ["-name", savedName] : undefined;
}

export function deployApp(
  appDir: string,
  options: { workspace?: string; timeoutMs?: number } = {},
): SqlclRun & { bin?: string; command: string } {
  const command = importSql(appDir, options.workspace);
  const location = findSqlcl(appDir);
  if (!location.available || !location.bin) {
    return {
      ran: false,
      ok: false,
      status: null,
      output: "",
      command,
      reason: location.reason ?? "SQLcl is unavailable.",
    };
  }
  const connection = connectionArgs();
  if (!connection) {
    return {
      ran: false,
      ok: false,
      status: null,
      output: "",
      command,
      bin: location.bin,
      reason:
        "No connection. Set SQLCL_CONNECTION_STRING (or SQLCL_CONNECTION_NAME for a saved SQLcl connection).",
    };
  }

  const result = run(location.bin, [...connection], command, options.timeoutMs ?? 600_000);
  const text = result.output;
  const failed =
    !result.ok ||
    /\bORA-\d{3,5}\b/.test(text) ||
    /\bFILE_IGNORED\b/.test(text) ||
    /APEXlang Compile Errors/i.test(text) ||
    /^\s*Error:/m.test(text);

  return { ...result, ok: !failed, bin: location.bin, command };
}
