import type { ScenarioPack } from "./types.ts";

export interface ValidationIssue {
  readonly path: string;
  readonly message: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates both structural shape and cross-entity epistemic integrity of any ScenarioPack.
 * Zero domain assumptions: works for history, epidemiology, policy, or user-uploaded custom packs.
 */
export function validateScenarioPack(raw: unknown): { ok: true; pack: ScenarioPack } | { ok: false; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, issues: [{ path: "$", message: "Pack must be a JSON object." }] };
  }
  const p = raw as Partial<ScenarioPack>;
  if (p.schemaVersion !== "1.0.0") issues.push({ path: "$.schemaVersion", message: "schemaVersion must be '1.0.0'." });
  if (!p.id || !/^[a-z0-9-]+$/.test(p.id)) issues.push({ path: "$.id", message: "id must be kebab-case ASCII." });
  if (!p.title || p.title.length < 4) issues.push({ path: "$.title", message: "title is required." });
  if (!p.focalQuestion || p.focalQuestion.length < 12) issues.push({ path: "$.focalQuestion", message: "focalQuestion is required." });

  const docs = Array.isArray(p.documents) ? p.documents : [];
  if (docs.length < 2) issues.push({ path: "$.documents", message: "At least 2 archival documents are required." });

  const docIds = new Set<string>();
  const passageIds = new Set<string>();
  const extractionIds = new Set<string>();

  for (let i = 0; i < docs.length; i++) {
    const d = docs[i]!;
    const dp = `$.documents[${i}]`;
    if (docIds.has(d.id)) issues.push({ path: `${dp}.id`, message: `Duplicate document id '${d.id}'.` });
    docIds.add(d.id);
    if (!ISO_DATE_RE.test(d.recordedAt)) issues.push({ path: `${dp}.recordedAt`, message: `Invalid ISO date '${d.recordedAt}'.` });
    if (!ISO_DATE_RE.test(d.validFrom) || !ISO_DATE_RE.test(d.validTo)) {
      issues.push({ path: `${dp}.validFrom`, message: "validFrom and validTo must be YYYY-MM-DD." });
    } else if (d.validFrom > d.validTo) {
      issues.push({ path: `${dp}.validFrom`, message: `validFrom (${d.validFrom}) > validTo (${d.validTo}).` });
    }
    for (let j = 0; j < (d.passages?.length ?? 0); j++) {
      const span = d.passages[j]!;
      if (passageIds.has(span.id)) issues.push({ path: `${dp}.passages[${j}]`, message: `Duplicate passage id '${span.id}'.` });
      passageIds.add(span.id);
      if (span.start < 0 || span.end <= span.start || span.end > d.text.length) {
        issues.push({
          path: `${dp}.passages[${j}]`,
          message: `Passage '${span.id}' offsets [${span.start}, ${span.end}) out of bounds for text length ${d.text.length}.`,
        });
      }
    }
    for (let k = 0; k < (d.extractions?.length ?? 0); k++) {
      const ex = d.extractions[k]!;
      if (extractionIds.has(ex.id)) issues.push({ path: `${dp}.extractions[${k}]`, message: `Duplicate extraction id '${ex.id}'.` });
      extractionIds.add(ex.id);
      if (!passageIds.has(ex.passageId)) {
        issues.push({ path: `${dp}.extractions[${k}].passageId`, message: `Unknown passageId '${ex.passageId}'.` });
      }
      if (!ex.votes || ex.votes.length < 3) {
        issues.push({ path: `${dp}.extractions[${k}].votes`, message: "Ensemble extraction requires at least 3 model votes." });
      }
      if (!ex.candidateOptions.includes(ex.groundTruthValue)) {
        issues.push({ path: `${dp}.extractions[${k}].candidateOptions`, message: `groundTruthValue '${ex.groundTruthValue}' must appear in candidateOptions.` });
      }
    }
  }

  const ledger = Array.isArray(p.initialLedger) ? p.initialLedger : [];
  const factIds = new Set<string>();
  for (let i = 0; i < ledger.length; i++) {
    const f = ledger[i]!;
    const fp = `$.initialLedger[${i}]`;
    if (factIds.has(f.id)) issues.push({ path: fp, message: `Duplicate fact id '${f.id}'.` });
    factIds.add(f.id);
    if (!docIds.has(f.documentId)) issues.push({ path: `${fp}.documentId`, message: `Unknown documentId '${f.documentId}'.` });
    if (!passageIds.has(f.passageId)) issues.push({ path: `${fp}.passageId`, message: `Unknown passageId '${f.passageId}'.` });
    if (!ISO_DATE_RE.test(f.validFrom) || !ISO_DATE_RE.test(f.validTo) || !ISO_DATE_RE.test(f.recordedAt)) {
      issues.push({ path: fp, message: "Bi-temporal dates must be YYYY-MM-DD." });
    } else if (f.validFrom > f.validTo) {
      issues.push({ path: fp, message: `Fact '${f.id}' has validFrom > validTo.` });
    }
    if (f.retractedAt && !ISO_DATE_RE.test(f.retractedAt)) {
      issues.push({ path: `${fp}.retractedAt`, message: `Invalid retractedAt '${f.retractedAt}'.` });
    }
  }

  for (let i = 0; i < (p.claimPrompts?.length ?? 0); i++) {
    const c = p.claimPrompts![i]!;
    for (const pid of [...c.supportingPassageIds, ...c.contradictingPassageIds]) {
      if (!passageIds.has(pid)) issues.push({ path: `$.claimPrompts[${i}]`, message: `Unknown passageId '${pid}'.` });
    }
  }

  if (p.hegelArc) {
    if (!passageIds.has(p.hegelArc.anomalyPassageId)) {
      issues.push({ path: "$.hegelArc.anomalyPassageId", message: `Unknown anomalyPassageId '${p.hegelArc.anomalyPassageId}'.` });
    }
    for (const fid of p.hegelArc.initialAssumption.explainedFactIds) {
      if (!factIds.has(fid)) issues.push({ path: "$.hegelArc.initialAssumption.explainedFactIds", message: `Unknown fact id '${fid}'.` });
    }
    const subIds = new Set(p.hegelArc.sublationOptions.map((o) => o.id));
    if (!subIds.has(p.hegelArc.correctSublationId)) {
      issues.push({ path: "$.hegelArc.correctSublationId", message: "correctSublationId not found in sublationOptions." });
    }
    for (const opt of p.hegelArc.sublationOptions) {
      for (const fid of opt.newlyExplainedFactIds) {
        if (!factIds.has(fid)) issues.push({ path: `$.hegelArc.sublationOptions.${opt.id}`, message: `Unknown fact id '${fid}'.` });
      }
    }
  } else {
    issues.push({ path: "$.hegelArc", message: "hegelArc is required." });
  }

  if (p.spatialModel) {
    const sm = p.spatialModel;
    const eraIds = new Set(sm.eras.map((e) => e.id));
    const parcelIds = new Set(sm.parcels.map((l) => l.id));
    const leverIds = new Set(sm.levers.map((l) => l.id));
    for (const parcel of sm.parcels) {
      for (const st of parcel.eraStates) {
        if (!eraIds.has(st.eraId)) issues.push({ path: `$.spatialModel.parcels.${parcel.id}`, message: `Unknown eraId '${st.eraId}'.` });
      }
    }
    for (const q of sm.changeQueries) {
      if (!eraIds.has(q.epochFrom) || !eraIds.has(q.epochTo)) {
        issues.push({ path: `$.spatialModel.changeQueries.${q.id}`, message: "Unknown epochFrom/epochTo." });
      }
      for (const pid of q.targetParcelIds) {
        if (!parcelIds.has(pid)) issues.push({ path: `$.spatialModel.changeQueries.${q.id}`, message: `Unknown parcel '${pid}'.` });
      }
    }
    for (const arch of sm.agentArchetypes) {
      if (!parcelIds.has(arch.parcelId)) issues.push({ path: `$.spatialModel.agentArchetypes.${arch.id}`, message: `Unknown parcel '${arch.parcelId}'.` });
      for (const eff of arch.leverEffects) {
        if (!leverIds.has(eff.leverId)) issues.push({ path: `$.spatialModel.agentArchetypes.${arch.id}`, message: `Unknown lever '${eff.leverId}'.` });
      }
    }
  } else {
    issues.push({ path: "$.spatialModel", message: "spatialModel is required." });
  }

  for (let i = 0; i < (p.docentEntries?.length ?? 0); i++) {
    for (const pid of p.docentEntries![i]!.citedPassageIds) {
      if (!passageIds.has(pid)) issues.push({ path: `$.docentEntries[${i}]`, message: `Unknown citedPassageId '${pid}'.` });
    }
  }

  if (!p.transferProbes || p.transferProbes.length < 2) {
    issues.push({ path: "$.transferProbes", message: "At least 2 transfer probes are required." });
  } else {
    for (let i = 0; i < p.transferProbes.length; i++) {
      const correctCount = p.transferProbes[i]!.options.filter((o) => o.isCorrect).length;
      if (correctCount !== 1) issues.push({ path: `$.transferProbes[${i}]`, message: `Expected exactly 1 correct option, got ${correctCount}.` });
    }
  }

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, pack: p as ScenarioPack };
}
