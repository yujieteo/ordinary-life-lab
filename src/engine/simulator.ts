import { sha256Hex } from "./sha256.ts";
import type { ScenarioPack } from "./types.ts";

/**
 * Primitive 4: SpatialABM
 * Unifies:
 * - Deterministic Narrative Gravity (arXiv:2611.11212): SHA-256-verified deterministic ABM + bounded-rationality rules
 * - Building New York City with Agents (arXiv:2612.07444): parcel-level urban footprints
 * - Finding Changes on Earth (arXiv:2612.13564) & DIRA (arXiv:2612.19155): spatio-temporal era change localization
 * - ArchaeoRestore (arXiv:2612.18421): locking intact documented geometry vs. reconstructed interior estimates
 */

export interface DaySnapshot {
  readonly day: number;
  readonly meanNetBalance: number;
  readonly meanShelterShare: number; // 0..1
  readonly meanCalories: number;
  readonly meanWalkMinutes: number;
  readonly cumulativeIncidents: number;
  readonly householdsInDeficit: number;
  readonly totalHouseholds: number;
}

export interface ArchetypeOutcome {
  readonly archetypeId: string;
  readonly name: string;
  readonly parcelId: string;
  readonly count: number;
  readonly meanDailyIncome: number;
  readonly meanDailyFixedCost: number;
  readonly meanDailyShelterCost: number;
  readonly meanDailySubsistenceCost: number;
  readonly meanNetBalance: number;
  readonly shelterShare: number;
  readonly meanCalories: number;
  readonly calorieFloor: number;
  readonly walkMinutes: number;
  readonly cumulativeIncidents: number;
  readonly deficitFraction: number;
}

export interface ConservationLawCheck {
  readonly id: string;
  readonly name: string;
  readonly observedValue: number;
  readonly criticalValue: number;
  readonly comparator: ">=" | "<=";
  readonly unit: string;
  readonly satisfied: boolean;
  readonly formulaDescription: string;
}

export interface SimulationResult {
  readonly packId: string;
  readonly seed: number;
  readonly horizonDays: number;
  readonly levers: Readonly<Record<string, number>>;
  readonly daily: readonly DaySnapshot[];
  readonly archetypes: readonly ArchetypeOutcome[];
  readonly conservationChecks: readonly ConservationLawCheck[];
  readonly summary: {
    readonly meanNetBalance: number;
    readonly meanShelterShare: number;
    readonly meanCalories: number;
    readonly cumulativeIncidents: number;
    readonly deficitFraction: number;
    readonly allLawsSatisfied: boolean;
  };
  /** Deterministic SHA-256 execution digest verifying bit-identical replayability. */
  readonly sha256Digest: string;
}

export interface EraChangeLocalization {
  readonly queryId: string;
  readonly query: string;
  readonly epochFrom: string;
  readonly epochTo: string;
  readonly explanation: string;
  readonly parcelDeltas: readonly {
    readonly parcelId: string;
    readonly label: string;
    readonly geometryStatus: "documented-intact" | "reconstructed-inferred";
    readonly occupantsFrom: number;
    readonly occupantsTo: number;
    readonly metricFrom: number;
    readonly metricTo: number;
    readonly metricLabel: string;
    readonly conditionFrom: string;
    readonly conditionTo: string;
  }[];
}

