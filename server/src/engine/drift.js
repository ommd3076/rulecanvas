import { evaluatePolicyGraph } from './evaluator.js';

/**
 * Shadow-Mode Policy Drift Simulator.
 *
 * Replays historical Decision Receipt payloads stored in MongoDB across two
 * policy versions (e.g., Live v1 vs. Draft v2) simultaneously, quantifying
 * outcome flips, transition matrices, and exact trace divergence steps.
 */

function findFirstDivergenceStep(baselineTrace = [], candidateTrace = []) {
  const maxLen = Math.max(baselineTrace.length, candidateTrace.length);
  for (let i = 0; i < maxLen; i += 1) {
    const a = baselineTrace[i];
    const b = candidateTrace[i];
    if (!a || !b) {
      return {
        step: i + 1,
        baselineNode: a?.label || 'Ended',
        candidateNode: b?.label || 'Ended',
        baselinePort: a?.portTaken || '-',
        candidatePort: b?.portTaken || '-',
      };
    }
    if (a.nodeId !== b.nodeId || a.portTaken !== b.portTaken) {
      return {
        step: i + 1,
        baselineNode: a.label,
        candidateNode: b.label,
        baselinePort: a.portTaken,
        candidatePort: b.portTaken,
      };
    }
  }
  return null;
}

export function simulatePolicyDrift(baselineSnapshot, candidateSnapshot, historicalRuns = []) {
  const transitionMap = new Map();
  const baselineOutcomeCounts = {};
  const candidateOutcomeCounts = {};
  const cases = [];

  let unchangedCount = 0;
  let flippedCount = 0;
  let errorCount = 0;

  for (const run of historicalRuns) {
    const payload = run.inputPayload;
    let baselineRes;
    let candidateRes;
    let caseError = null;

    try {
      baselineRes = evaluatePolicyGraph(baselineSnapshot, payload);
    } catch (err) {
      caseError = `Baseline error: ${err.message}`;
    }

    try {
      candidateRes = evaluatePolicyGraph(candidateSnapshot, payload);
    } catch (err) {
      caseError = caseError ? `${caseError}; Candidate error: ${err.message}` : `Candidate error: ${err.message}`;
    }

    if (caseError || !baselineRes || !candidateRes) {
      errorCount += 1;
      cases.push({
        runId: String(run._id || run.id || cases.length + 1),
        createdAt: run.createdAt || null,
        inputPayload: payload,
        baselineOutcome: baselineRes?.outcome || 'VALIDATION_ERROR',
        baselineStatus: baselineRes?.decisionStatus || 'BLOCKED',
        candidateOutcome: candidateRes?.outcome || 'VALIDATION_ERROR',
        candidateStatus: candidateRes?.decisionStatus || 'BLOCKED',
        flipped: true,
        error: caseError,
        baselineTrace: baselineRes?.trace || [],
        candidateTrace: candidateRes?.trace || [],
        firstDivergence: null,
      });
      continue;
    }

    const from = baselineRes.outcome;
    const to = candidateRes.outcome;
    const flipped = from !== to;

    baselineOutcomeCounts[from] = (baselineOutcomeCounts[from] || 0) + 1;
    candidateOutcomeCounts[to] = (candidateOutcomeCounts[to] || 0) + 1;

    if (flipped) {
      flippedCount += 1;
      const key = `${from}::${to}`;
      if (!transitionMap.has(key)) {
        transitionMap.set(key, { from, to, count: 0 });
      }
      transitionMap.get(key).count += 1;
    } else {
      unchangedCount += 1;
    }

    cases.push({
      runId: String(run._id || run.id || cases.length + 1),
      createdAt: run.createdAt || null,
      inputPayload: payload,
      baselineOutcome: from,
      baselineStatus: baselineRes.decisionStatus,
      candidateOutcome: to,
      candidateStatus: candidateRes.decisionStatus,
      flipped,
      error: null,
      baselineTrace: baselineRes.trace,
      candidateTrace: candidateRes.trace,
      firstDivergence: flipped ? findFirstDivergenceStep(baselineRes.trace, candidateRes.trace) : null,
    });
  }

  const totalReplayed = historicalRuns.length;
  const flipRatePercent =
    totalReplayed > 0 ? Number(((flippedCount / totalReplayed) * 100).toFixed(1)) : 0;

  return {
    totalReplayed,
    unchangedCount,
    flippedCount,
    errorCount,
    flipRatePercent,
    transitionMatrix: [...transitionMap.values()].sort((a, b) => b.count - a.count),
    outcomeCounts: {
      baseline: baselineOutcomeCounts,
      candidate: candidateOutcomeCounts,
    },
    cases,
  };
}
