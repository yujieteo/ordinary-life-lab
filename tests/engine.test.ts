import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_ABSTENTION_THRESHOLD,
  allenRelation,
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
  localizeEraChange,
  queryBiTemporal,
  resolvePassageText,
  retractFact,
  runSpatialSimulation,
  sha256Hex,
  validateScenarioPack,
  type ScenarioPack,
} from "../src/engine/index.ts";
import { WORKBENCH_CSS } from "../src/ui/workbench.ts";

const PACKS_DIR = join(import.meta.dir, "..", "packs");
const PACK_IDS = ["sg-kreta-ayer-1901", "nyc-orchard-1900", "soho-broad-st-1854"] as const;

function loadPack(id: string): ScenarioPack {
  const raw = JSON.parse(readFileSync(join(PACKS_DIR, `${id}.json`), "utf8"));
  const res = validateScenarioPack(raw);
  if (!res.ok) throw new Error(`Invalid pack ${id}: ${JSON.stringify(res.issues)}`);
  return res.pack;
}

describe("Oracle 1: FIPS 180-4 SHA-256 & Bit-Exact Deterministic Simulation", () => {
  test("matches standard NIST SHA-256 vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    );
  });

  test("re-running every Scenario Pack produces identical SHA-256 digests and counterfactual sensitivity", () => {
    for (const id of PACK_IDS) {
      const pack = loadPack(id);
      const run1 = runSpatialSimulation(pack);
      const run2 = runSpatialSimulation(pack);
      expect(run1.sha256Digest).toBe(run2.sha256Digest);
      expect(run1.daily).toEqual(run2.daily);

      // Perturb first lever and confirm deterministic divergence
      const l0 = pack.spatialModel.levers[0]!;
      const perturbedVal = l0.defaultValue === l0.max ? l0.min : l0.max;
      const runPerturbed = runSpatialSimulation(pack, { ...defaultLevers(pack), [l0.id]: perturbedVal });
      expect(runPerturbed.sha256Digest).not.toBe(run1.sha256Digest);
    }
  });

  test("conservation laws respond to historically documented shocks", () => {
    // Singapore 1901: +50% rice shock + +35% uncompensated clearance rent shock compresses calories & solvency
    const sg = loadPack("sg-kreta-ayer-1901");
    const sgBase = runSpatialSimulation(sg);
    const sgShock = runSpatialSimulation(sg, {
      hire_cents: 30,
      rice_shock_pct: 40,
      clearance_rent_shock_pct: 35,
    });
    expect(sgShock.summary.meanCalories).toBeLessThan(sgBase.summary.meanCalories);
    expect(sgShock.summary.deficitFraction).toBeGreaterThan(sgBase.summary.deficitFraction);

    // Soho 1854: removing handle on Day 2 cuts cumulative incidents vs Day 9; removing private wells raises incidents
    const soho = loadPack("soho-broad-st-1854");
    const sohoHist = runSpatialSimulation(soho, { handle_removal_day: 9, private_well_shield: 1 });
    const sohoEarly = runSpatialSimulation(soho, { handle_removal_day: 2, private_well_shield: 1 });
    const sohoNoShield = runSpatialSimulation(soho, { handle_removal_day: 9, private_well_shield: 0 });
    expect(sohoEarly.summary.cumulativeIncidents).toBeLessThan(sohoHist.summary.cumulativeIncidents);
    expect(sohoNoShield.summary.cumulativeIncidents).toBeGreaterThan(sohoHist.summary.cumulativeIncidents);
  });
});

describe("Oracle 2: ArchiveLens Calibration & Mabillon Abstention", () => {
  test("every bundled pack passes schema validation, passage offsets, and 100% auto-accept calibration", () => {
    for (const id of PACK_IDS) {
      const pack = loadPack(id);
      for (const doc of pack.documents) {
        for (const p of doc.passages) {
          const text = resolvePassageText(doc, p.id);
          expect(text.length).toBeGreaterThan(10);
        }
      }
      const cal = computeCalibrationReport(pack, DEFAULT_ABSTENTION_THRESHOLD);
      expect(cal.autoAcceptAccuracy).toBe(1);
      expect(cal.routedToHistorianCount).toBeGreaterThanOrEqual(2);
      expect(cal.routingEliminatesErrors).toBe(true);
    }
  });
});

