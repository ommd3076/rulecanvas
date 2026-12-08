import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import User from '../models/User.js';
import Policy from '../models/Policy.js';
import PolicyVersion from '../models/PolicyVersion.js';
import EvaluationRun from '../models/EvaluationRun.js';
import { compilePolicyGraph } from '../engine/compiler.js';
import { computePolicyHash, evaluatePolicyGraph } from '../engine/evaluator.js';

function buildTreasuryV1() {
  return {
    name: 'Cross-Border Treasury & AML Wire Clearinghouse',
    slug: 'treasury-aml-wire',
    domain: 'Treasury & AML Compliance',
    description:
      'Deterministic screening and clearinghouse routing for cross-border SWIFT and Fedwire transfers.',
    fields: [
      { name: 'amount_usd', type: 'number', required: true, description: 'Gross wire transfer amount in USD' },
      { name: 'kyc_tier', type: 'enum', required: true, enumValues: ['TIER_1', 'TIER_2', 'TIER_3'], description: 'Counterparty verification level' },
      { name: 'velocity_24h', type: 'number', required: true, description: 'Outbound transfers in rolling 24h window' },
      { name: 'sanction_match', type: 'boolean', required: true, description: 'OFAC/EU/UN watchlist screening flag' },
      { name: 'jurisdiction_risk', type: 'enum', required: true, enumValues: ['LOW', 'MEDIUM', 'HIGH'], description: 'Corridor regulatory risk tier' },
    ],
    nodes: [
      { id: 'start', type: 'start', label: 'Wire Ingress', position: { x: 40, y: 170 }, config: {} },
      {
        id: 'rule_sanction',
        type: 'condition',
        label: 'Watchlist Hit Check',
        position: { x: 250, y: 170 },
        config: { field: 'sanction_match', operator: 'eq', value: true },
      },
      {
        id: 'out_block',
        type: 'outcome',
        label: 'Block Regulatory',
        position: { x: 500, y: 30 },
        config: {
          outcomeCode: 'BLOCK_REGULATORY',
          decisionStatus: 'BLOCKED',
          requiresReview: false,
          summary: 'Hard regulatory block triggered by watchlist match.',
        },
      },
      {
        id: 'logic_risk',
        type: 'logic_group',
        label: 'Corridor & Velocity Screen',
        position: { x: 500, y: 230 },
        config: {
          combinator: 'OR',
          conditions: [
            { field: 'jurisdiction_risk', operator: 'eq', value: 'HIGH' },
            { field: 'velocity_24h', operator: 'gte', value: 10 },
          ],
        },
      },
      {
        id: 'rule_amount',
        type: 'condition',
        label: 'Large Wire Threshold',
        position: { x: 770, y: 310 },
        config: { field: 'amount_usd', operator: 'gte', value: 50000 },
      },
      {
        id: 'rule_kyc',
        type: 'condition',
        label: 'Enhanced KYC Tier 3',
        position: { x: 1030, y: 220 },
        config: { field: 'kyc_tier', operator: 'eq', value: 'TIER_3' },
      },
      {
        id: 'out_hold',
        type: 'outcome',
        label: 'Hold Compliance',
        position: { x: 1030, y: 50 },
        config: {
          outcomeCode: 'HOLD_COMPLIANCE',
          decisionStatus: 'ESCALATED',
          requiresReview: true,
          summary: 'Routed to compliance officer queue prior to settlement.',
        },
      },
      {
        id: 'out_clear',
        type: 'outcome',
        label: 'Clear Instant',
        position: { x: 1290, y: 310 },
        config: {
          outcomeCode: 'CLEAR_INSTANT',
          decisionStatus: 'APPROVED',
          requiresReview: false,
          summary: 'Cleared for immediate real-time gross settlement.',
        },
      },
    ],
    edges: [
      { id: 'e_tw_1', source: 'start', target: 'rule_sanction', port: 'next', label: 'Ingress' },
      { id: 'e_tw_2', source: 'rule_sanction', target: 'out_block', port: 'true', label: 'TRUE' },
      { id: 'e_tw_3', source: 'rule_sanction', target: 'logic_risk', port: 'false', label: 'FALSE' },
      { id: 'e_tw_4', source: 'logic_risk', target: 'out_hold', port: 'true', label: 'TRUE' },
      { id: 'e_tw_5', source: 'logic_risk', target: 'rule_amount', port: 'false', label: 'FALSE' },
      { id: 'e_tw_6', source: 'rule_amount', target: 'rule_kyc', port: 'true', label: 'TRUE' },
      { id: 'e_tw_7', source: 'rule_amount', target: 'out_clear', port: 'false', label: 'FALSE' },
      { id: 'e_tw_8', source: 'rule_kyc', target: 'out_clear', port: 'true', label: 'TRUE' },
      { id: 'e_tw_9', source: 'rule_kyc', target: 'out_hold', port: 'false', label: 'FALSE' },
    ],
  };
}

