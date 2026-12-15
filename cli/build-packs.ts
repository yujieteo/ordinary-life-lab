#!/usr/bin/env bun
/**
 * Compiles the three primary-source Scenario Packs with exact verified substring offsets
 * and validates every pack against the structural & referential integrity checker.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ArchivalDocument, PassageSpan, ScenarioPack } from "../src/engine/types.ts";
import { validateScenarioPack } from "../src/engine/validator.ts";
import { computeCalibrationReport } from "../src/engine/archive.ts";
import { runSpatialSimulation } from "../src/engine/simulator.ts";

function makePassage(
  text: string,
  id: string,
  label: string,
  exactSubstring: string,
  epistemicRole: PassageSpan["epistemicRole"],
): PassageSpan {
  const start = text.indexOf(exactSubstring);
  if (start < 0) {
    throw new Error(`Exact substring for passage '${id}' not found in document text: ${exactSubstring.slice(0, 60)}`);
  }
  return { id, label, start, end: start + exactSubstring.length, epistemicRole };
}

function buildSingaporePack(): ScenarioPack {
  const doc1Text =
    "MUNICIPAL COMMISSION OF SINGAPORE — JINRIKISHA DEPARTMENT & STRAITS SETTLEMENTS BLUE BOOK (1901). " +
    "Returns for the Town Division record 17,640 licensed jinrikisha pullers operating in day and night shifts across Kreta Ayer, Tanjong Pagar, and Rochor. " +
    "Pullers rarely own their vehicles; depot keepers collect a fixed shift hire of 25 Straits cents in advance before the puller retains any fare. " +
    "Gross daily receipts average 85 to 95 cents on dry days, falling below 60 cents during monsoon squalls. " +
    "Wholesale No. 2 Siam rice stands at 5.5 cents per kati; a manual puller requires at least two katis of rice plus salted fish, fuel, and tea, costing 32 to 38 cents daily. " +
    "Following the 1888 Verandah Riots, municipal notices continued to restrict five-foot-way hawking and street sleeping without altering depot shift hours.";

  const doc2Text =
    "PROF. W. J. SIMPSON — REPORT ON THE SANITARY CONDITION OF SINGAPORE (LONDON: WATERLOW & SONS, 1907). " +
    "Inspection of Kreta Ayer and Chinatown shophouses reveals deep, narrow brick tenements built back-to-back without rear service lanes. " +
    "Upper floors are partitioned by wooden boards into windowless cubicles measuring roughly 7 ft by 6 ft, each holding two to four coolies in bunked tiers or day-night bed shifts. " +
    "Earlier 1899 municipal health minutes attributed high phthisis and beriberi mortality chiefly to 'voluntary coolie congregation and indifference to ventilation'. " +
    "Direct house-to-house measurements refute that view: overcrowding is structurally enforced by high urban ground rents and lack of back-lane light shafts. " +
    "The 1907 sanitary recommendations propose opening back lanes and demolishing interior cubicles, noting that clearances without low-rent replacement near workplaces risk pushing displaced tenants into adjacent alleys.";

  const doc3Text =
    "CORONER'S INQUEST & KRETA AYER TENANCY DEPOSITION SUMMARY (SAGO LANE / SMITH STREET, 1901; CF. WARREN, RICKSHAW COOLIE). " +
    "Witnesses from the Henghua kongsi lodging house at Sago Lane depose that a shared plank-cubicle berth costs $2.10 per month (7 cents/day), paid strictly on the first of the lunar month. " +
    "Day-shift vehicles must be collected from the Victoria Street / Kreta Ayer depot at 5:30 AM and returned by 5:30 PM; living further than 12 minutes' walk forfeits the shift queue to another puller. " +
    "When municipal inspectors cleared five-foot-way sleeping mats in 1901 without lowering depot hire or providing nearby dormitories, surviving pullers paid 35% more for remaining interior berths and cut midday rice rations to avoid default.";

  const docs: ArchivalDocument[] = [
    {
      id: "sg-doc-municipal-1901",
      title: "Straits Settlements Blue Book & Jinrikisha Dept Returns (1901)",
      shelfmark: "CO 275 / SSBB 1901, Town Division Tables",
      archiveName: "National Archives of Singapore / Colonial Office Records",
      sourceUrl: "https://www.nlb.gov.sg/main/article-detail?cmsuuid=27d04e05-03f3-4d28-8087-c73e29199c62",
      recordedAt: "1901-12-31",
      validFrom: "1901-01-01",
      validTo: "1901-12-31",
      sourceType: "municipal-register",
      authorPerspective: "Colonial Municipal Registrar & Jinrikisha Licensing Office",
      structuralBiasNote: "Tracks licensed vehicles and official averages accurately, but undercounts unlicensed sub-renters, off-book secret-society levies, and days lost to fever or monsoon rain.",
      physicalCondition: {
        degradationSummary: "Letterpress tabular folio with damp-stained right margin and smudged cent numerals.",
        restorationNote: "RealHDR tone-curve lifts foxed iron-gall contrast while preserving bleed artifacts around '25' vs '75'.",
        inkFading: 0.42,
        stainLevel: 0.35,
      },
      text: doc1Text,
      passages: [
        makePassage(doc1Text, "sg-p1-hire", "Fixed daily rickshaw hire (25 cents upfront)", "depot keepers collect a fixed shift hire of 25 Straits cents in advance before the puller retains any fare.", "official-aggregate"),
        makePassage(doc1Text, "sg-p2-fares", "Gross daily fares & monsoon volatility", "Gross daily receipts average 85 to 95 cents on dry days, falling below 60 cents during monsoon squalls.", "official-aggregate"),
        makePassage(doc1Text, "sg-p3-rice", "Daily subsistence rice & food floor", "a manual puller requires at least two katis of rice plus salted fish, fuel, and tea, costing 32 to 38 cents daily.", "direct-observation"),
      ],
      extractions: [
        {
          id: "sg-ex-hire",
          fieldName: "Fixed Shift Rickshaw Hire",
          unit: "Straits cents/day",
          bbox: [14, 34, 72, 16],
          magnifiedSnippet: "…fixed shift hire of [ 25 ] Straits cents in advance (smudged serif on '2' mimics '7' at 150 dpi)…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "25 cents", confidence: 0.64 },
            { model: "VLM-B (Gemini-Vision)", value: "25 cents", confidence: 0.68 },
            { model: "VLM-C (InternVL)", value: "75 cents", confidence: 0.61 },
            { model: "VLM-D (Pixtral)", value: "25 cents", confidence: 0.58 },
            { model: "VLM-E (Llama-Vision)", value: "75 cents", confidence: 0.55 },
          ],
          groundTruthValue: "25 cents",
          candidateOptions: ["15 cents", "25 cents", "75 cents"],
          ambiguityReason: "Foxing stain across top loop of '2' splits the 5-VLM ensemble 3–2 between '25 cents' and '75 cents'.",
          passageId: "sg-p1-hire",
        },
        {
          id: "sg-ex-food",
          fieldName: "Daily Subsistence Food Cost",
          unit: "Straits cents/day",
          bbox: [12, 62, 76, 14],
          magnifiedSnippet: "…two katis of rice plus salted fish, fuel, and tea, costing 32 to 38 cents daily…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "32–38 cents", confidence: 0.94 },
            { model: "VLM-B (Gemini-Vision)", value: "32–38 cents", confidence: 0.96 },
            { model: "VLM-C (InternVL)", value: "32–38 cents", confidence: 0.92 },
            { model: "VLM-D (Pixtral)", value: "32–38 cents", confidence: 0.95 },
            { model: "VLM-E (Llama-Vision)", value: "32–38 cents", confidence: 0.91 },
          ],
          groundTruthValue: "32–38 cents",
          candidateOptions: ["18–22 cents", "32–38 cents", "55–60 cents"],
          ambiguityReason: "Clean typeset line; unanimous 5/5 ensemble agreement auto-accepted.",
          passageId: "sg-p3-rice",
        },
      ],
    },
    {
      id: "sg-doc-simpson-1907",
      title: "W. J. Simpson — Report on the Sanitary Condition of Singapore (1907)",
      shelfmark: "CO 273 / Simpson 1907, pp. 18–34",
      archiveName: "Colonial Office / NUS Libraries Digital Archive",
      sourceUrl: "https://libportal.nus.edu.sg/",
      recordedAt: "1907-06-15",
      validFrom: "1906-06-01",
      validTo: "1912-12-31",
      sourceType: "sanitary-report",
      authorPerspective: "Professor of Hygiene, King's College London (commissioned colonial sanitary expert)",
      structuralBiasNote: "Meticulous physical measurements of cubicles and mortality, yet frames Chinatown primarily through British sanitary-engineering norms rather than coolie remittance obligations.",
      physicalCondition: {
        degradationSummary: "Fold-creased imperial quarto with darkened crease across cubicle dimension line.",
        restorationNote: "RealHDR de-shadows gutter fold without flattening original paper grain.",
        inkFading: 0.31,
        stainLevel: 0.28,
      },
      text: doc2Text,
      passages: [
        makePassage(doc2Text, "sg-p4-cubicles", "Windowless 7×6 ft cubicle subdivision", "wooden boards into windowless cubicles measuring roughly 7 ft by 6 ft, each holding two to four coolies in bunked tiers or day-night bed shifts.", "direct-observation"),
        makePassage(doc2Text, "sg-p5-retracted-1899", "Retracted 1899 'voluntary congregation' thesis", "Earlier 1899 municipal health minutes attributed high phthisis and beriberi mortality chiefly to 'voluntary coolie congregation and indifference to ventilation'.", "retracted-claim"),
        makePassage(doc2Text, "sg-p6-1907-clearances", "1907 back-lane demolition & displacement warning", "The 1907 sanitary recommendations propose opening back lanes and demolishing interior cubicles, noting that clearances without low-rent replacement near workplaces risk pushing displaced tenants into adjacent alleys.", "statutory-rule"),
      ],
      extractions: [
        {
          id: "sg-ex-cubicle",
          fieldName: "Standard Interior Cubicle Footprint",
          unit: "feet",
          bbox: [18, 38, 66, 15],
          magnifiedSnippet: "…windowless cubicles measuring roughly [ 7 ft by 6 ft ], each holding two to four coolies…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "7 ft × 6 ft", confidence: 0.66 },
            { model: "VLM-B (Gemini-Vision)", value: "7 ft × 6 ft", confidence: 0.62 },
            { model: "VLM-C (InternVL)", value: "1 ft × 6 ft", confidence: 0.59 },
            { model: "VLM-D (Pixtral)", value: "7 ft × 8 ft", confidence: 0.57 },
            { model: "VLM-E (Llama-Vision)", value: "7 ft × 6 ft", confidence: 0.63 },
          ],
          groundTruthValue: "7 ft × 6 ft",
          candidateOptions: ["1 ft × 6 ft", "7 ft × 6 ft", "7 ft × 8 ft"],
          ambiguityReason: "Vertical crease cuts across '7' and ink spot closes '6' into '8'; ensemble drops below τ=0.78 and routes to historian.",
          passageId: "sg-p4-cubicles",
        },
      ],
    },
    {
      id: "sg-doc-coroner-1901",
      title: "Kreta Ayer Tenancy & Shift-Handover Deposition Summary (1901)",
      shelfmark: "AD 044 / Coroner's Inquests & Warren (1986) Ch. 4–6",
      archiveName: "Singapore Coroner's Records / Social History Corpus",
      sourceUrl: "https://www.nlb.gov.sg/main/article-detail?cmsuuid=27d04e05-03f3-4d28-8087-c73e29199c62",
      recordedAt: "1901-09-14",
      validFrom: "1900-01-01",
      validTo: "1905-12-31",
      sourceType: "coroner-inquest",
      authorPerspective: "Sworn depositions from Henghua lodging-house mates and pullers recorded through court interpreters",
      structuralBiasNote: "Captures lived constraints invisible in colonial policy memos, though mediated by court translation and filtered toward fatal or disputed incidents.",
      physicalCondition: {
        degradationSummary: "Hand-copied foolscap docket with crisp clerks' ledger figures.",
        restorationNote: "High legibility; minimal restoration needed.",
        inkFading: 0.18,
        stainLevel: 0.14,
      },
      text: doc3Text,
      passages: [
        makePassage(doc3Text, "sg-p7-radius", "5:30 AM depot shift handover & 12-min walk lock", "Day-shift vehicles must be collected from the Victoria Street / Kreta Ayer depot at 5:30 AM and returned by 5:30 PM; living further than 12 minutes' walk forfeits the shift queue to another puller.", "anomaly-evidence"),
        makePassage(doc3Text, "sg-p8-displacement", "1901 clearance rent spike & calorie compression", "When municipal inspectors cleared five-foot-way sleeping mats in 1901 without lowering depot hire or providing nearby dormitories, surviving pullers paid 35% more for remaining interior berths and cut midday rice rations to avoid default.", "anomaly-evidence"),
      ],
      extractions: [
        {
          id: "sg-ex-berth",
          fieldName: "Monthly Shared Cubicle Berth Rent",
          unit: "Straits dollars/month",
          bbox: [14, 24, 70, 14],
          magnifiedSnippet: "…shared plank-cubicle berth costs $2.10 per month (7 cents/day)…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "$2.10/mo (7¢/day)", confidence: 0.93 },
            { model: "VLM-B (Gemini-Vision)", value: "$2.10/mo (7¢/day)", confidence: 0.95 },
            { model: "VLM-C (InternVL)", value: "$2.10/mo (7¢/day)", confidence: 0.91 },
            { model: "VLM-D (Pixtral)", value: "$2.10/mo (7¢/day)", confidence: 0.92 },
            { model: "VLM-E (Llama-Vision)", value: "$2.10/mo (7¢/day)", confidence: 0.90 },
          ],
          groundTruthValue: "$2.10/mo (7¢/day)",
          candidateOptions: ["$0.90/mo (3¢/day)", "$2.10/mo (7¢/day)", "$4.50/mo (15¢/day)"],
          ambiguityReason: "Unanimous 5/5 ensemble agreement; auto-accepted.",
          passageId: "sg-p7-radius",
        },
      ],
    },
  ];

  return {
    schemaVersion: "1.0.0",
    id: "sg-kreta-ayer-1901",
    title: "Singapore, 1901–1907: Kreta Ayer Shophouse & Rickshaw Coolie",
    subtitle: "Why municipal cubicle clearances failed to free working-class budgets in colonial Chinatown",
    domain: "social-history",
    eraLabel: "1901–1907",
    locationLabel: "Kreta Ayer, Singapore",
    focalQuestion: "Why did rickshaw pullers keep crowding into windowless 7×6 ft Kreta Ayer cubicles even after colonial authorities condemned them as lethal?",
    currency: { code: "SSD", symbol: "¢", unitLabel: "Straits cents", decimals: 1 },
    documents: docs,
    initialLedger: [
      {
        id: "sg-f1-hire",
        subject: "Kreta Ayer jinrikisha puller",
        predicate: "pays_upfront_shift_hire",
        object: "25 Straits cents/day before keeping fares",
        validFrom: "1901-01-01",
        validTo: "1905-12-31",
        recordedAt: "1901-12-31",
        passageId: "sg-p1-hire",
        documentId: "sg-doc-municipal-1901",
        confidence: 0.94,
        eraTag: "1901-baseline",
      },
      {
        id: "sg-f2-food",
        subject: "Manual rickshaw puller",
        predicate: "requires_daily_subsistence_floor",
        object: "32–38 Straits cents/day (≥2 katis rice + fish/fuel)",
        validFrom: "1901-01-01",
        validTo: "1905-12-31",
        recordedAt: "1901-12-31",
        passageId: "sg-p3-rice",
        documentId: "sg-doc-municipal-1901",
        confidence: 0.95,
        eraTag: "1901-baseline",
      },
      {
        id: "sg-f3-retracted",
        subject: "1899 Municipal Health Minutes",
        predicate: "attributes_mortality_to",
        object: "voluntary coolie congregation and indifference to ventilation",
        validFrom: "1899-01-01",
        validTo: "1906-05-31",
        recordedAt: "1899-07-01",
        retractedAt: "1907-06-15",
        retractedBy: "Prof. W. J. Simpson (1907 Sanitary Report)",
        retractionReason: "Refuted by structural rent & shophouse geometry survey showing back-to-back architecture and rent barriers forced crowding.",
        passageId: "sg-p5-retracted-1899",
        documentId: "sg-doc-simpson-1907",
        confidence: 0.2,
        eraTag: "1899-retracted",
      },
      {
        id: "sg-f4-simpson-bylaw",
        subject: "Simpson 1907 Sanitary Recommendations",
        predicate: "proposes_back_lane_and_cubicle_demolition",
        object: "mandatory rear lanes and cubicle removal across Chinatown",
        validFrom: "1907-06-15",
        validTo: "1912-12-31",
        recordedAt: "1907-06-15",
        passageId: "sg-p6-1907-clearances",
        documentId: "sg-doc-simpson-1907",
        confidence: 0.97,
        eraTag: "1907-reform",
      },
      {
        id: "sg-f5-radius",
        subject: "Day-shift rickshaw puller",
        predicate: "bound_to_depot_walk_radius",
        object: "≤12 minutes' walk for 5:30 AM shift queue",
        validFrom: "1900-01-01",
        validTo: "1905-12-31",
        recordedAt: "1901-09-14",
        passageId: "sg-p7-radius",
        documentId: "sg-doc-coroner-1901",
        confidence: 0.93,
        eraTag: "1901-baseline",
      },
      {
        id: "sg-f6-displacement",
        subject: "1901 five-foot-way clearance",
        predicate: "induced_rent_and_calorie_compression",
        object: "+35% interior berth rent and reduced midday rice rations",
        validFrom: "1901-01-01",
        validTo: "1903-12-31",
        recordedAt: "1901-09-14",
        passageId: "sg-p8-displacement",
        documentId: "sg-doc-coroner-1901",
        confidence: 0.92,
        eraTag: "1901-baseline",
      },
    ],
    claimPrompts: [
      {
        id: "sg-c1",
        statement: "A Kreta Ayer puller's daily survival budget was tightly constrained before he earned a single cent of profit because fixed vehicle hire and rice floors absorbed over 60% of dry-day receipts.",
        targetYear: 1901,
        supportingPassageIds: ["sg-p1-hire", "sg-p3-rice"],
        contradictingPassageIds: [],
        hasTemporalViolation: false,
        explanation: "Both the 1901 Jinrikisha return (25¢ upfront hire) and the 1901 subsistence food floor (32–38¢/day) hold strictly during 1901 and together claim 57–63¢ before shelter or remittances.",
      },
      {
        id: "sg-c2",
        statement: "In 1901, the Simpson 1907 back-lane demolition ordinance directly forced Kreta Ayer shophouses to remove interior wooden cubicles.",
        targetYear: 1901,
        supportingPassageIds: [],
        contradictingPassageIds: ["sg-p6-1907-clearances", "sg-p8-displacement"],
        hasTemporalViolation: true,
        temporalViolationKind: "anachronism",
        explanation: "Allen-interval anachronism: Simpson's report was published in June 1907 (strictly AFTER 1901). The 1901 enforcement wave targeted five-foot-way sleeping mats, not Simpson's later back-lane demolitions.",
      },
      {
        id: "sg-c3",
        statement: "High pulmonary mortality in 1901 Chinatown occurred chiefly because pullers voluntarily preferred crowded cubicles over ventilation.",
        targetYear: 1901,
        supportingPassageIds: [],
        contradictingPassageIds: ["sg-p5-retracted-1899", "sg-p7-radius"],
        hasTemporalViolation: true,
        temporalViolationKind: "retracted-source",
        explanation: "Relies on the 1899 municipal assumption formally retracted in Simpson (1907) and contradicted by the 5:30 AM 12-minute depot walk-radius constraint.",
      },
    ],
    hegelArc: {
      initialAssumption: {
        id: "sg-h0",
        title: "Pure Sanitary-Enforcement Thesis",
        statement: "Demolishing illegal wooden cubicles and clearing five-foot-way sleepers directly lowers disease and improves working-class welfare.",
        originalDomain: "All congested urban districts in colonial Singapore (1899–1907)",
        explainedFactIds: ["sg-f1-hire", "sg-f2-food"],
      },
      anomalyPassageId: "sg-p8-displacement",
      anomalySummary: "When 1901 clearances removed cheap five-foot-way sleeping spots without cutting fixed depot hire or building near-depot housing, berth rents jumped +35% and pullers cut rice calories rather than moving to cheaper outskirts (which would lose their 5:30 AM shift queue).",
      sublationOptions: [
        {
          id: "sg-sub-discard",
          label: "Discard sanitation entirely as harmful",
          narrowedOldDomain: "None (sanitary ventilation has zero benefit)",
          liftedInvariant: "All municipal regulation harms workers",
          newStatement: "Sanitary codes never improve urban health and should be abolished.",
          newlyExplainedFactIds: ["sg-f6-displacement"],
          preservesOldDomain: false,
          critique: "Fails Hegel-Machine preservation: it throws away real physiological gains from light/ventilation instead of narrowing the domain where clearance works.",
        },
        {
          id: "sg-sub-narrow",
          label: "Narrow sanitary clearance to rent-and-radius-matched supply",
          narrowedOldDomain: "Districts where ventilated replacement housing is supplied within the 12-min shift-handover radius at non-increasing rent",
          liftedInvariant: "Coupled budget + time-geography equilibrium (fixed tool hire + calorie floor + shift proximity)",
          newStatement: "Sanitary demolition improves welfare only when paired with replacement shelter inside the worker's time-geography radius at constant rent; otherwise it triggers rent spikes and caloric compression.",
          newlyExplainedFactIds: ["sg-f4-simpson-bylaw", "sg-f5-radius", "sg-f6-displacement"],
          preservesOldDomain: true,
          critique: "Valid Hegelian sublation: preserves the physiological truth of ventilation within its narrowed domain while lifting the coupled budget-and-radius mechanism to explain the 1901 displacement anomaly.",
        },
        {
          id: "sg-sub-cultural",
          label: "Attribute persistence to fixed cultural preferences",
          narrowedOldDomain: "Non-immigrant districts only",
          liftedInvariant: "Cultural norms override prices",
          newStatement: "Pullers stayed in cubicles purely out of clan habit regardless of rent or shift timing.",
          newlyExplainedFactIds: [],
          preservesOldDomain: false,
          critique: "Reverts to the retracted 1899 bias and fails to explain why rents jumped +35% or why 5:30 AM queue proximity mattered.",
        },
      ],
      correctSublationId: "sg-sub-narrow",
    },
    spatialModel: {
      blockTitle: "Kreta Ayer Shophouse Row & Rickshaw Depot (Sago Lane / Smith St)",
      mapAttribution: "Reconstructed from 1893/1903 Singapore Municipal Survey street-block footprints & Simpson (1907) shophouse cross-sections",
      eras: [
        { id: "era-1901", label: "1901 Pre-Reform Baseline", year: 1901, summary: "Back-to-back brick shophouses subdivided into windowless 7×6 ft cubicles within 6 min walk of the depot." },
        { id: "era-1907", label: "1907 Clearance (No Subsidy)", year: 1907, summary: "Veranda & front-cubicle clearances reduce legal berth supply inside the depot radius, spiking remaining alley rents." },
      ],
      parcels: [
        {
          id: "sg-lot-depot",
          label: "Victoria / Kreta Ayer Rickshaw Depot",
          kind: "depot",
          x: 40, y: 60, w: 230, h: 170,
          geometryStatus: "documented-intact",
          sourceCitation: "1901 Jinrikisha Dept Register & Municipal Survey",
          eraStates: [
            { eraId: "era-1901", occupants: 140, metricValue: 25, metricLabel: "¢/day upfront hire", conditionTag: "baseline", summary: "5:30 AM shift handover queue; fixed 25¢ hire collected upfront." },
            { eraId: "era-1907", occupants: 155, metricValue: 28, metricLabel: "¢/day upfront hire", conditionTag: "stressed", summary: "Higher license fees pass through to shift hire while handover time stays rigid." },
          ],
        },
        {
          id: "sg-lot-shophouse-a",
          label: "Sago Lane Kongsi Shophouse (Cubicles)",
          kind: "residential",
          x: 310, y: 60, w: 280, h: 170,
          geometryStatus: "documented-intact",
          sourceCitation: "Simpson 1907 Plate IV; 1901 Coroner Deposition",
          eraStates: [
            { eraId: "era-1901", occupants: 42, metricValue: 7.0, metricLabel: "¢/day berth rent", conditionTag: "stressed", summary: "14 wooden cubicles (7×6 ft); 6-min walk to depot." },
            { eraId: "era-1907", occupants: 26, metricValue: 9.5, metricLabel: "¢/day berth rent", conditionTag: "reformed", summary: "Partition removal opens airflow, but remaining berths cost +35%." },
          ],
        },
        {
          id: "sg-lot-fivefoot",
          label: "Smith St Five-Foot Way Corridor",
          kind: "street-corridor",
          x: 310, y: 250, w: 620, h: 70,
          geometryStatus: "documented-intact",
          sourceCitation: "Municipal Ordinance 1896 & 1888 Verandah Files",
          eraStates: [
            { eraId: "era-1901", occupants: 28, metricValue: 2.0, metricLabel: "¢/day mat fee", conditionTag: "stressed", summary: "Overflow night sleeping mats and hawker porridge stalls." },
            { eraId: "era-1907", occupants: 4, metricValue: 0, metricLabel: "cleared (fined)", conditionTag: "acute-risk", summary: "Enforced veranda clearance removes lowest-cost buffer shelter." },
          ],
        },
        {
          id: "sg-lot-backlane",
          label: "Rear Back-Lane Alley (Inferred Overflow)",
          kind: "residential",
          x: 630, y: 60, w: 300, h: 170,
          geometryStatus: "reconstructed-inferred",
          sourceCitation: "Inferred interior spillover from Simpson 1907 displacement note",
          eraStates: [
            { eraId: "era-1901", occupants: 30, metricValue: 6.5, metricLabel: "¢/day bunk rent", conditionTag: "stressed", summary: "Unventilated rear lean-to bunks sharing a single standpipe." },
            { eraId: "era-1907", occupants: 54, metricValue: 9.0, metricLabel: "¢/day bunk rent", conditionTag: "acute-risk", summary: "Displaced pullers double-shift bunks inside the 12-min walk zone." },
          ],
        },
        {
          id: "sg-lot-suburb",
          label: "Outlying Geylang / Serangoon Fringes",
          kind: "residential",
          x: 40, y: 360, w: 890, h: 140,
          geometryStatus: "reconstructed-inferred",
          sourceCitation: "Time-geography boundary model (>25 min walk to depot)",
          eraStates: [
            { eraId: "era-1901", occupants: 8, metricValue: 4.0, metricLabel: "¢/day rent (28 min walk)", conditionTag: "baseline", summary: "Cheaper airy rooms, but too distant for the 5:30 AM depot queue." },
            { eraId: "era-1907", occupants: 14, metricValue: 4.5, metricLabel: "¢/day rent (28 min walk)", conditionTag: "baseline", summary: "Still inaccessible without morning tram subsidy or decentralized depots." },
          ],
        },
      ],
      changeQueries: [
        {
          id: "sg-q1-spillover",
          query: "Where did displaced sleepers concentrate after five-foot-way and front-cubicle clearances?",
          targetParcelIds: ["sg-lot-fivefoot", "sg-lot-shophouse-a", "sg-lot-backlane"],
          epochFrom: "era-1901",
          epochTo: "era-1907",
          explanation: "Clearing 24 sleepers from the Smith St five-foot way and 16 from Sago Lane front cubicles drove +24 overflow occupants into the adjacent Rear Back-Lane Alley (reconstructed spillover) rather than outlying fringes, because the 5:30 AM depot radius stayed binding.",
        },
        {
          id: "sg-q2-rent",
          query: "Which parcels experienced the steepest shelter-cost shock between 1901 and 1907?",
          targetParcelIds: ["sg-lot-shophouse-a", "sg-lot-backlane"],
          epochFrom: "era-1901",
          epochTo: "era-1907",
          explanation: "Both Sago Lane cubicles (+35.7%, 7.0¢→9.5¢/day) and Rear Back-Lane bunks (+38.5%, 6.5¢→9.0¢/day) absorbed the scarcity premium inside the 12-minute depot radius.",
        },
      ],
      defaultSeed: 19010914,
      horizonDays: 30,
      levers: [
        {
          id: "hire_cents",
          label: "Daily Rickshaw Hire",
          unit: "¢/day",
          min: 10, max: 40, step: 5, defaultValue: 25,
          historicalReferenceNote: "1901 baseline: 25 Straits cents/day paid upfront to depot keeper.",
        },
        {
          id: "rice_shock_pct",
          label: "Rice & Food Price Shock",
          unit: "%",
          min: -20, max: 50, step: 5, defaultValue: 0,
          historicalReferenceNote: "0% = 1901 baseline (35¢/day); +30% mirrors regional monsoon harvest spike.",
        },
        {
          id: "clearance_rent_shock_pct",
          label: "Uncompensated Clearance Rent Shock",
          unit: "%",
          min: -30, max: 60, step: 5, defaultValue: 0,
          historicalReferenceNote: "+35% reproduces the 1901 five-foot-way clearance rent jump; -25% models subsidized near-depot dormitories.",
        },
      ],
      agentArchetypes: [
        {
          id: "sg-arch-day",
          name: "Day-Shift Cubicle Pullers (Sago Lane)",
          parcelId: "sg-lot-shophouse-a",
          count: 42,
          baseIncomePerDay: 85,
          baseFixedCostPerDay: 25,
          baseShelterCostPerDay: 7,
          baseSubsistenceCostPerDay: 35,
          baseRiskExposure: 0.012,
          calorieFloor: 2400,
          baseCaloriesPerDay: 2650,
          walkRadiusMinutes: 6,
          leverEffects: [
            { leverId: "hire_cents", target: "fixedCost", coefficient: 1.0 },
            { leverId: "rice_shock_pct", target: "subsistenceCost", coefficient: 0.35 },
            { leverId: "clearance_rent_shock_pct", target: "shelterCost", coefficient: 0.07 },
            { leverId: "clearance_rent_shock_pct", target: "riskExposure", coefficient: 0.0004 },
          ],
        },
        {
          id: "sg-arch-night",
          name: "Night-Shift / Monsoon Marginal Pullers (Back-Lane)",
          parcelId: "sg-lot-backlane",
          count: 30,
          baseIncomePerDay: 68,
          baseFixedCostPerDay: 25,
          baseShelterCostPerDay: 6.5,
          baseSubsistenceCostPerDay: 34,
          baseRiskExposure: 0.022,
          calorieFloor: 2400,
          baseCaloriesPerDay: 2420,
          walkRadiusMinutes: 9,
          leverEffects: [
            { leverId: "hire_cents", target: "fixedCost", coefficient: 1.0 },
            { leverId: "rice_shock_pct", target: "subsistenceCost", coefficient: 0.34 },
            { leverId: "clearance_rent_shock_pct", target: "shelterCost", coefficient: 0.085 },
            { leverId: "clearance_rent_shock_pct", target: "riskExposure", coefficient: 0.0007 },
          ],
        },
      ],
      conservationLaws: [
        {
          id: "sg-law-calorie",
          name: "Manual-Labour Caloric Floor",
          formulaDescription: "Daily caloric intake after fixed hire & rent must meet ≥ 2,400 kcal/day for 12-hour hauling.",
          thresholdLabel: "≥ 2,400 kcal/day",
          criticalValue: 2400,
          comparator: ">=",
          unit: "kcal/day",
        },
        {
          id: "sg-law-walk",
          name: "5:30 AM Depot Time-Geography Radius",
          formulaDescription: "Mean walking commute from berth to depot must stay ≤ 12 min to hold shift queue priority.",
          thresholdLabel: "≤ 12 min",
          criticalValue: 12,
          comparator: "<=",
          unit: "min",
        },
        {
          id: "sg-law-deficit",
          name: "Household Solvency Ceiling",
          formulaDescription: "Fraction of household-days in budget or caloric deficit stays ≤ 25% under stable equilibrium.",
          thresholdLabel: "≤ 25% deficit-days",
          criticalValue: 25,
          comparator: "<=",
          unit: "%",
        },
      ],
    },
    docentEntries: [
      {
        id: "sg-docent-1",
        queryType: "define",
        label: "What is a five-foot way (kaki lima) and why did clearing it matter?",
        noviceAnswer: "A covered ground-floor arcade in front of shophouses mandated since Raffles's 1822 Town Plan. For pullers, it served as overflow sleeping space and cheap food stalls.",
        practitionerAnswer: "Under Singapore's shophouse ordinance, the five-foot way was legally public thoroughfare yet functionally an elastic rent buffer for informal hawkers and night sleepers; clearing it removed the cheapest substitute shelter near depots.",
        specialistAnswer: "Yeoh (1996) documents how municipal enforcement of veranda obstruction bylaws clashed directly with Chinatown's informal labour geography, culminating in the 1888 Verandah Riots and recurring 1901–1907 rent pass-through shocks.",
        citedPassageIds: ["sg-p8-displacement"],
      },
      {
        id: "sg-docent-2",
        queryType: "bias",
        label: "What blind spots exist in colonial sanitary vs. municipal licensing records?",
        noviceAnswer: "Official registers count licensed vehicles and rooms, but miss unwritten fees, monsoon idle days, and how tired workers felt.",
        practitionerAnswer: "Licensing averages hide variance (monsoon drops below 60¢/day) and secret-society exactions, while sanitary reports measure air volume without accounting for fixed tool-rental extraction.",
        specialistAnswer: "Cross-referencing CO 275 aggregate series against Coroner's Inquests exposes survivor and institutional bias: colonial officials interpreted spatial clustering as cultural preference ('voluntary congregation') until budget-and-radius constraints were reconstructed.",
        citedPassageIds: ["sg-p2-fares", "sg-p5-retracted-1899", "sg-p7-radius"],
      },
      {
        id: "sg-docent-3",
        queryType: "counter-evidence",
        label: "What archival evidence breaks the 'cultural preference for crowding' claim?",
        noviceAnswer: "The 1901 depositions show pullers had to live within 12 minutes' walk of the depot for the 5:30 AM queue, and when street mats were cleared, berth rents jumped 35%.",
        practitionerAnswer: "Three converging facts break the preference thesis: rigid 5:30 AM depot shift handovers, 25¢ fixed upfront hire compressing disposable cash, and Simpson's own 1907 admission that clearances without nearby low-rent housing displace tenants into adjacent alleys.",
        specialistAnswer: "Combine sg-p7-radius (binding spatial constraint), sg-p1-hire (regressive fixed cost), and sg-p6-1907-clearances (Simpson's structural rebuttal of the 1899 minutes) to establish a classic constrained-optimization equilibrium.",
        citedPassageIds: ["sg-p1-hire", "sg-p6-1907-clearances", "sg-p7-radius"],
      },
      {
        id: "sg-docent-4",
        queryType: "challenge",
        label: "Challenge my hypothesis: Wouldn't cutting rickshaw hire alone fix tuberculosis?",
        noviceAnswer: "Lower hire improves food and cash, but windowless back-to-back shophouses still trap bad air unless housing design also improves.",
        practitionerAnswer: "Cutting hire relieves caloric stress and debt, yet without rear-lane ventilation (Simpson's physical finding) airborne transmission persists—hence the Hegelian synthesis requires BOTH physical ventilation AND preserved rent/radius affordability.",
        specialistAnswer: "Test this directly in Stage 4: lowering hire_cents to 15¢ satisfies the caloric law, whereas uncompensated clearance_rent_shock_pct = +35% breaks solvency even at lower food prices.",
        citedPassageIds: ["sg-p4-cubicles", "sg-p6-1907-clearances"],
      },
    ],
    transferProbes: [
      {
        id: "sg-tr-1",
        skill: "sourcing",
        unseenExcerptTitle: "London Dock Company Superintendent's Memo (Aug 1889)",
        unseenExcerptSource: "Port of London Authority Archive, Dock Strike Papers (1889)",
        unseenExcerptDate: "1889-08-22",
        unseenExcerptText: "The casual labourers at the dock gates earn fivepence per hour, a generous rate; their distress is due solely to irregular attendance and refusal to reside in cheaper suburbs east of Stratford.",
        question: "Applying the exact sourcing & time-geography lens from Kreta Ayer, what critical omission makes this employer memo unreliable as a standalone explanation?",
        options: [
          {
            id: "a",
            text: "It ignores whether daily 6:00 AM 'call-on' gate selection forced casual dockers to live within walking distance of the gates and omits how many hours per week they actually secured.",
            isCorrect: true,
            feedback: "Exact structural transfer! Like Singapore's 5:30 AM rickshaw depot queue, hourly rates hide unpaid waiting time and binding morning walk-radius constraints.",
          },
          {
            id: "b",
            text: "It was written in London rather than Singapore, so urban labour economics cannot be compared across cities.",
            isCorrect: false,
            feedback: "Cross-regional structural comparison is valid; the flaw is the author's employer perspective omitting hours worked and call-on geography.",
          },
          {
            id: "c",
            text: "Fivepence per hour was clearly a clerical typo for fifty pence.",
            isCorrect: false,
            feedback: "Fivepence/hour (the famous 'docker's tanner' strike demanded sixpence) was historically accurate—the distortion is framing hourly rate as steady income.",
          },
        ],
      },
      {
        id: "sg-tr-2",
        skill: "anachronism",
        unseenExcerptTitle: "Student Essay Draft on 1903 Chinatown Housing",
        unseenExcerptSource: "Synthetic Draft Audit",
        unseenExcerptDate: "1903-04-10",
        unseenExcerptText: "In 1903, Kreta Ayer rickshaw pullers relocated into modern flats built by the Singapore Improvement Trust (SIT) after the 1927 Improvement Ordinance cleared Sago Lane.",
        question: "Which temporal-ledger rule immediately invalidates this passage?",
        options: [
          {
            id: "a",
            text: "Allen-interval anachronism: the Singapore Improvement Trust was established in 1927 (valid_from 1927 > target_year 1903) and could not house 1903 pullers.",
            isCorrect: true,
            feedback: "Correct! Bi-temporal interval checking catches post-dated institutions immediately.",
          },
          {
            id: "b",
            text: "Sago Lane did not exist in 1903.",
            isCorrect: false,
            feedback: "Sago Lane was already a dense Kreta Ayer street in 1903; the error is back-projecting the 1927 SIT.",
          },
          {
            id: "c",
            text: "No rickshaw pullers lived in Chinatown.",
            isCorrect: false,
            feedback: "Kreta Ayer was one of the primary concentrations of rickshaw coolies in Singapore.",
          },
        ],
      },
    ],
    bibliography: [
      {
        id: "sg-bib-1",
        citation: "Simpson, W. J. (1907). Report on the Sanitary Condition of Singapore. London: Waterlow & Sons.",
        archiveOrPublisher: "Colonial Office / NUS Libraries",
        year: 1907,
        url: "https://libportal.nus.edu.sg/",
        provenanceNote: "Primary colonial sanitary engineering survey documenting Kreta Ayer cubicle geometry and mortality.",
      },
      {
        id: "sg-bib-2",
        citation: "Warren, J. F. (1986; repr. 2003). Rickshaw Coolie: A People's History of Singapore, 1880–1940. Singapore: NUS Press.",
        archiveOrPublisher: "Oxford University Press / NUS Press",
        year: 1986,
        url: "https://www.nlb.gov.sg/main/article-detail?cmsuuid=27d04e05-03f3-4d28-8087-c73e29199c62",
        provenanceNote: "Ground-breaking reconstruction from Singapore Coroner's Inquests and Jinrikisha Department records.",
      },
      {
        id: "sg-bib-3",
        citation: "Yeoh, B. S. A. (1996). Contesting Space in Colonial Singapore: Power Relations and the Urban Built Environment. Kuala Lumpur: Oxford University Press.",
        archiveOrPublisher: "Oxford University Press / NUS Press",
        year: 1996,
        url: "https://nuspress.nus.edu.sg/",
        provenanceNote: "Primary analysis of municipal veranda bylaws, 1888 Verandah Riots, and back-lane reforms.",
      },
    ],
  };
}

function buildNycPack(): ScenarioPack {
  const doc1Text =
    "TWELFTH CENSUS OF THE UNITED STATES (JUNE 1900) — MANHATTAN, 10TH WARD, 97 ORCHARD STREET. " +
    "Constructed in 1863 on a standard 25-by-100-foot lot, this five-storey brick tenement divides each floor into four 325-square-foot railroad apartments of three rooms each. " +
    "Census enumerators record multiple households of 7 to 9 persons—parents, children, and paying garment-worker boarders—sharing a single three-room flat with only the front parlour opening onto the street. " +
    "Running water is absent above the backyard hydrant; tenants haul pails up four or five wooden flights, causing lower-floor flats to rent for $12.50/month while hotter top-floor flats rent for $9.50/month.";

  const doc2Text =
    "REPORT OF THE NEW YORK STATE TENEMENT HOUSE COMMISSION OF 1900 (ROBERT W. DE FOREST & LAWRENCE VEILLER, 1901). " +
    "The 1879 'Old Law' Act mandated a window in every room, inspiring architect James E. Ware's 'dumbbell' plan covering 85 to 90 percent of a 25×100 ft lot. " +
    "In 1879 promoters hailed the dumbbell airshaft as a decisive ventilation triumph. " +
    "Room-by-room inspection in 1900 refutes that claim: the narrow 28-inch interior airshafts admit almost no daylight below the top storey, trap foul refuse, and act as vertical chimneys spreading tenement fires. " +
    "Tenants in the 10th Ward spend between 33 and 45 percent of household earnings on rent, forcing families to take in lodgers whenever piecework garment wages dip.";

  const doc3Text =
    "TENEMENT HOUSE ACT OF 1901 ('NEW LAW', ENACTED APRIL 12, 1901) & U.S. COMMISSIONER OF LABOR BUDGET SURVEY (1901). " +
    "Passed on April 12, 1901, the New Law outlawed construction of new dumbbell tenements by mandating wide interior courtyards and private indoor water closets in new buildings. " +
    "Crucially, the Act was not retroactive for existing building footprints: pre-1901 Old Law tenements such as 97 Orchard Street were permitted to remain standing, required only to cut interior transom windows and install one water closet per two families. " +
    "Garment finishers and pushcart households earning $7.50 to $9.50 per week faced $1.50 to $2.00 monthly rent increases as landlords passed renovation outlays onto tenants, driving boarder intake higher.";

  const docs: ArchivalDocument[] = [
    {
      id: "nyc-doc-census-1900",
      title: "1900 U.S. Federal Census — 97 Orchard Street, 10th Ward",
      shelfmark: "NARA T623, Roll 1094, ED 236 (June 1900)",
      archiveName: "U.S. National Archives / Lower East Side Tenement Museum",
      sourceUrl: "https://www.archives.gov/",
      recordedAt: "1900-06-12",
      validFrom: "1900-01-01",
      validTo: "1900-12-31",
      sourceType: "census",
      authorPerspective: "Federal Census Enumerator conducting door-to-door household schedules",
      structuralBiasNote: "Accurate snapshot of June household composition, but misses seasonal garment layoffs and informal night-only lodgers hidden from landlords.",
      physicalCondition: {
        degradationSummary: "Microfilm scan of cursive ledger sheet with ink bleed across apartment square footage and floor rent figures.",
        restorationNote: "RealHDR sharpens faded pencil enumerator annotations without removing original ledger gridlines.",
        inkFading: 0.45,
        stainLevel: 0.25,
      },
      text: doc1Text,
      passages: [
        makePassage(doc1Text, "nyc-p1-flat", "325 sq ft three-room flat with 7–9 residents", "four 325-square-foot railroad apartments of three rooms each. Census enumerators record multiple households of 7 to 9 persons—parents, children, and paying garment-worker boarders—sharing a single three-room flat", "direct-observation"),
        makePassage(doc1Text, "nyc-p2-floor-ladder", "Inverse floor-ladder rent ($12.50 ground vs $9.50 top)", "tenants haul pails up four or five wooden flights, causing lower-floor flats to rent for $12.50/month while hotter top-floor flats rent for $9.50/month.", "direct-observation"),
      ],
      extractions: [
        {
          id: "nyc-ex-rent-top",
          fieldName: "Top-Floor 3-Room Monthly Rent (1900)",
          unit: "USD/month",
          bbox: [15, 72, 74, 15],
          magnifiedSnippet: "…lower-floor flats to rent for $12.50/month while hotter top-floor flats rent for [ $9.50 ]/month…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "$9.50/mo", confidence: 0.65 },
            { model: "VLM-B (Gemini-Vision)", value: "$9.50/mo", confidence: 0.69 },
            { model: "VLM-C (InternVL)", value: "$4.50/mo", confidence: 0.61 },
            { model: "VLM-D (Pixtral)", value: "$9.50/mo", confidence: 0.58 },
            { model: "VLM-E (Llama-Vision)", value: "$4.50/mo", confidence: 0.54 },
          ],
          groundTruthValue: "$9.50/mo",
          candidateOptions: ["$4.50/mo", "$9.50/mo", "$15.50/mo"],
          ambiguityReason: "Open cursive loop on '9' causes 2 of 5 VLMs to misread '$9.50' as '$4.50'; routed to historian.",
          passageId: "nyc-p2-floor-ladder",
        },
      ],
    },
    {
      id: "nyc-doc-commission-1900",
      title: "NY State Tenement House Commission Report (1900)",
      shelfmark: "De Forest & Veiller (1903), Vol. 1, pp. 4–29",
      archiveName: "New York State Legislative Documents / Internet Archive",
      sourceUrl: "https://archive.org/",
      recordedAt: "1901-02-25",
      validFrom: "1879-05-01",
      validTo: "1901-04-11",
      sourceType: "commission-deposition",
      authorPerspective: "Progressive Housing Reformers (De Forest & Veiller) advocating statutory code overhaul",
      structuralBiasNote: "Documents architectural hazards with precision, though highlights worst-case blocks to build legislative momentum.",
      physicalCondition: {
        degradationSummary: "Printed legislative volume with crease across airshaft width numeral.",
        restorationNote: "RealHDR preserves halftone plate detail while lifting '28-inch' numeral contrast.",
        inkFading: 0.28,
        stainLevel: 0.22,
      },
      text: doc2Text,
      passages: [
        makePassage(doc2Text, "nyc-p3-retracted-1879", "Retracted 1879 dumbbell ventilation claim", "In 1879 promoters hailed the dumbbell airshaft as a decisive ventilation triumph.", "retracted-claim"),
        makePassage(doc2Text, "nyc-p4-airshaft", "28-inch dumbbell airshaft failure", "the narrow 28-inch interior airshafts admit almost no daylight below the top storey, trap foul refuse, and act as vertical chimneys spreading tenement fires.", "direct-observation"),
        makePassage(doc2Text, "nyc-p5-rent-share", "33–45% rent share & lodger buffer", "Tenants in the 10th Ward spend between 33 and 45 percent of household earnings on rent, forcing families to take in lodgers whenever piecework garment wages dip.", "official-aggregate"),
      ],
      extractions: [
        {
          id: "nyc-ex-shaft",
          fieldName: "Dumbbell Interior Airshaft Width",
          unit: "inches",
          bbox: [14, 46, 70, 15],
          magnifiedSnippet: "…the narrow [ 28-inch ] interior airshafts admit almost no daylight below the top storey…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "28 inches", confidence: 0.63 },
            { model: "VLM-B (Gemini-Vision)", value: "28 inches", confidence: 0.67 },
            { model: "VLM-C (InternVL)", value: "88 inches", confidence: 0.60 },
            { model: "VLM-D (Pixtral)", value: "28 inches", confidence: 0.59 },
            { model: "VLM-E (Llama-Vision)", value: "23 inches", confidence: 0.56 },
          ],
          groundTruthValue: "28 inches",
          candidateOptions: ["23 inches", "28 inches", "88 inches"],
          ambiguityReason: "Smudged ink speck inside '2' and '8' drops consensus below τ=0.78.",
          passageId: "nyc-p4-airshaft",
        },
        {
          id: "nyc-ex-lot",
          fieldName: "Standard Manhattan Tenement Lot",
          unit: "feet",
          bbox: [12, 18, 72, 14],
          magnifiedSnippet: "…covering 85 to 90 percent of a 25×100 ft lot…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "25×100 ft", confidence: 0.96 },
            { model: "VLM-B (Gemini-Vision)", value: "25×100 ft", confidence: 0.97 },
            { model: "VLM-C (InternVL)", value: "25×100 ft", confidence: 0.95 },
            { model: "VLM-D (Pixtral)", value: "25×100 ft", confidence: 0.94 },
            { model: "VLM-E (Llama-Vision)", value: "25×100 ft", confidence: 0.93 },
          ],
          groundTruthValue: "25×100 ft",
          candidateOptions: ["20×80 ft", "25×100 ft", "50×100 ft"],
          ambiguityReason: "Unanimous 5/5 ensemble agreement; auto-accepted.",
          passageId: "nyc-p4-airshaft",
        },
      ],
    },
    {
      id: "nyc-doc-act-1901",
      title: "Tenement House Act of 1901 ('New Law') & Cost-of-Living Return",
      shelfmark: "Laws of NY 1901, Ch. 334 (Apr 12, 1901) & US BoL 18th Report",
      archiveName: "New York State Archives / U.S. Bureau of Labor",
      sourceUrl: "https://www.loc.gov/",
      recordedAt: "1901-04-12",
      validFrom: "1901-04-12",
      validTo: "1929-12-31",
      sourceType: "statutory-rule" as unknown as ArchivalDocument["sourceType"],
      authorPerspective: "New York State Legislature & Federal Labour Statisticians",
      structuralBiasNote: "Statutes describe legal compliance mandates, not the lag of municipal inspection or informal landlord rent pass-through.",
      physicalCondition: {
        degradationSummary: "Clean statutory session-law print.",
        restorationNote: "Minimal restoration needed.",
        inkFading: 0.14,
        stainLevel: 0.1,
      },
      text: doc3Text,
      passages: [
        makePassage(doc3Text, "nyc-p6-nonretro", "Non-retroactivity of 1901 Act on existing footprints", "Crucially, the Act was not retroactive for existing building footprints: pre-1901 Old Law tenements such as 97 Orchard Street were permitted to remain standing, required only to cut interior transom windows and install one water closet per two families.", "anomaly-evidence"),
        makePassage(doc3Text, "nyc-p7-passthrough", "Rent pass-through & boarder rise after renovation", "Garment finishers and pushcart households earning $7.50 to $9.50 per week faced $1.50 to $2.00 monthly rent increases as landlords passed renovation outlays onto tenants, driving boarder intake higher.", "anomaly-evidence"),
      ],
      extractions: [
        {
          id: "nyc-ex-wage",
          fieldName: "Weekly Garment Household Earnings",
          unit: "USD/week",
          bbox: [14, 64, 72, 14],
          magnifiedSnippet: "…garment finishers and pushcart households earning $7.50 to $9.50 per week…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "$7.50–$9.50/wk", confidence: 0.94 },
            { model: "VLM-B (Gemini-Vision)", value: "$7.50–$9.50/wk", confidence: 0.95 },
            { model: "VLM-C (InternVL)", value: "$7.50–$9.50/wk", confidence: 0.92 },
            { model: "VLM-D (Pixtral)", value: "$7.50–$9.50/wk", confidence: 0.93 },
            { model: "VLM-E (Llama-Vision)", value: "$7.50–$9.50/wk", confidence: 0.91 },
          ],
          groundTruthValue: "$7.50–$9.50/wk",
          candidateOptions: ["$3.00–$4.50/wk", "$7.50–$9.50/wk", "$18.00–$22.00/wk"],
          ambiguityReason: "Unanimous 5/5 ensemble agreement; auto-accepted.",
          passageId: "nyc-p7-passthrough",
        },
      ],
    },
  ];
  // Fix sourceType strictly to allowed union
  (docs[2] as { sourceType: ArchivalDocument["sourceType"] }).sourceType = "statistical-table";

  return {
    schemaVersion: "1.0.0",
    id: "nyc-orchard-1900",
    title: "New York City, 1900–1901: 97 Orchard Street Dumbbell Tenement",
    subtitle: "Why housing laws reshaped new blocks immediately while existing tenements passed costs through to boarders",
    domain: "urban-history",
    eraLabel: "1879–1901",
    locationLabel: "Lower East Side, New York",
    focalQuestion: "Why did two landmark tenement laws (1879 and 1901) leave pre-existing Orchard Street households crowded with boarders for decades?",
    currency: { code: "USD", symbol: "$", unitLabel: "USD", decimals: 2 },
    documents: docs,
    initialLedger: [
      {
        id: "nyc-f1-flat",
        subject: "97 Orchard Street 3-room flat",
        predicate: "houses_residents_in_325_sqft",
        object: "7 to 9 family members and boarders",
        validFrom: "1900-01-01",
        validTo: "1905-12-31",
        recordedAt: "1900-06-12",
        passageId: "nyc-p1-flat",
        documentId: "nyc-doc-census-1900",
        confidence: 0.96,
        eraTag: "1900-baseline",
      },
      {
        id: "nyc-f2-ladder",
        subject: "Pre-1901 tenement rent ladder",
        predicate: "prices_lower_floors_higher",
        object: "$12.50/mo lower vs $9.50/mo top floor due to water hauling",
        validFrom: "1895-01-01",
        validTo: "1901-04-11",
        recordedAt: "1900-06-12",
        passageId: "nyc-p2-floor-ladder",
        documentId: "nyc-doc-census-1900",
        confidence: 0.94,
        eraTag: "1900-baseline",
      },
      {
        id: "nyc-f3-retracted-1879",
        subject: "1879 Dumbbell Airshaft Design",
        predicate: "provides_adequate_room_ventilation",
        object: "hailed as a decisive ventilation triumph on 25×100 ft lots",
        validFrom: "1879-05-01",
        validTo: "1900-12-31",
        recordedAt: "1879-06-01",
        retractedAt: "1901-02-25",
        retractedBy: "NY State Tenement House Commission (De Forest & Veiller)",
        retractionReason: "28-inch shafts failed to bring daylight to lower floors, trapped refuse, and acted as fire flues.",
        passageId: "nyc-p3-retracted-1879",
        documentId: "nyc-doc-commission-1900",
        confidence: 0.15,
        eraTag: "1879-retracted",
      },
      {
        id: "nyc-f4-newlaw",
        subject: "Tenement House Act of 1901",
        predicate: "applies_non_retroactively_to_footprints",
        object: "bars new dumbbells; existing buildings retrofit windows & shared WCs",
        validFrom: "1901-04-12",
        validTo: "1929-12-31",
        recordedAt: "1901-04-12",
        passageId: "nyc-p6-nonretro",
        documentId: "nyc-doc-act-1901",
        confidence: 0.98,
        eraTag: "1901-new-law",
      },
      {
        id: "nyc-f5-passthrough",
        subject: "Post-1901 retrofit outlay",
        predicate: "increases_tenant_rent_and_boarding",
        object: "+$1.50 to $2.00/mo rent pass-through on $7.50–$9.50/wk earnings",
        validFrom: "1901-04-12",
        validTo: "1906-12-31",
        recordedAt: "1901-09-01",
        passageId: "nyc-p7-passthrough",
        documentId: "nyc-doc-act-1901",
        confidence: 0.93,
        eraTag: "1901-new-law",
      },
    ],
    claimPrompts: [
      {
        id: "nyc-c1",
        statement: "In June 1900, upper-floor flats at 97 Orchard Street cost less than ground-floor flats because households had to haul backyard water up four or five flights.",
        targetYear: 1900,
        supportingPassageIds: ["nyc-p2-floor-ladder"],
        contradictingPassageIds: [],
        hasTemporalViolation: false,
        explanation: "Directly corroborated by the June 1900 schedule ($12.50 lower vs $9.50 top) before indoor plumbing retrofits.",
      },
      {
        id: "nyc-c2",
        statement: "During the June 1900 Census, 97 Orchard Street already featured mandatory indoor water closets installed under the Tenement House Act of 1901.",
        targetYear: 1900,
        supportingPassageIds: [],
        contradictingPassageIds: ["nyc-p6-nonretro", "nyc-p2-floor-ladder"],
        hasTemporalViolation: true,
        temporalViolationKind: "anachronism",
        explanation: "Allen-interval anachronism: the New Law was enacted on April 12, 1901—ten months AFTER the June 1900 Census.",
      },
      {
        id: "nyc-c3",
        statement: "The 1879 dumbbell airshaft eliminated tenement darkness and fire risk across the Lower East Side.",
        targetYear: 1900,
        supportingPassageIds: [],
        contradictingPassageIds: ["nyc-p3-retracted-1879", "nyc-p4-airshaft"],
        hasTemporalViolation: true,
        temporalViolationKind: "retracted-source",
        explanation: "Relies on the 1879 promotional claim formally refuted by the 1900 Tenement House Commission's physical measurements.",
      },
    ],
    hegelArc: {
      initialAssumption: {
        id: "nyc-h0",
        title: "Immediate Statutory Cure Thesis",
        statement: "Passing stricter building ventilation and plumbing laws immediately eliminates dark rooms and overcrowding across working-class neighbourhoods.",
        originalDomain: "All Lower East Side tenement buildings (1879–1905)",
        explainedFactIds: ["nyc-f1-flat", "nyc-f2-ladder"],
      },
      anomalyPassageId: "nyc-p7-passthrough",
      anomalySummary: "Existing Old Law tenements kept their 25×100 ft footprints under non-retroactivity, and mandatory retrofit costs raised rents by $1.50–$2.00/month—causing cash-strapped garment families to pack in more boarders.",
      sublationOptions: [
        {
          id: "nyc-sub-narrow",
          label: "Split new-construction codes from existing-stock rent pass-through",
          narrowedOldDomain: "Newly constructed post-1901 apartment lots (where wide-courtyard geometry is locked in before leasing)",
          liftedInvariant: "Lot-geometry lock-in + compliance rent pass-through against wage ceilings",
          newStatement: "Housing codes transform new construction immediately, whereas existing stock responds via partial retrofits, rent pass-through, and compensatory household boarding until real wages rise or stock turns over.",
          newlyExplainedFactIds: ["nyc-f4-newlaw", "nyc-f5-passthrough"],
          preservesOldDomain: true,
          critique: "Valid Hegelian sublation: preserves the real triumph of the 1901 Act on new construction while explaining persistent crowding in existing Old Law stock.",
        },
        {
          id: "nyc-sub-discard",
          label: "Claim building codes had no positive effect anywhere",
          narrowedOldDomain: "None",
          liftedInvariant: "Codes never improve safety",
          newStatement: "Neither the 1879 nor the 1901 Act improved housing quality for any New Yorker.",
          newlyExplainedFactIds: ["nyc-f5-passthrough"],
          preservesOldDomain: false,
          critique: "Non-monotonic: ignores the documented courtyard, fireproofing, and private toilet transformation in all post-1901 construction.",
        },
      ],
      correctSublationId: "nyc-sub-narrow",
    },
    spatialModel: {
      blockTitle: "Orchard Street 25×100 ft Parcel Block (10th Ward, Manhattan)",
      mapAttribution: "Sanborn Fire Insurance Map (Manhattan Vol. 1, 1894/1903) & 1900 Tenement House Commission diagrams",
      eras: [
        { id: "era-1900", label: "1900 Old-Law Baseline", year: 1900, summary: "25×100 ft lots covered 85–90% by dumbbell/railroad tenements sharing backyard privies." },
        { id: "era-1902", label: "1902 Post-Act Retrofit", year: 1902, summary: "Existing lots cut transom windows and add shared hall WCs with higher rents; new lots shift to wide courtyards." },
      ],
      parcels: [
        {
          id: "nyc-lot-97",
          label: "97 Orchard St (Pre-1879 Railroad Tenement)",
          kind: "residential",
          x: 50, y: 60, w: 260, h: 220,
          geometryStatus: "documented-intact",
          sourceCitation: "1900 US Census ED 236 & Sanborn Vol. 1",
          eraStates: [
            { eraId: "era-1900", occupants: 112, metricValue: 11.0, metricLabel: "$/mo avg rent", conditionTag: "stressed", summary: "20 three-room flats (325 sq ft); backyard hydrant & privies." },
            { eraId: "era-1902", occupants: 120, metricValue: 12.75, metricLabel: "$/mo avg rent", conditionTag: "reformed", summary: "Interior windows & hall WCs added; rent pass-through lifts boarding." },
          ],
        },
        {
          id: "nyc-lot-dumbbell",
          label: "99 Orchard St (1879 Dumbbell + 28\" Shaft)",
          kind: "residential",
          x: 340, y: 60, w: 260, h: 220,
          geometryStatus: "documented-intact",
          sourceCitation: "1900 Tenement House Commission Plate II",
          eraStates: [
            { eraId: "era-1900", occupants: 128, metricValue: 11.5, metricLabel: "$/mo avg rent", conditionTag: "acute-risk", summary: "28-inch airshaft choked with refuse; severe fire flue hazard." },
            { eraId: "era-1902", occupants: 130, metricValue: 13.0, metricLabel: "$/mo avg rent", conditionTag: "stressed", summary: "Footprint grandfathered; shaft cleaned & hallway lighting mandated." },
          ],
        },
        {
          id: "nyc-lot-yard",
          label: "Shared Rear Yard (Hydrant & Privy Vaults)",
          kind: "water-source",
          x: 50, y: 310, w: 550, h: 100,
          geometryStatus: "documented-intact",
          sourceCitation: "Sanborn Lot Rear-Yard Survey",
          eraStates: [
            { eraId: "era-1900", occupants: 240, metricValue: 5, metricLabel: "flights to haul water", conditionTag: "acute-risk", summary: "Entire block hauls water from yard hydrant; drives inverse floor-ladder rent." },
            { eraId: "era-1902", occupants: 250, metricValue: 1, metricLabel: "WC per 2 families", conditionTag: "reformed", summary: "School-sink privies replaced by indoor hall plumbing." },
          ],
        },
        {
          id: "nyc-lot-newlaw",
          label: "Adjacent 50×100 ft New-Law Courtyard Plot",
          kind: "residential",
          x: 640, y: 60, w: 300, h: 350,
          geometryStatus: "reconstructed-inferred",
          sourceCitation: "Inferred post-1901 double-lot New Law compliance model",
          eraStates: [
            { eraId: "era-1900", occupants: 0, metricValue: 0, metricLabel: "pre-act vacant/old", conditionTag: "baseline", summary: "Before Apr 1901, single 25-ft lots favoured narrow dumbbells." },
            { eraId: "era-1902", occupants: 110, metricValue: 16.5, metricLabel: "$/mo New-Law rent", conditionTag: "reformed", summary: "Wide light court & private baths—safer, but priced above $7.50/wk finishers." },
          ],
        },
      ],
      changeQueries: [
        {
          id: "nyc-q1-rent",
          query: "Where did retrofit compliance increase rents and boarding without changing building footprints?",
          targetParcelIds: ["nyc-lot-97", "nyc-lot-dumbbell"],
          epochFrom: "era-1900",
          epochTo: "era-1902",
          explanation: "Both 97 and 99 Orchard Street kept their grandfathered 25×100 ft shells while monthly rents rose $1.50–$1.75, keeping occupancy high as tenants took boarders.",
        },
      ],
      defaultSeed: 19000612,
      horizonDays: 30,
      levers: [
        { id: "weekly_wage_usd", label: "Weekly Garment Household Wage", unit: "$/wk", min: 5, max: 14, step: 0.5, defaultValue: 8.5, historicalReferenceNote: "1900–1901 garment finisher household average: $7.50–$9.50/wk." },
        { id: "monthly_rent_usd", label: "Monthly 3-Room Flat Rent", unit: "$/mo", min: 8, max: 18, step: 0.5, defaultValue: 11.0, historicalReferenceNote: "1900 mean $11.00/mo ($9.50 top to $12.50 lower); +$1.75 after 1901 retrofits." },
        { id: "boarder_income_usd", label: "Monthly Boarder Contribution", unit: "$/mo", min: 0, max: 8, step: 1, defaultValue: 3.0, historicalReferenceNote: "Typical lodger paid $3/month for a parlour sofa or shared room." },
      ],
      agentArchetypes: [
        {
          id: "nyc-arch-lower",
          name: "Lower-Floor Garment Families (97 Orchard)",
          parcelId: "nyc-lot-97",
          count: 10,
          baseIncomePerDay: 1.31, // ~$8.50/wk + $3/mo boarder amortized
          baseFixedCostPerDay: 0.08, // sewing machine / fuel
          baseShelterCostPerDay: 0.41, // ~$12.30/mo
          baseSubsistenceCostPerDay: 0.72,
          baseRiskExposure: 0.01,
          calorieFloor: 2100,
          baseCaloriesPerDay: 2350,
          walkRadiusMinutes: 8,
          leverEffects: [
            { leverId: "weekly_wage_usd", target: "income", coefficient: 0.1428 },
            { leverId: "boarder_income_usd", target: "income", coefficient: 0.0333 },
            { leverId: "monthly_rent_usd", target: "shelterCost", coefficient: 0.0333 },
          ],
        },
        {
          id: "nyc-arch-top",
          name: "Top-Floor Pushcart & Finisher Families (99 Orchard)",
          parcelId: "nyc-lot-dumbbell",
          count: 12,
          baseIncomePerDay: 1.16,
          baseFixedCostPerDay: 0.07,
          baseShelterCostPerDay: 0.34,
          baseSubsistenceCostPerDay: 0.70,
          baseRiskExposure: 0.016,
          calorieFloor: 2100,
          baseCaloriesPerDay: 2220,
          walkRadiusMinutes: 10,
          leverEffects: [
            { leverId: "weekly_wage_usd", target: "income", coefficient: 0.1428 },
            { leverId: "boarder_income_usd", target: "income", coefficient: 0.0333 },
            { leverId: "monthly_rent_usd", target: "shelterCost", coefficient: 0.0333 },
          ],
        },
      ],
      conservationLaws: [
        {
          id: "nyc-law-rent",
          name: "Tenement Rent-Burden Ceiling",
          formulaDescription: "Shelter share of daily earnings remains ≤ 35% without forcing extreme overcrowding.",
          thresholdLabel: "≤ 35% of income",
          criticalValue: 35,
          comparator: "<=",
          unit: "%",
        },
        {
          id: "nyc-law-calorie",
          name: "Household Caloric Adequacy",
          formulaDescription: "Adult-equivalent daily food energy remains ≥ 2,100 kcal/day after rent and coal.",
          thresholdLabel: "≥ 2,100 kcal/day",
          criticalValue: 2100,
          comparator: ">=",
          unit: "kcal/day",
        },
      ],
    },
    docentEntries: [
      {
        id: "nyc-docent-1",
        queryType: "define",
        label: "Why were lower floors more expensive than top floors in 1900?",
        noviceAnswer: "There were no elevators and often no upper-floor running water—tenants on the 5th floor had to haul heavy buckets of water and coal up five flights of stairs.",
        practitionerAnswer: "The 'inverse floor ladder' ($12.50 lower vs $9.50 top) priced the physical labour of vertical water/coal transport and summer heat before indoor plumbing and elevators reversed urban rent gradients.",
        specialistAnswer: "Comparing 1900 rent gradients against modern Manhattan penthouses illustrates how infrastructure shifts invert spatial price curves—an exact check against anachronistic intuitions.",
        citedPassageIds: ["nyc-p2-floor-ladder"],
      },
      {
        id: "nyc-docent-2",
        queryType: "bias",
        label: "How do Census schedules and Commission reports complement each other?",
        noviceAnswer: "The Census shows who lived in each flat on one June week; the Commission explains the building design and laws.",
        practitionerAnswer: "Census schedules ground actual household counts and boarders, whereas De Forest & Veiller capture physical lot geometry and institutional code mechanics.",
        specialistAnswer: "Triangulating NARA T623 microdata with De Forest & Veiller (1903) and US BoL budgets bridges demographic counts, architecture, and real household solvency.",
        citedPassageIds: ["nyc-p1-flat", "nyc-p5-rent-share"],
      },
    ],
    transferProbes: [
      {
        id: "nyc-tr-1",
        skill: "contextualization",
        unseenExcerptTitle: "1902 Landlord Petition to the NY Tenement House Department",
        unseenExcerptSource: "Municipal Archives, THD Correspondence (1902)",
        unseenExcerptDate: "1902-05-18",
        unseenExcerptText: "Having expended $1,100 cutting interior partitions and removing the yard school-sink at 104 Ludlow Street, I have adjusted 3-room rents from $10.50 to $12.50; yet inspectors complain that tenants have admitted two extra lodgers.",
        question: "Which structural mechanism from our Hegel synthesis explains this 1902 landlord letter?",
        options: [
          {
            id: "a",
            text: "Compliance cost pass-through on fixed wages forced tenants to monetize floor space via boarders to keep their daily calorie-and-rent budget solvent.",
            isCorrect: true,
            feedback: "Spot on! The exact same conservation law links retrofit cost pass-through to increased boarding.",
          },
          {
            id: "b",
            text: "The 1901 Act required landlords to house at least two boarders per flat.",
            isCorrect: false,
            feedback: "The Act restricted overcrowding rather than mandating boarders; boarding was a household budget response.",
          },
          {
            id: "c",
            text: "Tenants preferred smaller rooms after plumbing was installed.",
            isCorrect: false,
            feedback: "Boarding rose because a $2/month rent hike consumed ~5% of monthly earnings on an already stretched $8.50/week budget.",
          },
        ],
      },
      {
        id: "nyc-tr-2",
        skill: "corroboration",
        unseenExcerptTitle: "1880 Architectural Trade Magazine Editorial",
        unseenExcerptSource: "The Plumber and Sanitary Engineer (1880)",
        unseenExcerptDate: "1880-03-01",
        unseenExcerptText: "The prize-winning dumbbell plan guarantees every sleeping alcove an external window, conclusively solving the dark-room problem on Manhattan's 25-foot lots.",
        question: "Why should a historian corroborate this 1880 editorial against later physical inspection records?",
        options: [
          {
            id: "a",
            text: "Architectural blueprints show formal legal compliance ('a window exists'), not physical airflow or daylight at the bottom of a 28-inch shaft twenty years later.",
            isCorrect: true,
            feedback: "Exactly right—distinguishing paper statutory compliance from lived physical reality is a core historian's heuristic.",
          },
          {
            id: "b",
            text: "Trade magazines never existed in 1880.",
            isCorrect: false,
            feedback: "The Plumber and Sanitary Engineer actually sponsored the 1879 competition that selected James Ware's dumbbell plan!",
          },
          {
            id: "c",
            text: "Manhattan lots were 100×100 feet in 1880.",
            isCorrect: false,
            feedback: "Manhattan's 1811 Commissioners' Grid established standard 25×100 ft lots.",
          },
        ],
      },
    ],
    bibliography: [
      {
        id: "nyc-bib-1",
        citation: "De Forest, R. W., & Veiller, L. (Eds.). (1903). The Tenement House Problem (2 vols.). New York: Macmillan.",
        archiveOrPublisher: "NY State Tenement House Commission / Macmillan",
        year: 1903,
        url: "https://archive.org/",
        provenanceNote: "Official publication of the 1900 Commission's block inspections, rent tables, and legislative history.",
      },
      {
        id: "nyc-bib-2",
        citation: "U.S. Bureau of the Census (1900). Twelfth Census of the United States, Schedule No. 1: Population — 97 Orchard Street, Manhattan.",
        archiveOrPublisher: "National Archives and Records Administration (NARA T623)",
        year: 1900,
        url: "https://www.archives.gov/",
        provenanceNote: "Raw household-level microdata for 97 Orchard Street residents and boarders.",
      },
    ],
  };
}

function buildSohoPack(): ScenarioPack {
  const doc1Text =
    "DR. JOHN SNOW — ON THE MODE OF COMMUNICATION OF CHOLERA (2ND ED., LONDON: JOHN CHURCHILL, JAN 1855). " +
    "Within 250 yards of the spot where Cambridge Street joins Broad Street, upward of 500 fatal attacks occurred in ten days. " +
    "Table I records daily fatal attacks beginning Aug 31 (56), peaking sharply on Sept 1 (143) and Sept 2 (116), falling to 54 on Sept 3, 46 on Sept 4, and already down to 12 on Sept 8—the very day the Vestry removed the pump handle. " +
    "At the Poland Street Workhouse—three-fourths surrounded by fatal houses—only 5 deaths occurred among 535 inmates because the house drew from its own private well and the Grand Junction mains. " +
    "At the Lion Brewery on Broad Street itself, none of the 70 workmen died; proprietor Mr. Huggins confirmed the men drank daily malt liquor and had a deep well on premises. " +
    "Conversely, at Eley's Percussion Cap Factory (37 Broad Street), 18 of roughly 200 workers died after drinking from two tubs kept filled with Broad Street pump water; and widow Susannah Eley in distant Hampstead died on Sept 2 after having Broad Street water carted daily to her home.";

  const doc2Text =
    "ST. JAMES'S PARISH CHOLERA INQUIRY COMMITTEE REPORT (REV. HENRY WHITEHEAD, 1855). " +
    "Initial scepticism toward Dr. Snow gave way when house-by-house inquiry traced the index case to 40 Broad Street, immediately fronting the public pump. " +
    "Five-month-old Baby Frances Lewis developed severe choleraic diarrhoea on August 28 and died on September 2, 1854. " +
    "Her mother Sarah Lewis soaked soiled napkins in pails and emptied the wash-water into a decayed brick cesspool standing just 2 feet 8 inches from the lining of the Broad Street pump well. " +
    "Excavation in April 1855 proved fluid percolated directly through perished mortar from the 40 Broad Street cesspool into the well; once Baby Frances died on Sept 2 and panicked residents fled Soho, fresh contamination ceased before Sept 8.";

  const doc3Text =
    "GENERAL BOARD OF HEALTH & METROPOLITAN SANITARY MINUTES (1854 — MIASMA HYPOTHESIS). " +
    "Early parish notices attributed the sudden Soho mortality to noxious miasma—poisonous effluvia rising through cellar gratings from the ancient 1665 Great Plague pit supposed to lie beneath Broad Street. " +
    "Dr. William Farr's earlier elevation law showed cholera mortality rose inversely with elevation above the Thames, which miasmatists cited as proof of heavier low-lying bad air. " +
    "Subsequent 1855 parish excavation and Snow's water-company natural experiments refuted the airborne Soho plague-pit claim, showing elevation had acted as a spatial proxy for contaminated lower-Thames water intake pipes.";

  const docs: ArchivalDocument[] = [
    {
      id: "soho-doc-snow-1855",
      title: "John Snow — On the Mode of Communication of Cholera (2nd ed., 1855)",
      shelfmark: "Churchill 1855, pp. 38–54 & Table I",
      archiveName: "Wellcome Collection / UCLA Fielding School Archive",
      sourceUrl: "https://www.ph.ucla.edu/epi/snow/snowbook.html",
      recordedAt: "1855-01-15",
      validFrom: "1854-08-19",
      validTo: "1854-09-30",
      sourceType: "statistical-table",
      authorPerspective: "Physician & Anaesthesiologist testing waterborne transmission hypothesis against orthodox miasma",
      structuralBiasNote: "Extraordinarily rigorous negative controls and onset tables; Snow himself transparently warned that the epidemic had already declined before Sept 8 handle removal.",
      physicalCondition: {
        degradationSummary: "1855 octavo press print with ink blot partially obscuring Table I Sept 1 peak and brewery headcount.",
        restorationNote: "RealHDR isolates faded lead-type numerals while preserving paper foxing metadata.",
        inkFading: 0.36,
        stainLevel: 0.30,
      },
      text: doc1Text,
      passages: [
        makePassage(doc1Text, "soho-p1-table1", "Table I onset curve peaking Sept 1 (143) before Sept 8 handle removal", "Table I records daily fatal attacks beginning Aug 31 (56), peaking sharply on Sept 1 (143) and Sept 2 (116), falling to 54 on Sept 3, 46 on Sept 4, and already down to 12 on Sept 8—the very day the Vestry removed the pump handle.", "anomaly-evidence"),
        makePassage(doc1Text, "soho-p2-controls", "Negative controls: Workhouse (5/535) & Lion Brewery (0/70)", "At the Poland Street Workhouse—three-fourths surrounded by fatal houses—only 5 deaths occurred among 535 inmates because the house drew from its own private well and the Grand Junction mains. At the Lion Brewery on Broad Street itself, none of the 70 workmen died; proprietor Mr. Huggins confirmed the men drank daily malt liquor and had a deep well on premises.", "direct-observation"),
        makePassage(doc1Text, "soho-p3-eley", "Positive natural experiment: 37 Broad St Factory & Hampstead widow", "at Eley's Percussion Cap Factory (37 Broad Street), 18 of roughly 200 workers died after drinking from two tubs kept filled with Broad Street pump water; and widow Susannah Eley in distant Hampstead died on Sept 2 after having Broad Street water carted daily to her home.", "direct-observation"),
      ],
      extractions: [
        {
          id: "soho-ex-peak",
          fieldName: "Sept 1 Daily Fatal Attacks (Table I)",
          unit: "fatal attacks/day",
          bbox: [14, 24, 74, 15],
          magnifiedSnippet: "…peaking sharply on Sept 1 ( [ 143 ] ) and Sept 2 (116), falling to 54 on Sept 3…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "143", confidence: 0.65 },
            { model: "VLM-B (Gemini-Vision)", value: "143", confidence: 0.68 },
            { model: "VLM-C (InternVL)", value: "113", confidence: 0.62 },
            { model: "VLM-D (Pixtral)", value: "143", confidence: 0.59 },
            { model: "VLM-E (Llama-Vision)", value: "148", confidence: 0.57 },
          ],
          groundTruthValue: "143",
          candidateOptions: ["113", "143", "148"],
          ambiguityReason: "Broken serif on '4' and ink dot on '3' split the 5-VLM ensemble across 143 / 113 / 148.",
          passageId: "soho-p1-table1",
        },
        {
          id: "soho-ex-brewery",
          fieldName: "Lion Brewery Cholera Deaths (out of ~70 men)",
          unit: "deaths",
          bbox: [14, 56, 70, 14],
          magnifiedSnippet: "…At the Lion Brewery on Broad Street itself, none of the 70 workmen died…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "0 deaths", confidence: 0.96 },
            { model: "VLM-B (Gemini-Vision)", value: "0 deaths", confidence: 0.97 },
            { model: "VLM-C (InternVL)", value: "0 deaths", confidence: 0.95 },
            { model: "VLM-D (Pixtral)", value: "0 deaths", confidence: 0.94 },
            { model: "VLM-E (Llama-Vision)", value: "0 deaths", confidence: 0.93 },
          ],
          groundTruthValue: "0 deaths",
          candidateOptions: ["0 deaths", "18 deaths", "70 deaths"],
          ambiguityReason: "Unanimous 5/5 ensemble agreement; auto-accepted.",
          passageId: "soho-p2-controls",
        },
      ],
    },
    {
      id: "soho-doc-vestry-1855",
      title: "St. James's Parish Vestry Inquiry Report (Rev. Henry Whitehead, 1855)",
      shelfmark: "St. James Westminster Vestry Report (1855), pp. 121–138",
      archiveName: "Westminster City Archives / London School of Hygiene",
      sourceUrl: "https://www.ph.ucla.edu/epi/snow/whitehead.html",
      recordedAt: "1855-07-25",
      validFrom: "1854-08-28",
      validTo: "1855-04-30",
      sourceType: "parish-inquiry",
      authorPerspective: "Local Curate who initially tried to refute Snow and ended up discovering the physical index case",
      structuralBiasNote: "Adversarial replication by an initial sceptic—high epistemic weight because Whitehead actively sought counterexamples to Snow's theory.",
      physicalCondition: {
        degradationSummary: "Printed parish pamphlet with damp smudge across cesspool separation distance.",
        restorationNote: "RealHDR lifts '2 feet 8 inches' clearly while marking edge water-staining.",
        inkFading: 0.34,
        stainLevel: 0.29,
      },
      text: doc2Text,
      passages: [
        makePassage(doc2Text, "soho-p4-index", "Index case Baby Frances Lewis at 40 Broad St & cesspool seepage", "Five-month-old Baby Frances Lewis developed severe choleraic diarrhoea on August 28 and died on September 2, 1854. Her mother Sarah Lewis soaked soiled napkins in pails and emptied the wash-water into a decayed brick cesspool standing just 2 feet 8 inches from the lining of the Broad Street pump well.", "direct-observation"),
        makePassage(doc2Text, "soho-p5-cessation", "Contamination ceased after Sept 2 before handle removal", "once Baby Frances died on Sept 2 and panicked residents fled Soho, fresh contamination ceased before Sept 8.", "anomaly-evidence"),
      ],
      extractions: [
        {
          id: "soho-ex-dist",
          fieldName: "Distance from 40 Broad St Cesspool to Pump Well",
          unit: "feet/inches",
          bbox: [18, 52, 68, 15],
          magnifiedSnippet: "…decayed brick cesspool standing just [ 2 feet 8 inches ] from the lining of the Broad Street pump well…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "2 ft 8 in", confidence: 0.64 },
            { model: "VLM-B (Gemini-Vision)", value: "2 ft 8 in", confidence: 0.66 },
            { model: "VLM-C (InternVL)", value: "28 ft", confidence: 0.61 },
            { model: "VLM-D (Pixtral)", value: "2 ft 8 in", confidence: 0.60 },
            { model: "VLM-E (Llama-Vision)", value: "2 ft 3 in", confidence: 0.55 },
          ],
          groundTruthValue: "2 ft 8 in",
          candidateOptions: ["2 ft 3 in", "2 ft 8 in", "28 ft"],
          ambiguityReason: "Water smudge blurs 'feet' and closes '8'—ensemble drops below τ=0.78 and routes to historian.",
          passageId: "soho-p4-index",
        },
      ],
    },
    {
      id: "soho-doc-miasma-1854",
      title: "General Board of Health — Soho Plague-Pit Miasma Minutes (1854)",
      shelfmark: "GBH Cholera Committee Minutes (Sept 1854)",
      archiveName: "UK National Archives / Parliamentary Papers",
      sourceUrl: "https://www.ph.ucla.edu/epi/snow.html",
      recordedAt: "1854-09-04",
      validFrom: "1849-01-01",
      validTo: "1854-09-30",
      sourceType: "sanitary-report",
      authorPerspective: "Metropolitan Sanitary Establishment defending miasma orthodoxy",
      structuralBiasNote: "Conflates real city-scale correlation (lower elevation near the Thames) with airborne causality.",
      physicalCondition: {
        degradationSummary: "Clean parliamentary blue-book print.",
        restorationNote: "Minimal restoration needed.",
        inkFading: 0.12,
        stainLevel: 0.08,
      },
      text: doc3Text,
      passages: [
        makePassage(doc3Text, "soho-p6-retracted-miasma", "Retracted 1854 plague-pit miasma thesis", "Early parish notices attributed the sudden Soho mortality to noxious miasma—poisonous effluvia rising through cellar gratings from the ancient 1665 Great Plague pit supposed to lie beneath Broad Street.", "retracted-claim"),
        makePassage(doc3Text, "soho-p7-elevation-proxy", "Narrowed validity of Farr's elevation correlation", "Dr. William Farr's earlier elevation law showed cholera mortality rose inversely with elevation above the Thames, which miasmatists cited as proof of heavier low-lying bad air. Subsequent 1855 parish excavation and Snow's water-company natural experiments refuted the airborne Soho plague-pit claim, showing elevation had acted as a spatial proxy for contaminated lower-Thames water intake pipes.", "anomaly-evidence"),
      ],
      extractions: [
        {
          id: "soho-ex-pit",
          fieldName: "Blamed Historical Site in Miasma Notice",
          unit: "site",
          bbox: [14, 24, 70, 14],
          magnifiedSnippet: "…from the ancient 1665 Great Plague pit supposed to lie beneath Broad Street…",
          votes: [
            { model: "VLM-A (Qwen-VL)", value: "1665 Plague Pit", confidence: 0.95 },
            { model: "VLM-B (Gemini-Vision)", value: "1665 Plague Pit", confidence: 0.96 },
            { model: "VLM-C (InternVL)", value: "1665 Plague Pit", confidence: 0.94 },
            { model: "VLM-D (Pixtral)", value: "1665 Plague Pit", confidence: 0.92 },
            { model: "VLM-E (Llama-Vision)", value: "1665 Plague Pit", confidence: 0.91 },
          ],
          groundTruthValue: "1665 Plague Pit",
          candidateOptions: ["1665 Plague Pit", "1832 Gasworks", "Thames Dock"],
          ambiguityReason: "Unanimous 5/5 ensemble agreement; auto-accepted.",
          passageId: "soho-p6-retracted-miasma",
        },
      ],
    },
  ];

  return {
    schemaVersion: "1.0.0",
    id: "soho-broad-st-1854",
    title: "Soho, London, Sept 1854: Broad Street Pump & Everyday Water Routines",
    subtitle: "Cross-domain scientific forensics: negative controls, onset timing, and dismantling two myths at once",
    domain: "epidemiology",
    eraLabel: "Aug–Sep 1854",
    locationLabel: "Soho, London",
    focalQuestion: "How did ordinary daily habits—beer rations, workhouse wells, factory tubs, and carted water—refute miasma AND complicate the legend of the pump handle?",
    currency: { code: "GBP", symbol: "d", unitLabel: "pence", decimals: 1 },
    documents: docs,
    initialLedger: [
      {
        id: "soho-f1-controls",
        subject: "Poland St Workhouse & Lion Brewery",
        predicate: "escaped_local_mortality_via_private_supply",
        object: "5/535 workhouse deaths and 0/70 brewery deaths inside the outbreak zone",
        validFrom: "1854-08-31",
        validTo: "1854-09-10",
        recordedAt: "1855-01-15",
        passageId: "soho-p2-controls",
        documentId: "soho-doc-snow-1855",
        confidence: 0.98,
        eraTag: "1854-outbreak",
      },
      {
        id: "soho-f2-eley",
        subject: "37 Broad St Factory & Hampstead Widow",
        predicate: "suffered_cholera_from_carted_broad_st_water",
        object: "18/200 factory workers & Susannah Eley 3 miles away in cholera-free Hampstead",
        validFrom: "1854-08-31",
        validTo: "1854-09-08",
        recordedAt: "1855-01-15",
        passageId: "soho-p3-eley",
        documentId: "soho-doc-snow-1855",
        confidence: 0.97,
        eraTag: "1854-outbreak",
      },
      {
        id: "soho-f3-retracted-miasma",
        subject: "1854 General Board of Health Notice",
        predicate: "attributes_soho_cholera_to",
        object: "airborne miasma from the 1665 Great Plague pit",
        validFrom: "1854-09-01",
        validTo: "1854-09-30",
        recordedAt: "1854-09-04",
        retractedAt: "1855-07-25",
        retractedBy: "Snow (1855) & St. James Parish Inquiry (Whitehead 1855)",
        retractionReason: "Refuted by Workhouse/Brewery negative controls, Hampstead natural experiment, and 40 Broad St cesspool excavation.",
        passageId: "soho-p6-retracted-miasma",
        documentId: "soho-doc-miasma-1854",
        confidence: 0.1,
        eraTag: "1854-retracted",
      },
      {
        id: "soho-f4-handle-date",
        subject: "Broad Street Pump Handle Removal",
        predicate: "occurred_after_primary_peak_decline",
        object: "Handle removed Sept 8 when fatal attacks had already dropped from 143 (Sept 1) to 12 (Sept 8)",
        validFrom: "1854-09-08",
        validTo: "1854-09-30",
        recordedAt: "1855-01-15",
        passageId: "soho-p1-table1",
        documentId: "soho-doc-snow-1855",
        confidence: 0.99,
        eraTag: "1854-post-handle",
      },
      {
        id: "soho-f5-index",
        subject: "40 Broad Street Cesspool (Baby Frances Lewis)",
        predicate: "contaminated_pump_well_until_sept_2",
        object: "Percolation across 2 ft 8 in brick barrier; infant died Sept 2 ending fresh input",
        validFrom: "1854-08-28",
        validTo: "1854-09-02",
        recordedAt: "1855-07-25",
        passageId: "soho-p4-index",
        documentId: "soho-doc-vestry-1855",
        confidence: 0.96,
        eraTag: "1854-outbreak",
      },
    ],
    claimPrompts: [
      {
        id: "soho-c1",
        statement: "Everyday workplace and household drink routines created decisive natural controls: Lion Brewery men (beer/deep well) and Workhouse inmates (private well) escaped the outbreak while breathing the exact same Broad Street air.",
        targetYear: 1854,
        supportingPassageIds: ["soho-p2-controls", "soho-p3-eley"],
        contradictingPassageIds: [],
        hasTemporalViolation: false,
        explanation: "Corroborated simultaneously by negative controls inside the outbreak zone and the positive Hampstead water-carting case.",
      },
      {
        id: "soho-c2",
        statement: "Removing the Broad Street pump handle on September 8, 1854 caused the dramatic collapse in daily fatal attacks from 143 on September 1 down to 12 on September 8.",
        targetYear: 1854,
        supportingPassageIds: [],
        contradictingPassageIds: ["soho-p1-table1", "soho-p5-cessation"],
        hasTemporalViolation: true,
        temporalViolationKind: "anachronism",
        explanation: "Causality-interval violation: Sept 8 is strictly AFTER the Sept 1–7 decline; Baby Frances's death on Sept 2 and resident flight already ended the primary wave.",
      },
      {
        id: "soho-c3",
        statement: "The Soho outbreak resulted from poisonous air escaping the 1665 Great Plague pit beneath Broad Street.",
        targetYear: 1854,
        supportingPassageIds: [],
        contradictingPassageIds: ["soho-p6-retracted-miasma", "soho-p2-controls"],
        hasTemporalViolation: true,
        temporalViolationKind: "retracted-source",
        explanation: "Retracted 1854 hypothesis contradicted by both negative controls and the 1855 cesspool excavation.",
      },
    ],
    hegelArc: {
      initialAssumption: {
        id: "soho-h0",
        title: "Single-Stroke Legend (Miasma vs. Magic Handle)",
        statement: "Either airborne miasma explained low-elevation cholera, or removing the Broad Street pump handle on Sept 8 single-handedly ended the primary epidemic.",
        originalDomain: "All 1854 Soho cholera mortality and London elevation correlations",
        explainedFactIds: ["soho-f1-controls", "soho-f2-eley"],
      },
      anomalyPassageId: "soho-p1-table1",
      anomalySummary: "Snow's own Table I proves daily fatal attacks plunged from 143 (Sept 1) to 12 (Sept 8) BEFORE the handle was removed, while Farr's elevation law still correlated across London because low-lying districts received polluted lower-Thames water.",
      sublationOptions: [
        {
          id: "soho-sub-narrow",
          label: "Narrow both Farr's correlation & handle removal to their exact valid causal domains",
          narrowedOldDomain: "Farr's elevation law holds as a proxy where water intakes track altitude; Sept 8 handle removal prevented a secondary wave once Soho residents returned",
          liftedInvariant: "Transmission vector isolation via negative controls + strict onset-vs-intervention temporal ordering",
          newStatement: "Waterborne faecal contamination from 40 Broad St drove the primary wave (which waned after Sept 2 as input stopped and residents fled), while Sept 8 handle removal prevented re-ignition—and Farr's elevation curve survived as a spatial proxy for river-intake quality.",
          newlyExplainedFactIds: ["soho-f4-handle-date", "soho-f5-index"],
          preservesOldDomain: true,
          critique: "Textbook Hegelian sublation: preserves what was empirically real in both prior accounts inside narrowed domains while capturing the exact temporal and causal mechanism.",
        },
        {
          id: "soho-sub-miasma",
          label: "Conclude Snow was wrong because the epidemic fell before Sept 8",
          narrowedOldDomain: "None",
          liftedInvariant: "Epidemics end spontaneously by weather",
          newStatement: "Because deaths fell before Sept 8, water was not the vector.",
          newlyExplainedFactIds: ["soho-f4-handle-date"],
          preservesOldDomain: false,
          critique: "Destroys explanatory coverage of the Workhouse (5/535), Brewery (0/70), and Hampstead Susannah Eley controls!",
        },
      ],
      correctSublationId: "soho-sub-narrow",
    },
    spatialModel: {
      blockTitle: "Broad Street / Golden Square Block (Soho, Sept 1854)",
      mapAttribution: "John Snow's 1855 Broad Street Voronoi / Dot Map & St. James Parish Vestry Excavation Plan",
      eras: [
        { id: "era-sep1", label: "Sept 1 Peak Exposure", year: 1854, summary: "40 Broad St cesspool actively seeping into pump well; 143 fatal attacks on Sept 1 alone." },
        { id: "era-sep9", label: "Sept 9 Post-Handle", year: 1854, summary: "Handle removed Sept 8; secondary re-infection blocked as returning residents use alternative pumps." },
      ],
      parcels: [
        {
          id: "soho-lot-pump",
          label: "Broad Street Public Pump & 40 Broad St Cesspool",
          kind: "water-source",
          x: 410, y: 200, w: 180, h: 110,
          geometryStatus: "documented-intact",
          sourceCitation: "Snow 1855 Map & Whitehead 1855 Excavation (2 ft 8 in)",
          eraStates: [
            { eraId: "era-sep1", occupants: 1, metricValue: 143, metricLabel: "peak fatal attacks/day", conditionTag: "acute-risk", summary: "Active faecal seepage from 40 Broad St cesspool." },
            { eraId: "era-sep9", occupants: 0, metricValue: 4, metricLabel: "residual attacks/day", conditionTag: "reformed", summary: "Handle locked off Sept 8; blocks secondary return wave." },
          ],
        },
        {
          id: "soho-lot-workhouse",
          label: "Poland Street Workhouse (Negative Control)",
          kind: "institution",
          x: 50, y: 50, w: 300, h: 170,
          geometryStatus: "documented-intact",
          sourceCitation: "Snow 1855, p. 42 (535 inmates, 5 deaths)",
          eraStates: [
            { eraId: "era-sep1", occupants: 535, metricValue: 0.9, metricLabel: "% mortality (private well)", conditionTag: "protected-control", summary: "Surrounded by fatal streets, yet shielded by private well + Grand Junction mains." },
            { eraId: "era-sep9", occupants: 530, metricValue: 0.9, metricLabel: "% mortality (private well)", conditionTag: "protected-control", summary: "Control rate remains <1% throughout outbreak." },
          ],
        },
        {
          id: "soho-lot-brewery",
          label: "Lion Brewery / Huggins (Negative Control)",
          kind: "workplace",
          x: 640, y: 50, w: 300, h: 170,
          geometryStatus: "documented-intact",
          sourceCitation: "Snow 1855, p. 42 (~70 workmen, 0 deaths)",
          eraStates: [
            { eraId: "era-sep1", occupants: 70, metricValue: 0, metricLabel: "% mortality (malt liquor + well)", conditionTag: "protected-control", summary: "Adjacent to pump; men drank beer allowance and private deep well." },
            { eraId: "era-sep9", occupants: 70, metricValue: 0, metricLabel: "% mortality", conditionTag: "protected-control", summary: "Zero fatal cases despite breathing identical Broad St air." },
          ],
        },
        {
          id: "soho-lot-eley",
          label: "37 Broad St — Eley Percussion Cap Factory",
          kind: "workplace",
          x: 50, y: 340, w: 410, h: 150,
          geometryStatus: "documented-intact",
          sourceCitation: "Snow 1855, p. 43 (~200 workers, 18 deaths)",
          eraStates: [
            { eraId: "era-sep1", occupants: 200, metricValue: 9.0, metricLabel: "% mortality (2 Broad St tubs)", conditionTag: "acute-risk", summary: "Two drinking tubs kept filled directly from Broad Street pump." },
            { eraId: "era-sep9", occupants: 182, metricValue: 0.5, metricLabel: "% post-handle risk", conditionTag: "reformed", summary: "Pump disabled; workplace tubs switch source." },
          ],
        },
        {
          id: "soho-lot-hampstead",
          label: "Hampstead Carted-Water Household (3 mi North)",
          kind: "residential",
          x: 520, y: 340, w: 420, h: 150,
          geometryStatus: "reconstructed-inferred",
          sourceCitation: "Schematic remote inset — Susannah Eley & Islington niece (Snow 1855, p. 44)",
          eraStates: [
            { eraId: "era-sep1", occupants: 2, metricValue: 100, metricLabel: "% fatal (carted bottle)", conditionTag: "acute-risk", summary: "Clean Hampstead hill air, yet fatal cholera from carted Broad St water." },
            { eraId: "era-sep9", occupants: 0, metricValue: 0, metricLabel: "carting ceased", conditionTag: "reformed", summary: "Isolates water consumption from neighbourhood air completely." },
          ],
        },
      ],
      changeQueries: [
        {
          id: "soho-q1-controls",
          query: "Which Broad Street parcels prove airborne miasma cannot explain the spatial distribution of deaths?",
          targetParcelIds: ["soho-lot-workhouse", "soho-lot-brewery", "soho-lot-hampstead"],
          epochFrom: "era-sep1",
          epochTo: "era-sep9",
          explanation: "Workhouse (0.9%) and Lion Brewery (0%) sat inside the Soho airshed with private water, whereas Susannah Eley died 3 miles away in fresh Hampstead air from carted Broad St water.",
        },
      ],
      defaultSeed: 18540908,
      horizonDays: 14,
      levers: [
        { id: "handle_removal_day", label: "Pump Handle Removal Day (Day 1 = Aug 31)", unit: "day", min: 1, max: 14, step: 1, defaultValue: 9, historicalReferenceNote: "Day 9 = Sept 8, 1854 (historical); Day 2 = Sept 1 counterfactual early removal." },
        { id: "private_well_shield", label: "Workhouse & Brewery Private Well Active", unit: "0=off / 1=on", min: 0, max: 1, step: 1, defaultValue: 1, historicalReferenceNote: "1 = historical negative controls intact; 0 = counterfactual where controls drank Broad St water." },
      ],
      agentArchetypes: [
        {
          id: "soho-arch-factory",
          name: "Eley Factory & Broad St Pump Drinkers",
          parcelId: "soho-lot-eley",
          count: 200,
          baseIncomePerDay: 24,
          baseFixedCostPerDay: 2,
          baseShelterCostPerDay: 5,
          baseSubsistenceCostPerDay: 11,
          baseRiskExposure: 0.022,
          calorieFloor: 1900,
          baseCaloriesPerDay: 2200,
          walkRadiusMinutes: 3,
          leverEffects: [
            { leverId: "handle_removal_day", target: "riskExposure", coefficient: -0.02, activeFromLeverDay: true },
          ],
        },
        {
          id: "soho-arch-controls",
          name: "Workhouse & Brewery Negative Controls",
          parcelId: "soho-lot-brewery",
          count: 150,
          baseIncomePerDay: 20,
          baseFixedCostPerDay: 1,
          baseShelterCostPerDay: 4,
          baseSubsistenceCostPerDay: 10,
          baseRiskExposure: 0.0008,
          calorieFloor: 1900,
          baseCaloriesPerDay: 2300,
          walkRadiusMinutes: 2,
          leverEffects: [
            { leverId: "private_well_shield", target: "riskExposure", coefficient: -0.018 },
          ],
        },
      ],
      conservationLaws: [
        {
          id: "soho-law-attack",
          name: "Outbreak Attack-Rate Bound",
          formulaDescription: "Cumulative cohort attack rate stays ≤ 12% when handle is removed early or controls hold.",
          thresholdLabel: "≤ 12% cumulative",
          criticalValue: 12,
          comparator: "<=",
          unit: "%",
        },
      ],
    },
    docentEntries: [
      {
        id: "soho-docent-1",
        queryType: "define",
        label: "What is a 'negative control' in historical epidemiology?",
        noviceAnswer: "A group sitting right inside the danger zone that does NOT get the suspected cause—so if they stay healthy, you know the surrounding air isn't what killed everyone.",
        practitionerAnswer: "Poland Street Workhouse (535 inmates) and Lion Brewery (70 men) share geography, weather, and airshed with Broad Street victims while differing strictly in drinking-water supply.",
        specialistAnswer: "Snow paired within-zone negative controls with a distal positive natural experiment (Susannah Eley in Hampstead), establishing a double dissociation that falsified miasma without yet observing Vibrio cholerae.",
        citedPassageIds: ["soho-p2-controls", "soho-p3-eley"],
      },
      {
        id: "soho-docent-2",
        queryType: "counter-evidence",
        label: "Why do historians caution against saying 'removing the handle stopped the epidemic'?",
        noviceAnswer: "Because Snow's own daily table shows deaths peaked on Sept 1 (143) and had already dropped to 12 by Sept 8 when the handle came off.",
        practitionerAnswer: "Checking onset dates against intervention dates (Allen interval algebra) reveals Baby Frances died Sept 2 and residents fled, causing the steep Sept 2–7 fall; the Sept 8 handle removal prevented a second wave.",
        specialistAnswer: "See Snow (1855) Table I and Whitehead's Vestry Report: separating primary-wave cessation from secondary-wave prevention is a classic model for causal attribution under time-varying exposure.",
        citedPassageIds: ["soho-p1-table1", "soho-p5-cessation"],
      },
    ],
    transferProbes: [
      {
        id: "soho-tr-1",
        skill: "corroboration",
        unseenExcerptTitle: "Pre-Launch O-Ring Teleconference Summary (Jan 27, 1986 — Engineering Forensics Transfer)",
        unseenExcerptSource: "Rogers Commission Report (1986), Vol. 1, Ch. V",
        unseenExcerptDate: "1986-01-27",
        unseenExcerptText: "Managers reviewed a chart plotting only the 7 prior Shuttle launches that experienced O-ring thermal distress (ranging from 53°F to 75°F) and concluded there was no obvious temperature trend, omitting the 17 zero-distress flights clustered above 65°F.",
        question: "How does this 1986 aerospace engineering failure mirror the exact methodological error Snow avoided in 1854 Soho?",
        options: [
          {
            id: "a",
            text: "Omitting zero-incident controls (successful high-temperature flights, analogous to Snow's Brewery & Workhouse controls) blinds analysts to the true causal variable.",
            isCorrect: true,
            feedback: "Cross-domain transfer achieved! Whether in 1854 epidemiology or 1986 rocket engineering, selecting on the dependent variable without negative controls hides the causal mechanism.",
          },
          {
            id: "b",
            text: "Spacecraft engineering cannot use historical data tables.",
            isCorrect: false,
            feedback: "Both domains rely on structured observational tables with proper control groups.",
          },
          {
            id: "c",
            text: "Seven data points is always sufficient without controls.",
            isCorrect: false,
            feedback: "Plotting only failure cases hid the 100% failure rate below 65°F vs low failure rate above 65°F.",
          },
        ],
      },
      {
        id: "soho-tr-2",
        skill: "anachronism",
        unseenExcerptTitle: "Documentary Script Draft on 1854 Soho",
        unseenExcerptSource: "Synthetic Draft Audit",
        unseenExcerptDate: "1854-09-08",
        unseenExcerptText: "On September 7, 1854, John Snow presented St. James Vestrymen with microscope cultures of Robert Koch's Vibrio cholerae bacteria isolated from the Broad Street well.",
        question: "What bi-temporal violation invalidates this script?",
        options: [
          {
            id: "a",
            text: "Anachronism: Robert Koch did not isolate Vibrio cholerae until 1883 (29 years after 1854); Snow argued from epidemiological distribution and controls without a bacterial culture.",
            isCorrect: true,
            feedback: "Correct! Snow's brilliance was establishing causal transmission purely from spatial routines and negative controls decades before germ-theory culturing.",
          },
          {
            id: "b",
            text: "John Snow never attended the St. James Vestry meeting.",
            isCorrect: false,
            feedback: "Snow did address the St. James Board of Guardians on Sept 7, 1854—the anachronism is attributing Koch's 1883 bacteriology to 1854.",
          },
          {
            id: "c",
            text: "Broad Street had no public water pump.",
            isCorrect: false,
            feedback: "The Broad Street pump stood outside 40 Broad Street (now Broadwick Street).",
          },
        ],
      },
    ],
    bibliography: [
      {
        id: "soho-bib-1",
        citation: "Snow, J. (1855). On the Mode of Communication of Cholera (2nd ed.). London: John Churchill.",
        archiveOrPublisher: "John Churchill / UCLA Department of Epidemiology Archive",
        year: 1855,
        url: "https://www.ph.ucla.edu/epi/snow/snowbook.html",
        provenanceNote: "Primary treatise containing Table I daily onset counts, dot map, and Workhouse/Brewery/Hampstead case studies.",
      },
      {
        id: "soho-bib-2",
        citation: "Whitehead, H., & Cholera Inquiry Committee (1855). Report on the Cholera Outbreak in the Parish of St. James, Westminster, During the Autumn of 1854. London: J. Churchill.",
        archiveOrPublisher: "St. James Vestry / Wellcome Collection",
        year: 1855,
        url: "https://www.ph.ucla.edu/epi/snow/whitehead.html",
        provenanceNote: "Independent parish inquiry locating index case Baby Frances Lewis at 40 Broad St and excavating the leaking cesspool.",
      },
    ],
  };
}

const outDir = join(import.meta.dir, "..", "packs");
mkdirSync(outDir, { recursive: true });

const packs = [buildSingaporePack(), buildNycPack(), buildSohoPack()];
const manifestEntries: {
  id: string;
  title: string;
  subtitle: string;
  domain: string;
  eraLabel: string;
  locationLabel: string;
  file: string;
  baselineSha256: string;
  calibrationAutoAcc: number;
  routedFields: number;
}[] = [];

for (const pack of packs) {
  const checked = validateScenarioPack(pack);
  if (!checked.ok) {
    console.error(`Pack '${pack.id}' failed validation:`, checked.issues);
    process.exit(1);
  }
  const cal = computeCalibrationReport(pack);
  const sim = runSpatialSimulation(pack);
  const file = `${pack.id}.json`;
  writeFileSync(join(outDir, file), JSON.stringify(pack, null, 2) + "\n");
  manifestEntries.push({
    id: pack.id,
    title: pack.title,
    subtitle: pack.subtitle,
    domain: pack.domain,
    eraLabel: pack.eraLabel,
    locationLabel: pack.locationLabel,
    file,
    baselineSha256: sim.sha256Digest,
    calibrationAutoAcc: cal.autoAcceptAccuracy,
    routedFields: cal.routedToHistorianCount,
  });
  console.log(
    `OK ${pack.id}: ${pack.documents.length} docs, ${cal.routedToHistorianCount}/${cal.totalFields} routed to historian (auto-acc ${Math.round(cal.autoAcceptAccuracy * 100)}%), baseline SHA-256 ${sim.sha256Digest.slice(0, 16)}…`,
  );
}

writeFileSync(
  join(outDir, "manifest.json"),
  JSON.stringify(
    {
      schemaVersion: "1.0.0",
      generatedAt: "2026-12-15",
      packs: manifestEntries,
    },
    null,
    2,
  ) + "\n",
);
console.log(`Wrote packs/manifest.json (${manifestEntries.length} packs).`);
