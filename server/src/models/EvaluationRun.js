import mongoose from 'mongoose';

/**
 * Reproducible Decision Receipt (EvaluationRun).
 * Captures exact version number, SHA-256 fingerprint, typed input payload,
 * resolved outcome, ordered execution trace, and human escalation review status.
 */
const traceStepSchema = new mongoose.Schema(
  {
    step: Number,
    nodeId: String,
    nodeType: String,
    label: String,
    evaluation: Boolean,
    portTaken: String,
    details: String,
    nextNodeId: String,
  },
  { _id: false }
);

const evaluationRunSchema = new mongoose.Schema(
  {
    policyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Policy', required: true, index: true },
    policyName: { type: String, required: true },
    slug: { type: String, required: true, index: true },
    policyVersion: { type: Number, required: true },
    policyHash: { type: String, required: true },
    mode: { type: String, enum: ['live', 'test', 'seed'], default: 'live' },
    inputPayload: { type: mongoose.Schema.Types.Mixed, required: true },
    outcome: { type: String, required: true, index: true },
    decisionStatus: {
      type: String,
      enum: ['APPROVED', 'ESCALATED', 'BLOCKED'],
      required: true,
      index: true,
    },
    trace: { type: [traceStepSchema], default: [] },
    reviewStatus: {
      type: String,
      enum: ['NONE', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'INFO_REQUESTED'],
      default: 'NONE',
      index: true,
    },
    reviewerNote: { type: String, default: '' },
    reviewedBy: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    evaluatedBy: { type: String, default: 'api-client' },
  },
  { timestamps: true }
);

const EvaluationRun = mongoose.model('EvaluationRun', evaluationRunSchema);
export default EvaluationRun;
