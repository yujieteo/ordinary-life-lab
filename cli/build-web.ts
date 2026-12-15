#!/usr/bin/env bun
/**
 * Builds the standalone static web bundle into dist/ (for GitHub Pages or local static hosting).
 */
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const outDir = join(root, "dist");
mkdirSync(outDir, { recursive: true });

const built = await Bun.build({
  entrypoints: [join(root, "web", "entry.ts")],
  outdir: outDir,
  naming: "app.js",
  minify: true,
  target: "browser",
});

if (!built.success) {
  console.error("Web build failed:", built.logs);
  process.exit(1);
}

cpSync(join(root, "packs"), join(outDir, "packs"), { recursive: true });
cpSync(join(root, "schema"), join(outDir, "schema"), { recursive: true });

const html = `<!doctype html>
<html lang="en" class="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Ordinary Life Lab — Epistemic Workbench for Historical &amp; Empirical Forensics</title>
  <meta name="description" content="Reconstruct ordinary life from raw archival fragments under uncertainty: Mabillon zoom-verification, 5-VLM calibration, bi-temporal WriTrace ledgers, Hegel-Machine domain narrowing, and SHA-256 spatial micro-simulations." />
  <style>
    :root { --bg: #fdfdfc; --chip: #f9f9f8; --line: #e9e9e7; --muted: #63635e; --ink: #21201c; --hover: #f5f4f4; --card: #fff; --gray1: #fcfcfc; --gray2: #f8f8f8; --gray3: #f3f3f3; --gray4: #ededed; --gray7: #dbdbdb; --radius: 6px; --ease-out: cubic-bezier(0.23, 1, 0.32, 1); --press: 0.97; --press-duration: 150ms; --fade-duration: 150ms; --sans: Inter, -apple-system, BlinkMacSystemFont, Arial, sans-serif; --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace; }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--bg); color: var(--ink); font: 1rem/1.55 var(--sans); -webkit-font-smoothing: antialiased; }
    main { max-width: 1080px; margin: 0 auto; padding: 28px 20px 64px; }
    h1 { font-size: 1.7rem; letter-spacing: -0.02em; margin: 0 0 8px; }
    .lead { color: var(--muted); max-width: 72ch; margin: 0 0 18px; }
    .button { margin: 0; padding: 8px 12px; background: var(--gray1); border: 1px solid var(--gray3); border-radius: var(--radius); color: var(--ink); font: 500 0.8125rem/1.4 var(--sans); cursor: pointer; transition: transform var(--press-duration) var(--ease-out), background-color var(--fade-duration), border-color var(--fade-duration); }
    .button:enabled:active { transform: scale(var(--press)); }
    .button[data-active=true] { background: var(--gray3); border-color: var(--gray7); }
    .button:disabled { opacity: 0.45; cursor: not-allowed; }
    @media (hover: hover) and (pointer: fine) { .button:not([data-active=true]):hover:not(:disabled) { background: var(--gray2); border-color: var(--gray4); } }
    a { color: inherit; }
  </style>
</head>
<body>
  <main>
    <h1>Ordinary Life Lab</h1>
    <p class="lead">A schema-driven epistemic workbench for reconstructing the history of ordinary life from raw archival fragments under uncertainty. Every claim stays passage-linked, every temporal conflict is audited via Allen interval algebra, every refuted assumption narrows its domain of validity rather than overwriting history, and every spatial micro-simulation is SHA-256 reproducible. <a href="https://github.com/yujieteo/ordinary-life-lab" rel="noopener noreferrer">Source &amp; Schema on GitHub ↗</a></p>
    <div id="ordinary-life-lab"><noscript><p>JavaScript is required for the interactive workbench. Inspect the raw Scenario Packs in <code>./packs/manifest.json</code>.</p></noscript></div>
  </main>
  <script type="module" src="./app.js"></script>
</body>
</html>
`;

writeFileSync(join(outDir, "index.html"), html);
console.log("Built standalone web bundle into dist/");