function buildTreasuryDraftV2(v1) {
  const draft = structuredClone(v1);
  // Stricter velocity (>= 6) and stricter large wire threshold (>= 25000) for Drift comparison
  draft.nodes = draft.nodes.map((node) => {
    if (node.id === 'logic_risk') {
      return {
        ...node,
        config: {
          combinator: 'OR',
          conditions: [
            { field: 'jurisdiction_risk', operator: 'eq', value: 'HIGH' },
            { field: 'velocity_24h', operator: 'gte', value: 6 },
          ],
        },
      };
    }
    if (node.id === 'rule_amount') {
      return {
        ...node,
        label: 'Tightened Wire Cap (25k)',
        config: { field: 'amount_usd', operator: 'gte', value: 25000 },
      };
    }
    return node;
  });
  return draft;
}

function buildFreightV1() {
  return {
    name: 'Parametric Freight & Supply-Chain Insurance Adjudicator',
    slug: 'freight-parametric-claim',
    domain: 'Cargo & Parametric Underwriting',
    description:
      'Automated cold-chain and transit delay parametric settlement engine driven by verified telemetry.',
    fields: [
      { name: 'claim_usd', type: 'number', required: true, description: 'Claim payout requested in USD' },
      { name: 'delay_hours', type: 'number', required: true, description: 'Confirmed vessel or customs delay duration' },
      { name: 'sensor_verified', type: 'boolean', required: true, description: 'Signed IoT GPS/temperature seal verification' },
      { name: 'policy_active_days', type: 'number', required: true, description: 'Days elapsed since policy inception' },
      { name: 'prior_claims', type: 'number', required: true, description: 'Prior claims filed in current policy year' },
    ],
    nodes: [
      { id: 'start', type: 'start', label: 'Claim Intake', position: { x: 40, y: 160 }, config: {} },
      {
        id: 'rule_waiting',
        type: 'condition',
        label: '14-Day Waiting Period',
        position: { x: 260, y: 160 },
        config: { field: 'policy_active_days', operator: 'lt', value: 14 },
      },
      {
        id: 'rule_delay',
        type: 'condition',
        label: 'Minimum Delay Trigger',
        position: { x: 520, y: 240 },
        config: { field: 'delay_hours', operator: 'lt', value: 12 },
      },
      {
        id: 'out_deny',
        type: 'outcome',
        label: 'Deny Claim',
        position: { x: 520, y: 40 },
        config: {
          outcomeCode: 'DENY_CLAIM',
          decisionStatus: 'BLOCKED',
          requiresReview: false,
          summary: 'Claim ineligible due to waiting period or sub-trigger delay.',
        },
      },
      {
        id: 'logic_settle',
        type: 'logic_group',
        label: 'Auto-Settle Eligibility',
        position: { x: 800, y: 240 },
        config: {
          combinator: 'AND',
          conditions: [
            { field: 'sensor_verified', operator: 'eq', value: true },
            { field: 'claim_usd', operator: 'lte', value: 15000 },
            { field: 'prior_claims', operator: 'lte', value: 2 },
          ],
        },
      },
      {
        id: 'out_settle',
        type: 'outcome',
        label: 'Auto Settle',
        position: { x: 1090, y: 150 },
        config: {
          outcomeCode: 'AUTO_SETTLE',
          decisionStatus: 'APPROVED',
          requiresReview: false,
          summary: 'Instant parametric settlement authorized.',
        },
      },
      {
        id: 'out_escalate',
        type: 'outcome',
        label: 'Audit Escalate',
        position: { x: 1090, y: 320 },
        config: {
          outcomeCode: 'AUDIT_ESCALATE',
          decisionStatus: 'ESCALATED',
          requiresReview: true,
          summary: 'Claim requires underwriting adjuster inspection.',
        },
      },
    ],
    edges: [
      { id: 'e_fr_1', source: 'start', target: 'rule_waiting', port: 'next', label: 'Intake' },
      { id: 'e_fr_2', source: 'rule_waiting', target: 'out_deny', port: 'true', label: 'TRUE' },
      { id: 'e_fr_3', source: 'rule_waiting', target: 'rule_delay', port: 'false', label: 'FALSE' },
      { id: 'e_fr_4', source: 'rule_delay', target: 'out_deny', port: 'true', label: 'TRUE' },
      { id: 'e_fr_5', source: 'rule_delay', target: 'logic_settle', port: 'false', label: 'FALSE' },
      { id: 'e_fr_6', source: 'logic_settle', target: 'out_settle', port: 'true', label: 'TRUE' },
      { id: 'e_fr_7', source: 'logic_settle', target: 'out_escalate', port: 'false', label: 'FALSE' },
    ],
  };
}

