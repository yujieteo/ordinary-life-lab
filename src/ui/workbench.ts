import {
  DEFAULT_ABSTENTION_THRESHOLD,
  appendFact,
  appendTraceEvent,
  applySublation,
  auditClaimAgainstLedger,
  compileLiveDeck,
  computeCalibrationReport,
  computeEpistemicFidelity,
  createHegelLineage,
  createLedger,
  defaultLevers,
  evaluateEnsembleExtraction,
  exportPostgresDDL,
  findPassageInPack,
  localizeEraChange,
  queryBiTemporal,
  runSpatialSimulation,
  validateScenarioPack,
  type LearnerSessionState,
  type LedgerState,
  type ScenarioPack,
  type SimulationResult,
} from "../engine/index.ts";

export interface WorkbenchMountOptions {
  readonly root: HTMLElement;
  readonly dataBaseUrl: string;
  readonly preloadedPacks?: readonly ScenarioPack[];
}

export interface PackManifestSummary {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly domain: string;
  readonly eraLabel: string;
  readonly locationLabel: string;
  readonly file: string;
}

type StageId = "archive" | "ledger" | "hegel" | "spatial" | "transfer";
type DocentDepth = "novice" | "practitioner" | "specialist";

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function applyDataCss(container: ParentNode): void {
  for (const el of container.querySelectorAll<HTMLElement>("[data-css]")) {
    const raw = el.getAttribute("data-css");
    if (!raw) continue;
    for (const part of raw.split(";")) {
      const idx = part.indexOf(":");
      if (idx <= 0) continue;
      const prop = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (prop && val) el.style.setProperty(prop, val);
    }
  }
}

/**
 * Kowalski-compliant, light-only stylesheet (zero prefers-color-scheme, zero ease-in,
 * zero bare ease-out, transitions <= 300ms, :hover strictly under (hover: hover) and (pointer: fine)).
 */
export const WORKBENCH_CSS = `
.oll-root { display: grid; gap: 18px; margin: 20px 0 32px; color: var(--ink, #21201c); font-family: var(--sans, Inter, Arial, sans-serif); }
.oll-card { background: var(--card, #fff); border: 1px solid var(--line, #e9e9e7); border-radius: var(--radius, 6px); padding: 16px 18px; }
.oll-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.oll-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.oll-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 14px; }
.oll-grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
.oll-meta { font-size: 0.8125rem; color: var(--muted, #63635e); margin: 0; }
.oll-mono { font-family: var(--mono, "IBM Plex Mono", ui-monospace, monospace); font-size: 0.78rem; }
.oll-h2 { font-size: 1.05rem; font-weight: 600; margin: 0 0 6px; letter-spacing: -0.01em; }
.oll-h3 { font-size: 0.93rem; font-weight: 600; margin: 0 0 6px; }
.oll-question { font-size: 0.98rem; line-height: 1.55; margin: 8px 0 0; padding: 10px 12px; background: var(--chip, #f9f9f8); border-left: 3px solid var(--ink, #21201c); border-radius: 3px; }
.oll-tabs { display: flex; flex-wrap: wrap; gap: 6px; border-bottom: 1px solid var(--line, #e9e9e7); padding-bottom: 10px; }
.oll-tab { display: inline-flex; align-items: center; gap: 6px; }
.oll-pill { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 0.72rem; font-weight: 500; border: 1px solid var(--line, #e9e9e7); background: var(--chip, #f9f9f8); color: var(--ink, #21201c); }
.oll-pill-ok { background: #eef6ef; border-color: #b7d7bc; color: #1d4d27; }
.oll-pill-warn { background: #fdf3e7; border-color: #e9c79b; color: #6e3f07; }
.oll-pill-bad { background: #fbeeed; border-color: #e4b5b1; color: #7a1c17; }
.oll-pill-info { background: #edf3fa; border-color: #b8cde8; color: #194270; }
.oll-meter-track { width: 100%; height: 7px; background: var(--gray3, #f3f3f3); border-radius: 999px; overflow: hidden; }
.oll-meter-fill { height: 100%; background: var(--ink, #21201c); border-radius: 999px; transition: width 180ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1)); }
.oll-folio { position: relative; padding: 16px 18px; border-radius: 6px; border: 1px solid #d7ccb8; background: #f4eedf; color: #2b2419; font-size: 0.9rem; line-height: 1.65; transition: background-color 180ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1)), border-color 180ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1)); }
.oll-folio[data-restored="true"] { background: #ffffff; border-color: var(--line, #e9e9e7); color: var(--ink, #21201c); }
.oll-folio-aged-note { font-size: 0.76rem; color: #615540; margin-top: 8px; }
.oll-span { background: #ede3c9; border-bottom: 1.5px solid #9b8457; padding: 1px 2px; border-radius: 2px; cursor: pointer; }
.oll-folio[data-restored="true"] .oll-span { background: #edf3fa; border-bottom-color: #5b88be; }
.oll-span[data-selected="true"] { background: #f8dfa7; border-bottom-color: #7c4d00; }
.oll-zoom-box { margin-top: 10px; padding: 10px 12px; border: 1px dashed #8a6c3c; background: #fcf9f0; border-radius: 5px; font-family: var(--mono, monospace); font-size: 0.82rem; }
.oll-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
.oll-table th, .oll-table td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--line, #e9e9e7); vertical-align: top; }
.oll-table th { font-weight: 600; color: var(--muted, #63635e); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.03em; }
.oll-retracted td { text-decoration: line-through; color: var(--muted, #63635e); }
.oll-code { background: var(--chip, #f9f9f8); border: 1px solid var(--line, #e9e9e7); border-radius: 5px; padding: 10px 12px; font-family: var(--mono, monospace); font-size: 0.74rem; overflow-x: auto; white-space: pre; max-height: 220px; }
.oll-map-svg { width: 100%; height: auto; display: block; border: 1px solid var(--line, #e9e9e7); border-radius: 6px; background: #faf9f6; }
.oll-chart-svg { width: 100%; height: auto; display: block; border: 1px solid var(--line, #e9e9e7); border-radius: 6px; background: #fff; }
.oll-slider-row { display: grid; gap: 4px; padding: 8px 10px; border: 1px solid var(--line, #e9e9e7); border-radius: 5px; background: var(--chip, #f9f9f8); }
.oll-slider-row input[type="range"] { width: 100%; accent-color: var(--ink, #21201c); }
.oll-check-label { display: flex; align-items: flex-start; gap: 8px; padding: 6px 8px; border: 1px solid var(--line, #e9e9e7); border-radius: 5px; background: var(--card, #fff); font-size: 0.83rem; cursor: pointer; }
.oll-node { border: 1px solid var(--line, #e9e9e7); border-radius: 6px; padding: 12px; background: var(--card, #fff); }
.oll-node-active { border-color: #21201c; border-width: 1.5px; }
.oll-node-narrowed { background: var(--chip, #f9f9f8); border-style: dashed; }
.oll-slide { border: 1.5px solid var(--ink, #21201c); border-radius: 8px; padding: 20px; background: #fff; display: grid; gap: 10px; }
.oll-textarea { width: 100%; min-height: 110px; font-family: var(--mono, monospace); font-size: 0.76rem; padding: 8px; border: 1px solid var(--line, #e9e9e7); border-radius: 5px; background: var(--chip, #f9f9f8); color: var(--ink, #21201c); }
.oll-select, .oll-input { padding: 6px 10px; border: 1px solid var(--gray7, #dbdbdb); border-radius: var(--radius, 6px); background: var(--card, #fff); color: var(--ink, #21201c); font: 0.82rem/1.4 var(--sans, Inter, Arial, sans-serif); }
@media (hover: hover) and (pointer: fine) {
  .oll-check-label:hover { background: var(--hover, #f5f4f4); }
  .oll-span:hover { background: #f8dfa7; }
}
`;

