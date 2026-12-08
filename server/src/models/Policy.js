import mongoose from 'mongoose';

/**
 * [Exp 6-7] Policy Mongoose model representing the editable draft Policy Graph.
 * Stores typed input fields, visual nodes, directed branch edges, and pointer
 * to the currently published version number.
 */
const fieldSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['number', 'boolean', 'enum', 'string'], required: true },
    required: { type: Boolean, default: true },
    enumValues: { type: [String], default: [] },
    description: { type: String, default: '' },
  },
  { _id: false }
);

const nodeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    type: { type: String, enum: ['start', 'condition', 'logic_group', 'outcome'], required: true },
    label: { type: String, required: true },
    position: {
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
    },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const edgeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    source: { type: String, required: true },
    target: { type: String, required: true },
    port: { type: String, enum: ['next', 'true', 'false'], required: true },
    label: { type: String, default: '' },
  },
  { _id: false }
);

const policySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    domain: { type: String, default: 'Enterprise Operations', trim: true },
    description: { type: String, default: '' },
    fields: { type: [fieldSchema], default: [] },
    nodes: { type: [nodeSchema], default: [] },
    edges: { type: [edgeSchema], default: [] },
    activeVersion: { type: Number, default: 0 },
    activeHash: { type: String, default: null },
    lastCompileReport: { type: mongoose.Schema.Types.Mixed, default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const Policy = mongoose.model('Policy', policySchema);
export default Policy;