function buildFreightDraftV2(v1) {
  const draft = structuredClone(v1);
  draft.nodes = draft.nodes.map((node) => {
    if (node.id === 'rule_delay') {
      return {
        ...node,
        label: 'Raised Delay Trigger (18h)',
        config: { field: 'delay_hours', operator: 'lt', value: 18 },
      };
    }
    if (node.id === 'logic_settle') {
      return {
        ...node,
        config: {
          combinator: 'AND',
          conditions: [
            { field: 'sensor_verified', operator: 'eq', value: true },
            { field: 'claim_usd', operator: 'lte', value: 10000 },
            { field: 'prior_claims', operator: 'lte', value: 2 },
          ],
        },
      };
    }
    return node;
  });
  return draft;
}

const treasuryPayloads = [
  { amount_usd: 12000, kyc_tier: 'TIER_2', velocity_24h: 2, sanction_match: false, jurisdiction_risk: 'LOW' },
  { amount_usd: 34500, kyc_tier: 'TIER_2', velocity_24h: 3, sanction_match: false, jurisdiction_risk: 'LOW' }, // flips v1->v2
  { amount_usd: 42000, kyc_tier: 'TIER_1', velocity_24h: 4, sanction_match: false, jurisdiction_risk: 'MEDIUM' }, // flips v1->v2
  { amount_usd: 18000, kyc_tier: 'TIER_2', velocity_24h: 7, sanction_match: false, jurisdiction_risk: 'LOW' }, // flips v1->v2
  { amount_usd: 75000, kyc_tier: 'TIER_3', velocity_24h: 2, sanction_match: false, jurisdiction_risk: 'LOW' },
  { amount_usd: 82000, kyc_tier: 'TIER_2', velocity_24h: 3, sanction_match: false, jurisdiction_risk: 'MEDIUM' },
  { amount_usd: 9500, kyc_tier: 'TIER_1', velocity_24h: 1, sanction_match: true, jurisdiction_risk: 'LOW' },
  { amount_usd: 29000, kyc_tier: 'TIER_1', velocity_24h: 2, sanction_match: false, jurisdiction_risk: 'LOW' }, // flips v1->v2
  { amount_usd: 14000, kyc_tier: 'TIER_2', velocity_24h: 11, sanction_match: false, jurisdiction_risk: 'MEDIUM' },
  { amount_usd: 6400, kyc_tier: 'TIER_3', velocity_24h: 1, sanction_match: false, jurisdiction_risk: 'HIGH' },
  { amount_usd: 48500, kyc_tier: 'TIER_2', velocity_24h: 5, sanction_match: false, jurisdiction_risk: 'MEDIUM' }, // flips v1->v2
  { amount_usd: 21000, kyc_tier: 'TIER_3', velocity_24h: 8, sanction_match: false, jurisdiction_risk: 'LOW' }, // flips v1->v2
  { amount_usd: 150000, kyc_tier: 'TIER_3', velocity_24h: 2, sanction_match: false, jurisdiction_risk: 'LOW' },
  { amount_usd: 92000, kyc_tier: 'TIER_1', velocity_24h: 4, sanction_match: false, jurisdiction_risk: 'HIGH' },
  { amount_usd: 5200, kyc_tier: 'TIER_2', velocity_24h: 1, sanction_match: false, jurisdiction_risk: 'LOW' },
  { amount_usd: 61000, kyc_tier: 'TIER_2', velocity_24h: 1, sanction_match: true, jurisdiction_risk: 'HIGH' },
  { amount_usd: 31200, kyc_tier: 'TIER_2', velocity_24h: 2, sanction_match: false, jurisdiction_risk: 'MEDIUM' }, // flips v1->v2
  { amount_usd: 8800, kyc_tier: 'TIER_1', velocity_24h: 3, sanction_match: false, jurisdiction_risk: 'LOW' },
];