let cssInstalled = false;
function installStyles(): void {
  if (cssInstalled) return;
  cssInstalled = true;
  if (typeof document === "undefined") return;
  if ("adoptedStyleSheets" in document && typeof CSSStyleSheet !== "undefined") {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(WORKBENCH_CSS);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      return;
    } catch {
      // Fall through to style element if adoptedStyleSheets is restricted
    }
  }
  const style = document.createElement("style");
  style.textContent = WORKBENCH_CSS;
  document.head.appendChild(style);
}

interface PackWorkspace {
  pack: ScenarioPack;
  ledger: LedgerState;
  session: LearnerSessionState;
  activeDocId: string;
  restoredView: boolean;
  zoomedExIds: Set<string>;
  selectedPassageId: string | null;
  activeEraId: string;
  activeChangeQueryId: string | null;
  levers: Record<string, number>;
  seed: number;
  ledgerValidDate: string;
  ledgerAsOfDate: string;
  showSql: boolean;
  docentOpen: boolean;
  docentDepth: DocentDepth;
  activeDocentId: string;
  slideIndex: number;
}

function initWorkspace(pack: ScenarioPack): PackWorkspace {
  const ledger = createLedger(pack);
  const hegelState = createHegelLineage(pack);
  const levers = defaultLevers(pack);
  const baselineRun = runSpatialSimulation(pack, levers, pack.spatialModel.defaultSeed);
  const firstDoc = pack.documents[0]!;
  return {
    pack,
    ledger,
    session: {
      packId: pack.id,
      verifiedExtractions: {},
      claimLinks: {},
      hegelState,
      simulationRuns: [baselineRun],
      transferAnswers: {},
      trace: [
        {
          step: 1,
          milestone: "spatial-counterfactual",
          action: "baseline-sim",
          detail: `Computed historical baseline SHA-256 ${baselineRun.sha256Digest.slice(0, 14)}… (seed ${baselineRun.seed}).`,
          passedGate: true,
        },
      ],
    },
    activeDocId: firstDoc.id,
    restoredView: false,
    zoomedExIds: new Set<string>(),
    selectedPassageId: firstDoc.passages[0]?.id ?? null,
    activeEraId: pack.spatialModel.eras[0]!.id,
    activeChangeQueryId: null,
    levers,
    seed: pack.spatialModel.defaultSeed,
    ledgerValidDate: firstDoc.validFrom,
    ledgerAsOfDate: pack.documents[pack.documents.length - 1]!.recordedAt,
    showSql: false,
    docentOpen: false,
    docentDepth: "practitioner",
    activeDocentId: pack.docentEntries[0]!.id,
    slideIndex: 0,
  };
}

function renderAnnotatedText(docText: string, passages: ScenarioPack["documents"][number]["passages"], selectedId: string | null): string {
  const sorted = [...passages].sort((a, b) => a.start - b.start);
  let out = "";
  let cursor = 0;
  for (const span of sorted) {
    if (span.start < cursor) continue;
    out += esc(docText.slice(cursor, span.start));
    const sel = span.id === selectedId ? "true" : "false";
    out += `<span class="oll-span" data-passage="${esc(span.id)}" data-selected="${sel}" title="${esc(span.label)} [${esc(span.id)}]">${esc(docText.slice(span.start, span.end))}</span>`;
    cursor = span.end;
  }
  out += esc(docText.slice(cursor));
  return out;
}

function parcelFill(tag: string, highlighted: boolean): { fill: string; stroke: string } {
  if (highlighted) return { fill: "#fff2cc", stroke: "#8a5a00" };
  switch (tag) {
    case "acute-risk": return { fill: "#fbeeed", stroke: "#b84a43" };
    case "stressed": return { fill: "#fdf3e7", stroke: "#b9792a" };
    case "protected-control": return { fill: "#eef6ef", stroke: "#2f7a3f" };
    case "reformed": return { fill: "#edf3fa", stroke: "#3b6ea5" };
    default: return { fill: "#f4f3ef", stroke: "#63635e" };
  }
}

function renderMapSvg(ws: PackWorkspace): string {
  const { spatialModel } = ws.pack;
  const activeQuery = ws.activeChangeQueryId
    ? spatialModel.changeQueries.find((q) => q.id === ws.activeChangeQueryId)
    : null;
  const highlightedIds = new Set(activeQuery?.targetParcelIds ?? []);

  const rects = spatialModel.parcels
    .map((p) => {
      const st = p.eraStates.find((e) => e.eraId === ws.activeEraId) ?? p.eraStates[0]!;
      const hl = highlightedIds.has(p.id);
      const colors = parcelFill(st.conditionTag, hl);
      const isInferred = p.geometryStatus === "reconstructed-inferred";
      const dash = isInferred ? ' stroke-dasharray="7 4"' : "";
      const fillAttr = isInferred ? `url(#oll-hatch-${st.conditionTag})` : colors.fill;
      return `<g>
        <rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="6" fill="${fillAttr}" stroke="${colors.stroke}" stroke-width="${hl ? 3 : 1.6}"${dash} />
        <text x="${p.x + 12}" y="${p.y + 24}" font-size="14" font-weight="600" fill="#21201c">${esc(p.label)}</text>
        <text x="${p.x + 12}" y="${p.y + 44}" font-size="12" fill="#63635e">${isInferred ? "INFERRED RECONSTRUCTION" : "INTACT SURVEY GEOMETRY"} · ${esc(p.kind)}</text>
        <text x="${p.x + 12}" y="${p.y + 68}" font-size="13" font-weight="600" fill="#21201c">${st.occupants} occupants · ${st.metricValue} ${esc(st.metricLabel)}</text>
        <text x="${p.x + 12}" y="${p.y + 88}" font-size="11.5" fill="#44423b">${esc(st.summary.slice(0, 62))}${st.summary.length > 62 ? "…" : ""}</text>
      </g>`;
    })
    .join("");

  return `<svg class="oll-map-svg" viewBox="0 0 1000 530" role="img" aria-label="${esc(spatialModel.blockTitle)}">
    <defs>
      <pattern id="oll-hatch-baseline" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#f4f3ef"/><line x1="0" y1="0" x2="0" y2="10" stroke="#c8c6be" stroke-width="2"/></pattern>
      <pattern id="oll-hatch-stressed" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#fdf3e7"/><line x1="0" y1="0" x2="0" y2="10" stroke="#e4b982" stroke-width="2"/></pattern>
      <pattern id="oll-hatch-acute-risk" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#fbeeed"/><line x1="0" y1="0" x2="0" y2="10" stroke="#dfa49f" stroke-width="2"/></pattern>
      <pattern id="oll-hatch-reformed" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#edf3fa"/><line x1="0" y1="0" x2="0" y2="10" stroke="#aac4e4" stroke-width="2"/></pattern>
      <pattern id="oll-hatch-protected-control" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#eef6ef"/><line x1="0" y1="0" x2="0" y2="10" stroke="#a6cfa9" stroke-width="2"/></pattern>
    </defs>
    <text x="20" y="28" font-size="14" font-weight="600" fill="#21201c">${esc(spatialModel.blockTitle)}</text>
    <text x="980" y="28" text-anchor="end" font-size="11.5" fill="#63635e">Solid = ArchaeoRestore Intact Evidence · Hatched = Inferred Reconstruction</text>
    ${rects}
  </svg>`;
}

