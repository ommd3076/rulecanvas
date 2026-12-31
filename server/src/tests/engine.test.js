import test from 'node:test';
import assert from 'node:assert/strict';
import { compilePolicyGraph } from '../engine/compiler.js';
import { computePolicyHash, evaluatePolicyGraph, validateInputPayload } from '../engine/evaluator.js';
import { simulatePolicyDrift } from '../engine/drift.js';

const baseFields = [
  { name: 'amount_usd', type: 'number', required: true },
  { name: 'sanction_match', type: 'boolean', required: true },
  { name: 'kyc_tier', type: 'enum', required: true, enumValues: ['TIER_1', 'TIER_2', 'TIER_3'] },
];

const validGraph = {
  slug: 'treasury-test',
  fields: baseFields,
  nodes: [
    { id: 'start', type: 'start', label: 'Wire Entry', position: { x: 0, y: 0 }, config: {} },
    {
      id: 'n_sanction',
      type: 'condition',
      label: 'Sanction Screen',
      position: { x: 200, y: 0 },
      config: { field: 'sanction_match', operator: 'eq', value: true },
    },
    {
      id: 'n_amount',
      type: 'condition',
      label: 'High Value Threshold',
      position: { x: 400, y: 100 },
      config: { field: 'amount_usd', operator: 'gte', value: 50000 },
    },
    {
      id: 'out_block',
      type: 'outcome',
      label: 'Block Regulatory',
      position: { x: 400, y: -100 },
      config: { outcomeCode: 'BLOCK_REGULATORY', decisionStatus: 'BLOCKED', requiresReview: false },
    },
    {
      id: 'out_hold',
      type: 'outcome',
      label: 'Hold Compliance',
      position: { x: 600, y: 50 },
      config: { outcomeCode: 'HOLD_COMPLIANCE', decisionStatus: 'ESCALATED', requiresReview: true },
    },
    {
      id: 'out_clear',
      type: 'outcome',
      label: 'Clear Instant',
      position: { x: 600, y: 180 },
      config: { outcomeCode: 'CLEAR_INSTANT', decisionStatus: 'APPROVED', requiresReview: false },
    },
  ],
  edges: [
    { id: 'e1', source: 'start', target: 'n_sanction', port: 'next' },
    { id: 'e2', source: 'n_sanction', target: 'out_block', port: 'true' },
    { id: 'e3', source: 'n_sanction', target: 'n_amount', port: 'false' },
    { id: 'e4', source: 'n_amount', target: 'out_hold', port: 'true' },
    { id: 'e5', source: 'n_amount', target: 'out_clear', port: 'false' },
  ],
};

test('Policy Compiler passes valid acyclic complete graph', () => {
  const report = compilePolicyGraph(validGraph);
  assert.equal(report.valid, true);
  assert.equal(report.summary.errors, 0);
  assert.equal(report.checks.length, 4);
});

test('Policy Compiler catches dead/unreachable rules via BFS', () => {
  const broken = structuredClone(validGraph);
  broken.nodes.push({
    id: 'orphan_rule',
    type: 'outcome',
    label: 'Orphan Outcome',
    position: { x: 900, y: 900 },
    config: { outcomeCode: 'ORPHAN', decisionStatus: 'BLOCKED' },
  });
  const report = compilePolicyGraph(broken);
  assert.equal(report.valid, false);
  const deadCheck = report.checks.find((c) => c.id === 'dead_rule_detection');
  assert.equal(deadCheck.status, 'FAIL');
  assert.deepEqual(deadCheck.offendingNodeIds, ['orphan_rule']);
});

test('Policy Compiler catches circular loops via 3-color DFS', () => {
  const cyclic = structuredClone(validGraph);
  // Point n_amount false branch back to n_sanction
  cyclic.edges = cyclic.edges.map((e) =>
    e.id === 'e5' ? { ...e, target: 'n_sanction' } : e
  );
  const report = compilePolicyGraph(cyclic);
  assert.equal(report.valid, false);
  const loopCheck = report.checks.find((c) => c.id === 'loop_prevention');
  assert.equal(loopCheck.status, 'FAIL');
  assert.ok(loopCheck.offendingNodeIds.includes('n_sanction'));
  assert.ok(loopCheck.offendingNodeIds.includes('n_amount'));
});

test('Policy Compiler catches missing true/false branch', () => {
  const incomplete = structuredClone(validGraph);
  incomplete.edges = incomplete.edges.filter((e) => e.id !== 'e5');
  const report = compilePolicyGraph(incomplete);
  assert.equal(report.valid, false);
  const missingCheck = report.checks.find((c) => c.id === 'missing_path_guard');
  assert.equal(missingCheck.status, 'FAIL');
  assert.ok(missingCheck.offendingNodeIds.includes('n_amount'));
});

test('Policy Compiler detects uncovered equality gap between > and < rules', () => {
  const gapGraph = structuredClone(validGraph);
  gapGraph.nodes[2] = {
    id: 'n_amount',
    type: 'condition',
    label: 'Strict Greater 50k',
    position: { x: 400, y: 100 },
    config: { field: 'amount_usd', operator: 'gt', value: 50000 },
  };
  gapGraph.nodes.push({
    id: 'n_amount_lt',
    type: 'condition',
    label: 'Strict Less 50k',
    position: { x: 500, y: 200 },
    config: { field: 'amount_usd', operator: 'lt', value: 50000 },
  });
  gapGraph.edges = gapGraph.edges.map((e) =>
    e.id === 'e5' ? { ...e, target: 'n_amount_lt' } : e
  );
  gapGraph.edges.push(
    { id: 'e6', source: 'n_amount_lt', target: 'out_clear', port: 'true' },
    { id: 'e7', source: 'n_amount_lt', target: 'out_hold', port: 'false' }
  );

  const report = compilePolicyGraph(gapGraph);
  const gapCheck = report.checks.find((c) => c.id === 'numeric_threshold_gap');
  assert.equal(gapCheck.status, 'WARN');
  assert.match(gapCheck.message, /50000/);
});

