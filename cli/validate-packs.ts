#!/usr/bin/env bun
/**
 * CLI validator for any ScenarioPack JSON file (bundled packs or custom user packs).
 * Usage: bun run cli/validate-packs.ts [optional-pack-path.json ...]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { validateScenarioPack } from "../src/engine/validator.ts";
import { computeCalibrationReport } from "../src/engine/archive.ts";
import { runSpatialSimulation } from "../src/engine/simulator.ts";

const args = Bun.argv.slice(2);
const targets =
  args.length > 0
    ? args.map((p) => resolve(p))
    : readdirSync(join(import.meta.dir, "..", "packs"))
        .filter((f) => f.endsWith(".json") && f !== "manifest.json")
        .sort()
        .map((f) => join(import.meta.dir, "..", "packs", f));

let failed = 0;
for (const file of targets) {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const res = validateScenarioPack(raw);
  if (!res.ok) {
    console.error(`FAIL ${file}:`);
    for (const issue of res.issues) console.error(`  - ${issue.path}: ${issue.message}`);
    failed++;
    continue;
  }
  const cal = computeCalibrationReport(res.pack);
  const sim = runSpatialSimulation(res.pack);
  console.log(
    `PASS ${res.pack.id} (${res.pack.domain}): ${res.pack.documents.length} docs, auto-acc=${(cal.autoAcceptAccuracy * 100).toFixed(0)}%, ECE=${cal.expectedCalibrationError.toFixed(3)}, baseline SHA-256=${sim.sha256Digest.slice(0, 16)}…`,
  );
}
if (failed > 0) process.exit(1);
