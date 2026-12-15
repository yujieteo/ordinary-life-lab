/**
 * Core domain-agnostic data contract for Ordinary Life Lab Scenario Packs.
 * Zero scenario-specific branches exist in the engine: any empirical domain
 * (urban social history, epidemiology, policy forensics, incident postmortems)
 * that satisfies this schema runs through all 5 epistemic primitives.
 */

export type EpistemicDomain = "social-history" | "urban-history" | "epidemiology" | "policy-forensics" | "engineering-forensics" | "custom";

export interface ScenarioPack {
  readonly schemaVersion: "1.0.0";
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly domain: EpistemicDomain;
  readonly eraLabel: string;
  readonly locationLabel: string;
  readonly focalQuestion: string;
  readonly currency: {
    readonly code: string;
    readonly symbol: string;
    readonly unitLabel: string;
    readonly decimals: number;
  };
  /** Archival primary documents with exact passage spans and ensemble VLM fields. */
  readonly documents: readonly ArchivalDocument[];
  /** Initial strictly-additive bi-temporal facts already extracted (some retracted or era-bounded). */
  readonly initialLedger: readonly BiTemporalFact[];
  /** Candidate claims the learner can inspect, link to passages, or challenge for anachronism. */
  readonly claimPrompts: readonly ClaimPrompt[];
  /** Starting historiographical / baseline assumption and its Hegelian domain-narrowing refutation arc. */
  readonly hegelArc: HegelArcSpec;
  /** Parcel-level spatial geometry + era change map + deterministic conservation-law micro-simulator. */
  readonly spatialModel: SpatialModelSpec;
  /** Evidence-grounded adaptive docent knowledge entries (ECHOES). */
  readonly docentEntries: readonly DocentEntry[];
  /** Unseen-source transfer probes (Wineburg HATs: sourcing, contextualization, corroboration, anachronism). */
  readonly transferProbes: readonly TransferProbe[];
  /** External bibliographic references and provenance metadata. */
  readonly bibliography: readonly BibliographicSource[];
}

export interface ArchivalDocument {
  readonly id: string;
  readonly title: string;
  readonly shelfmark: string;
  readonly archiveName: string;
  readonly sourceUrl: string;
  readonly recordedAt: string; // ISO date YYYY-MM-DD
  readonly validFrom: string;
  readonly validTo: string;
  readonly sourceType: "sanitary-report" | "census" | "commission-deposition" | "municipal-register" | "map-survey" | "parish-inquiry" | "coroner-inquest" | "statistical-table" | "field-log";
  readonly authorPerspective: string;
  readonly structuralBiasNote: string;
  readonly physicalCondition: {
    readonly degradationSummary: string;
    readonly restorationNote: string; // RealHDR: legibility recovery without erasing physical state
    readonly inkFading: number; // 0..1
    readonly stainLevel: number; // 0..1
  };
  /** Verbatim or closely documented primary-source text block (passage offsets index directly into this string). */
  readonly text: string;
  /** Exact character-offset passages referenced by WriTrace claims and docent citations. */
  readonly passages: readonly PassageSpan[];
  /** Fields extracted by a 5-VLM ensemble; uncertain fields trigger Mabillon zoom-and-verify routing. */
  readonly extractions: readonly EnsembleExtraction[];
}

export interface PassageSpan {
  readonly id: string;
  readonly label: string;
  readonly start: number;
  readonly end: number;
  readonly epistemicRole: "direct-observation" | "official-aggregate" | "witness-testimony" | "statutory-rule" | "anomaly-evidence" | "retracted-claim";
}

export interface ModelVote {
  readonly model: string;
  readonly value: string;
  readonly confidence: number; // 0..1 calibrated per-model probability
}

export interface EnsembleExtraction {
  readonly id: string;
  readonly fieldName: string;
  readonly unit?: string;
  /** Normalized bounding box [x, y, w, h] in 0..100 coordinates on the archival facsimile view. */
  readonly bbox: readonly [number, number, number, number];
  /** Magnified zoom-crop inspection text simulating high-res archival scan verification (Mabillon). */
  readonly magnifiedSnippet: string;
  readonly votes: readonly ModelVote[];
  /** Ground-truth archival reading verified by human inspection. */
  readonly groundTruthValue: string;
  readonly candidateOptions: readonly string[];
  /** Explanation of why VLM OCR struggled (e.g., ink bleed, currency notation, archaic ligature). */
  readonly ambiguityReason: string;
  readonly passageId: string;
}

export interface BiTemporalFact {
  readonly id: string;
  readonly subject: string;
  readonly predicate: string;
  readonly object: string;
  readonly validFrom: string; // YYYY-MM-DD
  readonly validTo: string;   // YYYY-MM-DD
  readonly recordedAt: string; // YYYY-MM-DD
  readonly retractedAt?: string;
  readonly retractedBy?: string;
  readonly retractionReason?: string;
  readonly passageId: string;
  readonly documentId: string;
  readonly confidence: number;
  readonly eraTag: string;
}