const freightPayloads = [
  { claim_usd: 8500, delay_hours: 24, sensor_verified: true, policy_active_days: 90, prior_claims: 0 },
  { claim_usd: 13200, delay_hours: 28, sensor_verified: true, policy_active_days: 120, prior_claims: 1 }, // flips v1->v2
  { claim_usd: 6200, delay_hours: 15, sensor_verified: true, policy_active_days: 45, prior_claims: 0 }, // flips v1->v2
  { claim_usd: 22000, delay_hours: 36, sensor_verified: true, policy_active_days: 180, prior_claims: 1 },
  { claim_usd: 4500, delay_hours: 8, sensor_verified: true, policy_active_days: 60, prior_claims: 0 },
  { claim_usd: 9400, delay_hours: 40, sensor_verified: false, policy_active_days: 200, prior_claims: 0 },
  { claim_usd: 11800, delay_hours: 22, sensor_verified: true, policy_active_days: 75, prior_claims: 1 }, // flips v1->v2
  { claim_usd: 7800, delay_hours: 19, sensor_verified: true, policy_active_days: 10, prior_claims: 0 },
  { claim_usd: 14500, delay_hours: 30, sensor_verified: true, policy_active_days: 140, prior_claims: 3 },
  { claim_usd: 5400, delay_hours: 26, sensor_verified: true, policy_active_days: 55, prior_claims: 0 },
  { claim_usd: 12500, delay_hours: 14, sensor_verified: true, policy_active_days: 95, prior_claims: 1 }, // flips v1->v2
  { claim_usd: 19000, delay_hours: 48, sensor_verified: false, policy_active_days: 300, prior_claims: 2 },
];

