import { evaluateEnsembleExtraction, findPassageInPack } from "./archive.ts";
import { auditClaimAgainstLedger, type LedgerState } from "./ledger.ts";
import type { HegelLineageState } from "./hegel.ts";
import type { SimulationResult } from "./simulator.ts";
import type { ScenarioPack } from "./types.ts";

/**
 * Primitive 5: TraceGovernance & LearningLoop
 * Unifies:
 * - TraceMetis (arXiv:2612.05953): milestone-comprehensible audit trace
 * - ELG (arXiv:2612.22093): lineage-aware root-intent fidelity & divergence estimator
 * - ECHOES (arXiv:2610.34865): adaptive evidence-grounded docent
 * - Code2LiveDeck (arXiv:2612.11425) & Revise, Replan, Remember (arXiv:2612.21802): causal-dependency-checked live synthesis deck
 * - Wineburg Historical Assessments of Thinking (HATs): unseen-source transfer grading
 */

export type TraceMilestone = "archive-verify" | "temporal-ledger" | "hegel-sublation" | "spatial-counterfactual" | "transfer-probe";

export interface TraceEvent {
  readonly step: number;
  readonly milestone: TraceMilestone;
  readonly action: string;
  readonly detail: string;
  readonly passedGate: boolean;
}

export interface LearnerSessionState {
  readonly packId: string;
  readonly verifiedExtractions: Readonly<Record<string, { readonly chosenValue: string; readonly correct: boolean; readonly zoomed: boolean }>>;
  readonly claimLinks: Readonly<Record<string, readonly string[]>>; // claimId -> chosen passageIds
  readonly hegelState: HegelLineageState;
  readonly simulationRuns: readonly SimulationResult[];
  readonly transferAnswers: Readonly<Record<string, string>>; // probeId -> optionId
  readonly trace: readonly TraceEvent[];
}

export interface EpistemicFidelityReport {
  readonly verificationScore: number; // 0..1
  readonly groundingScore: number;    // 0..1
  readonly temporalScore: number;     // 0..1
  readonly hegelScore: number;        // 0..1
  readonly counterfactualScore: number; // 0..1
  readonly transferScore: number;     // 0..1
  readonly overallFidelity: number;   // 0..1
  /** ELG-style root-intent divergence: 0 = fully aligned with primary evidence, 1 = complete ungrounded drift. */
  readonly divergenceScore: number;
  readonly caveats: readonly string[];
  readonly milestoneSummary: readonly {
    readonly milestone: TraceMilestone;
    readonly attempts: number;
    readonly passed: number;
    readonly status: "complete" | "in-progress" | "pending";
  }[];
}

export interface LiveDeckSlide {
  readonly index: number;
  readonly title: string;
  readonly claim: string;
  readonly evidenceCitations: readonly string[];
  readonly metricHighlight: string;
  readonly causalDependencySatisfied: boolean;
  readonly revisionPrompt: string | null;
}

export function appendTraceEvent(
  trace: readonly TraceEvent[],
  milestone: TraceMilestone,
  action: string,
  detail: string,
  passedGate: boolean,
): readonly TraceEvent[] {
  return [
    ...trace,
    {
      step: trace.length + 1,
      milestone,
      action,
      detail,
      passedGate,
    },
  ];
}

