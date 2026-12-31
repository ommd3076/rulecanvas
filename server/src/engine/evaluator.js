import crypto from 'node:crypto';

/**
 * Pure Deterministic Policy Evaluator & Version Fingerprinter.
 *
 * - Canonical SHA-256 hashing ignores canvas layout coordinates (x, y) so moving
 *   a card on screen never alters the cryptographic policy fingerprint.
 * - Input validation enforces strict runtime types without silent coercion.
 * - Evaluation walks edges deterministically from Start to a terminal Outcome.
 */

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`);
  return `{${entries.join(',')}}`;
}

/**
 * Computes a deterministic SHA-256 fingerprint for a policy's executable logic.
 */
export function computePolicyHash({ slug, fields = [], nodes = [], edges = [] }) {
  const logicPayload = {
    slug,
    fields: [...fields]
      .map((f) => ({
        name: f.name,
        type: f.type,
        required: Boolean(f.required),
        enumValues: f.enumValues ? [...f.enumValues] : [],
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    nodes: [...nodes]
      .map((n) => ({
        id: n.id,
        type: n.type,
        label: n.label,
        config: n.config || {},
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    edges: [...edges]
      .map((e) => ({
        source: e.source,
        target: e.target,
        port: e.port,
      }))
      .sort((a, b) => `${a.source}:${a.port}:${a.target}`.localeCompare(`${b.source}:${b.port}:${b.target}`)),
  };

  return crypto
    .createHash('sha256')
    .update(canonicalStringify(logicPayload))
    .digest('hex');
}

function hasOwn(obj, key) {
  return obj !== null && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Strictly validates input payload against the policy's typed schema.
 * Never performs silent string-to-number or string-to-boolean coercion.
 */
export function validateInputPayload(fields = [], inputPayload = {}) {
  const errors = [];

  if (!inputPayload || typeof inputPayload !== 'object' || Array.isArray(inputPayload)) {
    return {
      valid: false,
      errors: [{ field: '_payload', message: 'Input payload must be a JSON object.' }],
    };
  }

  for (const field of fields) {
    const val = hasOwn(inputPayload, field.name) ? inputPayload[field.name] : undefined;
    const isMissing = val === undefined || val === null || val === '';

    if (isMissing) {
      if (field.required) {
        errors.push({
          field: field.name,
          message: `Required field "${field.name}" (${field.type}) is missing.`,
        });
      }
      continue;
    }

    if (field.type === 'number') {
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        errors.push({
          field: field.name,
          message: `Field "${field.name}" expects a strict finite number; received ${typeof val}.`,
        });
      }
    } else if (field.type === 'boolean') {
      if (typeof val !== 'boolean') {
        errors.push({
          field: field.name,
          message: `Field "${field.name}" expects a strict boolean; received ${typeof val}.`,
        });
      }
    } else if (field.type === 'enum') {
      if (typeof val !== 'string' || !Array.isArray(field.enumValues) || !field.enumValues.includes(val)) {
        errors.push({
          field: field.name,
          message: `Field "${field.name}" must be one of [${(field.enumValues || []).join(', ')}].`,
        });
      }
    } else if (field.type === 'string') {
      if (typeof val !== 'string') {
        errors.push({
          field: field.name,
          message: `Field "${field.name}" expects a string; received ${typeof val}.`,
        });
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

function evaluateSingleCondition(cond, payload) {
  const actual = hasOwn(payload, cond.field) ? payload[cond.field] : undefined;
  const expected = cond.value;

  switch (cond.operator) {
    case 'eq':
      return actual === expected;
    case 'neq':
      return actual !== expected;
    case 'gt':
      return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
    case 'gte':
      return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
    case 'lt':
      return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
    case 'lte':
      return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
    case 'in':
      return Array.isArray(expected) && expected.includes(actual);
    default:
      throw new Error(`Unsupported comparison operator "${cond.operator}"`);
  }
}

function formatConditionDetails(cond, payload, result) {
  const rawActual = hasOwn(payload, cond.field) ? payload[cond.field] : undefined;
  const actual = JSON.stringify(rawActual);
  const expected = JSON.stringify(cond.value);
  return `${cond.field} (${actual}) ${cond.operator} ${expected} -> ${result ? 'TRUE' : 'FALSE'}`;
}

/**
 * Evaluates an input payload deterministically across a Policy Graph snapshot.
 * Returns outcome, decisionStatus, requiresReview, and the ordered trace[].
 */
export function evaluatePolicyGraph(snapshot, inputPayload) {
  const fields = snapshot?.fields || [];
  const nodes = snapshot?.nodes || [];
  const edges = snapshot?.edges || [];

  const validation = validateInputPayload(fields, inputPayload);
  if (!validation.valid) {
    const err = new Error(validation.errors.map((e) => e.message).join(' '));
    err.code = 'INPUT_VALIDATION_ERROR';
    err.validationErrors = validation.errors;
    throw err;
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const startNode = nodes.find((n) => n.type === 'start');
  if (!startNode) {
    throw new Error('Policy Graph has no Start node.');
  }

  const findEdge = (sourceId, port) =>
    edges.find((e) => e.source === sourceId && e.port === port);

  const trace = [];
  const visited = new Set();
  let current = startNode;
  let step = 0;

  while (current) {
    if (visited.has(current.id)) {
      throw new Error(`Circular loop encountered at node "${current.id}" during evaluation.`);
    }
    visited.add(current.id);
    step += 1;

    if (current.type === 'start') {
      const nextEdge = findEdge(current.id, 'next');
      if (!nextEdge || !nodeMap.has(nextEdge.target)) {
        throw new Error('Start node is missing a valid outgoing "next" edge.');
      }
      trace.push({
        step,
        nodeId: current.id,
        nodeType: current.type,
        label: current.label,
        evaluation: null,
        portTaken: 'next',
        details: 'Evaluation started',
        nextNodeId: nextEdge.target,
      });
      current = nodeMap.get(nextEdge.target);
      continue;
    }

    if (current.type === 'condition') {
      const cond = current.config || {};
      const passed = evaluateSingleCondition(cond, inputPayload);
      const port = passed ? 'true' : 'false';
      const nextEdge = findEdge(current.id, port);
      if (!nextEdge || !nodeMap.has(nextEdge.target)) {
        throw new Error(`Node "${current.id}" is missing outgoing "${port}" edge.`);
      }
      trace.push({
        step,
        nodeId: current.id,
        nodeType: current.type,
        label: current.label,
        evaluation: passed,
        portTaken: port,
        details: formatConditionDetails(cond, inputPayload, passed),
        nextNodeId: nextEdge.target,
      });
      current = nodeMap.get(nextEdge.target);
      continue;
    }

    if (current.type === 'logic_group') {
      const combinator = current.config?.combinator === 'OR' ? 'OR' : 'AND';
      const conds = current.config?.conditions || [];
      const subResults = conds.map((c) => ({
        cond: c,
        passed: evaluateSingleCondition(c, inputPayload),
      }));
      const passed =
        combinator === 'AND'
          ? subResults.every((r) => r.passed)
          : subResults.some((r) => r.passed);
      const port = passed ? 'true' : 'false';
      const nextEdge = findEdge(current.id, port);
      if (!nextEdge || !nodeMap.has(nextEdge.target)) {
        throw new Error(`Logic Group "${current.id}" is missing outgoing "${port}" edge.`);
      }
      const details = `${combinator}(${subResults
        .map((r) => formatConditionDetails(r.cond, inputPayload, r.passed))
        .join('; ')}) -> ${passed ? 'TRUE' : 'FALSE'}`;

      trace.push({
        step,
        nodeId: current.id,
        nodeType: current.type,
        label: current.label,
        evaluation: passed,
        portTaken: port,
        details,
        nextNodeId: nextEdge.target,
      });
      current = nodeMap.get(nextEdge.target);
      continue;
    }

    if (current.type === 'outcome') {
      const outcomeCode = current.config?.outcomeCode || current.label;
      const decisionStatus = current.config?.decisionStatus || 'APPROVED';
      const requiresReview = Boolean(
        current.config?.requiresReview ?? decisionStatus === 'ESCALATED'
      );
      const summary = current.config?.summary || `Resolved with ${outcomeCode}`;

      trace.push({
        step,
        nodeId: current.id,
        nodeType: current.type,
        label: current.label,
        evaluation: null,
        portTaken: 'terminal',
        details: `${outcomeCode} (${decisionStatus})`,
        nextNodeId: null,
      });

      return {
        outcome: outcomeCode,
        decisionStatus,
        requiresReview,
        summary,
        trace,
        stepsCount: trace.length,
      };
    }

    throw new Error(`Unknown node type "${current.type}" encountered.`);
  }

  throw new Error('Evaluation terminated without reaching an Outcome node.');
}