function renderTrajectoryChart(baseline: SimulationResult, current: SimulationResult): string {
  const w = 640;
  const h = 190;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const isOutbreak = baseline.packId.includes("soho");
  const getVal = (d: SimulationResult["daily"][number]) => (isOutbreak ? d.cumulativeIncidents : d.meanCalories);
  const label = isOutbreak ? "Cumulative incidents" : "Mean daily calories (kcal)";

  const allVals = [...baseline.daily.map(getVal), ...current.daily.map(getVal)];
  const minV = Math.min(...allVals) * 0.92;
  const maxV = Math.max(...allVals, minV + 1) * 1.06;
  const n = Math.max(2, current.daily.length);

  const toPoints = (sim: SimulationResult) =>
    sim.daily
      .map((d, i) => {
        const x = padL + (i / (n - 1)) * plotW;
        const y = padT + plotH - ((getVal(d) - minV) / Math.max(0.001, maxV - minV)) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  return `<svg class="oll-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)} trajectory">
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#d8d7d2" />
    <line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="#d8d7d2" />
    <text x="${padL}" y="13" font-size="11" fill="#63635e">${esc(label)} · Dashed = Baseline · Solid = Current Run</text>
    <text x="${padL - 6}" y="${padT + 8}" text-anchor="end" font-size="10.5" fill="#63635e">${Math.round(maxV)}</text>
    <text x="${padL - 6}" y="${padT + plotH}" text-anchor="end" font-size="10.5" fill="#63635e">${Math.round(minV)}</text>
    <text x="${padL}" y="${h - 8}" font-size="10.5" fill="#63635e">Day 1</text>
    <text x="${padL + plotW}" y="${h - 8}" text-anchor="end" font-size="10.5" fill="#63635e">Day ${current.horizonDays}</text>
    <polyline fill="none" stroke="#8d8d86" stroke-width="2" stroke-dasharray="5 4" points="${toPoints(baseline)}" />
    <polyline fill="none" stroke="#194270" stroke-width="2.5" points="${toPoints(current)}" />
  </svg>`;
}

export async function mountOrdinaryLifeWorkbench(options: WorkbenchMountOptions): Promise<void> {
  installStyles();
  const root = options.root;
  root.innerHTML = `<div class="oll-root"><div class="oll-card"><p class="oll-meta">Loading primary-source Scenario Packs…</p></div></div>`;

  const loadedPacks = new Map<string, ScenarioPack>();
  let manifestList: PackManifestSummary[] = [];

  if (options.preloadedPacks && options.preloadedPacks.length > 0) {
    for (const p of options.preloadedPacks) {
      loadedPacks.set(p.id, p);
      manifestList.push({
        id: p.id,
        title: p.title,
        subtitle: p.subtitle,
        domain: p.domain,
        eraLabel: p.eraLabel,
        locationLabel: p.locationLabel,
        file: `${p.id}.json`,
      });
    }
  } else {
    try {
      const base = options.dataBaseUrl.replace(/\/$/, "");
      const mRes = await fetch(`${base}/manifest.json`);
      if (!mRes.ok) throw new Error(`HTTP ${mRes.status}`);
      const mJson = (await mRes.json()) as { packs: PackManifestSummary[] };
      manifestList = mJson.packs;
      const firstFile = manifestList[0]!.file;
      const pRes = await fetch(`${base}/${firstFile}`);
      const firstPack = (await pRes.json()) as ScenarioPack;
      loadedPacks.set(firstPack.id, firstPack);
    } catch (err) {
      root.innerHTML = `<div class="oll-root"><div class="oll-card"><p class="oll-h3">Could not load Scenario Packs</p><p class="oll-meta">${esc(String(err))}</p></div></div>`;
      return;
    }
  }

  const workspaces = new Map<string, PackWorkspace>();
  let activePackId = manifestList[0]!.id;
  let activeStage: StageId = "archive";
  let loaderOpen = false;
  let loaderError = "";

  async function ensurePack(id: string): Promise<PackWorkspace> {
    let ws = workspaces.get(id);
    if (ws) return ws;
    let pack = loadedPacks.get(id);
    if (!pack) {
      const entry = manifestList.find((m) => m.id === id);
      if (!entry) throw new Error(`Unknown pack '${id}'`);
      const base = options.dataBaseUrl.replace(/\/$/, "");
      const res = await fetch(`${base}/${entry.file}`);
      pack = (await res.json()) as ScenarioPack;
      loadedPacks.set(id, pack);
    }
    ws = initWorkspace(pack);
    workspaces.set(id, ws);
    return ws;
  }

  await ensurePack(activePackId);

  function render(): void {
    const ws = workspaces.get(activePackId)!;
    const { pack, ledger, session } = ws;
    const fidelity = computeEpistemicFidelity(session, ledger, pack);
    const calReport = computeCalibrationReport(pack, DEFAULT_ABSTENTION_THRESHOLD);
    const currentSim = session.simulationRuns[session.simulationRuns.length - 1]!;
    const baselineSim = session.simulationRuns[0]!;

    const stageLabels: { id: StageId; num: number; label: string; score: number }[] = [
      { id: "archive", num: 1, label: "ArchiveLens", score: fidelity.verificationScore },
      { id: "ledger", num: 2, label: "TemporalLedger", score: fidelity.groundingScore },
      { id: "hegel", num: 3, label: "HegelLineage", score: fidelity.hegelScore },
      { id: "spatial", num: 4, label: "SpatialABM", score: fidelity.counterfactualScore },
      { id: "transfer", num: 5, label: "Transfer & Deck", score: fidelity.transferScore },
    ];

    const stageHtml =
      activeStage === "archive"
        ? renderArchiveStage(ws, calReport)
        : activeStage === "ledger"
          ? renderLedgerStage(ws)
          : activeStage === "hegel"
            ? renderHegelStage(ws)
            : activeStage === "spatial"
              ? renderSpatialStage(ws, baselineSim, currentSim)
              : renderTransferStage(ws, fidelity);

    const docentHtml = ws.docentOpen ? renderDocentDrawer(ws) : "";
    const loaderHtml = loaderOpen ? renderCustomLoader(loaderError) : "";

    root.innerHTML = `<div class="oll-root">
      <section class="oll-card">
        <div class="oll-bar">
          <div>
            <p class="oll-meta">Schema-Driven Epistemic Workbench · ${esc(pack.domain)} · ${esc(pack.eraLabel)} · ${esc(pack.locationLabel)}</p>
            <h2 class="oll-h2">${esc(pack.title)}</h2>
            <p class="oll-meta">${esc(pack.subtitle)}</p>
          </div>
          <div class="oll-row">
            <label class="oll-meta" for="oll-pack-select">Scenario Pack</label>
            <select id="oll-pack-select" class="oll-select">
              ${manifestList
                .map(
                  (m) =>
                    `<option value="${esc(m.id)}"${m.id === activePackId ? " selected" : ""}>${esc(m.locationLabel)} (${esc(m.eraLabel)}) — ${esc(m.domain)}</option>`,
                )
                .join("")}
            </select>
            <button type="button" class="button" data-action="toggle-loader" data-active="${loaderOpen ? "true" : "false"}">Load Custom Pack JSON</button>
            <button type="button" class="button" data-action="toggle-docent" data-active="${ws.docentOpen ? "true" : "false"}">ECHOES Docent</button>
          </div>
        </div>
        <p class="oll-question"><strong>Focal Question:</strong> ${esc(pack.focalQuestion)}</p>
        <div class="oll-grid-3" data-css="margin-top: 12px">
          <div>
            <div class="oll-bar"><span class="oll-meta">ELG Root-Intent Fidelity</span><strong class="oll-mono">${Math.round(fidelity.overallFidelity * 100)}%</strong></div>
            <div class="oll-meter-track"><div class="oll-meter-fill" data-css="width: ${Math.round(fidelity.overallFidelity * 100)}%"></div></div>
          </div>
          <div class="oll-meta">ELG Divergence: <strong class="oll-mono">${fidelity.divergenceScore.toFixed(2)}</strong> · Trace steps: <strong class="oll-mono">${session.trace.length}</strong></div>
          <div class="oll-meta">Ensemble auto-accept acc: <strong class="oll-mono">${Math.round(calReport.autoAcceptAccuracy * 100)}%</strong> (${calReport.routedToHistorianCount} routed to you)</div>
        </div>
      </section>

      ${loaderHtml}
      ${docentHtml}

      <nav class="oll-tabs" aria-label="Epistemic stages">
        ${stageLabels
          .map(
            (s) => `<button type="button" class="button oll-tab" data-stage="${s.id}" data-active="${activeStage === s.id ? "true" : "false"}">
              <span>${s.num}. ${esc(s.label)}</span>
              <span class="oll-pill ${s.score === 1 ? "oll-pill-ok" : s.score > 0 ? "oll-pill-warn" : ""}">${Math.round(s.score * 100)}%</span>
            </button>`,
          )
          .join("")}
      </nav>

      ${stageHtml}
    </div>`;

    applyDataCss(root);
    bindHandlers();
  }

  function renderCustomLoader(errorMsg: string): string {
    return `<section class="oll-card">
      <div class="oll-bar">
        <h3 class="oll-h3">Drop-In Domain Transfer: Load Any ScenarioPack JSON (v1.0.0)</h3>
        <button type="button" class="button" data-action="toggle-loader">Close</button>
      </div>
      <p class="oll-meta">Prove zero-code transferability: paste any JSON file conforming to <code>schema/scenario-pack.schema.json</code> (any historical era, epidemiology, policy audit, or engineering postmortem) and run all 5 epistemic primitives on it immediately.</p>
      <textarea id="oll-custom-json" class="oll-textarea" placeholder='{"schemaVersion": "1.0.0", "id": "my-custom-pack", ...}'></textarea>
      ${errorMsg ? `<p class="oll-meta" data-css="color: #7a1c17; margin-top: 6px">${esc(errorMsg)}</p>` : ""}
      <div class="oll-row" data-css="margin-top: 8px">
        <button type="button" class="button" data-action="load-custom-json">Validate &amp; Mount Custom Pack</button>
        <button type="button" class="button" data-action="copy-current-json">Pre-fill Current Pack as Template</button>
      </div>
    </section>`;
  }

  function renderDocentDrawer(ws: PackWorkspace): string {
    const entry = ws.pack.docentEntries.find((d) => d.id === ws.activeDocentId) ?? ws.pack.docentEntries[0]!;
    const answer =
      ws.docentDepth === "novice"
        ? entry.noviceAnswer
        : ws.docentDepth === "specialist"
          ? entry.specialistAnswer
          : entry.practitionerAnswer;
    const citations = entry.citedPassageIds
      .map((pid) => {
        const hit = findPassageInPack(ws.pack, pid);
        return hit ? `<span class="oll-pill oll-pill-info">[${esc(pid)}] ${esc(hit.doc.shelfmark)}</span>` : "";
      })
      .join(" ");

    return `<section class="oll-card">
      <div class="oll-bar">
        <h3 class="oll-h3">ECHOES Adaptive Evidence-Grounded Docent</h3>
        <div class="oll-row">
          ${(["novice", "practitioner", "specialist"] as const)
            .map(
              (d) =>
                `<button type="button" class="button" data-docent-depth="${d}" data-active="${ws.docentDepth === d ? "true" : "false"}">${d}</button>`,
            )
            .join("")}
        </div>
      </div>
      <div class="oll-row" data-css="margin: 8px 0">
        ${ws.pack.docentEntries
          .map(
            (e) =>
              `<button type="button" class="button" data-docent-id="${esc(e.id)}" data-active="${e.id === entry.id ? "true" : "false"}">[${esc(e.queryType)}] ${esc(e.label)}</button>`,
          )
          .join("")}
      </div>
      <p data-css="margin: 8px 0; font-size: 0.9rem; line-height: 1.55">${esc(answer)}</p>
      <div class="oll-row">${citations}</div>
    </section>`;
  }

  function renderArchiveStage(ws: PackWorkspace, calReport: ReturnType<typeof computeCalibrationReport>): string {
    const doc = ws.pack.documents.find((d) => d.id === ws.activeDocId) ?? ws.pack.documents[0]!;
    const selSpan = doc.passages.find((p) => p.id === ws.selectedPassageId) ?? doc.passages[0]!;

    const extractionCards = doc.extractions
      .map((ex) => {
        const ev = evaluateEnsembleExtraction(ex, DEFAULT_ABSTENTION_THRESHOLD);
        const rec = ws.session.verifiedExtractions[ex.id];
        const zoomed = ws.zoomedExIds.has(ex.id);
        const badge =
          ev.route === "auto-accept"
            ? `<span class="oll-pill oll-pill-ok">Auto-Accepted (trust ${ev.calibratedTrust.toFixed(2)} ≥ ${DEFAULT_ABSTENTION_THRESHOLD})</span>`
            : rec?.correct
              ? `<span class="oll-pill oll-pill-ok">Historian Verified: ${esc(rec.chosenValue)}</span>`
              : `<span class="oll-pill oll-pill-warn">Routed to Historian (trust ${ev.calibratedTrust.toFixed(2)} &lt; ${DEFAULT_ABSTENTION_THRESHOLD})</span>`;

        const votesHtml = ex.votes
          .map((v) => `<span class="oll-pill oll-mono">${esc(v.model)}: ${esc(v.value)} (${Math.round(v.confidence * 100)}%)</span>`)
          .join(" ");

        const mabillonAction =
          ev.route === "route-to-historian"
            ? `<div data-css="margin-top: 8px">
                <button type="button" class="button" data-action="zoom-ex" data-ex-id="${esc(ex.id)}" data-active="${zoomed ? "true" : "false"}">${zoomed ? "Magnified Crop Open" : "1. Mabillon Zoom-In Crop"} [bbox ${ex.bbox.join(",")}]</button>
                ${
                  zoomed
                    ? `<div class="oll-zoom-box">
                        <div><strong>High-Res Crop [${esc(ex.id)}]:</strong> ${esc(ex.magnifiedSnippet)}</div>
                        <p class="oll-meta" data-css="margin: 6px 0">${esc(ex.ambiguityReason)}</p>
                        <div class="oll-row" data-css="margin-top: 6px">
                          <span class="oll-meta">2. Commit verified reading:</span>
                          ${ex.candidateOptions
                            .map(
                              (opt) =>
                                `<button type="button" class="button" data-action="verify-ex" data-ex-id="${esc(ex.id)}" data-choice="${esc(opt)}" data-active="${rec?.chosenValue === opt ? "true" : "false"}">${esc(opt)}</button>`,
                            )
                            .join("")}
                        </div>
                        ${rec ? `<p class="oll-meta" data-css="margin-top: 6px; color: ${rec.correct ? "#1d4d27" : "#7a1c17"}">${rec.correct ? "Verified reading committed to the immutable Workspace Context." : "Reading disagrees with magnified folio crop—re-inspect the zoomed characters."}</p>` : ""}
                      </div>`
                    : `<p class="oll-meta" data-css="margin-top: 6px">Uncertain field locked until you run Mabillon zoom inspection.</p>`
                }
              </div>`
            : `<p class="oll-meta" data-css="margin-top: 6px">Consensus: <strong>${esc(ev.consensusValue)}</strong> (agreement ${Math.round(ev.agreementRatio * 100)}%, entropy ${ev.normalizedEntropy.toFixed(2)}).</p>`;

        return `<div class="oll-card">
          <div class="oll-bar">
            <h4 class="oll-h3">${esc(ex.fieldName)}</h4>
            ${badge}
          </div>
          <div class="oll-row" data-css="margin-top: 6px">${votesHtml}</div>
          ${mabillonAction}
        </div>`;
      })
      .join("");

    return `<section class="oll-card">
      <div class="oll-bar">
        <div>
          <h3 class="oll-h2">Stage 1: ArchiveLens (Mabillon + 5-VLM Calibration + RealHDR)</h3>
          <p class="oll-meta">Inspect raw archival fragments before reading any synthesis. Zoom-verify every field whose 5-VLM ensemble trust drops below τ=${DEFAULT_ABSTENTION_THRESHOLD} (pack ECE ${calReport.expectedCalibrationError.toFixed(3)}, auto-accept accuracy ${Math.round(calReport.autoAcceptAccuracy * 100)}%).</p>
        </div>
        <button type="button" class="button" data-action="toggle-realhdr" data-active="${ws.restoredView ? "true" : "false"}">${ws.restoredView ? "RealHDR Restored View" : "Aged Physical Folio View"}</button>
      </div>
      <div class="oll-row" data-css="margin: 12px 0">
        ${ws.pack.documents
          .map(
            (d) =>
              `<button type="button" class="button" data-doc-id="${esc(d.id)}" data-active="${d.id === doc.id ? "true" : "false"}">${esc(d.title)}</button>`,
          )
          .join("")}
      </div>
      <div class="oll-grid-2">
        <div>
          <div class="oll-folio" data-restored="${ws.restoredView ? "true" : "false"}">
            <div class="oll-meta" data-css="margin-bottom: 6px"><strong>${esc(doc.shelfmark)}</strong> · ${esc(doc.archiveName)} · Valid ${esc(doc.validFrom)}..${esc(doc.validTo)} · Recorded ${esc(doc.recordedAt)}</div>
            <div>${renderAnnotatedText(doc.text, doc.passages, selSpan?.id ?? null)}</div>
            <p class="oll-folio-aged-note"><strong>Physical Condition (RealHDR):</strong> ${esc(ws.restoredView ? doc.physicalCondition.restorationNote : doc.physicalCondition.degradationSummary)} (ink fading ${Math.round(doc.physicalCondition.inkFading * 100)}%, staining ${Math.round(doc.physicalCondition.stainLevel * 100)}%).</p>
          </div>
          <div class="oll-card" data-css="margin-top: 10px">
            <p class="oll-meta"><strong>Author Perspective:</strong> ${esc(doc.authorPerspective)}</p>
            <p class="oll-meta" data-css="margin-top: 4px"><strong>Structural Bias Note:</strong> ${esc(doc.structuralBiasNote)}</p>
            ${
              selSpan
                ? `<p class="oll-meta" data-css="margin-top: 6px"><strong>Selected Passage:</strong> <span class="oll-mono">[${esc(selSpan.id)}]</span> (${esc(selSpan.epistemicRole)}, chars ${selSpan.start}..${selSpan.end}) — ${esc(selSpan.label)}</p>`
                : ""
            }
          </div>
        </div>
        <div data-css="display: grid; gap: 10px; align-content: start">
          ${extractionCards}
        </div>
      </div>
    </section>`;
  }

  function renderLedgerStage(ws: PackWorkspace): string {
    const activeFacts = queryBiTemporal(ws.ledger, ws.ledgerValidDate, ws.ledgerAsOfDate);
    const activeIds = new Set(activeFacts.map((f) => f.id));
    const allPassages = ws.pack.documents.flatMap((d) =>
      d.passages.map((p) => ({ doc: d, span: p })),
    );

    const claimCards = ws.pack.claimPrompts
      .map((claim) => {
        const selected = ws.session.claimLinks[claim.id] ?? [];
        const audit = auditClaimAgainstLedger(claim, selected, ws.ledger, ws.pack);
        const pillClass =
          audit.verdict === "verified-grounded"
            ? "oll-pill-ok"
            : audit.verdict === "temporal-violation"
              ? "oll-pill-bad"
              : "oll-pill-warn";

        return `<div class="oll-card">
          <div class="oll-bar">
            <span class="oll-pill oll-mono">Claim ${esc(claim.id)} · Target Year ${claim.targetYear}</span>
            <span class="oll-pill ${pillClass}">${esc(audit.verdict)}</span>
          </div>
          <p data-css="margin: 8px 0; font-size: 0.92rem"><strong>"${esc(claim.statement)}"</strong></p>
          <p class="oll-meta">Link the exact archival passages that support OR refute/catch an anachronism in this claim:</p>
          <div class="oll-grid-2" data-css="margin-top: 8px">
            ${allPassages
              .map(({ doc, span }) => {
                const checked = selected.includes(span.id);
                return `<label class="oll-check-label">
                  <input type="checkbox" data-claim-id="${esc(claim.id)}" data-passage-id="${esc(span.id)}"${checked ? " checked" : ""} />
                  <span><strong class="oll-mono">[${esc(span.id)}]</strong> ${esc(span.label)} <span class="oll-meta">(${esc(doc.validFrom.slice(0, 4))}..${esc(doc.validTo.slice(0, 4))})</span></span>
                </label>`;
              })
              .join("")}
          </div>
          ${
            audit.temporalViolations.length > 0
              ? `<div class="oll-zoom-box" data-css="border-color: #b84a43; background: #fbeeed">
                  ${audit.temporalViolations.map((v) => `<div><strong>CoSTA Interval Flag (${esc(v.kind)}):</strong> ${esc(v.detail)}</div>`).join("")}
                </div>`
              : ""
          }
          ${
            audit.verdict === "verified-grounded"
              ? `<p class="oll-meta" data-css="margin-top: 8px; color: #1d4d27"><strong>Audit Passed:</strong> ${esc(claim.explanation)}</p>`
              : ""
          }
        </div>`;
      })
      .join("");

    return `<section class="oll-card">
      <div class="oll-bar">
        <div>
          <h3 class="oll-h2">Stage 2: TemporalLedger (WriTrace + post-graph-rag + CoSTA)</h3>
          <p class="oll-meta">Strictly additive bi-temporal ledger: zero destructive overwrites. Query facts by historical <code>valid_time</code> × archival <code>recorded_at</code>, then bind every claim to verbatim passages so CoSTA catches anachronisms.</p>
        </div>
        <button type="button" class="button" data-action="toggle-sql" data-active="${ws.showSql ? "true" : "false"}">${ws.showSql ? "Hide PostgreSQL DDL" : "Export PostgreSQL DDL"}</button>
      </div>
      <div class="oll-row" data-css="margin: 10px 0">
        <label class="oll-meta">Valid On <input type="date" class="oll-input" id="oll-valid-date" value="${esc(ws.ledgerValidDate)}" /></label>
        <label class="oll-meta">Recorded As-Of <input type="date" class="oll-input" id="oll-asof-date" value="${esc(ws.ledgerAsOfDate)}" /></label>
        <span class="oll-pill oll-pill-info">${activeFacts.length} / ${ws.ledger.entries.length} assertions active in bi-temporal slice</span>
      </div>
      ${ws.showSql ? `<pre class="oll-code">${esc(exportPostgresDDL(ws.pack, ws.ledger))}</pre>` : ""}
      <div data-css="overflow-x: auto; margin-bottom: 14px">
        <table class="oll-table">
          <thead><tr><th>#</th><th>Assertion (Subject · Predicate · Object)</th><th>Valid Period</th><th>Recorded</th><th>Passage</th><th>Status</th></tr></thead>
          <tbody>
            ${ws.ledger.entries
              .map((e) => {
                const isActive = activeIds.has(e.id);
                const isRetracted = Boolean(e.retractedAt && e.retractedAt <= ws.ledgerAsOfDate);
                return `<tr class="${isRetracted ? "oll-retracted" : ""}">
                  <td class="oll-mono">${e.sequenceNo}</td>
                  <td><strong>${esc(e.subject)}</strong> · <span class="oll-mono">${esc(e.predicate)}</span> · ${esc(e.object)}${e.retractionReason ? `<div class="oll-meta">Retracted (${esc(e.retractedAt ?? "")}): ${esc(e.retractionReason)}</div>` : ""}</td>
                  <td class="oll-mono">${esc(e.validFrom)}..${esc(e.validTo)}</td>
                  <td class="oll-mono">${esc(e.recordedAt)}</td>
                  <td class="oll-mono">[${esc(e.passageId)}]</td>
                  <td><span class="oll-pill ${isRetracted ? "oll-pill-bad" : isActive ? "oll-pill-ok" : ""}">${isRetracted ? "retracted" : isActive ? "active" : "outside slice"}</span></td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
      <div data-css="display: grid; gap: 12px">${claimCards}</div>
    </section>`;
  }

  function renderHegelStage(ws: PackWorkspace): string {
    const anomaly = findPassageInPack(ws.pack, ws.pack.hegelArc.anomalyPassageId);
    const nodes = ws.session.hegelState.nodes;

    return `<section class="oll-card">
      <h3 class="oll-h2">Stage 3: HegelLineage &amp; WorkMem (Causal Lineage of Assumptions)</h3>
      <p class="oll-meta">WorkMem strictly separates immutable raw evidence (Workspace Context) from your revisable historical model (Workspace Memory). Never overwrite a refuted law—narrow its domain of validity and lift the invariant mechanism.</p>
      <div class="oll-grid-2" data-css="margin-top: 12px">
        <div class="oll-card" data-css="background: var(--chip, #f9f9f8)">
          <span class="oll-pill oll-pill-info">Immutable Workspace Context (Read-Only)</span>
          <h4 class="oll-h3" data-css="margin-top: 8px">Refuting Archival Anomaly [${esc(ws.pack.hegelArc.anomalyPassageId)}]</h4>
          ${anomaly ? `<p data-css="font-size: 0.88rem; line-height: 1.55">“${esc(anomaly.text)}”</p><p class="oll-meta">Source: ${esc(anomaly.doc.title)} (${esc(anomaly.doc.shelfmark)})</p>` : ""}
          <p class="oll-meta" data-css="margin-top: 8px"><strong>Why it breaks the baseline:</strong> ${esc(ws.pack.hegelArc.anomalySummary)}</p>
        </div>
        <div data-css="display: grid; gap: 10px">
          <span class="oll-pill">Revisable Workspace Memory (Append-Only Assumption DAG)</span>
          ${nodes
            .map(
              (n) => `<div class="oll-node ${n.id === ws.session.hegelState.activeNodeId ? "oll-node-active" : ""} ${n.status === "narrowed-valid-within-domain" ? "oll-node-narrowed" : ""}">
                <div class="oll-bar">
                  <strong>${esc(n.title)}</strong>
                  <span class="oll-pill ${n.status === "active" && n.parentId ? "oll-pill-ok" : n.status === "falsified-attempt" ? "oll-pill-bad" : "oll-pill-warn"}">${esc(n.status)}</span>
                </div>
                <p data-css="margin: 6px 0; font-size: 0.88rem">${esc(n.statement)}</p>
                <p class="oll-meta"><strong>Domain of validity:</strong> ${esc(n.domainOfValidity)} · Explains <strong class="oll-mono">${n.explainedFactIds.length}</strong> ledger facts</p>
                ${n.liftedInvariant ? `<p class="oll-meta"><strong>Lifted invariant:</strong> ${esc(n.liftedInvariant)}</p>` : ""}
              </div>`,
            )
            .join("")}
        </div>
      </div>
      <div class="oll-card" data-css="margin-top: 14px">
        <h4 class="oll-h3">Select a Hegelian Sublation (Narrow Old Domain + Lift Shared Mechanism)</h4>
        <div data-css="display: grid; gap: 8px; margin-top: 8px">
          ${ws.pack.hegelArc.sublationOptions
            .map(
              (opt) => `<div class="oll-card" data-css="padding: 12px">
                <div class="oll-bar">
                  <strong>${esc(opt.label)}</strong>
                  <button type="button" class="button" data-action="apply-sublation" data-sub-id="${esc(opt.id)}">Apply Sublation</button>
                </div>
                <p data-css="margin: 6px 0; font-size: 0.86rem">${esc(opt.newStatement)}</p>
                <p class="oll-meta">Narrowed old domain: ${esc(opt.narrowedOldDomain)}</p>
              </div>`,
            )
            .join("")}
        </div>
      </div>
    </section>`;
  }

  function renderSpatialStage(ws: PackWorkspace, baselineSim: SimulationResult, currentSim: SimulationResult): string {
    const sm = ws.pack.spatialModel;
    const activeChange = ws.activeChangeQueryId ? localizeEraChange(ws.pack, ws.activeChangeQueryId) : null;

    return `<section class="oll-card">
      <div class="oll-bar">
        <div>
          <h3 class="oll-h2">Stage 4: SpatialABM (Parcel Reconstruction + FCEarth Diff + SHA-256 Micro-Sim)</h3>
          <p class="oll-meta">${esc(sm.mapAttribution)}</p>
        </div>
        <div class="oll-row">
          ${sm.eras
            .map(
              (era) =>
                `<button type="button" class="button" data-era-id="${esc(era.id)}" data-active="${ws.activeEraId === era.id ? "true" : "false"}">${esc(era.label)}</button>`,
            )
            .join("")}
        </div>
      </div>

      <div data-css="margin-top: 10px">${renderMapSvg(ws)}</div>

      <div class="oll-card" data-css="margin-top: 12px">
        <div class="oll-bar">
          <h4 class="oll-h3">Finding Changes on Earth / DIRA: Spatio-Temporal Change Localization</h4>
          ${ws.activeChangeQueryId ? `<button type="button" class="button" data-action="clear-change-query">Clear Highlight</button>` : ""}
        </div>
        <div class="oll-row" data-css="margin-top: 6px">
          ${sm.changeQueries
            .map(
              (q) =>
                `<button type="button" class="button" data-change-query="${esc(q.id)}" data-active="${ws.activeChangeQueryId === q.id ? "true" : "false"}">${esc(q.query)}</button>`,
            )
            .join("")}
        </div>
        ${
          activeChange
            ? `<p data-css="margin: 8px 0; font-size: 0.86rem">${esc(activeChange.explanation)}</p>
               <table class="oll-table">
                 <thead><tr><th>Parcel</th><th>Evidence Layer</th><th>Occupants</th><th>Metric Shift</th><th>Condition</th></tr></thead>
                 <tbody>${activeChange.parcelDeltas
                   .map(
                     (d) => `<tr>
                       <td><strong>${esc(d.label)}</strong></td>
                       <td class="oll-mono">${esc(d.geometryStatus)}</td>
                       <td class="oll-mono">${d.occupantsFrom} → ${d.occupantsTo}</td>
                       <td class="oll-mono">${d.metricFrom} → ${d.metricTo} ${esc(d.metricLabel)}</td>
                       <td class="oll-mono">${esc(d.conditionFrom)} → ${esc(d.conditionTo)}</td>
                     </tr>`,
                   )
                   .join("")}</tbody>
               </table>`
            : ""
        }
      </div>

      <div class="oll-grid-2" data-css="margin-top: 12px">
        <div class="oll-card">
          <div class="oll-bar">
            <h4 class="oll-h3">Deterministic Counterfactual Policy Levers</h4>
            <button type="button" class="button" data-action="reset-levers">Reset to Historical Baseline</button>
          </div>
          <div data-css="display: grid; gap: 8px; margin-top: 8px">
            ${sm.levers
              .map((l) => {
                const val = ws.levers[l.id] ?? l.defaultValue;
                return `<div class="oll-slider-row">
                  <div class="oll-bar">
                    <label for="oll-lever-${esc(l.id)}"><strong>${esc(l.label)}</strong></label>
                    <span class="oll-mono">${val} ${esc(l.unit)}</span>
                  </div>
                  <input id="oll-lever-${esc(l.id)}" type="range" data-lever-id="${esc(l.id)}" min="${l.min}" max="${l.max}" step="${l.step}" value="${val}" />
                  <span class="oll-meta">${esc(l.historicalReferenceNote)}</span>
                </div>`;
              })
              .join("")}
          </div>
          <div class="oll-row" data-css="margin-top: 10px">
            <button type="button" class="button" data-action="run-sim">Run Deterministic Counterfactual (SHA-256)</button>
            <span class="oll-meta oll-mono">Seed: ${ws.seed}</span>
          </div>
        </div>

        <div class="oll-card">
          <h4 class="oll-h3">Conservation-Law Audit &amp; SHA-256 Reproducibility</h4>
          ${renderTrajectoryChart(baselineSim, currentSim)}
          <div class="oll-row" data-css="margin-top: 8px">
            ${currentSim.conservationChecks
              .map(
                (c) =>
                  `<span class="oll-pill ${c.satisfied ? "oll-pill-ok" : "oll-pill-bad"}">${esc(c.name)}: ${c.observedValue} ${esc(c.unit)} (${c.comparator} ${c.criticalValue})</span>`,
              )
              .join("")}
          </div>
          <p class="oll-meta" data-css="margin-top: 8px"><strong>Current Run SHA-256:</strong> <span class="oll-mono">${esc(currentSim.sha256Digest)}</span></p>
          <p class="oll-meta"><strong>Baseline SHA-256:</strong> <span class="oll-mono">${esc(baselineSim.sha256Digest)}</span> (${currentSim.sha256Digest === baselineSim.sha256Digest ? "matches baseline" : "counterfactual diverged cleanly"})</p>
          <p class="oll-meta" data-css="margin-top: 4px">Mean net balance: <strong class="oll-mono">${currentSim.summary.meanNetBalance} ${esc(ws.pack.currency.unitLabel)}/day</strong> · Shelter share: <strong class="oll-mono">${Math.round(currentSim.summary.meanShelterShare * 100)}%</strong> · Incidents: <strong class="oll-mono">${currentSim.summary.cumulativeIncidents}</strong></p>
        </div>
      </div>
    </section>`;
  }

  function renderTransferStage(ws: PackWorkspace, fidelity: ReturnType<typeof computeEpistemicFidelity>): string {
    const slides = compileLiveDeck(ws.session, ws.ledger, ws.pack);
    const slide = slides[ws.slideIndex] ?? slides[0]!;

    return `<div data-css="display: grid; gap: 14px">
      <section class="oll-card">
        <h3 class="oll-h2">Stage 5A: Blind Unseen-Source Transfer Probes (Wineburg Historical Thinking)</h3>
        <p class="oll-meta">Maximal learning effectiveness is proven by transfer to unseen primary records from different eras and domains—not memorizing facts from Stage 1.</p>
        <div data-css="display: grid; gap: 12px; margin-top: 10px">
          ${ws.pack.transferProbes
            .map((probe) => {
              const chosenId = ws.session.transferAnswers[probe.id];
              const chosenOpt = probe.options.find((o) => o.id === chosenId);
              return `<div class="oll-card">
                <div class="oll-bar">
                  <strong>${esc(probe.unseenExcerptTitle)}</strong>
                  <span class="oll-pill oll-pill-info">${esc(probe.skill)} · ${esc(probe.unseenExcerptDate)}</span>
                </div>
                <p class="oll-meta">${esc(probe.unseenExcerptSource)}</p>
                <p class="oll-question">“${esc(probe.unseenExcerptText)}”</p>
                <p data-css="margin: 10px 0 6px; font-size: 0.9rem"><strong>${esc(probe.question)}</strong></p>
                <div data-css="display: grid; gap: 6px">
                  ${probe.options
                    .map(
                      (opt) =>
                        `<button type="button" class="button" data-css="text-align: left; white-space: normal" data-probe-id="${esc(probe.id)}" data-opt-id="${esc(opt.id)}" data-active="${chosenId === opt.id ? "true" : "false"}">${esc(opt.text)}</button>`,
                    )
                    .join("")}
                </div>
                ${
                  chosenOpt
                    ? `<p class="oll-meta" data-css="margin-top: 8px; color: ${chosenOpt.isCorrect ? "#1d4d27" : "#7a1c17"}"><strong>${chosenOpt.isCorrect ? "Transfer Verified:" : "Re-examine:"}</strong> ${esc(chosenOpt.feedback)}</p>`
                    : ""
                }
              </div>`;
            })
            .join("")}
        </div>
      </section>

      <section class="oll-card">
        <div class="oll-bar">
          <div>
            <h3 class="oll-h2">Stage 5B: Code2LiveDeck &amp; Revise/Replan/Remember Synthesis</h3>
            <p class="oll-meta">Compiles your own verified archival findings into a causal-dependency-checked presentation deck.</p>
          </div>
          <div class="oll-row">
            <button type="button" class="button" data-action="slide-prev"${ws.slideIndex === 0 ? " disabled" : ""}>← Prev</button>
            <span class="oll-mono">${slide.index} / ${slides.length}</span>
            <button type="button" class="button" data-action="slide-next"${ws.slideIndex >= slides.length - 1 ? " disabled" : ""}>Next →</button>
          </div>
        </div>
        <div class="oll-slide" data-css="margin-top: 10px">
          <div class="oll-bar">
            <h4 class="oll-h2">${esc(slide.title)}</h4>
            <span class="oll-pill ${slide.causalDependencySatisfied ? "oll-pill-ok" : "oll-pill-warn"}">${slide.causalDependencySatisfied ? "Causal Prerequisites Verified" : "Needs Upstream Revision"}</span>
          </div>
          <p data-css="margin: 0; font-size: 0.96rem">${esc(slide.claim)}</p>
          <p class="oll-meta"><strong>Key Metric:</strong> ${esc(slide.metricHighlight)}</p>
          <ul data-css="margin: 0; padding-left: 18px; font-size: 0.85rem">
            ${slide.evidenceCitations.map((c) => `<li>${esc(c)}</li>`).join("")}
          </ul>
          ${slide.revisionPrompt ? `<div class="oll-zoom-box">${esc(slide.revisionPrompt)}</div>` : ""}
        </div>
      </section>

      <section class="oll-card">
        <h3 class="oll-h2">TraceMetis Milestone Audit &amp; Primary Bibliography</h3>
        ${fidelity.caveats.length > 0 ? `<p class="oll-meta"><strong>Open Caveats:</strong> ${esc(fidelity.caveats.join(" "))}</p>` : `<p class="oll-meta" data-css="color: #1d4d27"><strong>All 5 epistemic gates satisfied with zero remaining caveats.</strong></p>`}
        <table class="oll-table" data-css="margin-top: 8px">
          <thead><tr><th>Step</th><th>Milestone</th><th>Action</th><th>Detail</th><th>Gate</th></tr></thead>
          <tbody>
            ${ws.session.trace
              .slice(-12)
              .map(
                (t) => `<tr>
                  <td class="oll-mono">${t.step}</td>
                  <td class="oll-mono">${esc(t.milestone)}</td>
                  <td class="oll-mono">${esc(t.action)}</td>
                  <td>${esc(t.detail)}</td>
                  <td><span class="oll-pill ${t.passedGate ? "oll-pill-ok" : "oll-pill-warn"}">${t.passedGate ? "pass" : "revise"}</span></td>
                </tr>`,
              )
              .join("")}
          </tbody>
        </table>
        <h4 class="oll-h3" data-css="margin-top: 14px">Primary Archival Provenance &amp; Bibliography</h4>
        <ul data-css="margin: 6px 0 0; padding-left: 18px; font-size: 0.84rem">
          ${ws.pack.bibliography
            .map(
              (b) =>
                `<li><strong>${esc(b.citation)}</strong> — ${esc(b.provenanceNote)} (<a href="${esc(b.url)}" rel="noopener noreferrer">${esc(b.archiveOrPublisher)} ↗</a>)</li>`,
            )
            .join("")}
        </ul>
      </section>
    </div>`;
  }

  function bindHandlers(): void {
    const ws = workspaces.get(activePackId)!;

    const select = root.querySelector<HTMLSelectElement>("#oll-pack-select");
    select?.addEventListener("change", async () => {
      activePackId = select.value;
      await ensurePack(activePackId);
      render();
    });

    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-stage]")) {
      btn.addEventListener("click", () => {
        activeStage = btn.dataset.stage as StageId;
        render();
      });
    }

    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-doc-id]")) {
      btn.addEventListener("click", () => {
        ws.activeDocId = btn.dataset.docId!;
        const d = ws.pack.documents.find((x) => x.id === ws.activeDocId);
        ws.selectedPassageId = d?.passages[0]?.id ?? null;
        render();
      });
    }

    for (const span of root.querySelectorAll<HTMLElement>("[data-passage]")) {
      span.addEventListener("click", () => {
        ws.selectedPassageId = span.dataset.passage!;
        render();
      });
    }

    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-action]")) {
      btn.addEventListener("click", () => {
        const act = btn.dataset.action!;
        if (act === "toggle-docent") {
          ws.docentOpen = !ws.docentOpen;
          render();
        } else if (act === "toggle-loader") {
          loaderOpen = !loaderOpen;
          loaderError = "";
          render();
        } else if (act === "copy-current-json") {
          const ta = root.querySelector<HTMLTextAreaElement>("#oll-custom-json");
          if (ta) ta.value = JSON.stringify(ws.pack, null, 2);
        } else if (act === "load-custom-json") {
          const ta = root.querySelector<HTMLTextAreaElement>("#oll-custom-json");
          try {
            const parsed = JSON.parse(ta?.value ?? "");
            const check = validateScenarioPack(parsed);
            if (!check.ok) {
              loaderError = check.issues.map((i) => `${i.path}: ${i.message}`).join("; ");
              render();
              return;
            }
            const customPack = check.pack;
            loadedPacks.set(customPack.id, customPack);
            if (!manifestList.some((m) => m.id === customPack.id)) {
              manifestList = [
                ...manifestList,
                {
                  id: customPack.id,
                  title: customPack.title,
                  subtitle: customPack.subtitle,
                  domain: customPack.domain,
                  eraLabel: customPack.eraLabel,
                  locationLabel: customPack.locationLabel,
                  file: `${customPack.id}.json`,
                },
              ];
            }
            workspaces.set(customPack.id, initWorkspace(customPack));
            activePackId = customPack.id;
            loaderOpen = false;
            loaderError = "";
            render();
          } catch (err) {
            loaderError = `Invalid JSON: ${String(err)}`;
            render();
          }
        } else if (act === "toggle-realhdr") {
          ws.restoredView = !ws.restoredView;
          render();
        } else if (act === "zoom-ex") {
          const exId = btn.dataset.exId!;
          ws.zoomedExIds.add(exId);
          ws.session = {
            ...ws.session,
            trace: appendTraceEvent(ws.session.trace, "archive-verify", "mabillon-zoom", `Inspected magnified crop for ${exId}.`, true),
          };
          render();
        } else if (act === "verify-ex") {
          const exId = btn.dataset.exId!;
          const choice = btn.dataset.choice!;
          const doc = ws.pack.documents.find((d) => d.extractions.some((e) => e.id === exId))!;
          const ex = doc.extractions.find((e) => e.id === exId)!;
          const correct = choice === ex.groundTruthValue;
          ws.session = {
            ...ws.session,
            verifiedExtractions: {
              ...ws.session.verifiedExtractions,
              [exId]: { chosenValue: choice, correct, zoomed: ws.zoomedExIds.has(exId) },
            },
            trace: appendTraceEvent(
              ws.session.trace,
              "archive-verify",
              "commit-extraction",
              `Selected '${choice}' for ${ex.fieldName} (${correct ? "matched crop" : "mismatch"}).`,
              correct,
            ),
          };
          if (correct) {
            ws.ledger = appendFact(ws.ledger, {
              id: `verified-${ex.id}`,
              subject: doc.title,
              predicate: `verified_${ex.fieldName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
              object: choice,
              validFrom: doc.validFrom,
              validTo: doc.validTo,
              recordedAt: doc.recordedAt,
              passageId: ex.passageId,
              documentId: doc.id,
              confidence: 1.0,
              eraTag: "historian-verified",
            });
          }
          render();
        } else if (act === "toggle-sql") {
          ws.showSql = !ws.showSql;
          render();
        } else if (act === "apply-sublation") {
          const subId = btn.dataset.subId!;
          const out = applySublation(ws.session.hegelState, ws.pack, subId);
          ws.session = {
            ...ws.session,
            hegelState: out.state,
            trace: appendTraceEvent(
              ws.session.trace,
              "hegel-sublation",
              "sublation",
              `${out.isCorrectSublation ? "Narrowed old domain & lifted invariant" : "Attempted non-monotonic revision"} (${out.coverageBefore}→${out.coverageAfter} facts).`,
              out.isCorrectSublation,
            ),
          };
          render();
        } else if (act === "clear-change-query") {
          ws.activeChangeQueryId = null;
          render();
        } else if (act === "reset-levers") {
          ws.levers = defaultLevers(ws.pack);
          const sim = runSpatialSimulation(ws.pack, ws.levers, ws.seed);
          ws.session = {
            ...ws.session,
            simulationRuns: [...ws.session.simulationRuns, sim],
          };
          render();
        } else if (act === "run-sim") {
          const sim = runSpatialSimulation(ws.pack, ws.levers, ws.seed);
          ws.session = {
            ...ws.session,
            simulationRuns: [...ws.session.simulationRuns, sim],
            trace: appendTraceEvent(
              ws.session.trace,
              "spatial-counterfactual",
              "run-abm",
              `Counterfactual SHA-256 ${sim.sha256Digest.slice(0, 14)}… (laws ${sim.conservationChecks.filter((c) => c.satisfied).length}/${sim.conservationChecks.length}).`,
              true,
            ),
          };
          render();
        } else if (act === "slide-prev") {
          ws.slideIndex = Math.max(0, ws.slideIndex - 1);
          render();
        } else if (act === "slide-next") {
          ws.slideIndex = Math.min(4, ws.slideIndex + 1);
          render();
        }
      });
    }

    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-docent-depth]")) {
      btn.addEventListener("click", () => {
        ws.docentDepth = btn.dataset.docentDepth as DocentDepth;
        render();
      });
    }

    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-docent-id]")) {
      btn.addEventListener("click", () => {
        ws.activeDocentId = btn.dataset.docentId!;
        render();
      });
    }

    for (const cb of root.querySelectorAll<HTMLInputElement>("input[data-claim-id]")) {
      cb.addEventListener("change", () => {
        const claimId = cb.dataset.claimId!;
        const pid = cb.dataset.passageId!;
        const prev = new Set(ws.session.claimLinks[claimId] ?? []);
        if (cb.checked) prev.add(pid);
        else prev.delete(pid);
        const nextList = [...prev];
        const claim = ws.pack.claimPrompts.find((c) => c.id === claimId)!;
        const audit = auditClaimAgainstLedger(claim, nextList, ws.ledger, ws.pack);
        ws.session = {
          ...ws.session,
          claimLinks: { ...ws.session.claimLinks, [claimId]: nextList },
          trace: appendTraceEvent(
            ws.session.trace,
            "temporal-ledger",
            "link-passage",
            `Claim ${claimId}: ${audit.verdict} (${nextList.length} passage links).`,
            audit.verdict === "verified-grounded",
          ),
        };
        render();
      });
    }

    const validInput = root.querySelector<HTMLInputElement>("#oll-valid-date");
    validInput?.addEventListener("change", () => {
      if (validInput.value) ws.ledgerValidDate = validInput.value;
      render();
    });
    const asOfInput = root.querySelector<HTMLInputElement>("#oll-asof-date");
    asOfInput?.addEventListener("change", () => {
      if (asOfInput.value) ws.ledgerAsOfDate = asOfInput.value;
      render();
    });

    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-era-id]")) {
      btn.addEventListener("click", () => {
        ws.activeEraId = btn.dataset.eraId!;
        render();
      });
    }

    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-change-query]")) {
      btn.addEventListener("click", () => {
        ws.activeChangeQueryId = btn.dataset.changeQuery!;
        render();
      });
    }

    for (const slider of root.querySelectorAll<HTMLInputElement>("input[data-lever-id]")) {
      slider.addEventListener("input", () => {
        ws.levers = { ...ws.levers, [slider.dataset.leverId!]: Number(slider.value) };
        const sim = runSpatialSimulation(ws.pack, ws.levers, ws.seed);
        ws.session = {
          ...ws.session,
          simulationRuns: [...ws.session.simulationRuns.slice(0, 1), sim],
        };
        render();
      });
    }

    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-probe-id]")) {
      btn.addEventListener("click", () => {
        const probeId = btn.dataset.probeId!;
        const optId = btn.dataset.optId!;
        const probe = ws.pack.transferProbes.find((p) => p.id === probeId)!;
        const ok = Boolean(probe.options.find((o) => o.id === optId)?.isCorrect);
        ws.session = {
          ...ws.session,
          transferAnswers: { ...ws.session.transferAnswers, [probeId]: optId },
          trace: appendTraceEvent(
            ws.session.trace,
            "transfer-probe",
            `probe-${probe.skill}`,
            `${probe.unseenExcerptTitle}: ${ok ? "transfer passed" : "incorrect choice"}.`,
            ok,
          ),
        };
        render();
      });
    }
  }

  render();
}
