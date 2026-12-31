/**
 * Pre-Publish Policy Compiler & 4-Point Logic Safety Checker.
 *
 * Every draft Policy Graph must pass deterministic verification in O(V + E)
 * before it can be compiled into an immutable PolicyVersion snapshot:
 *   1. Dead-Rule Detection (BFS reachability from the Start node)
 *   2. Loop Prevention (3-color DFS cycle detection)
 *   3. Missing-Path Guard (complete true/false branching and valid ports)
 *   4. Numeric Threshold Gap Detector (uncovered boundary values on numeric fields)
 */

function normalizeNodesAndEdges(policy) {
  const nodes = Array.isArray(policy?.nodes) ? policy.nodes : [];
  const edges = Array.isArray(policy?.edges) ? policy.edges : [];
  const fields = Array.isArray(policy?.fields) ? policy.fields : [];
  return { nodes, edges, fields };
}

/**
 * Collects numeric comparison constraints from condition nodes and logic groups
 * so the threshold gap detector can spot uncovered equality boundaries.
 */
const VALID_OPERATORS = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in']);

function collectNumericConstraints(nodes) {
  const byField = new Map();

  const record = (field, operator, value, nodeId, label) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    if (!['gt', 'gte', 'lt', 'lte', 'eq', 'neq'].includes(operator)) return;
    if (!byField.has(field)) {
      byField.set(field, []);
    }
    byField.get(field).push({ operator, value, nodeId, label });
  };

  for (const node of nodes) {
    if (node.type === 'condition' && node.config?.field) {
      record(node.config.field, node.config.operator, node.config.value, node.id, node.label);
    } else if (node.type === 'logic_group' && Array.isArray(node.config?.conditions)) {
      for (const cond of node.config.conditions) {
        if (cond?.field) {
          record(cond.field, cond.operator, cond.value, node.id, node.label);
        }
      }
    }
  }

  return byField;
}

/**
 * Runs the 4-Point Logic Safety Checker on a Policy Graph.
 * Returns structured pass/fail/warn diagnostics and offending node IDs.
 */