export async function seedDatabaseIfEmpty({ force = false } = {}) {
  const existingUsers = await User.countDocuments();
  const existingPolicies = await Policy.countDocuments();
  if (!force && existingUsers > 0 && existingPolicies > 0) {
    return false;
  }

  if (force) {
    await Promise.all([
      User.deleteMany({}),
      Policy.deleteMany({}),
      PolicyVersion.deleteMany({}),
      EvaluationRun.deleteMany({}),
    ]);
  }

  const [adminUser, architectUser, reviewerUser] = await User.create([
    {
      name: 'Elena Vance',
      email: 'admin@ennorm.io',
      passwordHash: 'Admin@123',
      role: 'admin',
      department: 'Enterprise Risk Governance',
    },
    {
      name: 'Marcus Chen',
      email: 'architect@ennorm.io',
      passwordHash: 'Architect@123',
      role: 'architect',
      department: 'Policy Engineering',
    },
    {
      name: 'Priya Nair',
      email: 'reviewer@ennorm.io',
      passwordHash: 'Reviewer@123',
      role: 'reviewer',
      department: 'Compliance & Claims Adjudication',
    },
  ]);

  const treasuryV1 = buildTreasuryV1();
  const treasuryDraftV2 = buildTreasuryDraftV2(treasuryV1);
  const treasuryReportV1 = compilePolicyGraph(treasuryV1);
  const treasuryReportV2 = compilePolicyGraph(treasuryDraftV2);
  const treasuryHashV1 = computePolicyHash(treasuryV1);

  const treasuryPolicy = await Policy.create({
    ...treasuryDraftV2,
    activeVersion: 1,
    activeHash: treasuryHashV1,
    lastCompileReport: treasuryReportV2,
    updatedBy: architectUser._id,
  });

  await PolicyVersion.create({
    policyId: treasuryPolicy._id,
    slug: treasuryPolicy.slug,
    name: treasuryPolicy.name,
    versionNumber: 1,
    sha256Hash: treasuryHashV1,
    fields: treasuryV1.fields,
    nodes: treasuryV1.nodes,
    edges: treasuryV1.edges,
    compilerReport: treasuryReportV1,
    releaseNotes: 'Initial production clearinghouse policy v1.0',
    publishedBy: architectUser.email,
    publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 6),
  });

  const freightV1 = buildFreightV1();
  const freightDraftV2 = buildFreightDraftV2(freightV1);
  const freightReportV1 = compilePolicyGraph(freightV1);
  const freightReportV2 = compilePolicyGraph(freightDraftV2);
  const freightHashV1 = computePolicyHash(freightV1);

  const freightPolicy = await Policy.create({
    ...freightDraftV2,
    activeVersion: 1,
    activeHash: freightHashV1,
    lastCompileReport: freightReportV2,
    updatedBy: architectUser._id,
  });

  await PolicyVersion.create({
    policyId: freightPolicy._id,
    slug: freightPolicy.slug,
    name: freightPolicy.name,
    versionNumber: 1,
    sha256Hash: freightHashV1,
    fields: freightV1.fields,
    nodes: freightV1.nodes,
    edges: freightV1.edges,
    compilerReport: freightReportV1,
    releaseNotes: 'Initial cargo parametric settlement policy v1.0',
    publishedBy: architectUser.email,
    publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5),
  });

  const runsToInsert = [];
  const now = Date.now();
  let escalatedCounter = 0;

  const pushRuns = (policyDoc, snapshotV1, hashV1, payloads, offsetHoursBase) => {
    payloads.forEach((payload, idx) => {
      const evalRes = evaluatePolicyGraph(snapshotV1, payload);
      const createdAt = new Date(now - 1000 * 60 * 60 * (offsetHoursBase - idx * 4));

      let reviewStatus = 'NONE';
      let reviewerNote = '';
      let reviewedBy = null;
      let reviewedAt = null;

      if (evalRes.requiresReview) {
        escalatedCounter += 1;
        if (escalatedCounter % 4 === 0) {
          reviewStatus = 'APPROVED';
          reviewerNote = 'Verified beneficial ownership and settlement invoice documents.';
          reviewedBy = reviewerUser.email;
          reviewedAt = new Date(createdAt.getTime() + 1000 * 60 * 45);
        } else if (escalatedCounter % 5 === 0) {
          reviewStatus = 'INFO_REQUESTED';
          reviewerNote = 'Requested source-of-funds attestation from originating bank.';
          reviewedBy = reviewerUser.email;
          reviewedAt = new Date(createdAt.getTime() + 1000 * 60 * 30);
        } else {
          reviewStatus = 'PENDING_REVIEW';
        }
      }

      runsToInsert.push({
        policyId: policyDoc._id,
        policyName: policyDoc.name,
        slug: policyDoc.slug,
        policyVersion: 1,
        policyHash: hashV1,
        mode: 'seed',
        inputPayload: payload,
        outcome: evalRes.outcome,
        decisionStatus: evalRes.decisionStatus,
        trace: evalRes.trace,
        reviewStatus,
        reviewerNote,
        reviewedBy,
        reviewedAt,
        evaluatedBy: idx % 2 === 0 ? 'swift-gateway-prod' : 'claims-intake-worker',
        createdAt,
        updatedAt: createdAt,
      });
    });
  };

  pushRuns(treasuryPolicy, treasuryV1, treasuryHashV1, treasuryPayloads, 140);
  pushRuns(freightPolicy, freightV1, freightHashV1, freightPayloads, 110);

  await EvaluationRun.insertMany(runsToInsert);

  return {
    users: 3,
    policies: 2,
    runs: runsToInsert.length,
    adminEmail: adminUser.email,
  };
}

// Allow standalone CLI execution: `node src/seed/seedData.js --run`
if (process.argv.includes('--run')) {
  connectDatabase(process.env.MONGO_URI)
    .then(() => seedDatabaseIfEmpty({ force: true }))
    .then((summary) => {
      console.log('[RuleCanvas] Seed completed:', summary);
      return mongoose.disconnect();
    })
    .catch((err) => {
      console.error('[RuleCanvas] Seed failed:', err);
      process.exit(1);
    });
}