test('Evaluator enforces strict typing without silent coercion and produces deterministic SHA-256 hash', () => {
  const badValidation = validateInputPayload(baseFields, {
    amount_usd: '50000',
    sanction_match: false,
    kyc_tier: 'TIER_2',
  });
  assert.equal(badValidation.valid, false);

  const res = evaluatePolicyGraph(validGraph, {
    amount_usd: 50000,
    sanction_match: false,
    kyc_tier: 'TIER_2',
  });
  assert.equal(res.outcome, 'HOLD_COMPLIANCE');
  assert.equal(res.decisionStatus, 'ESCALATED');
  assert.equal(res.trace.length, 4);

  const hash1 = computePolicyHash(validGraph);
  const movedGraph = structuredClone(validGraph);
  movedGraph.nodes[0].position = { x: 999, y: 777 };
  const hash2 = computePolicyHash(movedGraph);
  assert.equal(hash1, hash2);
  assert.equal(hash1.length, 64);
});

test('Shadow-Mode Drift Simulator quantifies flips between v1 and stricter v2', () => {
  const stricterV2 = structuredClone(validGraph);
  stricterV2.nodes[2].config.value = 10000;

  const historicalRuns = [
    { _id: 'r1', inputPayload: { amount_usd: 5000, sanction_match: false, kyc_tier: 'TIER_1' } },
    { _id: 'r2', inputPayload: { amount_usd: 25000, sanction_match: false, kyc_tier: 'TIER_2' } },
    { _id: 'r3', inputPayload: { amount_usd: 1000, sanction_match: true, kyc_tier: 'TIER_1' } },
  ];

  const drift = simulatePolicyDrift(validGraph, stricterV2, historicalRuns);
  assert.equal(drift.totalReplayed, 3);
  assert.equal(drift.unchangedCount, 2);
  assert.equal(drift.flippedCount, 1);
  assert.equal(drift.transitionMatrix[0].from, 'CLEAR_INSTANT');
  assert.equal(drift.transitionMatrix[0].to, 'HOLD_COMPLIANCE');
  assert.equal(drift.transitionMatrix[0].count, 1);
});

test('Policy Compiler rejects unsupported operators and duplicate node IDs', () => {
  const badOp = structuredClone(validGraph);
  badOp.nodes[2].config.operator = 'approx_eq';
  const opReport = compilePolicyGraph(badOp);
  assert.equal(opReport.valid, false);
  const opCheck = opReport.checks.find((c) => c.id === 'missing_path_guard');
  assert.equal(opCheck.status, 'FAIL');
  assert.match(opCheck.details.join(' '), /unsupported operator/i);

  const dupNode = structuredClone(validGraph);
  dupNode.nodes.push(structuredClone(dupNode.nodes[2]));
  const dupReport = compilePolicyGraph(dupNode);
  assert.equal(dupReport.valid, false);
  const dupCheck = dupReport.checks.find((c) => c.id === 'missing_path_guard');
  assert.match(dupCheck.details.join(' '), /Duplicate node id/i);
});

test('Policy Compiler flags interval gap when only an isolated point equality exists inside [lt, gt]', () => {
  const intervalGap = structuredClone(validGraph);
  intervalGap.nodes[2] = {
    id: 'n_amount',
    type: 'condition',
    label: 'Above 80k',
    position: { x: 400, y: 100 },
    config: { field: 'amount_usd', operator: 'gt', value: 80000 },
  };
  intervalGap.nodes.push(
    {
      id: 'n_amount_lt',
      type: 'condition',
      label: 'Below 20k',
      position: { x: 500, y: 200 },
      config: { field: 'amount_usd', operator: 'lt', value: 20000 },
    },
    {
      id: 'n_amount_eq',
      type: 'condition',
      label: 'Exactly 50k',
      position: { x: 600, y: 260 },
      config: { field: 'amount_usd', operator: 'eq', value: 50000 },
    }
  );
  intervalGap.edges = intervalGap.edges.map((e) =>
    e.id === 'e5' ? { ...e, target: 'n_amount_lt' } : e
  );
  intervalGap.edges.push(
    { id: 'e6', source: 'n_amount_lt', target: 'out_clear', port: 'true' },
    { id: 'e7', source: 'n_amount_lt', target: 'n_amount_eq', port: 'false' },
    { id: 'e8', source: 'n_amount_eq', target: 'out_hold', port: 'true' },
    { id: 'e9', source: 'n_amount_eq', target: 'out_clear', port: 'false' }
  );
  const report = compilePolicyGraph(intervalGap);
  const gapCheck = report.checks.find((c) => c.id === 'numeric_threshold_gap');
  assert.equal(gapCheck.status, 'WARN');
  assert.match(gapCheck.message, /20000 and 80000/);

  // Non-finite numeric thresholds must not emit spurious boundary warnings
  const infGraph = structuredClone(validGraph);
  infGraph.nodes[2].config = { field: 'amount_usd', operator: 'gt', value: Number.POSITIVE_INFINITY };
  const infReport = compilePolicyGraph(infGraph);
  assert.equal(infReport.checks.find((c) => c.id === 'numeric_threshold_gap').status, 'PASS');
});

test('Evaluator ignores inherited Object.prototype keys when validating payloads', () => {
  const fields = [{ name: 'toString', type: 'string', required: true }];
  const validation = validateInputPayload(fields, {});
  assert.equal(validation.valid, false);
  assert.equal(validation.errors[0].field, 'toString');
});
