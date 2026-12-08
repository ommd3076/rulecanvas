import mongoose from 'mongoose';

/**
 * Immutable compiled PolicyVersion snapshot.
 * Every published version freezes fields, nodes, edges, the 4-Point Safety Checker report,
 * and its canonical SHA-256 Version Fingerprint.
 */
const policyVersionSchema = new mongoose.Schema(
  {
    policyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Policy', required: true, index: true },
    slug: { type: String, required: true, index: true },
    name: { type: String, required: true },
    versionNumber: { type: Number, required: true },
    sha256Hash: { type: String, required: true, index: true },
    fields: { type: [mongoose.Schema.Types.Mixed], required: true },
    nodes: { type: [mongoose.Schema.Types.Mixed], required: true },
    edges: { type: [mongoose.Schema.Types.Mixed], required: true },
    compilerReport: { type: mongoose.Schema.Types.Mixed, required: true },
    releaseNotes: { type: String, default: '' },
    publishedBy: { type: String, default: 'System Seed' },
    publishedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

policyVersionSchema.index({ policyId: 1, versionNumber: 1 }, { unique: true });

const PolicyVersion = mongoose.model('PolicyVersion', policyVersionSchema);
export default PolicyVersion;
