import type { BiTemporalFact, ClaimPrompt, ScenarioPack } from "./types.ts";

/**
 * Primitive 2: TemporalLedger
 * Unifies:
 * - WriTrace (arXiv:2612.21949): passage-linked hierarchical claim map
 * - post-graph-rag (arXiv:2612.14093): strictly additive bi-temporal PostgreSQL knowledge graph
 * - TimelineAgent (arXiv:2610.25733) & CoSTA (arXiv:2610.38450): interval-constrained temporal reasoning
 */

export type AllenRelation = "before" | "meets" | "overlaps" | "during" | "contains" | "equals" | "after";

export interface LedgerEntry extends BiTemporalFact {
  readonly sequenceNo: number;
  readonly origin: "archival-seed" | "historian-verified";
}

export interface LedgerState {
  readonly entries: readonly LedgerEntry[];
}

export interface ClaimAuditResult {
  readonly claimId: string;
  readonly isGrounded: boolean;
  readonly groundedPassageCount: number;
  readonly supportingMatches: readonly string[];
  readonly contradictingMatches: readonly string[];
  readonly missingKeyPassages: readonly string[];
  readonly temporalViolations: readonly {
    readonly passageId: string;
    readonly kind: "anachronism" | "retracted-source" | "era-mismatch";
    readonly detail: string;
  }[];
  readonly verdict: "verified-grounded" | "partially-grounded" | "temporal-violation" | "ungrounded-mediation-gap";
}

export function createLedger(pack: ScenarioPack): LedgerState {
  return {
    entries: pack.initialLedger.map((fact, idx) => ({
      ...fact,
      sequenceNo: idx + 1,
      origin: "archival-seed" as const,
    })),
  };
}

/**
 * Strictly additive append: never mutates or deletes prior facts.
 */
export function appendFact(state: LedgerState, fact: BiTemporalFact): LedgerState {
  if (state.entries.some((e) => e.id === fact.id)) {
    return state;
  }
  return {
    entries: [
      ...state.entries,
      {
        ...fact,
        sequenceNo: state.entries.length + 1,
        origin: "historian-verified",
      },
    ],
  };
}

/**
 * Strictly additive retraction: marks an existing fact retracted by appending a new superseding version
 * while keeping the original assertion intact in the immutable audit log.
 */
export function retractFact(
  state: LedgerState,
  targetFactId: string,
  retractedAt: string,
  retractedBy: string,
  retractionReason: string,
): LedgerState {
  const existing = state.entries.find((e) => e.id === targetFactId);
  if (!existing) throw new Error(`Cannot retract unknown fact '${targetFactId}'`);
  const tombstoneId = `${targetFactId}__retraction_${state.entries.length + 1}`;
  return {
    entries: [
      ...state.entries,
      {
        ...existing,
        id: tombstoneId,
        retractedAt,
        retractedBy,
        retractionReason,
        sequenceNo: state.entries.length + 1,
        origin: "historian-verified",
      },
    ],
  };
}

/**
 * Allen Interval Algebra relation between [aStart, aEnd] and [bStart, bEnd] (ISO YYYY-MM-DD).
 */
export function allenRelation(aStart: string, aEnd: string, bStart: string, bEnd: string): AllenRelation {
  if (aEnd < bStart) return "before";
  if (aEnd === bStart) return "meets";
  if (aStart > bEnd) return "after";
  if (aStart === bStart && aEnd === bEnd) return "equals";
  if (aStart >= bStart && aEnd <= bEnd) return "during";
  if (aStart <= bStart && aEnd >= bEnd) return "contains";
  return "overlaps";
}

/**
 * Queries facts active at a specific historical valid-time date AND known as of a recorded-time cutoff.
 */
export function queryBiTemporal(state: LedgerState, validOn: string, asOfRecorded: string): readonly LedgerEntry[] {
  const retractedOriginals = new Set<string>();
  for (const e of state.entries) {
    if (e.retractedAt && e.retractedAt <= asOfRecorded) {
      retractedOriginals.add(e.id.replace(/__retraction_\d+$/, ""));
    }
  }
  return state.entries.filter((e) => {
    const baseId = e.id.replace(/__retraction_\d+$/, "");
    if (e.id !== baseId) return false; // Tombstone row
    if (retractedOriginals.has(baseId)) return false;
    if (e.retractedAt && e.retractedAt <= asOfRecorded) return false;
    return e.validFrom <= validOn && validOn <= e.validTo && e.recordedAt <= asOfRecorded;
  });
}

/**
 * Audits a claim linked to learner-chosen passages against WriTrace grounding + CoSTA Allen-interval rules.
 */