/** Deterministic Mulberry32 PRNG (identical 32-bit integer arithmetic across all JS engines). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function defaultLevers(pack: ScenarioPack): Record<string, number> {
  const out: Record<string, number> = {};
  for (const lever of pack.spatialModel.levers) {
    out[lever.id] = lever.defaultValue;
  }
  return out;
}

export function runSpatialSimulation(
  pack: ScenarioPack,
  leverOverrides: Readonly<Record<string, number>> = {},
  seed: number = pack.spatialModel.defaultSeed,
): SimulationResult {
  const levers: Record<string, number> = {};
  const defaults = new Map<string, number>();
  for (const l of pack.spatialModel.levers) {
    defaults.set(l.id, l.defaultValue);
    const raw = leverOverrides[l.id] ?? l.defaultValue;
    const clamped = Math.max(l.min, Math.min(l.max, raw));
    levers[l.id] = round4(clamped);
  }

  const rng = mulberry32(seed);
  const horizon = pack.spatialModel.horizonDays;
  const archetypes = pack.spatialModel.agentArchetypes;
  const totalHouseholds = archetypes.reduce((acc, a) => acc + a.count, 0);

  // Per-archetype accumulators
  const accMap = new Map(
    archetypes.map((a) => [
      a.id,
      {
        incomeSum: 0,
        fixedSum: 0,
        shelterSum: 0,
        subsistSum: 0,
        netSum: 0,
        calSum: 0,
        walkSum: 0,
        incidents: 0,
        deficitDays: 0,
      },
    ]),
  );

  const daily: DaySnapshot[] = [];
  let totalIncidentsSoFar = 0;

  for (let day = 1; day <= horizon; day++) {
    let dayNetWeighted = 0;
    let dayShelterShareWeighted = 0;
    let dayCalWeighted = 0;
    let dayWalkWeighted = 0;
    let dayDeficitCount = 0;

    for (const arch of archetypes) {
      let income = arch.baseIncomePerDay;
      let fixedCost = arch.baseFixedCostPerDay;
      let shelterCost = arch.baseShelterCostPerDay;
      let subsistenceCost = arch.baseSubsistenceCostPerDay;
      let riskExposure = arch.baseRiskExposure;
      let calories = arch.baseCaloriesPerDay;
      let walkMinutes = arch.walkRadiusMinutes;

      for (const eff of arch.leverEffects) {
        const val = levers[eff.leverId] ?? defaults.get(eff.leverId) ?? 0;
        const base = defaults.get(eff.leverId) ?? 0;
        if (eff.activeFromLeverDay) {
          // Lever value specifies a day threshold (e.g. handle removal day); effect activates once day >= val.
          if (day >= val) {
            if (eff.target === "riskExposure") riskExposure += eff.coefficient;
            else if (eff.target === "income") income += eff.coefficient;
            else if (eff.target === "shelterCost") shelterCost += eff.coefficient;
          }
        } else {
          const delta = val - base;
          switch (eff.target) {
            case "income": income += delta * eff.coefficient; break;
            case "fixedCost": fixedCost += delta * eff.coefficient; break;
            case "shelterCost": shelterCost += delta * eff.coefficient; break;
            case "subsistenceCost": subsistenceCost += delta * eff.coefficient; break;
            case "riskExposure": riskExposure += delta * eff.coefficient; break;
            case "calories": calories += delta * eff.coefficient; break;
            case "walkMinutes": walkMinutes += delta * eff.coefficient; break;
          }
        }
      }

      // Deterministic daily micro-variance (+/- 4% income jitter)
      const jitter = (rng() - 0.5) * 0.08;
      income = Math.max(0.01, income * (1 + jitter));
      fixedCost = Math.max(0, fixedCost);
      shelterCost = Math.max(0, shelterCost);
      subsistenceCost = Math.max(0, subsistenceCost);
      walkMinutes = Math.max(1, walkMinutes);

      // Bounded-rationality Theory-of-Mind adaptation: if budget is negative, household compresses food intake first
      let net = income - fixedCost - shelterCost - subsistenceCost;
      if (net < 0) {
        const shortfallRatio = Math.min(0.45, Math.abs(net) / Math.max(0.05, subsistenceCost + 0.05));
        calories = Math.max(900, calories * (1 - shortfallRatio));
      }

      // Natural epidemic / shock curve attenuation across the horizon for acute outbreak packs
      const boundedRisk = Math.max(0, Math.min(0.95, riskExposure));
      let dayIncidents = 0;
      for (let h = 0; h < arch.count; h++) {
        if (rng() < boundedRisk) dayIncidents++;
      }
      totalIncidentsSoFar += dayIncidents;

      const acc = accMap.get(arch.id)!;
      acc.incomeSum += income;
      acc.fixedSum += fixedCost;
      acc.shelterSum += shelterCost;
      acc.subsistSum += subsistenceCost;
      acc.netSum += net;
      acc.calSum += calories;
      acc.walkSum += walkMinutes;
      acc.incidents += dayIncidents;
      if (net < 0 || calories < arch.calorieFloor) {
        acc.deficitDays += 1;
        dayDeficitCount += arch.count;
      }

      const shelterShare = shelterCost / Math.max(0.01, income);
      dayNetWeighted += net * arch.count;
      dayShelterShareWeighted += shelterShare * arch.count;
      dayCalWeighted += calories * arch.count;
      dayWalkWeighted += walkMinutes * arch.count;
    }

    daily.push({
      day,
      meanNetBalance: round4(dayNetWeighted / Math.max(1, totalHouseholds)),
      meanShelterShare: round4(dayShelterShareWeighted / Math.max(1, totalHouseholds)),
      meanCalories: round4(dayCalWeighted / Math.max(1, totalHouseholds)),
      meanWalkMinutes: round4(dayWalkWeighted / Math.max(1, totalHouseholds)),
      cumulativeIncidents: totalIncidentsSoFar,
      householdsInDeficit: dayDeficitCount,
      totalHouseholds,
    });
  }

  const archetypeOutcomes: ArchetypeOutcome[] = archetypes.map((arch) => {
    const acc = accMap.get(arch.id)!;
    const meanInc = acc.incomeSum / horizon;
    const meanShelter = acc.shelterSum / horizon;
    return {
      archetypeId: arch.id,
      name: arch.name,
      parcelId: arch.parcelId,
      count: arch.count,
      meanDailyIncome: round4(meanInc),
      meanDailyFixedCost: round4(acc.fixedSum / horizon),
      meanDailyShelterCost: round4(meanShelter),
      meanDailySubsistenceCost: round4(acc.subsistSum / horizon),
      meanNetBalance: round4(acc.netSum / horizon),
      shelterShare: round4(meanShelter / Math.max(0.01, meanInc)),
      meanCalories: round4(acc.calSum / horizon),
      calorieFloor: arch.calorieFloor,
      walkMinutes: round4(acc.walkSum / horizon),
      cumulativeIncidents: acc.incidents,
      deficitFraction: round4(acc.deficitDays / horizon),
    };
  });

  const meanNetBalance = round4(daily.reduce((s, d) => s + d.meanNetBalance, 0) / horizon);
  const meanShelterShare = round4(daily.reduce((s, d) => s + d.meanShelterShare, 0) / horizon);
  const meanCalories = round4(daily.reduce((s, d) => s + d.meanCalories, 0) / horizon);
  const deficitFraction = round4(
    daily.reduce((s, d) => s + d.householdsInDeficit / Math.max(1, d.totalHouseholds), 0) / horizon,
  );
  const meanWalkMinutes = round4(daily.reduce((s, d) => s + d.meanWalkMinutes, 0) / horizon);
  const incidentRatePct = round4((totalIncidentsSoFar / Math.max(1, totalHouseholds)) * 100);

  // Evaluate declarative conservation laws from the pack
  const conservationChecks: ConservationLawCheck[] = pack.spatialModel.conservationLaws.map((law) => {
    let observed = meanNetBalance;
    if (law.id.includes("calorie")) observed = meanCalories;
    else if (law.id.includes("rent") || law.id.includes("shelter")) observed = round4(meanShelterShare * 100);
    else if (law.id.includes("walk") || law.id.includes("radius")) observed = meanWalkMinutes;
    else if (law.id.includes("incident") || law.id.includes("mortality") || law.id.includes("attack")) observed = incidentRatePct;
    else if (law.id.includes("deficit")) observed = round4(deficitFraction * 100);

    const satisfied = law.comparator === ">=" ? observed >= law.criticalValue : observed <= law.criticalValue;
    return {
      id: law.id,
      name: law.name,
      observedValue: observed,
      criticalValue: law.criticalValue,
      comparator: law.comparator,
      unit: law.unit,
      satisfied,
      formulaDescription: law.formulaDescription,
    };
  });

  const summary = {
    meanNetBalance,
    meanShelterShare,
    meanCalories,
    cumulativeIncidents: totalIncidentsSoFar,
    deficitFraction,
    allLawsSatisfied: conservationChecks.every((c) => c.satisfied),
  };

  // Canonical deterministic serialization for SHA-256 verification
  const canonicalPayload = JSON.stringify({
    packId: pack.id,
    seed,
    horizonDays: horizon,
    levers: Object.keys(levers).sort().map((k) => [k, levers[k]]),
    summary,
    daily,
  });
  const sha256Digest = sha256Hex(canonicalPayload);

  return {
    packId: pack.id,
    seed,
    horizonDays: horizon,
    levers,
    daily,
    archetypes: archetypeOutcomes,
    conservationChecks,
    summary,
    sha256Digest,
  };
}

export function localizeEraChange(pack: ScenarioPack, queryId: string): EraChangeLocalization {
  const q = pack.spatialModel.changeQueries.find((item) => item.id === queryId);
  if (!q) throw new Error(`Unknown change query '${queryId}'`);
  const parcelDeltas = q.targetParcelIds.map((pid) => {
    const parcel = pack.spatialModel.parcels.find((p) => p.id === pid)!;
    const stFrom = parcel.eraStates.find((s) => s.eraId === q.epochFrom) ?? parcel.eraStates[0]!;
    const stTo = parcel.eraStates.find((s) => s.eraId === q.epochTo) ?? parcel.eraStates[parcel.eraStates.length - 1]!;
    return {
      parcelId: parcel.id,
      label: parcel.label,
      geometryStatus: parcel.geometryStatus,
      occupantsFrom: stFrom.occupants,
      occupantsTo: stTo.occupants,
      metricFrom: stFrom.metricValue,
      metricTo: stTo.metricValue,
      metricLabel: stTo.metricLabel,
      conditionFrom: stFrom.conditionTag,
      conditionTo: stTo.conditionTag,
    };
  });
  return {
    queryId: q.id,
    query: q.query,
    epochFrom: q.epochFrom,
    epochTo: q.epochTo,
    explanation: q.explanation,
    parcelDeltas,
  };
}
