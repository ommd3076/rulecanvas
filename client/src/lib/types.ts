export type UserRole = 'admin' | 'architect' | 'reviewer';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department?: string;
  active: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export type FieldType = 'number' | 'boolean' | 'enum' | 'string';

export interface PolicyField {
  name: string;
  type: FieldType;
  required: boolean;
  enumValues?: string[];
  description?: string;
}

export type PolicyNodeType = 'start' | 'condition' | 'logic_group' | 'outcome';

export interface PolicyNode {
  id: string;
  type: PolicyNodeType;
  label: string;
  position: { x: number; y: number };
  config: Record<string, any>;
}

export interface PolicyEdge {
  id: string;
  source: string;
  target: string;
  port: 'next' | 'true' | 'false';
  label?: string;
}

export interface SafetyCheckItem {
  id: string;
  name: string;
  status: 'PASS' | 'FAIL' | 'WARN';
  message: string;
  details?: string[];
  offendingNodeIds: string[];
}

export interface CompilerReport {
  valid: boolean;
  summary: {
    errors: number;
    warnings: number;
    totalChecks: number;
  };
  checks: SafetyCheckItem[];
  offendingNodeIds: string[];
  compiledAt: string;
}

export interface Policy {
  _id: string;
  name: string;
  slug: string;
  domain: string;
  description: string;
  fields: PolicyField[];
  nodes: PolicyNode[];
  edges: PolicyEdge[];
  activeVersion: number;
  activeHash: string | null;
  lastCompileReport: CompilerReport | null;
  updatedAt: string;
  stats?: {
    totalRuns: number;
    escalatedPending: number;
    blockedCount: number;
  };
}

export interface PolicyVersion {
  _id: string;
  policyId: string;
  slug: string;
  name: string;
  versionNumber: number;
  sha256Hash: string;
  fields: PolicyField[];
  nodes: PolicyNode[];
  edges: PolicyEdge[];
  compilerReport: CompilerReport;
  releaseNotes: string;
  publishedBy: string;
  publishedAt: string;
}

export interface TraceStep {
  step: number;
  nodeId: string;
  nodeType: PolicyNodeType;
  label: string;
  evaluation: boolean | null;
  portTaken: string;
  details: string;
  nextNodeId: string | null;
}

export type DecisionStatus = 'APPROVED' | 'ESCALATED' | 'BLOCKED';
export type ReviewStatus = 'NONE' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED';

export interface EvaluationRun {
  _id: string;
  policyId: string;
  policyName: string;
  slug: string;
  policyVersion: number;
  policyHash: string;
  mode: 'live' | 'test' | 'seed';
  inputPayload: Record<string, any>;
  outcome: string;
  decisionStatus: DecisionStatus;
  trace: TraceStep[];
  reviewStatus: ReviewStatus;
  reviewerNote: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  evaluatedBy: string;
  createdAt: string;
}

export interface DriftCase {
  runId: string;
  createdAt: string | null;
  inputPayload: Record<string, any>;
  baselineOutcome: string;
  baselineStatus: DecisionStatus;
  candidateOutcome: string;
  candidateStatus: DecisionStatus;
  flipped: boolean;
  error: string | null;
  baselineTrace: TraceStep[];
  candidateTrace: TraceStep[];
  firstDivergence: {
    step: number;
    baselineNode: string;
    candidateNode: string;
    baselinePort: string;
    candidatePort: string;
  } | null;
}

export interface DriftReport {
  totalReplayed: number;
  unchangedCount: number;
  flippedCount: number;
  errorCount: number;
  flipRatePercent: number;
  transitionMatrix: Array<{ from: string; to: string; count: number }>;
  outcomeCounts: {
    baseline: Record<string, number>;
    candidate: Record<string, number>;
  };
  cases: DriftCase[];
}
