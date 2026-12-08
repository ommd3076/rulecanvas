import Policy from '../models/Policy.js';
import PolicyVersion from '../models/PolicyVersion.js';
import EvaluationRun from '../models/EvaluationRun.js';
import { evaluatePolicyGraph } from '../engine/evaluator.js';
import { simulatePolicyDrift } from '../engine/drift.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';

/**
 * Evaluates an input payload against the current editable draft (Visual Studio Live Trace Runner).
 */
export const testDraftPolicy = asyncHandler(async (req, res) => {
  const policy = await Policy.findById(req.params.id).lean();
  if (!policy) {
    throw new AppError('Policy not found.', 404, 'POLICY_NOT_FOUND');
  }

  let result;
  try {
    result = evaluatePolicyGraph(policy, req.body?.inputPayload || {});
  } catch (err) {
    if (err.code === 'INPUT_VALIDATION_ERROR') {
      throw new AppError(err.message, 400, 'INPUT_VALIDATION_ERROR', err.validationErrors);
    }
    throw new AppError(err.message, 422, 'EVALUATION_ERROR');
  }

  res.json({ ok: true, result });
});

/**
 * Stateless JWT-protected Live Decision API: POST /api/v1/evaluate/:slug
 * Always runs against the latest published PolicyVersion and persists a Decision Receipt.
 */
export const evaluateLivePolicy = asyncHandler(async (req, res) => {
  const { slug } = req.params;
  const { inputPayload } = req.body;

  const policy = await Policy.findOne({ slug }).lean();
  if (!policy || !policy.activeVersion) {
    throw new AppError(
      `No published policy version is active for slug "${slug}".`,
      404,
      'PUBLISHED_POLICY_NOT_FOUND'
    );
  }

  const versionDoc = await PolicyVersion.findOne({
    policyId: policy._id,
    versionNumber: policy.activeVersion,
  }).lean();

  if (!versionDoc) {
    throw new AppError('Active PolicyVersion snapshot missing.', 500, 'VERSION_SNAPSHOT_MISSING');
  }

  let result;
  try {
    result = evaluatePolicyGraph(versionDoc, inputPayload);
  } catch (err) {
    if (err.code === 'INPUT_VALIDATION_ERROR') {
      throw new AppError(err.message, 400, 'INPUT_VALIDATION_ERROR', err.validationErrors);
    }
    throw new AppError(err.message, 422, 'EVALUATION_ERROR');
  }

  const receipt = await EvaluationRun.create({
    policyId: policy._id,
    policyName: policy.name,
    slug: policy.slug,
    policyVersion: versionDoc.versionNumber,
    policyHash: versionDoc.sha256Hash,
    mode: 'live',
    inputPayload,
    outcome: result.outcome,
    decisionStatus: result.decisionStatus,
    trace: result.trace,
    reviewStatus: result.requiresReview ? 'PENDING_REVIEW' : 'NONE',
    evaluatedBy: req.jwtPayload?.email || 'jwt-api-client',
  });

  res.status(201).json({
    ok: true,
    receipt,
    summary: result.summary,
  });
});

/**
 * Shadow-Mode Policy Drift Simulator: compares any two policy snapshots
 * ("draft" or published versionNumber) across historical EvaluationRuns.
 */
export const runShadowDrift = asyncHandler(async (req, res) => {
  const policy = await Policy.findById(req.params.id).lean();
  if (!policy) {
    throw new AppError('Policy not found.', 404, 'POLICY_NOT_FOUND');
  }

  const baselineRef = req.body?.baselineVersion ?? (policy.activeVersion || 1);
  const candidateRef = req.body?.candidateVersion ?? 'draft';

  const resolveSnapshot = async (ref) => {
    if (ref === 'draft') {
      return {
        label: `Draft (v${(policy.activeVersion || 0) + 1} candidate)`,
        versionRef: 'draft',
        snapshot: policy,
      };
    }
    const verNum = Number(ref);
    const vDoc = await PolicyVersion.findOne({
      policyId: policy._id,
      versionNumber: verNum,
    }).lean();
    if (!vDoc) {
      throw new AppError(`Policy version v${verNum} not found.`, 404, 'VERSION_NOT_FOUND');
    }
    return {
      label: `Published v${vDoc.versionNumber}`,
      versionRef: vDoc.versionNumber,
      sha256Hash: vDoc.sha256Hash,
      snapshot: vDoc,
    };
  };

  const [baseline, candidate] = await Promise.all([
    resolveSnapshot(baselineRef),
    resolveSnapshot(candidateRef),
  ]);

  const historicalRuns = await EvaluationRun.find({ policyId: policy._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const report = simulatePolicyDrift(baseline.snapshot, candidate.snapshot, historicalRuns);

  res.json({
    ok: true,
    policy: { id: policy._id, name: policy.name, slug: policy.slug },
    baseline: { label: baseline.label, versionRef: baseline.versionRef, sha256Hash: baseline.sha256Hash || null },
    candidate: { label: candidate.label, versionRef: candidate.versionRef, sha256Hash: candidate.sha256Hash || null },
    report,
  });
});

/**
 * Queries the Audit Ledger and produces dashboard metrics & chart series.
 */
export const queryAuditLedger = asyncHandler(async (req, res) => {
  const { slug, decisionStatus, reviewStatus, search, limit = 100 } = req.query;
  const filter = {};

  if (slug && slug !== 'all') filter.slug = slug;
  if (decisionStatus && decisionStatus !== 'all') filter.decisionStatus = decisionStatus;
  if (reviewStatus && reviewStatus !== 'all') filter.reviewStatus = reviewStatus;
  if (search) {
    filter.$or = [
      { outcome: { $regex: search, $options: 'i' } },
      { policyName: { $regex: search, $options: 'i' } },
      { policyHash: { $regex: search, $options: 'i' } },
      { evaluatedBy: { $regex: search, $options: 'i' } },
    ];
  }

  const runs = await EvaluationRun.find(filter)
    .sort({ createdAt: -1 })
    .limit(Math.min(Number(limit) || 100, 250))
    .lean();

  const allRuns = await EvaluationRun.find().sort({ createdAt: 1 }).lean();

  const totals = {
    totalDecisions: allRuns.length,
    approvedCount: allRuns.filter((r) => r.decisionStatus === 'APPROVED').length,
    escalatedCount: allRuns.filter((r) => r.decisionStatus === 'ESCALATED').length,
    blockedCount: allRuns.filter((r) => r.decisionStatus === 'BLOCKED').length,
    pendingReviews: allRuns.filter((r) => r.reviewStatus === 'PENDING_REVIEW').length,
  };

  // Group daily decision counts by status for Panelo UI charts
  const dailyMap = new Map();
  for (const r of allRuns) {
    const dateKey = new Date(r.createdAt).toISOString().slice(0, 10);
    if (!dailyMap.has(dateKey)) {
      dailyMap.set(dateKey, { date: dateKey, approved: 0, escalated: 0, blocked: 0, total: 0 });
    }
    const bucket = dailyMap.get(dateKey);
    bucket.total += 1;
    if (r.decisionStatus === 'APPROVED') bucket.approved += 1;
    else if (r.decisionStatus === 'ESCALATED') bucket.escalated += 1;
    else if (r.decisionStatus === 'BLOCKED') bucket.blocked += 1;
  }

  res.json({
    ok: true,
    runs,
    totals,
    dailySeries: [...dailyMap.values()],
  });
});
