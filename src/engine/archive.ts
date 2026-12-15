import type { ArchivalDocument, EnsembleExtraction, ScenarioPack } from "./types.ts";

/**
 * Primitive 1: ArchiveLens
 * Unifies:
 * - Agents in the Archive (Mabillon, arXiv:2612.11774): zoom-in verification on uncertain page crops
 * - Ensembles of VLMs for Historical Archival Records (arXiv:2612.16771): calibrated agreement & human routing
 * - RealHDR (arXiv:2612.17201): legibility restoration without erasing physical manuscript state
 */

export const DEFAULT_ABSTENTION_THRESHOLD = 0.78;

export interface EnsembleEvaluation {
  readonly extractionId: string;
  readonly fieldName: string;
  readonly consensusValue: string;
  readonly agreementRatio: number; // k / n
  readonly normalizedEntropy: number; // 0 (unanimous) .. 1 (maximally split)
  readonly calibratedTrust: number; // agreement-weighted calibrated confidence in [0, 1]
  readonly route: "auto-accept" | "route-to-historian";
  readonly consensusMatchesGroundTruth: boolean;
  readonly voteDistribution: readonly { readonly value: string; readonly count: number; readonly meanConfidence: number }[];
}

export interface CalibrationReport {
  readonly threshold: number;
  readonly totalFields: number;
  readonly autoAcceptedCount: number;
  readonly routedToHistorianCount: number;
  readonly coverage: number;
  readonly autoAcceptAccuracy: number;
  readonly uncalibratedMajorityAccuracy: number;
  readonly expectedCalibrationError: number;
  readonly routingEliminatesErrors: boolean;
}

export function evaluateEnsembleExtraction(
  ex: EnsembleExtraction,
  threshold: number = DEFAULT_ABSTENTION_THRESHOLD,
): EnsembleEvaluation {
  const counts = new Map<string, { count: number; confSum: number }>();
  for (const v of ex.votes) {
    const prev = counts.get(v.value) ?? { count: 0, confSum: 0 };
    counts.set(v.value, { count: prev.count + 1, confSum: prev.confSum + v.confidence });
  }
  const n = ex.votes.length;
  const dist = [...counts.entries()]
    .map(([value, stats]) => ({
      value,
      count: stats.count,
      meanConfidence: stats.confSum / stats.count,
    }))
    .sort((a, b) => b.count - a.count || b.meanConfidence - a.meanConfidence || a.value.localeCompare(b.value));

  const winner = dist[0]!;
  const agreementRatio = winner.count / n;

  // Normalized Shannon entropy across distinct candidate values
  let entropy = 0;
  for (const item of dist) {
    const p = item.count / n;
    if (p > 0) entropy -= p * Math.log2(p);
  }
  const maxEntropy = n > 1 ? Math.log2(n) : 1;
  const normalizedEntropy = maxEntropy > 0 ? entropy / maxEntropy : 0;

  // Calibrated trust combines empirical ensemble agreement with mean winning-vote confidence
  // and penalizes vote dispersion.
  const calibratedTrust = Math.max(
    0,
    Math.min(1, Number((agreementRatio * 0.65 + winner.meanConfidence * 0.35 - normalizedEntropy * 0.15).toFixed(4))),
  );

  const route: "auto-accept" | "route-to-historian" =
    calibratedTrust >= threshold && agreementRatio >= 0.8 ? "auto-accept" : "route-to-historian";

  return {
    extractionId: ex.id,
    fieldName: ex.fieldName,
    consensusValue: winner.value,
    agreementRatio: Number(agreementRatio.toFixed(4)),
    normalizedEntropy: Number(normalizedEntropy.toFixed(4)),
    calibratedTrust,
    route,
    consensusMatchesGroundTruth: winner.value === ex.groundTruthValue,
    voteDistribution: dist,
  };
}

export function computeCalibrationReport(
  pack: ScenarioPack,
  threshold: number = DEFAULT_ABSTENTION_THRESHOLD,
): CalibrationReport {
  const evals: EnsembleEvaluation[] = [];
  for (const doc of pack.documents) {
    for (const ex of doc.extractions) {
      evals.push(evaluateEnsembleExtraction(ex, threshold));
    }
  }
  const total = evals.length;
  const auto = evals.filter((e) => e.route === "auto-accept");
  const routed = evals.filter((e) => e.route === "route-to-historian");
  const autoCorrect = auto.filter((e) => e.consensusMatchesGroundTruth).length;
  const allMajorityCorrect = evals.filter((e) => e.consensusMatchesGroundTruth).length;

  // 5-bin Expected Calibration Error (ECE)
  const bins = Array.from({ length: 5 }, () => ({ count: 0, confSum: 0, accSum: 0 }));
  for (const e of evals) {
    const idx = Math.min(4, Math.floor(e.calibratedTrust * 5));
    const bin = bins[idx]!;
    bin.count++;
    bin.confSum += e.calibratedTrust;
    bin.accSum += e.consensusMatchesGroundTruth ? 1 : 0;
  }
  let ece = 0;
  for (const bin of bins) {
    if (bin.count === 0) continue;
    ece += (bin.count / Math.max(1, total)) * Math.abs(bin.accSum / bin.count - bin.confSum / bin.count);
  }

  const autoAcc = auto.length > 0 ? autoCorrect / auto.length : 1;
  const rawAcc = total > 0 ? allMajorityCorrect / total : 1;

  return {
    threshold,
    totalFields: total,
    autoAcceptedCount: auto.length,
    routedToHistorianCount: routed.length,
    coverage: Number((auto.length / Math.max(1, total)).toFixed(4)),
    autoAcceptAccuracy: Number(autoAcc.toFixed(4)),
    uncalibratedMajorityAccuracy: Number(rawAcc.toFixed(4)),
    expectedCalibrationError: Number(ece.toFixed(4)),
    routingEliminatesErrors: autoAcc >= rawAcc && autoCorrect === auto.length,
  };
}

export function resolvePassageText(doc: ArchivalDocument, passageId: string): string {
  const span = doc.passages.find((p) => p.id === passageId);
  if (!span) throw new Error(`Passage '${passageId}' not found in document '${doc.id}'`);
  return doc.text.slice(span.start, span.end);
}

export function findPassageInPack(
  pack: ScenarioPack,
  passageId: string,
): { readonly doc: ArchivalDocument; readonly text: string; readonly label: string; readonly epistemicRole: string } | null {
  for (const doc of pack.documents) {
    const span = doc.passages.find((p) => p.id === passageId);
    if (span) {
      return {
        doc,
        text: doc.text.slice(span.start, span.end),
        label: span.label,
        epistemicRole: span.epistemicRole,
      };
    }
  }
  return null;
}
