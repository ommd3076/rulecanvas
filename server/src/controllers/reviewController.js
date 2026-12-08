import EvaluationRun from '../models/EvaluationRun.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';

/**
 * Human Escalation Review Queue Controller.
 * Lists escalated receipts and records reviewer/admin adjudications with audit notes.
 */
export const listEscalationQueue = asyncHandler(async (req, res) => {
  const { slug } = req.query;
  const filter = {
    $or: [{ decisionStatus: 'ESCALATED' }, { reviewStatus: { $ne: 'NONE' } }],
  };

  if (slug && slug !== 'all') {
    filter.slug = slug;
  }

  const items = await EvaluationRun.find(filter).sort({ createdAt: -1 }).lean();

  res.json({
    ok: true,
    items,
    counts: {
      PENDING_REVIEW: items.filter((i) => i.reviewStatus === 'PENDING_REVIEW').length,
      INFO_REQUESTED: items.filter((i) => i.reviewStatus === 'INFO_REQUESTED').length,
      APPROVED: items.filter((i) => i.reviewStatus === 'APPROVED').length,
      REJECTED: items.filter((i) => i.reviewStatus === 'REJECTED').length,
    },
  });
});

export const adjudicateEscalation = asyncHandler(async (req, res) => {
  const { decision, reviewerNote } = req.body;
  const run = await EvaluationRun.findById(req.params.id);

  if (!run) {
    throw new AppError('Escalation receipt not found.', 404, 'RECEIPT_NOT_FOUND');
  }

  run.reviewStatus = decision;
  run.reviewerNote = reviewerNote;
  run.reviewedBy = req.user?.email || 'reviewer';
  run.reviewedAt = new Date();
  await run.save();

  res.json({ ok: true, item: run });
});