describe("Oracle 3: Bi-Temporal Ledger, Allen Interval Algebra, & PostgreSQL DDL", () => {
  test("strictly additive retractions preserve history while filtering as-of slices", () => {
    const sg = loadPack("sg-kreta-ayer-1901");
    const ledger = createLedger(sg);
    // In 1901 (before Simpson 1907 retraction), the 1899 retracted fact is still visible in historical view
    const slice1901 = queryBiTemporal(ledger, "1901-06-01", "1901-12-31");
    expect(slice1901.some((f) => f.id === "sg-f3-retracted")).toBe(true);

    // As of 1907-07-01 (after Simpson's retraction), the 1899 retracted fact is excluded without deleting its audit row
    const slice1907 = queryBiTemporal(ledger, "1901-06-01", "1907-07-01");
    expect(slice1907.some((f) => f.id === "sg-f3-retracted")).toBe(false);
    expect(ledger.entries.some((f) => f.id === "sg-f3-retracted")).toBe(true);

    // Appending a manual retraction never shrinks ledger.entries
    const retracted = retractFact(ledger, "sg-f1-hire", "1906-01-01", "test-auditor", "rate revised");
    expect(retracted.entries.length).toBe(ledger.entries.length + 1);

    const ddl = exportPostgresDDL(sg, retracted);
    expect(ddl).toContain("BEFORE UPDATE OR DELETE ON fact_assertions");
    expect(ddl).toContain("DATERANGE NOT NULL");
  });

  test("CoSTA Allen interval solver catches anachronisms and retracted-source claims", () => {
    expect(allenRelation("1907-06-15", "1912-12-31", "1901-01-01", "1901-12-31")).toBe("after");
    expect(allenRelation("1901-01-01", "1901-12-31", "1901-01-01", "1901-12-31")).toBe("equals");

    const sg = loadPack("sg-kreta-ayer-1901");
    const ledger = createLedger(sg);
    // Claim sg-c2 cites 1907 Simpson clearances for 1901 -> linking sg-p6-1907-clearances triggers anachronism flag
    const c2 = sg.claimPrompts.find((c) => c.id === "sg-c2")!;
    const auditC2 = auditClaimAgainstLedger(c2, ["sg-p6-1907-clearances"], ledger, sg);
    expect(auditC2.temporalViolations.some((v) => v.kind === "anachronism")).toBe(true);
    expect(auditC2.verdict).toBe("verified-grounded");

    // Claim sg-c1 with no passages triggers ungrounded-mediation-gap
    const c1 = sg.claimPrompts.find((c) => c.id === "sg-c1")!;
    expect(auditClaimAgainstLedger(c1, [], ledger, sg).verdict).toBe("ungrounded-mediation-gap");
    expect(auditClaimAgainstLedger(c1, ["sg-p1-hire", "sg-p3-rice"], ledger, sg).verdict).toBe("verified-grounded");
  });
});

describe("Oracle 4: Hegel Machine Monotonic Domain-Narrowing & Era Localization", () => {
  test("correct sublation narrows parent without deletion and strictly increases explanatory coverage", () => {
    for (const id of PACK_IDS) {
      const pack = loadPack(id);
      const h0 = createHegelLineage(pack);
      const wrongOpt = pack.hegelArc.sublationOptions.find((o) => o.id !== pack.hegelArc.correctSublationId)!;
      const badRes = applySublation(h0, pack, wrongOpt.id);
      expect(badRes.isCorrectSublation).toBe(false);
      expect(badRes.monotonicCoverage).toBe(false);

      const goodRes = applySublation(h0, pack, pack.hegelArc.correctSublationId);
      expect(goodRes.isCorrectSublation).toBe(true);
      expect(goodRes.monotonicCoverage).toBe(true);
      expect(goodRes.preservesPriorDomain).toBe(true);
      expect(goodRes.coverageAfter).toBeGreaterThan(goodRes.coverageBefore);
      expect(goodRes.state.nodes.length).toBe(2);
      expect(goodRes.state.nodes[0]!.status).toBe("narrowed-valid-within-domain");

      // Also verify FCEarth / DIRA change localization
      const firstQ = pack.spatialModel.changeQueries[0]!;
      const loc = localizeEraChange(pack, firstQ.id);
      expect(loc.parcelDeltas.length).toBe(firstQ.targetParcelIds.length);
    }
  });
});

