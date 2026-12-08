import Policy from '../models/Policy.js';
import PolicyVersion from '../models/PolicyVersion.js';
import EvaluationRun from '../models/EvaluationRun.js';
import { compilePolicyGraph } from '../engine/compiler.js';
import { computePolicyHash } from '../engine/evaluator.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';

function slugify(name) {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const listPolicies = asyncHandler(async (req, res) => {
  const policies = await Policy.find().sort({ updatedAt: -1 }).lean();

  const runCounts = await EvaluationRun.aggregate([
    {
      $group: {
        _id: '$policyId',
        totalRuns: { $sum: 1 },
        escalatedPending: {
          $sum: { $cond: [{ $eq: ['$reviewStatus', 'PENDING_REVIEW'] }, 1, 0] },
        },
        blockedCount: {
          $sum: { $cond: [{ $eq: ['$decisionStatus', 'BLOCKED'] }, 1, 0] },
        },
      },
    },
  ]);

  const countMap = new Map(runCounts.map((r) => [String(r._id), r]));

  const enriched = policies.map((p) => {
    const stats = countMap.get(String(p._id)) || {
      totalRuns: 0,
      escalatedPending: 0,
      blockedCount: 0,
    };
    return {
      ...p,
      stats: {
        totalRuns: stats.totalRuns,
        escalatedPending: stats.escalatedPending,
        blockedCount: stats.blockedCount,
      },
    };
  });

  res.json({ ok: true, policies: enriched });
});

export const getPolicyById = asyncHandler(async (req, res) => {
  const policy = await Policy.findById(req.params.id).lean();
  if (!policy) {
    throw new AppError('Policy not found.', 404, 'POLICY_NOT_FOUND');
  }

  const versions = await PolicyVersion.find({ policyId: policy._id })
    .sort({ versionNumber: -1 })
    .lean();

  res.json({ ok: true, policy, versions });
});

export const createPolicy = asyncHandler(async (req, res) => {
  const { name, slug, domain, description, fields, nodes, edges } = req.body;
  const resolvedSlug = slug || slugify(name);

  if (!resolvedSlug) {
    throw new AppError('A valid policy slug could not be derived.', 400, 'INVALID_SLUG');
  }

  const compileReport = compilePolicyGraph({ fields, nodes, edges });

  const policy = await Policy.create({
    name,
    slug: resolvedSlug,
    domain: domain || 'Enterprise Policy',
    description: description || '',
    fields,
    nodes,
    edges,
    lastCompileReport: compileReport,
    updatedBy: req.user._id,
  });

  res.status(201).json({ ok: true, policy, compileReport });
});

export const updatePolicy = asyncHandler(async (req, res) => {
  const policy = await Policy.findById(req.params.id);
  if (!policy) {
    throw new AppError('Policy not found.', 404, 'POLICY_NOT_FOUND');
  }

  const { name, domain, description, fields, nodes, edges } = req.body;
  policy.name = name ?? policy.name;
  policy.domain = domain ?? policy.domain;
  policy.description = description ?? policy.description;
  policy.fields = fields ?? policy.fields;
  policy.nodes = nodes ?? policy.nodes;
  policy.edges = edges ?? policy.edges;
  policy.updatedBy = req.user._id;

  const compileReport = compilePolicyGraph({
    fields: policy.fields,
    nodes: policy.nodes,
    edges: policy.edges,
  });
  policy.lastCompileReport = compileReport;

  await policy.save();

  res.json({ ok: true, policy, compileReport });
});

export const deletePolicy = asyncHandler(async (req, res) => {
  const policy = await Policy.findById(req.params.id);
  if (!policy) {
    throw new AppError('Policy not found.', 404, 'POLICY_NOT_FOUND');
  }

  await PolicyVersion.deleteMany({ policyId: policy._id });
  await EvaluationRun.deleteMany({ policyId: policy._id });
  await policy.deleteOne();

  res.json({ ok: true, deletedId: req.params.id });
});

export const compileAndMaybePublish = asyncHandler(async (req, res) => {
  const policy = await Policy.findById(req.params.id);
  if (!policy) {
    throw new AppError('Policy not found.', 404, 'POLICY_NOT_FOUND');
  }

  const report = compilePolicyGraph({
    fields: policy.fields,
    nodes: policy.nodes,
    edges: policy.edges,
  });
  policy.lastCompileReport = report;

  const shouldPublish = Boolean(req.body?.publish);
  if (!shouldPublish) {
    await policy.save();
    return res.json({ ok: true, policy, compileReport: report, publishedVersion: null });
  }

  if (!report.valid) {
    await policy.save();
    throw new AppError(
      'Cannot publish Policy Graph: 4-Point Logic Safety Checker reported blocking errors.',
      422,
      'SAFETY_CHECK_FAILED',
      report
    );
  }

  const sha256Hash = computePolicyHash({
    slug: policy.slug,
    fields: policy.fields,
    nodes: policy.nodes,
    edges: policy.edges,
  });

  const nextVersionNumber = (policy.activeVersion || 0) + 1;

  const publishedVersion = await PolicyVersion.create({
    policyId: policy._id,
    slug: policy.slug,
    name: policy.name,
    versionNumber: nextVersionNumber,
    sha256Hash,
    fields: policy.fields,
    nodes: policy.nodes,
    edges: policy.edges,
    compilerReport: report,
    releaseNotes: req.body?.releaseNotes || `Published version v${nextVersionNumber}`,
    publishedBy: req.user?.email || 'architect',
  });

  policy.activeVersion = nextVersionNumber;
  policy.activeHash = sha256Hash;
  await policy.save();

  return res.status(201).json({
    ok: true,
    policy,
    compileReport: report,
    publishedVersion,
  });
});

export const listPolicyVersions = asyncHandler(async (req, res) => {
  const versions = await PolicyVersion.find({ policyId: req.params.id })
    .sort({ versionNumber: -1 })
    .lean();

  res.json({ ok: true, versions });
});