export function compilePolicyGraph(policy) {
  const { nodes, edges, fields } = normalizeNodesAndEdges(policy);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const fieldMap = new Map(fields.map((f) => [f.name, f]));

  const outgoingByNode = new Map();
  for (const n of nodes) {
    outgoingByNode.set(n.id, []);
  }
  for (const e of edges) {
    if (outgoingByNode.has(e.source)) {
      outgoingByNode.get(e.source).push(e);
    }
  }

  // --- Check 1: Dead-Rule Detection (BFS from Start) ---
  const startNodes = nodes.filter((n) => n.type === 'start');
  const unreachableNodeIds = [];
  let deadRuleCheck;

  if (startNodes.length !== 1) {
    const offending = startNodes.map((n) => n.id);
    deadRuleCheck = {
      id: 'dead_rule_detection',
      name: 'Dead-Rule Detection',
      status: 'FAIL',
      message:
        startNodes.length === 0
          ? 'Policy Graph must contain exactly one Start node.'
          : `Policy Graph has ${startNodes.length} Start nodes; exactly one is required.`,
      offendingNodeIds: offending,
    };
  } else {
    const startNode = startNodes[0];
    const visited = new Set([startNode.id]);
    const queue = [startNode.id];

    while (queue.length > 0) {
      const currentId = queue.shift();
      for (const edge of outgoingByNode.get(currentId) || []) {
        if (nodeMap.has(edge.target) && !visited.has(edge.target)) {
          visited.add(edge.target);
          queue.push(edge.target);
        }
      }
    }

    for (const node of nodes) {
      if (!visited.has(node.id)) {
        unreachableNodeIds.push(node.id);
      }
    }

    deadRuleCheck =
      unreachableNodeIds.length > 0
        ? {
            id: 'dead_rule_detection',
            name: 'Dead-Rule Detection',
            status: 'FAIL',
            message: `${unreachableNodeIds.length} unreachable rule node(s) detected from Start: ${unreachableNodeIds.join(', ')}.`,
            offendingNodeIds: unreachableNodeIds,
          }
        : {
            id: 'dead_rule_detection',
            name: 'Dead-Rule Detection',
            status: 'PASS',
            message: `All ${nodes.length} node(s) are reachable from the Start entry point.`,
            offendingNodeIds: [],
          };
  }

  // --- Check 2: Loop Prevention (3-Color DFS) ---
  // 0 = unvisited, 1 = visiting (on active path), 2 = finished
  const color = new Map(nodes.map((n) => [n.id, 0]));
  const cycleNodeIds = new Set();

  function dfs(nodeId, stack) {
    color.set(nodeId, 1);
    stack.push(nodeId);

    for (const edge of outgoingByNode.get(nodeId) || []) {
      if (!nodeMap.has(edge.target)) continue;
      const targetColor = color.get(edge.target);
      if (targetColor === 1) {
        const cycleStartIdx = stack.indexOf(edge.target);
        for (let i = cycleStartIdx; i < stack.length; i += 1) {
          cycleNodeIds.add(stack[i]);
        }
      } else if (targetColor === 0) {
        dfs(edge.target, stack);
      }
    }

    stack.pop();
    color.set(nodeId, 2);
  }

  for (const node of nodes) {
    if (color.get(node.id) === 0) {
      dfs(node.id, []);
    }
  }

  const loopCheck =
    cycleNodeIds.size > 0
      ? {
          id: 'loop_prevention',
          name: 'Loop Prevention',
          status: 'FAIL',
          message: `Circular decision loop detected involving node(s): ${[...cycleNodeIds].join(', ')}.`,
          offendingNodeIds: [...cycleNodeIds],
        }
      : {
          id: 'loop_prevention',
          name: 'Loop Prevention',
          status: 'PASS',
          message: 'Policy Graph is acyclic; every evaluation path is guaranteed to terminate.',
          offendingNodeIds: [],
        };

  // --- Check 3: Missing-Path Guard ---
  const missingPathNodes = new Set();
  const missingPathReasons = [];

  const seenNodeIds = new Set();
  for (const node of nodes) {
    if (seenNodeIds.has(node.id)) {
      missingPathNodes.add(node.id);
      missingPathReasons.push(`Duplicate node id "${node.id}" detected in Policy Graph.`);
    } else {
      seenNodeIds.add(node.id);
    }
  }

  for (const edge of edges) {
    if (!nodeMap.has(edge.source) || !nodeMap.has(edge.target)) {
      if (nodeMap.has(edge.source)) missingPathNodes.add(edge.source);
      missingPathReasons.push(`Edge "${edge.id}" references a missing source or target node.`);
    }
  }

  for (const node of nodes) {
    const out = outgoingByNode.get(node.id) || [];

    if (node.type === 'start') {
      const nextEdges = out.filter((e) => e.port === 'next');
      if (nextEdges.length !== 1) {
        missingPathNodes.add(node.id);
        missingPathReasons.push('Start node must have exactly one outgoing "next" edge.');
      }
    } else if (node.type === 'condition' || node.type === 'logic_group') {
      const trueEdges = out.filter((e) => e.port === 'true');
      const falseEdges = out.filter((e) => e.port === 'false');
      if (trueEdges.length !== 1 || falseEdges.length !== 1) {
        missingPathNodes.add(node.id);
        missingPathReasons.push(
          `"${node.label || node.id}" requires exactly one true branch and one false branch.`
        );
      }
      if (node.type === 'condition') {
        const refField = node.config?.field;
        if (!refField || !fieldMap.has(refField)) {
          missingPathNodes.add(node.id);
          missingPathReasons.push(
            `"${node.label || node.id}" references unknown or unset schema field "${refField || ''}".`
          );
        }
        if (!VALID_OPERATORS.has(node.config?.operator)) {
          missingPathNodes.add(node.id);
          missingPathReasons.push(
            `"${node.label || node.id}" uses unsupported operator "${node.config?.operator || ''}".`
          );
        }
      } else if (node.type === 'logic_group') {
        const conds = node.config?.conditions || [];
        if (conds.length === 0) {
          missingPathNodes.add(node.id);
          missingPathReasons.push(`Logic Group "${node.label || node.id}" has no conditions.`);
        }
        for (const c of conds) {
          if (!c?.field || !fieldMap.has(c.field)) {
            missingPathNodes.add(node.id);
            missingPathReasons.push(
              `Logic Group "${node.label || node.id}" references unknown field "${c?.field || ''}".`
            );
          }
          if (!VALID_OPERATORS.has(c?.operator)) {
            missingPathNodes.add(node.id);
            missingPathReasons.push(
              `Logic Group "${node.label || node.id}" uses unsupported operator "${c?.operator || ''}".`
            );
          }
        }
      }
    } else if (node.type === 'outcome') {
      if (out.length > 0) {
        missingPathNodes.add(node.id);
        missingPathReasons.push(`Outcome "${node.label || node.id}" cannot have outgoing edges.`);
      }
      if (!node.config?.outcomeCode) {
        missingPathNodes.add(node.id);
        missingPathReasons.push(`Outcome "${node.label || node.id}" is missing an outcomeCode.`);
      }
    }
  }

  const outcomeNodes = nodes.filter((n) => n.type === 'outcome');
  if (outcomeNodes.length === 0) {
    missingPathReasons.push('Policy Graph must include at least one terminal Outcome node.');
  }

  const missingPathCheck =
    missingPathReasons.length > 0
      ? {
          id: 'missing_path_guard',
          name: 'Missing-Path Guard',
          status: 'FAIL',
          message: missingPathReasons[0],
          details: missingPathReasons,
          offendingNodeIds: [...missingPathNodes],
        }
      : {
          id: 'missing_path_guard',
          name: 'Missing-Path Guard',
          status: 'PASS',
          message: 'Every Decision Rule and Logic Group has complete true/false branches.',
          offendingNodeIds: [],
        };

  // --- Check 4: Numeric Threshold Gap Detector ---
  const numericFieldNames = new Set(
    fields.filter((f) => f.type === 'number').map((f) => f.name)
  );
  const constraintsByField = collectNumericConstraints(nodes);
  const thresholdWarnings = [];
  const thresholdOffending = new Set();

  for (const [fieldName, constraints] of constraintsByField.entries()) {
    if (!numericFieldNames.has(fieldName)) continue;

    const gtVals = constraints.filter((c) => c.operator === 'gt');
    const ltVals = constraints.filter((c) => c.operator === 'lt');
    const gteVals = constraints.filter((c) => c.operator === 'gte');
    const lteVals = constraints.filter((c) => c.operator === 'lte');
    const eqVals = constraints.filter((c) => c.operator === 'eq');

    // Case A: Exact boundary gap (e.g., field > X paired with field < X, leaving X uncovered)
    for (const gtC of gtVals) {
      for (const ltC of ltVals) {
        if (gtC.value === ltC.value) {
          const boundaryCovered =
            gteVals.some((c) => c.value === gtC.value) ||
            lteVals.some((c) => c.value === gtC.value) ||
            eqVals.some((c) => c.value === gtC.value);
          if (!boundaryCovered) {
            thresholdWarnings.push(
              `Boundary value ${fieldName} == ${gtC.value} is uncovered between ">" and "<" rules.`
            );
            thresholdOffending.add(gtC.nodeId);
            thresholdOffending.add(ltC.nodeId);
          }
        } else if (ltC.value < gtC.value) {
          // Case B: Open middle interval gap when strict bounds leave [lt, gt] uncovered.
          // Only treat the interval as bridged when gte/lte rules actually cover all of [lt, gt].
          const coveredBySingleGte = gteVals.some((c) => c.value <= ltC.value);
          const coveredBySingleLte = lteVals.some((c) => c.value >= gtC.value);
          const coveredByPair = lteVals.some(
            (lteC) =>
              lteC.value >= ltC.value &&
              gteVals.some((gteC) => gteC.value <= gtC.value && gteC.value <= lteC.value)
          );
          const hasBridge = coveredBySingleGte || coveredBySingleLte || coveredByPair;
          if (!hasBridge && constraints.length <= 4) {
            thresholdWarnings.push(
              `Interval gap on "${fieldName}": values between ${ltC.value} and ${gtC.value} fall into fallback branches.`
            );
            thresholdOffending.add(gtC.nodeId);
            thresholdOffending.add(ltC.nodeId);
          }
        }
      }
    }
  }

  const thresholdGapCheck =
    thresholdWarnings.length > 0
      ? {
          id: 'numeric_threshold_gap',
          name: 'Numeric Threshold Gap Detector',
          status: 'WARN',
          message: thresholdWarnings[0],
          details: thresholdWarnings,
          offendingNodeIds: [...thresholdOffending],
        }
      : {
          id: 'numeric_threshold_gap',
          name: 'Numeric Threshold Gap Detector',
          status: 'PASS',
          message: 'No uncovered numeric boundary equality gaps detected.',
          offendingNodeIds: [],
        };

  const checks = [deadRuleCheck, loopCheck, missingPathCheck, thresholdGapCheck];
  const errors = checks.filter((c) => c.status === 'FAIL').length;
  const warnings = checks.filter((c) => c.status === 'WARN').length;

  const allOffending = new Set();
  for (const c of checks) {
    for (const id of c.offendingNodeIds || []) {
      allOffending.add(id);
    }
  }

  return {
    valid: errors === 0,
    summary: { errors, warnings, totalChecks: checks.length },
    checks,
    offendingNodeIds: [...allOffending],
    compiledAt: new Date().toISOString(),
  };
}