export function computeEpistemicFidelity(
  session: LearnerSessionState,
  ledger: LedgerState,
  pack: ScenarioPack,
): EpistemicFidelityReport {
  const caveats: string[] = [];

  // 1. Archive verification: did learner resolve every routed low-agreement field with zoom verification?
  const routedFields = pack.documents.flatMap((d) =>
    d.extractions.filter((ex) => evaluateEnsembleExtraction(ex).route === "route-to-historian"),
  );
  let verifiedCorrect = 0;
  for (const ex of routedFields) {
    const rec = session.verifiedExtractions[ex.id];
    if (rec?.correct && rec.zoomed) verifiedCorrect++;
  }
  const verificationScore = routedFields.length > 0 ? verifiedCorrect / routedFields.length : 1;
  if (verificationScore < 1) {
    caveats.push(`${routedFields.length - verifiedCorrect} uncertain archival extraction(s) still need Mabillon zoom-verification.`);
  }

  // 2. WriTrace grounding & 3. CoSTA bi-temporal consistency
  let groundedCount = 0;
  let temporalCleanCount = 0;
  for (const claim of pack.claimPrompts) {
    const selected = session.claimLinks[claim.id] ?? [];
    const audit = auditClaimAgainstLedger(claim, selected, ledger, pack);
    if (audit.verdict === "verified-grounded") {
      groundedCount++;
      temporalCleanCount++;
    } else if (audit.isGrounded && audit.temporalViolations.length === 0) {
      groundedCount += 0.5;
      temporalCleanCount += 0.5;
    }
  }
  const claimTotal = Math.max(1, pack.claimPrompts.length);
  const groundingScore = groundedCount / claimTotal;
  const temporalScore = temporalCleanCount / claimTotal;
  if (groundingScore < 1) {
    caveats.push("One or more claims lack full WriTrace passage linkage or unresolved anachronism flags.");
  }

  // 4. Hegel Machine sublation
  const activeHegel = session.hegelState.nodes.find((n) => n.id === session.hegelState.activeNodeId);
  const hegelScore = activeHegel && activeHegel.parentId !== null && activeHegel.status === "active" ? 1 : 0;
  if (hegelScore < 1) {
    caveats.push("Baseline historiographical assumption has not yet been narrowed via archival anomaly sublation.");
  }

  // 5. Counterfactual exploration: at least 2 distinct SHA-256 simulation digests (baseline + counterfactual)
  const distinctDigests = new Set(session.simulationRuns.map((r) => r.sha256Digest)).size;
  const counterfactualScore = Math.min(1, distinctDigests / 2);
  if (counterfactualScore < 1) {
    caveats.push("Run at least one counterfactual lever perturbation and compare its SHA-256 digest against the historical baseline.");
  }

  // 6. Unseen-source Wineburg transfer probes
  let transferCorrect = 0;
  for (const probe of pack.transferProbes) {
    const chosenId = session.transferAnswers[probe.id];
    const opt = probe.options.find((o) => o.id === chosenId);
    if (opt?.isCorrect) transferCorrect++;
  }
  const transferScore = pack.transferProbes.length > 0 ? transferCorrect / pack.transferProbes.length : 1;
  if (transferScore < 1) {
    caveats.push(`Transfer assessment: ${transferCorrect}/${pack.transferProbes.length} unseen primary-source probes solved.`);
  }

  const overallFidelity = Number(
    (
      verificationScore * 0.2 +
      groundingScore * 0.2 +
      temporalScore * 0.15 +
      hegelScore * 0.2 +
      counterfactualScore * 0.1 +
      transferScore * 0.15
    ).toFixed(4),
  );
  const divergenceScore = Number((1 - overallFidelity).toFixed(4));

  const milestones: TraceMilestone[] = [
    "archive-verify",
    "temporal-ledger",
    "hegel-sublation",
    "spatial-counterfactual",
    "transfer-probe",
  ];
  const milestoneSummary = milestones.map((m) => {
    const evs = session.trace.filter((e) => e.milestone === m);
    const passed = evs.filter((e) => e.passedGate).length;
    const done =
      (m === "archive-verify" && verificationScore === 1) ||
      (m === "temporal-ledger" && groundingScore === 1) ||
      (m === "hegel-sublation" && hegelScore === 1) ||
      (m === "spatial-counterfactual" && counterfactualScore === 1) ||
      (m === "transfer-probe" && transferScore === 1);
    return {
      milestone: m,
      attempts: evs.length,
      passed,
      status: done ? ("complete" as const) : evs.length > 0 ? ("in-progress" as const) : ("pending" as const),
    };
  });

  return {
    verificationScore: Number(verificationScore.toFixed(4)),
    groundingScore: Number(groundingScore.toFixed(4)),
    temporalScore: Number(temporalScore.toFixed(4)),
    hegelScore,
    counterfactualScore: Number(counterfactualScore.toFixed(4)),
    transferScore: Number(transferScore.toFixed(4)),
    overallFidelity,
    divergenceScore,
    caveats,
    milestoneSummary,
  };
}

/**
 * Compiles the learner's own verified evidence into a live interactive presentation deck
 * (Code2LiveDeck + Revise/Replan/Remember causal dependency verification).
 */
