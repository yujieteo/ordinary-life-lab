import type { ScenarioPack, SublationCandidate } from "./types.ts";

/**
 * Primitive 3: HegelLineage + WorkMem Separation
 * Unifies:
 * - The Hegel Machine (arXiv:2612.13350): causal lineage of assumptions; narrow domains of validity rather than overwriting refuted laws
 * - WorkMem (arXiv:2612.20547): strict boundary between immutable Workspace Context (raw archival evidence) and revisable Workspace Memory (active model)
 */

export interface AssumptionNode {
  readonly id: string;
  readonly parentId: string | null;
  readonly title: string;
  readonly statement: string;
  readonly domainOfValidity: string;
  readonly status: "active" | "narrowed-valid-within-domain" | "falsified-attempt";
  readonly explainedFactIds: readonly string[];
  readonly refutingAnomalyPassageId?: string;
  readonly liftedInvariant?: string;
}

export interface HegelLineageState {
  /** Immutable Workspace Context: archival anomaly & evidence anchors (never overwritten). */
  readonly immutableContextPassageId: string;
  /** Revisable Workspace Memory: strictly append-only causal tree of assumptions. */
  readonly nodes: readonly AssumptionNode[];
  readonly activeNodeId: string;
}

export interface SublationOutcome {
  readonly state: HegelLineageState;
  readonly isCorrectSublation: boolean;
  readonly monotonicCoverage: boolean;
  readonly preservesPriorDomain: boolean;
  readonly coverageBefore: number;
  readonly coverageAfter: number;
  readonly critique: string;
}

export function createHegelLineage(pack: ScenarioPack): HegelLineageState {
  const init = pack.hegelArc.initialAssumption;
  return {
    immutableContextPassageId: pack.hegelArc.anomalyPassageId,
    nodes: [
      {
        id: init.id,
        parentId: null,
        title: init.title,
        statement: init.statement,
        domainOfValidity: init.originalDomain,
        status: "active",
        explainedFactIds: [...init.explainedFactIds],
      },
    ],
    activeNodeId: init.id,
  };
}

/**
 * Applies a Hegelian sublation: NEVER deletes or overwrites the initial assumption.
 * Instead narrows the parent's domain of validity and appends a child synthesis node,
 * checking monotonic explanatory coverage over the immutable evidence ledger.
 */
export function applySublation(
  state: HegelLineageState,
  pack: ScenarioPack,
  candidateId: string,
): SublationOutcome {
  const candidate: SublationCandidate | undefined = pack.hegelArc.sublationOptions.find((o) => o.id === candidateId);
  if (!candidate) {
    throw new Error(`Unknown sublation candidate '${candidateId}'`);
  }

  const root = state.nodes[0]!;
  const isCorrect = candidate.id === pack.hegelArc.correctSublationId;
  const unionExplained = [...new Set([...root.explainedFactIds, ...candidate.newlyExplainedFactIds])];
  const monotonicCoverage =
    candidate.preservesOldDomain &&
    root.explainedFactIds.every((fid) => unionExplained.includes(fid)) &&
    unionExplained.length > root.explainedFactIds.length;

  const updatedRoot: AssumptionNode = {
    ...root,
    domainOfValidity: isCorrect ? candidate.narrowedOldDomain : root.domainOfValidity,
    status: isCorrect ? "narrowed-valid-within-domain" : "active",
    refutingAnomalyPassageId: pack.hegelArc.anomalyPassageId,
  };

  const childNode: AssumptionNode = {
    id: `${candidate.id}__v${state.nodes.length + 1}`,
    parentId: root.id,
    title: candidate.label,
    statement: candidate.newStatement,
    domainOfValidity: isCorrect ? `Subsumes narrowed parent (${candidate.narrowedOldDomain}) + anomaly` : "Incomplete / non-monotonic scope",
    status: isCorrect ? "active" : "falsified-attempt",
    explainedFactIds: candidate.preservesOldDomain ? unionExplained : [...candidate.newlyExplainedFactIds],
    refutingAnomalyPassageId: pack.hegelArc.anomalyPassageId,
    liftedInvariant: candidate.liftedInvariant,
  };

  const nextNodes = [updatedRoot, ...state.nodes.slice(1), childNode];

  return {
    state: {
      ...state,
      nodes: nextNodes,
      activeNodeId: isCorrect ? childNode.id : root.id,
    },
    isCorrectSublation: isCorrect,
    monotonicCoverage,
    preservesPriorDomain: candidate.preservesOldDomain,
    coverageBefore: root.explainedFactIds.length,
    coverageAfter: childNode.explainedFactIds.length,
    critique: candidate.critique,
  };
}