export function auditClaimAgainstLedger(
  claim: ClaimPrompt,
  selectedPassageIds: readonly string[],
  ledger: LedgerState,
  pack: ScenarioPack,
): ClaimAuditResult {
  const uniqueSelected = [...new Set(selectedPassageIds)];
  const targetStart = `${claim.targetYear}-01-01`;
  const targetEnd = `${claim.targetYear}-12-31`;

  const supportingMatches = uniqueSelected.filter((pid) => claim.supportingPassageIds.includes(pid));
  const contradictingMatches = uniqueSelected.filter((pid) => claim.contradictingPassageIds.includes(pid));
  const missingKeyPassages = claim.supportingPassageIds.filter((pid) => !uniqueSelected.includes(pid));

  const violations: { passageId: string; kind: "anachronism" | "retracted-source" | "era-mismatch"; detail: string }[] = [];

  for (const pid of uniqueSelected) {
    const doc = pack.documents.find((d) => d.passages.some((p) => p.id === pid));
    const relatedFacts = ledger.entries.filter((f) => f.passageId === pid);

    for (const f of relatedFacts) {
      if (f.retractedAt) {
        violations.push({
          passageId: pid,
          kind: "retracted-source",
          detail: `Fact '${f.id}' was retracted on ${f.retractedAt} by ${f.retractedBy ?? "later inquiry"}: ${f.retractionReason ?? "superseded"}.`,
        });
      }
      const rel = allenRelation(f.validFrom, f.validTo, targetStart, targetEnd);
      if (rel === "after") {
        violations.push({
          passageId: pid,
          kind: "anachronism",
          detail: `Anachronism (Allen relation '${rel}'): fact '${f.id}' is only valid from ${f.validFrom}, after target year ${claim.targetYear}.`,
        });
      }
    }

    if (doc && relatedFacts.length === 0) {
      const rel = allenRelation(doc.validFrom, doc.validTo, targetStart, targetEnd);
      if (rel === "after") {
        violations.push({
          passageId: pid,
          kind: "anachronism",
          detail: `Document '${doc.title}' covers ${doc.validFrom}..${doc.validTo}, post-dating target year ${claim.targetYear}.`,
        });
      }
    }
  }

  let verdict: ClaimAuditResult["verdict"];
  if (uniqueSelected.length === 0) {
    verdict = "ungrounded-mediation-gap";
  } else if (violations.length > 0 && contradictingMatches.length === 0) {
    verdict = "temporal-violation";
  } else if (
    (claim.hasTemporalViolation && contradictingMatches.length > 0) ||
    (!claim.hasTemporalViolation && supportingMatches.length > 0 && missingKeyPassages.length === 0 && violations.length === 0)
  ) {
    verdict = "verified-grounded";
  } else {
    verdict = "partially-grounded";
  }

  return {
    claimId: claim.id,
    isGrounded: uniqueSelected.length > 0,
    groundedPassageCount: uniqueSelected.length,
    supportingMatches,
    contradictingMatches,
    missingKeyPassages,
    temporalViolations: violations,
    verdict,
  };
}

/**
 * Generates strictly-additive PostgreSQL DDL (post-graph-rag pattern) for the active pack ledger.
 */
export function exportPostgresDDL(pack: ScenarioPack, state: LedgerState): string {
  const esc = (s: string) => s.replace(/'/g, "''");
  const lines: string[] = [
    `-- Strictly additive bi-temporal ledger DDL (post-graph-rag pattern) for scenario: ${pack.id}`,
    `CREATE TABLE IF NOT EXISTS fact_assertions (`,
    `  seq_no INTEGER PRIMARY KEY,`,
    `  fact_id TEXT NOT NULL,`,
    `  subject TEXT NOT NULL,`,
    `  predicate TEXT NOT NULL,`,
    `  object TEXT NOT NULL,`,
    `  valid_period DATERANGE NOT NULL,`,
    `  recorded_at DATE NOT NULL,`,
    `  retracted_at DATE,`,
    `  retracted_by TEXT,`,
    `  passage_id TEXT NOT NULL,`,
    `  document_id TEXT NOT NULL,`,
    `  confidence NUMERIC(4,3) NOT NULL CHECK (confidence >= 0 AND confidence <= 1)`,
    `);`,
    `CREATE OR REPLACE FUNCTION forbid_ledger_mutation() RETURNS TRIGGER AS $$`,
    `BEGIN RAISE EXCEPTION 'post-graph-rag invariant: destructive UPDATE/DELETE forbidden; append retraction row instead'; END;`,
    `$$ LANGUAGE plpgsql;`,
    `DROP TRIGGER IF EXISTS trg_no_mutate ON fact_assertions;`,
    `CREATE TRIGGER trg_no_mutate BEFORE UPDATE OR DELETE ON fact_assertions FOR EACH ROW EXECUTE FUNCTION forbid_ledger_mutation();`,
    ``,
  ];
  for (const e of state.entries) {
    lines.push(
      `INSERT INTO fact_assertions VALUES (${e.sequenceNo}, '${esc(e.id)}', '${esc(e.subject)}', '${esc(e.predicate)}', '${esc(e.object)}', daterange('${e.validFrom}','${e.validTo}','[]'), '${e.recordedAt}', ${e.retractedAt ? `'${e.retractedAt}'` : "NULL"}, ${e.retractedBy ? `'${esc(e.retractedBy)}'` : "NULL"}, '${esc(e.passageId)}', '${esc(e.documentId)}', ${e.confidence.toFixed(3)});`,
    );
  }
  return lines.join("\n");
}