export function compileLiveDeck(
  session: LearnerSessionState,
  ledger: LedgerState,
  pack: ScenarioPack,
): readonly LiveDeckSlide[] {
  const fidelity = computeEpistemicFidelity(session, ledger, pack);
  const anomaly = findPassageInPack(pack, pack.hegelArc.anomalyPassageId);
  const activeHegel = session.hegelState.nodes.find((n) => n.id === session.hegelState.activeNodeId)!;
  const baselineRun = session.simulationRuns[0];
  const latestRun = session.simulationRuns[session.simulationRuns.length - 1];

  const routed = pack.documents.flatMap((d) =>
    d.extractions.filter((ex) => evaluateEnsembleExtraction(ex).route === "route-to-historian"),
  );
  const verifiedList = routed
    .filter((ex) => session.verifiedExtractions[ex.id]?.correct)
    .map((ex) => `${ex.fieldName}: ${session.verifiedExtractions[ex.id]!.chosenValue} [${ex.passageId}]`);

  return [
    {
      index: 1,
      title: `1. Focal Question & Raw Archival Anchors`,
      claim: pack.focalQuestion,
      evidenceCitations: verifiedList.length > 0 ? verifiedList : ["No uncertain archival fields verified yet."],
      metricHighlight: `Mabillon verification: ${Math.round(fidelity.verificationScore * 100)}% of low-agreement VLM fields verified`,
      causalDependencySatisfied: fidelity.verificationScore === 1,
      revisionPrompt:
        fidelity.verificationScore < 1
          ? "Revise/Replan: Return to Stage 1 (ArchiveLens) and zoom-verify all routed uncertain fields before presenting quantitative claims."
          : null,
    },
    {
      index: 2,
      title: `2. Bi-Temporal Claim Audit (WriTrace + CoSTA)`,
      claim: `Every historical statement is linked to verbatim passage offsets and checked against Allen interval constraints.`,
      evidenceCitations: pack.claimPrompts.map((c) => {
        const audit = auditClaimAgainstLedger(c, session.claimLinks[c.id] ?? [], ledger, pack);
        return `${c.id}: ${audit.verdict} (${audit.groundedPassageCount} passage link(s))`;
      }),
      metricHighlight: `Grounding: ${Math.round(fidelity.groundingScore * 100)}% · Temporal audit: ${Math.round(fidelity.temporalScore * 100)}%`,
      causalDependencySatisfied: fidelity.groundingScore === 1 && fidelity.temporalScore === 1,
      revisionPrompt:
        fidelity.groundingScore < 1
          ? "Revise/Replan: Complete Stage 2 (TemporalLedger) to close ungrounded mediation gaps and catch anachronisms."
          : null,
    },
    {
      index: 3,
      title: `3. Historiographical Revision (Hegel Machine)`,
      claim: activeHegel.statement,
      evidenceCitations: anomaly
        ? [`Refuting anomaly [${pack.hegelArc.anomalyPassageId}] (${anomaly.doc.shelfmark}): "${anomaly.text}"`]
        : [pack.hegelArc.anomalySummary],
      metricHighlight: `Domain of validity: ${activeHegel.domainOfValidity}`,
      causalDependencySatisfied: fidelity.hegelScore === 1,
      revisionPrompt:
        fidelity.hegelScore < 1
          ? "Revise/Replan: Stage 3 (HegelLineage) is still on the unrevised baseline assumption; narrow its valid domain using the anomaly."
          : null,
    },
    {
      index: 4,
      title: `4. Deterministic Conservation-Law Counterfactuals`,
      claim: latestRun
        ? `Mean net balance ${latestRun.summary.meanNetBalance} ${pack.currency.unitLabel}/day · Shelter share ${Math.round(latestRun.summary.meanShelterShare * 100)}% · Incidents ${latestRun.summary.cumulativeIncidents}`
        : "No deterministic spatial simulation run recorded yet.",
      evidenceCitations: [
        baselineRun ? `Baseline SHA-256: ${baselineRun.sha256Digest.slice(0, 16)}… (seed ${baselineRun.seed})` : "Baseline not run",
        latestRun && latestRun !== baselineRun
          ? `Counterfactual SHA-256: ${latestRun.sha256Digest.slice(0, 16)}… (seed ${latestRun.seed})`
          : "Run a counterfactual lever shift to compare structural constraints.",
      ],
      metricHighlight: latestRun
        ? `Conservation laws satisfied: ${latestRun.conservationChecks.filter((c) => c.satisfied).length}/${latestRun.conservationChecks.length}`
        : "0 runs",
      causalDependencySatisfied: fidelity.counterfactualScore === 1,
      revisionPrompt:
        fidelity.counterfactualScore < 1
          ? "Revise/Replan: Perturb a structural policy lever in Stage 4 (SpatialABM) to test causal sensitivity."
          : null,
    },
    {
      index: 5,
      title: `5. Blind Unseen-Source Transfer & ELG Governance`,
      claim: `Root-intent epistemic fidelity: ${Math.round(fidelity.overallFidelity * 100)}% (ELG divergence ${fidelity.divergenceScore.toFixed(2)}).`,
      evidenceCitations: pack.transferProbes.map((p) => {
        const ans = session.transferAnswers[p.id];
        const ok = p.options.find((o) => o.id === ans)?.isCorrect;
        return `${p.skill.toUpperCase()} probe (${p.unseenExcerptTitle}): ${ok ? "PASSED" : ans ? "NEEDS REVISION" : "UNANSWERED"}`;
      }),
      metricHighlight: `Transfer score: ${Math.round(fidelity.transferScore * 100)}% on unseen primary documents`,
      causalDependencySatisfied: fidelity.transferScore === 1,
      revisionPrompt:
        fidelity.transferScore < 1
          ? "Revise/Replan: Complete all Stage 5 unseen-source transfer probes to verify cross-domain skill retention."
          : null,
    },
  ];
}
