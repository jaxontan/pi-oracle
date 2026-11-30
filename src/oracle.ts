// Locate Oracle's official APEXLang skills (github.com/oracle/skills, UPL 1.0).
//
// APEX Forge does not ship its own copy of the APEX component inventory. It
// uses Oracle's, so syntax knowledge tracks Oracle's releases instead of a
// hand-written pattern list. Search order:
//
//   1. APEX_ORACLE_SKILLS            explicit path (repo root or its apex/ dir)
//   2. <package>/vendor/oracle-skills written by `npm run oracle:sync`
//   3. ~/.dbtools/skills/repositories/oracle-skills  written by SQLcl `skills sync`

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Pinned upstream commit. Bump deliberately, then run the tests. */
export const ORACLE_SKILLS_REF = "a1b574010841e9141dfeaa210d97c0f2cad5bf8d";

export interface OracleSkills {
  available: boolean;
  /** The `apex/` domain directory, which holds SKILL.md and the sub-skills. */
  apexDir?: string;
  source?: string;
  reason?: string;
}

function apexDirOf(candidate: string): string | undefined {
  for (const dir of [candidate, path.join(candidate, "apex")]) {
    if (fs.existsSync(path.join(dir, "apexlang-router", "SKILL.md"))) return dir;
  }
  return undefined;
}

export function findOracleSkills(): OracleSkills {
  const candidates: [string, string][] = [];
  if (process.env.APEX_ORACLE_SKILLS) candidates.push([process.env.APEX_ORACLE_SKILLS, "APEX_ORACLE_SKILLS"]);
  candidates.push([path.join(PACKAGE_ROOT, "vendor", "oracle-skills"), "npm run oracle:sync"]);
  candidates.push([
    path.join(os.homedir(), ".dbtools", "skills", "repositories", "oracle-skills"),
    "SQLcl skills sync",
  ]);
  for (const [candidate, source] of candidates) {
    const apexDir = apexDirOf(path.resolve(candidate));
    if (apexDir) return { available: true, apexDir, source };
  }
  return {
    available: false,
    reason:
      "Oracle's APEXLang skills are not installed. Run `/apex-setup` in Pi (or `npm run oracle:sync` " +
      "in the package directory). They hold the APEX component inventory and Oracle's example apps.",
  };
}

/** "26.2.0+3479" -> "26-2". */
export function releaseSlug(mmdVersion: string): string | undefined {
  const match = /^(\d+)\.(\d+)/.exec(mmdVersion);
  return match ? `${match[1]}-${match[2]}` : undefined;
}

export function inventoryDir(skills: OracleSkills, mmdVersion: string): string | undefined {
  const slug = releaseSlug(mmdVersion);
  if (!skills.apexDir || !slug) return undefined;
  const dir = path.join(skills.apexDir, `apexlang-${slug}-inventory`);
  return fs.existsSync(path.join(dir, "SKILL.md")) ? dir : undefined;
}

export function exampleAppDir(skills: OracleSkills, mmdVersion: string, example = "example-0"): string | undefined {
  const slug = releaseSlug(mmdVersion);
  if (!skills.apexDir || !slug) return undefined;
  const dir = path.join(skills.apexDir, `apexlang-${slug}-example-applications`, "assets", example);
  return fs.existsSync(path.join(dir, "application.apx")) ? dir : undefined;
}

/** Releases the installed skills cover, e.g. ["26.1", "26.2"]. */
export function supportedReleases(skills: OracleSkills): string[] {
  if (!skills.apexDir) return [];
  return fs
    .readdirSync(skills.apexDir)
    .map((name) => /^apexlang-(\d+)-(\d+)-inventory$/.exec(name))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => `${match[1]}.${match[2]}`)
    .sort();
}