export interface ClaimPrompt {
  readonly id: string;
  readonly statement: string;
  readonly targetYear: number;
  /** Exact passage IDs that genuinely ground, qualify, or refute this claim. */
  readonly supportingPassageIds: readonly string[];
  readonly contradictingPassageIds: readonly string[];
  /** True if the claim commits an anachronism or relies on a retracted fact. */
  readonly hasTemporalViolation: boolean;
  readonly temporalViolationKind?: "anachronism" | "retracted-source" | "era-conflation";
  readonly explanation: string;
}

export interface HegelArcSpec {
  readonly initialAssumption: {
    readonly id: string;
    readonly title: string;
    readonly statement: string;
    readonly originalDomain: string;
    readonly explainedFactIds: readonly string[];
  };
  readonly anomalyPassageId: string;
  readonly anomalySummary: string;
  readonly sublationOptions: readonly SublationCandidate[];
  readonly correctSublationId: string;
}

export interface SublationCandidate {
  readonly id: string;
  readonly label: string;
  readonly narrowedOldDomain: string;
  readonly liftedInvariant: string;
  readonly newStatement: string;
  readonly newlyExplainedFactIds: readonly string[];
  readonly preservesOldDomain: boolean;
  readonly critique: string;
}

export interface ParcelLot {
  readonly id: string;
  readonly label: string;
  readonly kind: "residential" | "workplace" | "depot" | "water-source" | "institution" | "street-corridor";
  /** Coordinates in a normalized 0..1000 × 0..560 street-block canvas. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** ArchaeoRestore distinction: intact documented survey geometry vs. inferred interior reconstruction. */
  readonly geometryStatus: "documented-intact" | "reconstructed-inferred";
  readonly sourceCitation: string;
  readonly eraStates: readonly {
    readonly eraId: string;
    readonly occupants: number;
    readonly metricValue: number;
    readonly metricLabel: string;
    readonly conditionTag: "baseline" | "stressed" | "acute-risk" | "protected-control" | "reformed";
    readonly summary: string;
  }[];
}

export interface PolicyLever {
  readonly id: string;
  readonly label: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly defaultValue: number;
  readonly historicalReferenceNote: string;
}

export interface ConservationLawSpec {
  readonly id: string;
  readonly name: string;
  readonly formulaDescription: string;
  readonly thresholdLabel: string;
  readonly criticalValue: number;
  readonly comparator: ">=" | "<=";
  readonly unit: string;
}

export interface SpatialModelSpec {
  readonly blockTitle: string;
  readonly mapAttribution: string;
  readonly eras: readonly {
    readonly id: string;
    readonly label: string;
    readonly year: number;
    readonly summary: string;
  }[];
  readonly parcels: readonly ParcelLot[];
  readonly changeQueries: readonly {
    readonly id: string;
    readonly query: string;
    readonly targetParcelIds: readonly string[];
    readonly epochFrom: string;
    readonly epochTo: string;
    readonly explanation: string;
  }[];
  readonly defaultSeed: number;
  readonly horizonDays: number;
  readonly levers: readonly PolicyLever[];
  /** Declarative structural equations so the deterministic ABM engine needs zero scenario-specific code. */
  readonly agentArchetypes: readonly AgentArchetypeSpec[];
  readonly conservationLaws: readonly ConservationLawSpec[];
}

export interface AgentArchetypeSpec {
  readonly id: string;
  readonly name: string;
  readonly parcelId: string;
  readonly count: number;
  readonly baseIncomePerDay: number;
  readonly baseFixedCostPerDay: number; // e.g. rickshaw hire or workshop fee
  readonly baseShelterCostPerDay: number;
  readonly baseSubsistenceCostPerDay: number;
  readonly baseRiskExposure: number; // 0..1 daily shock / morbidity exposure
  readonly calorieFloor: number;
  readonly baseCaloriesPerDay: number;
  readonly walkRadiusMinutes: number;
  /** Linear & threshold sensitivities to lever deltas (leverId -> coefficient). */
  readonly leverEffects: readonly {
    readonly leverId: string;
    readonly target: "income" | "fixedCost" | "shelterCost" | "subsistenceCost" | "riskExposure" | "calories" | "walkMinutes";
    readonly coefficient: number;
    /** Optional day threshold from which the lever takes effect (e.g. pump handle removal day). */
    readonly activeFromLeverDay?: boolean;
  }[];
}

export interface DocentEntry {
  readonly id: string;
  readonly queryType: "define" | "bias" | "counter-evidence" | "challenge";
  readonly label: string;
  readonly noviceAnswer: string;
  readonly practitionerAnswer: string;
  readonly specialistAnswer: string;
  readonly citedPassageIds: readonly string[];
}

export interface TransferProbe {
  readonly id: string;
  readonly skill: "sourcing" | "contextualization" | "corroboration" | "anachronism";
  readonly unseenExcerptTitle: string;
  readonly unseenExcerptSource: string;
  readonly unseenExcerptDate: string;
  readonly unseenExcerptText: string;
  readonly question: string;
  readonly options: readonly {
    readonly id: string;
    readonly text: string;
    readonly isCorrect: boolean;
    readonly feedback: string;
  }[];
}

export interface BibliographicSource {
  readonly id: string;
  readonly citation: string;
  readonly archiveOrPublisher: string;
  readonly year: number;
  readonly url: string;
  readonly provenanceNote: string;
}