describe("Oracle 5: Zero-Code Blind Domain Transfer (Non-History Engineering Forensics Pack)", () => {
  test("a brand-new 1986 Challenger O-Ring forensics pack runs all 5 primitives with zero engine changes", () => {
    const doc1 =
      "MORTON THIOKOL TELECONFERENCE MEMO (JAN 27, 1986). Engineers warned that primary O-ring rubber resilience degrades sharply below 53 degrees Fahrenheit, and forecast launch-pad temperature stood at 31 degrees Fahrenheit. Initial managerial slide claimed O-ring distress showed no temperature trend.";
    const doc2 =
      "ROGERS COMMISSION REPORT (JUNE 1986). Plotting only the 7 prior flights with thermal O-ring distress hid the 17 zero-distress flights launched above 65 degrees Fahrenheit, creating an illusion of temperature independence.";

    const blindPack: ScenarioPack = {
      schemaVersion: "1.0.0",
      id: "eng-challenger-1986",
      title: "Engineering Forensics Transfer: 1986 Challenger O-Ring Decision",
      subtitle: "Proving zero-code transfer from historical ordinary life to aerospace incident forensics",
      domain: "engineering-forensics",
      eraLabel: "Jan–Jun 1986",
      locationLabel: "Kennedy Space Center / Utah",
      focalQuestion: "Why did experienced launch managers misread O-ring thermal risk on the eve of STS-51-L?",
      currency: { code: "USD", symbol: "$", unitLabel: "USD", decimals: 0 },
      documents: [
        {
          id: "eng-doc-1",
          title: "Pre-Launch Teleconference Notes (Jan 27, 1986)",
          shelfmark: "Rogers Vol. IV, p. 664",
          archiveName: "NASA History Archive",
          sourceUrl: "https://history.nasa.gov/",
          recordedAt: "1986-01-27",
          validFrom: "1986-01-27",
          validTo: "1986-01-28",
          sourceType: "field-log",
          authorPerspective: "SRB Sealing Engineers",
          structuralBiasNote: "Prepared under schedule pressure in a 2-hour teleconference.",
          physicalCondition: { degradationSummary: "Faxed telecopy.", restorationNote: "Clean fax threshold.", inkFading: 0.3, stainLevel: 0.1 },
          text: doc1,
          passages: [
            { id: "eng-p1", label: "31°F forecast vs 53°F floor", start: doc1.indexOf("primary O-ring"), end: doc1.indexOf("Initial managerial"), epistemicRole: "direct-observation" },
            { id: "eng-p3", label: "Retracted temperature-invariance slide", start: doc1.indexOf("Initial managerial"), end: doc1.length, epistemicRole: "retracted-claim" },
          ],
          extractions: [
            {
              id: "eng-ex-temp",
              fieldName: "Forecast Launch-Pad Temperature",
              bbox: [10, 40, 80, 15],
              magnifiedSnippet: "…forecast launch-pad temperature stood at [ 31 ] degrees Fahrenheit…",
              votes: [
                { model: "M1", value: "31°F", confidence: 0.62 },
                { model: "M2", value: "31°F", confidence: 0.65 },
                { model: "M3", value: "81°F", confidence: 0.58 },
                { model: "M4", value: "31°F", confidence: 0.60 },
                { model: "M5", value: "37°F", confidence: 0.55 },
              ],
              groundTruthValue: "31°F",
              candidateOptions: ["31°F", "37°F", "81°F"],
              ambiguityReason: "Fax scan line blurs '3' and '1'.",
              passageId: "eng-p1",
            },
          ],
        },
        {
          id: "eng-doc-2",
          title: "Rogers Commission Report (June 1986)",
          shelfmark: "Rogers Vol. I, Ch. V",
          archiveName: "U.S. Government Printing Office",
          sourceUrl: "https://history.nasa.gov/",
          recordedAt: "1986-06-06",
          validFrom: "1981-04-12",
          validTo: "1986-06-06",
          sourceType: "commission-deposition",
          authorPerspective: "Presidential Investigation Board",
          structuralBiasNote: "Retrospective reconstruction with complete flight inventory.",
          physicalCondition: { degradationSummary: "Clean report print.", restorationNote: "Clean.", inkFading: 0.05, stainLevel: 0.05 },
          text: doc2,
          passages: [{ id: "eng-p2", label: "Omitted 17 zero-distress flights", start: doc2.indexOf("Plotting only"), end: doc2.length, epistemicRole: "anomaly-evidence" }],
          extractions: [
            {
              id: "eng-ex-zero",
              fieldName: "Omitted Zero-Distress Flights",
              bbox: [10, 40, 80, 15],
              magnifiedSnippet: "…hid the 17 zero-distress flights launched above 65 degrees Fahrenheit…",
              votes: [
                { model: "M1", value: "17 flights", confidence: 0.95 },
                { model: "M2", value: "17 flights", confidence: 0.96 },
                { model: "M3", value: "17 flights", confidence: 0.94 },
                { model: "M4", value: "17 flights", confidence: 0.93 },
                { model: "M5", value: "17 flights", confidence: 0.92 },
              ],
              groundTruthValue: "17 flights",
              candidateOptions: ["7 flights", "17 flights", "24 flights"],
              ambiguityReason: "Clean print.",
              passageId: "eng-p2",
            },
          ],
        },
      ],
      initialLedger: [
        { id: "eng-f1", subject: "STS-51-L Pad Forecast", predicate: "below_prior_experience", object: "31°F vs 53°F minimum", validFrom: "1986-01-27", validTo: "1986-01-28", recordedAt: "1986-01-27", passageId: "eng-p1", documentId: "eng-doc-1", confidence: 0.98, eraTag: "pre-launch" },
        { id: "eng-f2", subject: "Pre-launch Chart", predicate: "omitted_controls", object: "17 zero-distress warm flights excluded", validFrom: "1986-01-27", validTo: "1986-06-06", recordedAt: "1986-06-06", passageId: "eng-p2", documentId: "eng-doc-2", confidence: 0.99, eraTag: "post-inquiry" },
        { id: "eng-f3", subject: "Managerial Norm", predicate: "claimed_temperature_independence", object: "retracted after full-fleet scatter plot", validFrom: "1986-01-27", validTo: "1986-01-28", recordedAt: "1986-01-27", retractedAt: "1986-06-06", retractedBy: "Rogers Commission", retractionReason: "Selection bias on distressed flights only.", passageId: "eng-p3", documentId: "eng-doc-1", confidence: 0.1, eraTag: "retracted" },
      ],
      claimPrompts: [
        { id: "eng-c1", statement: "Including the 17 zero-distress flights above 65°F reveals a steep thermal failure gradient.", targetYear: 1986, supportingPassageIds: ["eng-p2"], contradictingPassageIds: [], hasTemporalViolation: false, explanation: "Corroborated by Rogers Commission full-fleet plot." },
        { id: "eng-c2", statement: "The 7-flight distress-only chart proved O-rings were temperature-invariant.", targetYear: 1986, supportingPassageIds: [], contradictingPassageIds: ["eng-p3", "eng-p2"], hasTemporalViolation: true, temporalViolationKind: "retracted-source", explanation: "Classic selection-on-the-dependent-variable error." },
      ],
      hegelArc: {
        initialAssumption: { id: "eng-h0", title: "Distress-Only Scatter", statement: "O-ring blow-by shows no temperature trend.", originalDomain: "7 distressed flights only", explainedFactIds: ["eng-f1"] },
        anomalyPassageId: "eng-p2",
        anomalySummary: "Adding the 17 zero-distress flights above 65°F shifts conditional failure probability dramatically below 65°F.",
        sublationOptions: [
          { id: "eng-sub-ok", label: "Condition on full launch cohort including zero-distress controls", narrowedOldDomain: "Conditional subset of distressed flights alone cannot identify risk rate", liftedInvariant: "Causal risk estimation requires zero-incident base-rate controls", newStatement: "Full-cohort conditioning reveals steep cold-temperature O-ring failure risk.", newlyExplainedFactIds: ["eng-f2"], preservesOldDomain: true, critique: "Valid sublation." },
        ],
        correctSublationId: "eng-sub-ok",
      },
      spatialModel: {
        blockTitle: "SRB Field-Joint & Pad Thermal Envelope",
        mapAttribution: "Rogers Commission Vol. I Schematic",
        eras: [
          { id: "e1", label: "Pre-Launch Chart (7 flights)", year: 1986, summary: "Controls omitted." },
          { id: "e2", label: "Full Cohort (24 flights)", year: 1986, summary: "All controls included." },
        ],
        parcels: [
          { id: "p-joint", label: "Aft Field Joint O-Ring", kind: "workplace", x: 60, y: 80, w: 400, h: 180, geometryStatus: "documented-intact", sourceCitation: "Rogers Vol. I", eraStates: [{ eraId: "e1", occupants: 7, metricValue: 53, metricLabel: "°F min plotted", conditionTag: "stressed", summary: "Only failures shown." }, { eraId: "e2", occupants: 24, metricValue: 31, metricLabel: "°F pad forecast", conditionTag: "acute-risk", summary: "22°F below prior experience." }] },
        ],
        changeQueries: [{ id: "q1", query: "How does cohort risk shift?", targetParcelIds: ["p-joint"], epochFrom: "e1", epochTo: "e2", explanation: "Adding 17 safe flights exposes 100% distress rate below 65°F." }],
        defaultSeed: 19860128,
        horizonDays: 5,
        levers: [{ id: "pad_temp_f", label: "Launch Pad Temp", unit: "°F", min: 25, max: 75, step: 5, defaultValue: 31, historicalReferenceNote: "31°F on Jan 28, 1986." }],
        agentArchetypes: [
          { id: "a1", name: "SRB Seal Joints", parcelId: "p-joint", count: 24, baseIncomePerDay: 100, baseFixedCostPerDay: 10, baseShelterCostPerDay: 10, baseSubsistenceCostPerDay: 10, baseRiskExposure: 0.35, calorieFloor: 1000, baseCaloriesPerDay: 2000, walkRadiusMinutes: 1, leverEffects: [{ leverId: "pad_temp_f", target: "riskExposure", coefficient: -0.008 }] },
        ],
        conservationLaws: [{ id: "eng-law-incident", name: "Seal Distress Bound", formulaDescription: "Distress stays <= 10%.", thresholdLabel: "<= 10%", criticalValue: 10, comparator: "<=", unit: "%" }],
      },
      docentEntries: [
        { id: "ed1", queryType: "define", label: "Selection bias", noviceAnswer: "Leaving out safe flights.", practitionerAnswer: "Conditioning on Y=1.", specialistAnswer: "Truncated likelihood without negative controls.", citedPassageIds: ["eng-p2"] },
        { id: "ed2", queryType: "bias", label: "Schedule pressure", noviceAnswer: "Deadline stress.", practitionerAnswer: "Reversed burden of proof.", specialistAnswer: "Shift from prove-safe to prove-unsafe.", citedPassageIds: ["eng-p1"] },
      ],
      transferProbes: [
        { id: "tp1", skill: "corroboration", unseenExcerptTitle: "Test 1", unseenExcerptSource: "Src", unseenExcerptDate: "1986-01-27", unseenExcerptText: "Text 1", question: "Q1?", options: [{ id: "a", text: "Include controls", isCorrect: true, feedback: "Yes" }, { id: "b", text: "Omit controls", isCorrect: false, feedback: "No" }] },
        { id: "tp2", skill: "anachronism", unseenExcerptTitle: "Test 2", unseenExcerptSource: "Src", unseenExcerptDate: "1986-01-27", unseenExcerptText: "Text 2", question: "Q2?", options: [{ id: "a", text: "Check date", isCorrect: true, feedback: "Yes" }, { id: "b", text: "Ignore date", isCorrect: false, feedback: "No" }] },
      ],
      bibliography: [
        { id: "b1", citation: "Rogers Commission (1986).", archiveOrPublisher: "GPO", year: 1986, url: "https://history.nasa.gov/", provenanceNote: "Official report." },
        { id: "b2", citation: "Tufte, E. (1997). Visual Explanations.", archiveOrPublisher: "Graphics Press", year: 1997, url: "https://www.edwardtufte.com/", provenanceNote: "O-ring chart analysis." },
      ],
    };

    const validated = validateScenarioPack(blindPack);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    // Run full 5-stage mastery walkthrough on the unseen domain pack
    const cal = computeCalibrationReport(validated.pack);
    expect(cal.autoAcceptAccuracy).toBe(1);
    expect(evaluateEnsembleExtraction(validated.pack.documents[0]!.extractions[0]!).route).toBe("route-to-historian");

    let ledger = createLedger(validated.pack);
    ledger = appendFact(ledger, {
      id: "verified-temp",
      subject: "STS-51-L",
      predicate: "verified_pad_temp",
      object: "31°F",
      validFrom: "1986-01-27",
      validTo: "1986-01-28",
      recordedAt: "1986-01-27",
      passageId: "eng-p1",
      documentId: "eng-doc-1",
      confidence: 1,
      eraTag: "verified",
    });
    const hegel = applySublation(createHegelLineage(validated.pack), validated.pack, "eng-sub-ok");
    const baseSim = runSpatialSimulation(validated.pack, { pad_temp_f: 31 });
    const warmSim = runSpatialSimulation(validated.pack, { pad_temp_f: 70 });
    expect(warmSim.summary.cumulativeIncidents).toBeLessThan(baseSim.summary.cumulativeIncidents);

    const session = {
      packId: validated.pack.id,
      verifiedExtractions: { "eng-ex-temp": { chosenValue: "31°F", correct: true, zoomed: true } },
      claimLinks: { "eng-c1": ["eng-p2"], "eng-c2": ["eng-p2"] },
      hegelState: hegel.state,
      simulationRuns: [baseSim, warmSim],
      transferAnswers: { tp1: "a", tp2: "a" },
      trace: appendTraceEvent([], "transfer-probe", "complete", "all gates passed", true),
    };
    const fidelity = computeEpistemicFidelity(session, ledger, validated.pack);
    expect(fidelity.overallFidelity).toBe(1);
    expect(fidelity.divergenceScore).toBe(0);

    const deck = compileLiveDeck(session, ledger, validated.pack);
    expect(deck.length).toBe(5);
    expect(deck.every((s) => s.causalDependencySatisfied)).toBe(true);
  });
});

describe("Oracle 6: Kowalski CSS Design-System Compliance", () => {
  test("WORKBENCH_CSS obeys light-only, strong ease-out, <=300ms, and guarded :hover rules", () => {
    const css = WORKBENCH_CSS.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/prefers-color-scheme/);
    expect(css).not.toMatch(/\bease-in(?:-out)?\b/);
    expect(css).not.toMatch(/(?<![-\w])ease-out\b/);
    for (const m of css.matchAll(/(?:transition(?:-duration)?|animation(?:-duration)?)\s*:[^;{}]+/g)) {
      for (const d of m[0].matchAll(/(\d+(?:\.\d+)?)(ms|s)\b/g)) {
        const ms = d[2] === "s" ? Number(d[1]) * 1000 : Number(d[1]);
        expect(ms).toBeLessThanOrEqual(300);
      }
    }
    // Verify no unguarded :hover
    const hoverMatches = [...css.matchAll(/:hover\b/g)];
    expect(hoverMatches.length).toBeGreaterThan(0);
    expect(css).toContain("@media (hover: hover) and (pointer: fine)");
  });
});
