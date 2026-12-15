#!/usr/bin/env bun
/**
 * Full verification oracle runner: builds packs, validates all schemas, checks SHA-256 determinism,
 * runs unit & blind-transfer tests, typechecks, and builds the standalone web bundle.
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const steps: [string, string[]][] = [
  ["Build Scenario Packs", ["bun", "run", "cli/build-packs.ts"]],
  ["Validate Pack Schemas & Invariants", ["bun", "run", "cli/validate-packs.ts"]],
  ["Run Unit & Blind-Transfer Oracles", ["bun", "test"]],
  ["TypeScript Strict Check", ["bunx", "tsc", "--noEmit"]],
  ["Build Standalone Web Bundle", ["bun", "run", "cli/build-web.ts"]],
];

for (const [label, cmd] of steps) {
  console.log(`\n=== ${label} ===`);
  const res = spawnSync(cmd[0]!, cmd.slice(1), { cwd: root, stdio: "inherit" });
  if (res.status !== 0) {
    console.error(`FAILED: ${label}`);
    process.exit(res.status ?? 1);
  }
}
console.log("\nALL VERIFICATION ORACLES PASSED.");
