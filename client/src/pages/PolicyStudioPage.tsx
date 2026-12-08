import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Layers,
  Play,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Alert } from '@/components/panelui/alert';
import { AlertDialog } from '@/components/panelui/alert-dialog';
import { Badge } from '@/components/panelui/badge';
import { Button } from '@/components/panelui/button';
import { Card } from '@/components/panelui/card';
import { Dialog } from '@/components/panelui/dialog';
import { Field } from '@/components/panelui/field';
import { Flow, type FlowConnection } from '@/components/panelui/flow';
import { Frame } from '@/components/panelui/frame';
import { Input } from '@/components/panelui/input';
import { Inspector } from '@/components/panelui/inspector';
import { Select } from '@/components/panelui/select';
import { Spinner } from '@/components/panelui/spinner';
import { Steps } from '@/components/panelui/steps';
import { Switch } from '@/components/panelui/switch';
import { useToast } from '@/components/panelui/toast';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type {
  CompilerReport,
  FieldType,
  Policy,
  PolicyField,
  PolicyNode,
  PolicyVersion,
  TraceStep,
} from '@/lib/types';
import { cn } from '@/lib/utils';

const OPERATORS = [
  { value: 'eq', label: 'equals (==)' },
  { value: 'neq', label: 'not equals (!=)' },
  { value: 'gt', label: 'greater than (>)' },
  { value: 'gte', label: 'greater or equal (>=)' },
  { value: 'lt', label: 'less than (<)' },
  { value: 'lte', label: 'less or equal (<=)' },
];

function buildInitialTestPayload(fields: PolicyField[]): Record<string, any> {
  const payload: Record<string, any> = {};
  for (const f of fields) {
    if (f.type === 'number') payload[f.name] = 15000;
    else if (f.type === 'boolean') payload[f.name] = false;
    else if (f.type === 'enum') payload[f.name] = f.enumValues?.[0] || '';
    else payload[f.name] = '';
  }
  return payload;
}

function summarizeNodeConfig(node: PolicyNode): string {
  if (node.type === 'start') return 'Policy entry point';
  if (node.type === 'condition') {
    const c = node.config || {};
    return `${c.field || '?'} ${c.operator || 'eq'} ${JSON.stringify(c.value ?? '')}`;
  }
  if (node.type === 'logic_group') {
    const comb = node.config?.combinator || 'AND';
    const count = Array.isArray(node.config?.conditions) ? node.config.conditions.length : 0;
    return `${comb} (${count} rules)`;
  }
  if (node.type === 'outcome') {
    return `${node.config?.outcomeCode || 'OUTCOME'} · ${node.config?.decisionStatus || 'APPROVED'}`;
  }
  return '';
}

export function PolicyStudioPage() {
  const { user } = useAuth();
  const toast = useToast();
  const params = useParams<{ id?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const canEdit = user?.role === 'admin' || user?.role === 'architect';

  const [loading, setLoading] = useState(true);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [activePolicy, setActivePolicy] = useState<Policy | null>(null);
  const [versions, setVersions] = useState<PolicyVersion[]>([]);
  const [compileReport, setCompileReport] = useState<CompilerReport | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'edit' | 'trace'>('edit');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState('');
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);

  // Live Path Trace Runner state
  const [testPayload, setTestPayload] = useState<Record<string, any>>({});
  const [traceResult, setTraceResult] = useState<{
    outcome: string;
    decisionStatus: string;
    trace: TraceStep[];
  } | null>(null);
  const [traceError, setTraceError] = useState<string | null>(null);

  // Add Field Dialog state
  const [newFieldOpen, setNewFieldOpen] = useState(false);
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldType, setNewFieldType] = useState<FieldType>('number');
  const [newFieldEnumRaw, setNewFieldEnumRaw] = useState('');

  // New Policy Dialog state
  const [newPolicyOpen, setNewPolicyOpen] = useState(false);
  const [newPolicyName, setNewPolicyName] = useState('');
  const [newPolicyDomain, setNewPolicyDomain] = useState('Treasury & Risk');

  const loadPolicyDetail = useCallback(async (id: string) => {
    const res = await api.policies.get(id);
    setActivePolicy(res.policy);
    setVersions(res.versions);
    setCompileReport(res.policy.lastCompileReport);
    setSelectedNodeId(res.policy.nodes[1]?.id || res.policy.nodes[0]?.id || null);
    setTestPayload(buildInitialTestPayload(res.policy.fields));
    setTraceResult(null);
    setTraceError(null);
    setDirty(false);
  }, []);

  useEffect(() => {
    let active = true;
    api.policies
      .list()
      .then(async (res) => {
        if (!active) return;
        setPolicies(res.policies);
        const requestedId = params.id || searchParams.get('policy');
        const target =
          res.policies.find((p) => p._id === requestedId) || res.policies[0] || null;
        if (target) {
          await loadPolicyDetail(target._id);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadPolicyDetail, params.id, searchParams]);

  const selectedNode = useMemo(
    () => activePolicy?.nodes.find((n) => n.id === selectedNodeId) || null,
    [activePolicy, selectedNodeId]
  );

  const offendingSet = useMemo(
    () => new Set(compileReport?.offendingNodeIds || []),
    [compileReport]
  );

  const traceNodeIds = useMemo(
    () => new Set((traceResult?.trace || []).map((s) => s.nodeId)),
    [traceResult]
  );

  const traceEdgeKeys = useMemo(() => {
    const set = new Set<string>();
    for (const s of traceResult?.trace || []) {
      if (s.nextNodeId) {
        set.add(`${s.nodeId}:${s.portTaken}:${s.nextNodeId}`);
      }
    }
    return set;
  }, [traceResult]);

  const mutatePolicy = (updater: (prev: Policy) => Policy) => {
    setActivePolicy((prev) => (prev ? updater(prev) : prev));
    setDirty(true);
  };

  const handleSaveDraft = async (): Promise<Policy | null> => {
    if (!activePolicy || !canEdit) return null;
    setSaving(true);
    try {
      const res = await api.policies.update(activePolicy._id, {
        name: activePolicy.name,
        domain: activePolicy.domain,
        description: activePolicy.description,
        fields: activePolicy.fields,
        nodes: activePolicy.nodes,
        edges: activePolicy.edges,
      });
      setActivePolicy(res.policy);
      setCompileReport(res.compileReport);
      setDirty(false);
      setPolicies((prev) =>
        prev.map((p) => (p._id === res.policy._id ? { ...p, ...res.policy } : p))
      );
      toast.add({
        title: 'Draft saved',
        description: res.compileReport.valid
          ? 'All blocking safety checks pass.'
          : `${res.compileReport.summary.errors} blocking safety issue(s) detected.`,
        type: res.compileReport.valid ? 'success' : 'warning',
      });
      return res.policy;
    } catch (err: any) {
      toast.add({
        title: 'Save failed',
        description: err?.message || 'Unable to save draft.',
        type: 'destructive',
      });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleCompileCheck = async () => {
    if (!activePolicy || !canEdit) return;
    if (dirty) {
      const saved = await handleSaveDraft();
      if (!saved) return;
    }
    try {
      const res = await api.policies.compile(activePolicy._id, false);
      setCompileReport(res.compileReport);
      setSafetyModalOpen(true);
      toast.add({
        title: res.compileReport.valid ? 'Safety check passed' : 'Safety check blocked',
        description: `${res.compileReport.summary.errors} errors · ${res.compileReport.summary.warnings} warnings`,
        type: res.compileReport.valid ? 'success' : 'destructive',
      });
    } catch (err: any) {
      toast.add({ title: 'Compile failed', description: err?.message, type: 'destructive' });
    }
  };

  const handlePublishVersion = async () => {
    if (!activePolicy || !canEdit) return;
    setPublishing(true);
    try {
      if (dirty) {
        const saved = await handleSaveDraft();
        if (!saved) {
          setPublishing(false);
          return;
        }
      }
      const res = await api.policies.compile(
        activePolicy._id,
        true,
        releaseNotes || `Compiled policy v${activePolicy.activeVersion + 1}`
      );
      setActivePolicy(res.policy);
      setCompileReport(res.compileReport);
      if (res.publishedVersion) {
        setVersions((prev) => [res.publishedVersion!, ...prev]);
        toast.add({
          title: `Published v${res.publishedVersion.versionNumber}`,
          description: `SHA-256: ${res.publishedVersion.sha256Hash.slice(0, 16)}…`,
          type: 'success',
        });
      }
      setReleaseNotes('');
    } catch (err: any) {
      if (err?.details?.checks) {
        setCompileReport(err.details);
        setSafetyModalOpen(true);
      }
      toast.add({
        title: 'Publish blocked by Safety Checker',
        description: err?.message || 'Resolve safety failures before publishing.',
        type: 'destructive',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleRunTrace = async () => {
    if (!activePolicy) return;
    setTraceError(null);
    try {
      if (dirty && canEdit) {
        await handleSaveDraft();
      }
      const res = await api.policies.testDraft(activePolicy._id, testPayload);
      setTraceResult(res.result);
      toast.add({
        title: `Trace resolved: ${res.result.outcome}`,
        description: `${res.result.trace.length} deterministic step(s) executed.`,
        type:
          res.result.decisionStatus === 'APPROVED'
            ? 'success'
            : res.result.decisionStatus === 'ESCALATED'
              ? 'warning'
              : 'destructive',
      });
    } catch (err: any) {
      setTraceResult(null);
      setTraceError(err?.message || 'Trace execution failed.');
    }
  };

  const handleAddNode = (type: 'condition' | 'logic_group' | 'outcome') => {
    if (!activePolicy || !canEdit) return;
    const id = `${type === 'condition' ? 'rule' : type === 'logic_group' ? 'logic' : 'out'}_${Date.now().toString().slice(-4)}`;
    const firstField = activePolicy.fields[0];

    const newNode: PolicyNode = {
      id,
      type,
      label:
        type === 'condition'
          ? 'New Decision Rule'
          : type === 'logic_group'
            ? 'New Logic Group'
            : 'New Outcome',
      position: {
        x: 320 + (activePolicy.nodes.length % 4) * 90,
        y: 120 + (activePolicy.nodes.length % 3) * 110,
      },
      config:
        type === 'condition'
          ? {
              field: firstField?.name || '',
              operator: firstField?.type === 'number' ? 'gte' : 'eq',
              value:
                firstField?.type === 'number'
                  ? 1000
                  : firstField?.type === 'boolean'
                    ? true
                    : firstField?.enumValues?.[0] || '',
            }
          : type === 'logic_group'
            ? {
                combinator: 'AND',
                conditions: firstField
                  ? [
                      {
                        field: firstField.name,
                        operator: firstField.type === 'number' ? 'gte' : 'eq',
                        value: firstField.type === 'number' ? 1000 : true,
                      },
                    ]
                  : [],
              }
            : {
                outcomeCode: 'CUSTOM_OUTCOME',
                decisionStatus: 'ESCALATED',
                requiresReview: true,
                summary: 'Custom policy termination node.',
              },
    };

    mutatePolicy((prev) => ({
      ...prev,
      nodes: [...prev.nodes, newNode],
    }));
    setSelectedNodeId(id);
    setInspectorTab('edit');
  };

  const handleDeleteNode = (nodeId: string) => {
    if (!activePolicy || !canEdit) return;
    const node = activePolicy.nodes.find((n) => n.id === nodeId);
    if (!node || node.type === 'start') return;
    mutatePolicy((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => n.id !== nodeId),
      edges: prev.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
    }));
    setSelectedNodeId(activePolicy.nodes[0]?.id || null);
  };

  const handleCanvasConnect = (conn: FlowConnection) => {
    if (!canEdit || !activePolicy) return;
    const sourceNode = activePolicy.nodes.find((n) => n.id === conn.source);
    if (!sourceNode || sourceNode.type === 'outcome') return;

    const port: 'next' | 'true' | 'false' =
      sourceNode.type === 'start'
        ? 'next'
        : conn.sourceHandle === 'false'
          ? 'false'
          : 'true';

    mutatePolicy((prev) => {
      const filtered = prev.edges.filter(
        (e) => !(e.source === conn.source && e.port === port)
      );
      return {
        ...prev,
        edges: [
          ...filtered,
          {
            id: `e_${conn.source}_${port}_${Date.now().toString().slice(-4)}`,
            source: conn.source,
            target: conn.target,
            port,
            label: port.toUpperCase(),
          },
        ],
      };
    });
  };

  const updateEdgeTarget = (sourceId: string, port: 'next' | 'true' | 'false', targetId: string) => {
    if (!canEdit) return;
    mutatePolicy((prev) => {
      const others = prev.edges.filter((e) => !(e.source === sourceId && e.port === port));
      if (!targetId) {
        return { ...prev, edges: others };
      }
      return {
        ...prev,
        edges: [
          ...others,
          {
            id: `e_${sourceId}_${port}_${Date.now().toString().slice(-4)}`,
            source: sourceId,
            target: targetId,
            port,
            label: port.toUpperCase(),
          },
        ],
      };
    });
  };

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldName.trim() || !activePolicy || !canEdit) return;
    const cleanName = newFieldName.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    if (activePolicy.fields.some((f) => f.name === cleanName)) {
      toast.add({
        title: 'Field exists',
        description: `Field "${cleanName}" is already defined.`,
        type: 'warning',
      });
      return;
    }
    const field: PolicyField = {
      name: cleanName,
      type: newFieldType,
      required: true,
      enumValues:
        newFieldType === 'enum'
          ? newFieldEnumRaw
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
    };
    mutatePolicy((prev) => ({ ...prev, fields: [...prev.fields, field] }));
    setTestPayload((prev) => ({
      ...prev,
      [cleanName]:
        newFieldType === 'number'
          ? 0
          : newFieldType === 'boolean'
            ? false
            : field.enumValues?.[0] || '',
    }));
    setNewFieldName('');
    setNewFieldEnumRaw('');
    setNewFieldOpen(false);
  };

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPolicyName.trim() || !canEdit) return;
    try {
      const res = await api.policies.create({
        name: newPolicyName.trim(),
        domain: newPolicyDomain.trim() || 'Enterprise Governance',
        description: 'New deterministic policy graph authored in RuleCanvas Studio.',
        fields: [
          { name: 'amount_usd', type: 'number', required: true, description: 'Transaction amount in USD' },
          { name: 'verified', type: 'boolean', required: true, description: 'Verification flag' },
        ],
        nodes: [
          { id: 'start', type: 'start', label: 'Ingress', position: { x: 40, y: 160 }, config: {} },
          {
            id: 'rule_1',
            type: 'condition',
            label: 'Verification Check',
            position: { x: 280, y: 160 },
            config: { field: 'verified', operator: 'eq', value: true },
          },
          {
            id: 'out_ok',
            type: 'outcome',
            label: 'Approve',
            position: { x: 560, y: 80 },
            config: { outcomeCode: 'AUTO_APPROVE', decisionStatus: 'APPROVED', requiresReview: false },
          },
          {
            id: 'out_hold',
            type: 'outcome',
            label: 'Escalate',
            position: { x: 560, y: 240 },
            config: { outcomeCode: 'MANUAL_REVIEW', decisionStatus: 'ESCALATED', requiresReview: true },
          },
        ],
        edges: [
          { id: 'e1', source: 'start', target: 'rule_1', port: 'next', label: 'NEXT' },
          { id: 'e2', source: 'rule_1', target: 'out_ok', port: 'true', label: 'TRUE' },
          { id: 'e3', source: 'rule_1', target: 'out_hold', port: 'false', label: 'FALSE' },
        ],
      });
      setPolicies((prev) => [res.policy, ...prev]);
      setNewPolicyOpen(false);
      setNewPolicyName('');
      await loadPolicyDetail(res.policy._id);
      toast.add({ title: 'Policy created', description: res.policy.name, type: 'success' });
    } catch (err: any) {
      toast.add({ title: 'Create failed', description: err?.message, type: 'destructive' });
    }
  };

  if (loading || !activePolicy) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-muted-foreground">
        <Spinner size="md" />
        <span>Loading Policy Studio...</span>
      </div>
    );
  }

  const policySelectItems = policies.map((p) => ({
    value: p._id,
    label: `${p.name} (v${p.activeVersion})`,
  }));

  const targetNodeItems = activePolicy.nodes
    .filter((n) => n.id !== selectedNode?.id && n.type !== 'start')
    .map((n) => ({ value: n.id, label: `${n.label} (${n.id})` }));

  const edgeTargetFor = (port: 'next' | 'true' | 'false') =>
    activePolicy.edges.find((e) => e.source === selectedNode?.id && e.port === port)?.target || '';

  const safetyPassedCount = (compileReport?.checks || []).filter((c) => c.status === 'PASS').length;
  const safetyTotalCount = compileReport?.checks?.length || 4;

  return (
    <div className="flex flex-col gap-4">
      <Card size="sm" className="rounded-2xl border-border bg-card shadow-none">
        <Card.Content className="flex flex-wrap items-center justify-between gap-3 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-64 sm:w-72">
              <Select
                items={policySelectItems}
                value={activePolicy._id}
                onValueChange={(id) => {
                  if (id) {
                    setSearchParams({ policy: id });
                    loadPolicyDetail(id);
                  }
                }}
              >
                <Select.Trigger aria-label="Select Policy Graph">
                  <Select.Value placeholder="Choose policy" />
                </Select.Trigger>
                <Select.Content>
                  {policies.map((p) => (
                    <Select.Item key={p._id} value={p._id} description={`slug: ${p.slug}`}>
                      {p.name} (v{p.activeVersion})
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>

            <Badge variant="info" size="sm" className="font-mono">
              Live v{activePolicy.activeVersion}
            </Badge>

            <Dialog open={safetyModalOpen} onOpenChange={setSafetyModalOpen}>
              <Dialog.Trigger
                render={
                  <Button
                    variant="secondary"
                    size="sm"
                    shape="pill"
                    className={cn(
                      'border',
                      compileReport?.valid
                        ? 'border-success/30 text-success-foreground'
                        : 'border-destructive/40 text-destructive-foreground'
                    )}
                  />
                }
              >
                {compileReport?.valid ? (
                  <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="size-3.5 text-destructive" aria-hidden="true" />
                )}
                <span>
                  {compileReport?.valid
                    ? `Safety ${safetyPassedCount}/${safetyTotalCount} Pass`
                    : `${compileReport?.summary.errors ?? 0} Safety Block`}
                </span>
              </Dialog.Trigger>
              <Dialog.Content className="max-w-xl">
                <Dialog.Header
                  title="4-Point Static Compiler Safety Report"
                  description={`O(V + E) deterministic validation for ${activePolicy.name} (${versions.length} published snapshots)`}
                />
                <Dialog.Body className="flex flex-col gap-2.5">
                  {(compileReport?.checks || []).map((check) => {
                    const isPass = check.status === 'PASS';
                    const isWarn = check.status === 'WARN';
                    return (
                      <button
                        key={check.id}
                        type="button"
                        onClick={() => {
                          if (check.offendingNodeIds.length > 0) {
                            setSelectedNodeId(check.offendingNodeIds[0]);
                            setInspectorTab('edit');
                            setSafetyModalOpen(false);
                          }
                        }}
                        className={cn(
                          'flex items-start gap-3 rounded-xl border p-3 text-left transition-colors',
                          isPass
                            ? 'border-border bg-surface'
                            : isWarn
                              ? 'border-warning/30 bg-warning-soft'
                              : 'border-destructive/40 bg-destructive-soft'
                        )}
                      >
                        {isPass ? (
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                        ) : isWarn ? (
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                        ) : (
                          <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-foreground">{check.name}</span>
                            <Badge
                              size="sm"
                              variant={isPass ? 'success' : isWarn ? 'warning' : 'destructive'}
                              className="font-mono"
                            >
                              {check.status}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">{check.message}</p>
                        </div>
                      </button>
                    );
                  })}
                </Dialog.Body>
                <Dialog.Footer>
                  <Dialog.Close render={<Button variant="secondary" shape="pill" />}>
                    Close
                  </Dialog.Close>
                </Dialog.Footer>
              </Dialog.Content>
            </Dialog>

            {activePolicy.activeHash && (
              <span className="hidden font-mono text-xs text-muted-foreground xl:inline">
                sha256:{activePolicy.activeHash.slice(0, 12)}…
              </span>
            )}

            {dirty && (
              <Badge variant="warning" size="sm">
                Unsaved draft edits
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <>
                <Dialog open={newPolicyOpen} onOpenChange={setNewPolicyOpen}>
                  <Dialog.Trigger render={<Button variant="secondary" size="sm" shape="pill" />}>
                    <Plus className="size-3.5" aria-hidden="true" />
                    New Policy
                  </Dialog.Trigger>
                  <Dialog.Content>
                    <Dialog.Header
                      title="Create Policy Graph"
                      description="Start a new deterministic policy with typed schema fields."
                    />
                    <form onSubmit={handleCreatePolicy}>
                      <Dialog.Body>
                        <Field name="newPolicyName">
                          <Field.Label required>Policy Name</Field.Label>
                          <Input
                            value={newPolicyName}
                            onChange={(e) => setNewPolicyName(e.target.value)}
                            placeholder="e.g. Vendor Onboarding Risk Gate"
                            required
                          />
                        </Field>
                        <Field name="newPolicyDomain">
                          <Field.Label>Business Domain</Field.Label>
                          <Input
                            value={newPolicyDomain}
                            onChange={(e) => setNewPolicyDomain(e.target.value)}
                            placeholder="Procurement & Risk"
                          />
                        </Field>
                      </Dialog.Body>
                      <Dialog.Footer>
                        <Dialog.Close render={<Button variant="secondary" shape="pill" />}>
                          Cancel
                        </Dialog.Close>
                        <Button type="submit" shape="pill">
                          Create Policy
                        </Button>
                      </Dialog.Footer>
                    </form>
                  </Dialog.Content>
                </Dialog>

                <Button
                  variant="secondary"
                  size="sm"
                  shape="pill"
                  loading={saving}
                  onClick={handleSaveDraft}
                >
                  <Save className="size-3.5" aria-hidden="true" />
                  Save Draft
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  shape="pill"
                  onClick={handleCompileCheck}
                >
                  <ShieldAlert className="size-3.5" aria-hidden="true" />
                  Run Safety Check
                </Button>

                <AlertDialog>
                  <AlertDialog.Trigger
                    render={
                      <Button size="sm" shape="pill" loading={publishing} variant="default" />
                    }
                  >
                    <Rocket className="size-3.5" aria-hidden="true" />
                    Compile &amp; Publish v{activePolicy.activeVersion + 1}
                  </AlertDialog.Trigger>
                  <AlertDialog.Content tone="success">
                    <AlertDialog.Title>
                      Publish v{activePolicy.activeVersion + 1} for {activePolicy.slug}?
                    </AlertDialog.Title>
                    <AlertDialog.Description>
                      The 4-Point Logic Safety Checker will verify all paths, freeze an immutable
                      snapshot with a canonical SHA-256 hash, and route live JWT evaluations to
                      this version.
                    </AlertDialog.Description>
                    <div className="mt-3">
                      <Input
                        value={releaseNotes}
                        onChange={(e) => setReleaseNotes(e.target.value)}
                        placeholder="Release notes (optional)"
                        aria-label="Release notes"
                      />
                    </div>
                    <AlertDialog.Footer>
                      <AlertDialog.Cancel />
                      <AlertDialog.Action onClick={handlePublishVersion}>
                        Compile &amp; Publish
                      </AlertDialog.Action>
                    </AlertDialog.Footer>
                  </AlertDialog.Content>
                </AlertDialog>
              </>
            )}
          </div>
        </Card.Content>
      </Card>

      {!canEdit && (
        <Alert tone="info" variant="plain">
          <Alert.Icon />
          <Alert.Title>Read-only reviewer view</Alert.Title>
          <Alert.Description>
            Your current role ({user?.role}) can run live traces and inspect safety diagnostics.
            Switch to Architect or Admin to modify and publish Policy Graphs.
          </Alert.Description>
        </Alert>
      )}

      {/* 3-Zone Responsive Studio Grid */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_372px] xl:grid-cols-[240px_minmax(0,1fr)_376px]">
        {/* Zone 1: Typed Input Schema + Node Palette */}
        <aside className="grid gap-4 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:flex xl:flex-col">
          <Frame className="rounded-2xl border-border bg-surface">
            <Frame.Header>
              <Frame.Title>Typed Input Schema</Frame.Title>
              {canEdit && (
                <Frame.Action>
                  <Dialog open={newFieldOpen} onOpenChange={setNewFieldOpen}>
                    <Dialog.Trigger
                      render={<Button variant="ghost" size="sm" className="h-7 px-2 text-xs" />}
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Field
                    </Dialog.Trigger>
                    <Dialog.Content>
                      <Dialog.Header
                        title="Add Typed Schema Field"
                        description="Inputs are strictly validated without silent coercion."
                      />
                      <form onSubmit={handleAddField}>
                        <Dialog.Body>
                          <Field name="fieldName">
                            <Field.Label required>Field Key</Field.Label>
                            <Input
                              value={newFieldName}
                              onChange={(e) => setNewFieldName(e.target.value)}
                              placeholder="e.g. country_score"
                              required
                            />
                          </Field>
                          <Field name="fieldType">
                            <Field.Label>Data Type</Field.Label>
                            <Select
                              value={newFieldType}
                              onValueChange={(v) => setNewFieldType(v as FieldType)}
                              items={[
                                { value: 'number', label: 'Number' },
                                { value: 'boolean', label: 'Boolean' },
                                { value: 'enum', label: 'Enum' },
                                { value: 'string', label: 'String' },
                              ]}
                            >
                              <Select.Trigger>
                                <Select.Value />
                              </Select.Trigger>
                              <Select.Content>
                                <Select.Item value="number">Number</Select.Item>
                                <Select.Item value="boolean">Boolean</Select.Item>
                                <Select.Item value="enum">Enum</Select.Item>
                                <Select.Item value="string">String</Select.Item>
                              </Select.Content>
                            </Select>
                          </Field>
                          {newFieldType === 'enum' && (
                            <Field name="enumValues">
                              <Field.Label>Allowed Values (comma separated)</Field.Label>
                              <Input
                                value={newFieldEnumRaw}
                                onChange={(e) => setNewFieldEnumRaw(e.target.value)}
                                placeholder="LOW, MEDIUM, HIGH"
                              />
                            </Field>
                          )}
                        </Dialog.Body>
                        <Dialog.Footer>
                          <Dialog.Close render={<Button variant="secondary" shape="pill" />}>
                            Cancel
                          </Dialog.Close>
                          <Button type="submit" shape="pill">
                            Add Field
                          </Button>
                        </Dialog.Footer>
                      </form>
                    </Dialog.Content>
                  </Dialog>
                </Frame.Action>
              )}
            </Frame.Header>
            <Frame.Panel className="rounded-t-2xl border-border bg-card">
              {activePolicy.fields.map((f) => (
                <Frame.Row key={f.name} className="items-center justify-between gap-2 py-2.5">
                  <Frame.Content className="min-w-0">
                    <span className="block truncate font-mono text-xs font-medium text-foreground">
                      {f.name}
                    </span>
                  </Frame.Content>
                  <Frame.Actions>
                    <Badge variant="outline" size="sm" className="font-mono text-[10px]">
                      {f.type}
                    </Badge>
                  </Frame.Actions>
                </Frame.Row>
              ))}
            </Frame.Panel>
          </Frame>

          <Card size="sm" className="rounded-2xl border-border bg-card shadow-none">
            <Card.Header className="pb-2">
              <Card.Title className="text-sm">Node Palette</Card.Title>
              <Card.Description className="text-xs">
                Drag nodes on the canvas or wire true/false ports.
              </Card.Description>
            </Card.Header>
            <Card.Content className="flex flex-col gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!canEdit}
                onClick={() => handleAddNode('condition')}
                className="justify-start border border-border"
              >
                <GitBranch className="size-3.5 text-success" aria-hidden="true" />
                + Decision Rule
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!canEdit}
                onClick={() => handleAddNode('logic_group')}
                className="justify-start border border-border"
              >
                <Layers className="size-3.5 text-info" aria-hidden="true" />
                + Logic Group (AND/OR)
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!canEdit}
                onClick={() => handleAddNode('outcome')}
                className="justify-start border border-border"
              >
                <CheckCircle2 className="size-3.5 text-warning" aria-hidden="true" />
                + Outcome Node
              </Button>
            </Card.Content>
          </Card>
        </aside>

        {/* Zone 2: Dark PanelUI Flow Canvas + 4-Point Safety Bar */}
        <div className="flex min-w-0 flex-col gap-4">
          <div className="overflow-hidden rounded-2xl border border-border bg-card p-2">
            <Flow
              key={activePolicy._id}
              label={`${activePolicy.name} Policy Graph`}
              defaultViewport={{ x: 24, y: 24, zoom: 0.84 }}
              minZoom={0.45}
              maxZoom={1.8}
              fitViewOnMount
              fitViewPadding={32}
              onNodeDragEnd={(id, pos) => {
                if (!canEdit) return;
                mutatePolicy((prev) => ({
                  ...prev,
                  nodes: prev.nodes.map((n) => (n.id === id ? { ...n, position: pos } : n)),
                }));
              }}
              onConnect={handleCanvasConnect}
              className="h-[480px] rounded-xl border border-border bg-background"
            >
              <Flow.Background variant="dots" gap={24} />

              {activePolicy.nodes.map((node) => {
                const isSelected = node.id === selectedNodeId;
                const isOffending = offendingSet.has(node.id);
                const isTraced = traceNodeIds.has(node.id);
                const dimmedByTrace = Boolean(traceResult) && !isTraced;

                const badgeColor =
                  node.type === 'start'
                    ? 'primary'
                    : node.type === 'logic_group'
                      ? 'info'
                      : node.type === 'outcome'
                        ? node.config?.decisionStatus === 'APPROVED'
                          ? 'success'
                          : node.config?.decisionStatus === 'ESCALATED'
                            ? 'warning'
                            : 'destructive'
                        : 'muted';

                return (
                  <Flow.Node
                    key={node.id}
                    id={node.id}
                    position={node.position}
                    draggable={canEdit}
                    selected={isSelected}
                    shape={node.type === 'start' ? 'pill' : 'card'}
                    onPress={() => setSelectedNodeId(node.id)}
                    className={cn(
                      'w-56 border-border bg-popover text-popover-foreground shadow-none transition-opacity duration-200',
                      dimmedByTrace && 'opacity-35',
                      isTraced && 'border-success ring-2 ring-success/40',
                      isOffending && 'border-destructive ring-2 ring-destructive/40',
                      isSelected && 'border-foreground/50 ring-2 ring-foreground/20'
                    )}
                  >
                    {node.type !== 'start' && <Flow.Handle id="in" position="left" />}

                    {node.type === 'start' && (
                      <Flow.Handle id="next" position="right" offset={0.5} />
                    )}

                    {(node.type === 'condition' || node.type === 'logic_group') && (
                      <>
                        <Flow.Handle id="true" position="right" offset={0.33} />
                        <Flow.Handle id="false" position="right" offset={0.68} />
                      </>
                    )}

                    <Flow.NodeHeader className="border-border px-3 py-2">
                      <Flow.NodeTitle className="truncate text-xs font-semibold text-foreground">
                        {node.label}
                      </Flow.NodeTitle>
                      <Flow.NodeBadge color={badgeColor}>
                        {node.type === 'logic_group' ? 'GROUP' : node.type.toUpperCase()}
                      </Flow.NodeBadge>
                    </Flow.NodeHeader>
                    <Flow.NodeContent className="px-3 py-2">
                      <Flow.NodeDescription className="truncate font-mono text-[11px] text-muted-foreground">
                        {summarizeNodeConfig(node)}
                      </Flow.NodeDescription>
                    </Flow.NodeContent>
                  </Flow.Node>
                );
              })}

              {activePolicy.edges.map((edge) => {
                const isTracedEdge = traceEdgeKeys.has(
                  `${edge.source}:${edge.port}:${edge.target}`
                );
                const edgeColor =
                  edge.port === 'true'
                    ? 'success'
                    : edge.port === 'false'
                      ? 'destructive'
                      : 'primary';

                return (
                  <Flow.Edge
                    key={edge.id}
                    from={`${edge.source}.${edge.port}`}
                    to={`${edge.target}.in`}
                    variant="smoothstep"
                    arrow
                    animated={isTracedEdge}
                    width={isTracedEdge ? 3 : traceResult ? 1.5 : 2}
                    color={traceResult && !isTracedEdge ? undefined : edgeColor}
                    label={edge.port === 'next' ? 'NEXT' : edge.port.toUpperCase()}
                  />
                );
              })}

              <Flow.Controls position="bottom-right" />
              <Flow.MiniMap position="bottom-left" className="border-border bg-card" />
            </Flow>
          </div>

          <Card size="sm" className="rounded-2xl border-border bg-card shadow-none">
            <Card.Header className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Card.Title className="text-sm">4-Point Pre-Publish Logic Safety Checker</Card.Title>
                  <Card.Description className="text-xs">
                    O(V + E) static verification before immutable SHA-256 version freezing
                  </Card.Description>
                </div>
                {compileReport && (
                  <Badge variant={compileReport.valid ? 'success' : 'destructive'} size="sm">
                    {compileReport.valid
                      ? 'Ready to Publish'
                      : `${compileReport.summary.errors} Blocking Error(s)`}
                  </Badge>
                )}
              </div>
            </Card.Header>
            <Card.Content className="grid gap-2.5 sm:grid-cols-2">
              {(compileReport?.checks || []).map((check) => {
                const isPass = check.status === 'PASS';
                const isWarn = check.status === 'WARN';
                return (
                  <button
                    key={check.id}
                    type="button"
                    onClick={() => {
                      if (check.offendingNodeIds.length > 0) {
                        setSelectedNodeId(check.offendingNodeIds[0]);
                        setInspectorTab('edit');
                      }
                    }}
                    className={cn(
                      'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors',
                      isPass
                        ? 'border-border bg-surface hover:border-foreground/20'
                        : isWarn
                          ? 'border-warning/30 bg-warning-soft'
                          : 'border-destructive/40 bg-destructive-soft'
                    )}
                  >
                    {isPass ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                    ) : isWarn ? (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                    ) : (
                      <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-foreground">{check.name}</span>
                        <span className="font-mono text-[10px] font-semibold text-muted-foreground">
                          {check.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{check.message}</p>
                    </div>
                  </button>
                );
              })}
            </Card.Content>
          </Card>
        </div>

        {/* Zone 3: Unclipped Dark PanelUI Inspector */}
        <div className="min-w-0">
          <Inspector
            value={inspectorTab}
            onValueChange={(v) => setInspectorTab(v as 'edit' | 'trace')}
            className="w-full"
          >
            <Inspector.Rail className="border border-border bg-card shadow-none">
              <Inspector.Tab value="edit" label="Node & Branch Inspector">
                <SlidersHorizontal />
              </Inspector.Tab>
              <Inspector.Tab value="trace" label="Live Path Trace Runner">
                <Play />
              </Inspector.Tab>
            </Inspector.Rail>

            <Inspector.Panel className="min-h-[600px] w-full min-w-0 flex-1 border border-border bg-card shadow-none">
              <Inspector.Page value="edit">
                {selectedNode ? (
                  <div className="flex min-w-0 flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                      <div className="min-w-0">
                        <span className="block truncate font-mono text-[11px] text-muted-foreground">
                          {selectedNode.id}
                        </span>
                        <h3 className="truncate text-sm font-semibold text-foreground">
                          {selectedNode.label}
                        </h3>
                      </div>
                      {canEdit && selectedNode.type !== 'start' && (
                        <AlertDialog>
                          <AlertDialog.Trigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Delete selected node"
                                className="shrink-0 text-destructive hover:bg-destructive-soft"
                              />
                            }
                          >
                            <Trash2 className="size-4" />
                          </AlertDialog.Trigger>
                          <AlertDialog.Content tone="destructive">
                            <AlertDialog.Title>Delete node "{selectedNode.label}"?</AlertDialog.Title>
                            <AlertDialog.Description>
                              Removing this node also disconnects any incoming or outgoing branch
                              edges in the current draft.
                            </AlertDialog.Description>
                            <AlertDialog.Footer>
                              <AlertDialog.Cancel />
                              <AlertDialog.Action onClick={() => handleDeleteNode(selectedNode.id)}>
                                Delete Node
                              </AlertDialog.Action>
                            </AlertDialog.Footer>
                          </AlertDialog.Content>
                        </AlertDialog>
                      )}
                    </div>

                    <Field name="nodeLabel">
                      <Field.Label>Node Label</Field.Label>
                      <Input
                        className="h-9 w-full rounded-lg"
                        disabled={!canEdit}
                        value={selectedNode.label}
                        onChange={(e) => {
                          const val = e.target.value;
                          mutatePolicy((prev) => ({
                            ...prev,
                            nodes: prev.nodes.map((n) =>
                              n.id === selectedNode.id ? { ...n, label: val } : n
                            ),
                          }));
                        }}
                      />
                    </Field>

                    {selectedNode.type === 'condition' && (
                      <>
                        <Field name="condField">
                          <Field.Label>Schema Field</Field.Label>
                          <Select
                            disabled={!canEdit}
                            value={selectedNode.config?.field || ''}
                            items={activePolicy.fields.map((f) => ({
                              value: f.name,
                              label: `${f.name} (${f.type})`,
                            }))}
                            onValueChange={(val) =>
                              mutatePolicy((prev) => ({
                                ...prev,
                                nodes: prev.nodes.map((n) =>
                                  n.id === selectedNode.id
                                    ? { ...n, config: { ...n.config, field: val } }
                                    : n
                                ),
                              }))
                            }
                          >
                            <Select.Trigger className="h-9 w-full rounded-lg">
                              <Select.Value placeholder="Choose field" />
                            </Select.Trigger>
                            <Select.Content>
                              {activePolicy.fields.map((f) => (
                                <Select.Item key={f.name} value={f.name}>
                                  {f.name} ({f.type})
                                </Select.Item>
                              ))}
                            </Select.Content>
                          </Select>
                        </Field>

                        <Field name="condOperator">
                          <Field.Label>Operator</Field.Label>
                          <Select
                            disabled={!canEdit}
                            value={selectedNode.config?.operator || 'eq'}
                            items={OPERATORS}
                            onValueChange={(val) =>
                              mutatePolicy((prev) => ({
                                ...prev,
                                nodes: prev.nodes.map((n) =>
                                  n.id === selectedNode.id
                                    ? { ...n, config: { ...n.config, operator: val } }
                                    : n
                                ),
                              }))
                            }
                          >
                            <Select.Trigger className="h-9 w-full rounded-lg">
                              <Select.Value />
                            </Select.Trigger>
                            <Select.Content>
                              {OPERATORS.map((op) => (
                                <Select.Item key={op.value} value={op.value}>
                                  {op.label}
                                </Select.Item>
                              ))}
                            </Select.Content>
                          </Select>
                        </Field>

                        <Field name="condValue">
                          <Field.Label>Threshold / Target Value</Field.Label>
                          {(() => {
                            const fieldMeta = activePolicy.fields.find(
                              (f) => f.name === selectedNode.config?.field
                            );
                            if (fieldMeta?.type === 'boolean') {
                              return (
                                <div className="flex items-center gap-2 pt-1">
                                  <Switch
                                    disabled={!canEdit}
                                    checked={Boolean(selectedNode.config?.value)}
                                    onCheckedChange={(checked) =>
                                      mutatePolicy((prev) => ({
                                        ...prev,
                                        nodes: prev.nodes.map((n) =>
                                          n.id === selectedNode.id
                                            ? { ...n, config: { ...n.config, value: checked } }
                                            : n
                                        ),
                                      }))
                                    }
                                    label="Boolean target"
                                  />
                                  <span className="font-mono text-xs text-muted-foreground">
                                    {Boolean(selectedNode.config?.value) ? 'true' : 'false'}
                                  </span>
                                </div>
                              );
                            }
                            if (fieldMeta?.type === 'enum' && (fieldMeta.enumValues?.length || 0) > 0) {
                              return (
                                <Select
                                  disabled={!canEdit}
                                  value={String(selectedNode.config?.value ?? '')}
                                  items={(fieldMeta.enumValues || []).map((v) => ({
                                    value: v,
                                    label: v,
                                  }))}
                                  onValueChange={(val) =>
                                    mutatePolicy((prev) => ({
                                      ...prev,
                                      nodes: prev.nodes.map((n) =>
                                        n.id === selectedNode.id
                                          ? { ...n, config: { ...n.config, value: val } }
                                          : n
                                      ),
                                    }))
                                  }
                                >
                                  <Select.Trigger className="h-9 w-full rounded-lg">
                                    <Select.Value />
                                  </Select.Trigger>
                                  <Select.Content>
                                    {(fieldMeta.enumValues || []).map((v) => (
                                      <Select.Item key={v} value={v}>
                                        {v}
                                      </Select.Item>
                                    ))}
                                  </Select.Content>
                                </Select>
                              );
                            }
                            return (
                              <Input
                                className="h-9 w-full rounded-lg"
                                disabled={!canEdit}
                                type={fieldMeta?.type === 'number' ? 'number' : 'text'}
                                value={String(selectedNode.config?.value ?? '')}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const parsed = fieldMeta?.type === 'number' ? Number(raw) : raw;
                                  mutatePolicy((prev) => ({
                                    ...prev,
                                    nodes: prev.nodes.map((n) =>
                                      n.id === selectedNode.id
                                        ? { ...n, config: { ...n.config, value: parsed } }
                                        : n
                                    ),
                                  }));
                                }}
                              />
                            );
                          })()}
                        </Field>
                      </>
                    )}

                    {selectedNode.type === 'logic_group' && (
                      <>
                        <Field name="combinator">
                          <Field.Label>Combinator Mode</Field.Label>
                          <Select
                            disabled={!canEdit}
                            value={selectedNode.config?.combinator || 'AND'}
                            items={[
                              { value: 'AND', label: 'ALL must match (AND)' },
                              { value: 'OR', label: 'ANY may match (OR)' },
                            ]}
                            onValueChange={(val) =>
                              mutatePolicy((prev) => ({
                                ...prev,
                                nodes: prev.nodes.map((n) =>
                                  n.id === selectedNode.id
                                    ? { ...n, config: { ...n.config, combinator: val } }
                                    : n
                                ),
                              }))
                            }
                          >
                            <Select.Trigger className="h-9 w-full rounded-lg">
                              <Select.Value />
                            </Select.Trigger>
                            <Select.Content>
                              <Select.Item value="AND">ALL must match (AND)</Select.Item>
                              <Select.Item value="OR">ANY may match (OR)</Select.Item>
                            </Select.Content>
                          </Select>
                        </Field>

                        <div className="flex flex-col gap-2">
                          <span className="text-xs font-medium text-muted-foreground">
                            Sub-Rules ({(selectedNode.config?.conditions || []).length})
                          </span>
                          {(selectedNode.config?.conditions || []).map((cond: any, idx: number) => {
                            const fMeta = activePolicy.fields.find((f) => f.name === cond.field);
                            return (
                              <div
                                key={idx}
                                className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-2.5 text-xs"
                              >
                                <div className="font-mono font-medium text-foreground">
                                  {cond.field} {cond.operator}
                                </div>
                                <Input
                                  className="h-8 w-full rounded-lg"
                                  disabled={!canEdit}
                                  size="sm"
                                  type={fMeta?.type === 'number' ? 'number' : 'text'}
                                  value={String(cond.value)}
                                  onChange={(e) => {
                                    const nextVal =
                                      fMeta?.type === 'number'
                                        ? Number(e.target.value)
                                        : fMeta?.type === 'boolean'
                                          ? e.target.value === 'true'
                                          : e.target.value;
                                    mutatePolicy((prev) => ({
                                      ...prev,
                                      nodes: prev.nodes.map((n) => {
                                        if (n.id !== selectedNode.id) return n;
                                        const nextConds = [...(n.config?.conditions || [])];
                                        nextConds[idx] = { ...nextConds[idx], value: nextVal };
                                        return {
                                          ...n,
                                          config: { ...n.config, conditions: nextConds },
                                        };
                                      }),
                                    }));
                                  }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}

                    {selectedNode.type === 'outcome' && (
                      <>
                        <Field name="outcomeCode">
                          <Field.Label>Outcome Code</Field.Label>
                          <Input
                            className="h-9 w-full rounded-lg font-mono"
                            disabled={!canEdit}
                            value={selectedNode.config?.outcomeCode || ''}
                            onChange={(e) =>
                              mutatePolicy((prev) => ({
                                ...prev,
                                nodes: prev.nodes.map((n) =>
                                  n.id === selectedNode.id
                                    ? {
                                        ...n,
                                        config: { ...n.config, outcomeCode: e.target.value },
                                      }
                                    : n
                                ),
                              }))
                            }
                          />
                        </Field>
                        <Field name="decisionStatus">
                          <Field.Label>Decision Status</Field.Label>
                          <Select
                            disabled={!canEdit}
                            value={selectedNode.config?.decisionStatus || 'APPROVED'}
                            items={[
                              { value: 'APPROVED', label: 'APPROVED' },
                              { value: 'ESCALATED', label: 'ESCALATED' },
                              { value: 'BLOCKED', label: 'BLOCKED' },
                            ]}
                            onValueChange={(val) =>
                              mutatePolicy((prev) => ({
                                ...prev,
                                nodes: prev.nodes.map((n) =>
                                  n.id === selectedNode.id
                                    ? {
                                        ...n,
                                        config: {
                                          ...n.config,
                                          decisionStatus: val,
                                          requiresReview: val === 'ESCALATED',
                                        },
                                      }
                                    : n
                                ),
                              }))
                            }
                          >
                            <Select.Trigger className="h-9 w-full rounded-lg">
                              <Select.Value />
                            </Select.Trigger>
                            <Select.Content>
                              <Select.Item value="APPROVED">APPROVED</Select.Item>
                              <Select.Item value="ESCALATED">ESCALATED</Select.Item>
                              <Select.Item value="BLOCKED">BLOCKED</Select.Item>
                            </Select.Content>
                          </Select>
                        </Field>
                      </>
                    )}

                    {selectedNode.type !== 'outcome' && (
                      <div className="mt-2 flex flex-col gap-2.5 border-t border-border pt-3">
                        <span className="text-xs font-semibold text-foreground">
                          Outgoing Branches
                        </span>
                        {selectedNode.type === 'start' ? (
                          <Field name="nextTarget">
                            <Field.Label>Next Node</Field.Label>
                            <Select
                              disabled={!canEdit}
                              value={edgeTargetFor('next')}
                              items={targetNodeItems}
                              onValueChange={(t) =>
                                t && updateEdgeTarget(selectedNode.id, 'next', t)
                              }
                            >
                              <Select.Trigger className="h-9 w-full rounded-lg">
                                <Select.Value placeholder="Select target" />
                              </Select.Trigger>
                              <Select.Content>
                                {targetNodeItems.map((item) => (
                                  <Select.Item key={item.value} value={item.value}>
                                    {item.label}
                                  </Select.Item>
                                ))}
                              </Select.Content>
                            </Select>
                          </Field>
                        ) : (
                          <>
                            <Field name="trueTarget">
                              <Field.Label>When TRUE →</Field.Label>
                              <Select
                                disabled={!canEdit}
                                value={edgeTargetFor('true')}
                                items={targetNodeItems}
                                onValueChange={(t) =>
                                  t && updateEdgeTarget(selectedNode.id, 'true', t)
                                }
                              >
                                <Select.Trigger className="h-9 w-full rounded-lg">
                                  <Select.Value placeholder="Select TRUE target" />
                                </Select.Trigger>
                                <Select.Content>
                                  {targetNodeItems.map((item) => (
                                    <Select.Item key={item.value} value={item.value}>
                                      {item.label}
                                    </Select.Item>
                                  ))}
                                </Select.Content>
                              </Select>
                            </Field>
                            <Field name="falseTarget">
                              <Field.Label>When FALSE →</Field.Label>
                              <Select
                                disabled={!canEdit}
                                value={edgeTargetFor('false')}
                                items={targetNodeItems}
                                onValueChange={(t) =>
                                  t && updateEdgeTarget(selectedNode.id, 'false', t)
                                }
                              >
                                <Select.Trigger className="h-9 w-full rounded-lg">
                                  <Select.Value placeholder="Select FALSE target" />
                                </Select.Trigger>
                                <Select.Content>
                                  {targetNodeItems.map((item) => (
                                    <Select.Item key={item.value} value={item.value}>
                                      {item.label}
                                    </Select.Item>
                                  ))}
                                </Select.Content>
                              </Select>
                            </Field>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Select any node on the canvas to inspect or edit its rules.
                  </p>
                )}
              </Inspector.Page>

              <Inspector.Page value="trace">
                <div className="flex min-w-0 flex-col gap-3">
                  <div className="flex items-start justify-between gap-2 border-b border-border pb-2.5">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        Live Path Trace Runner
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Execute typed inputs and illuminate the traversed rule path.
                      </p>
                    </div>
                    {traceResult && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Reset trace highlight"
                        onClick={() => setTraceResult(null)}
                      >
                        <RotateCcw className="size-3.5" />
                      </Button>
                    )}
                  </div>

                  {activePolicy.fields.map((field) => (
                    <Field key={field.name} name={`test-${field.name}`}>
                      <Field.Label className="font-mono text-xs">{field.name}</Field.Label>
                      {field.type === 'boolean' ? (
                        <div className="flex items-center gap-2 pt-0.5">
                          <Switch
                            checked={Boolean(testPayload[field.name])}
                            onCheckedChange={(checked) =>
                              setTestPayload((prev) => ({ ...prev, [field.name]: checked }))
                            }
                            label={field.name}
                          />
                          <span className="font-mono text-xs text-muted-foreground">
                            {Boolean(testPayload[field.name]) ? 'true' : 'false'}
                          </span>
                        </div>
                      ) : field.type === 'enum' ? (
                        <Select
                          value={String(testPayload[field.name] ?? '')}
                          items={(field.enumValues || []).map((v) => ({ value: v, label: v }))}
                          onValueChange={(v) =>
                            setTestPayload((prev) => ({ ...prev, [field.name]: v }))
                          }
                        >
                          <Select.Trigger className="h-9 w-full rounded-lg">
                            <Select.Value />
                          </Select.Trigger>
                          <Select.Content>
                            {(field.enumValues || []).map((v) => (
                              <Select.Item key={v} value={v}>
                                {v}
                              </Select.Item>
                            ))}
                          </Select.Content>
                        </Select>
                      ) : (
                        <Input
                          className="h-9 w-full rounded-lg"
                          type={field.type === 'number' ? 'number' : 'text'}
                          value={String(testPayload[field.name] ?? '')}
                          onChange={(e) =>
                            setTestPayload((prev) => ({
                              ...prev,
                              [field.name]:
                                field.type === 'number' ? Number(e.target.value) : e.target.value,
                            }))
                          }
                        />
                      )}
                    </Field>
                  ))}

                  <Button shape="pill" onClick={handleRunTrace} className="mt-1 w-full">
                    <Play className="size-3.5" aria-hidden="true" />
                    Execute Trace
                  </Button>

                  {traceError && (
                    <Alert tone="destructive" variant="plain">
                      <Alert.Icon />
                      <Alert.Title>Validation failed</Alert.Title>
                      <Alert.Description>{traceError}</Alert.Description>
                    </Alert>
                  )}

                  {traceResult && (
                    <div className="mt-2 flex flex-col gap-2 rounded-xl border border-border bg-surface p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-xs font-semibold text-foreground">
                          {traceResult.outcome}
                        </span>
                        <Badge
                          size="sm"
                          variant={
                            traceResult.decisionStatus === 'APPROVED'
                              ? 'success'
                              : traceResult.decisionStatus === 'ESCALATED'
                                ? 'warning'
                                : 'destructive'
                          }
                        >
                          {traceResult.decisionStatus}
                        </Badge>
                      </div>
                      <Steps orientation="vertical" value={traceResult.trace.length - 1}>
                        {traceResult.trace.map((step, stepIdx) => (
                          <Steps.Item key={step.step} step={stepIdx} completed>
                            <Steps.Trigger>
                              <Steps.Indicator />
                              <div className="flex flex-col items-start gap-0.5 text-left">
                                <Steps.Title className="text-xs">
                                  {step.label} ({step.portTaken})
                                </Steps.Title>
                                <Steps.Description className="font-mono text-[11px]">
                                  {step.details}
                                </Steps.Description>
                              </div>
                            </Steps.Trigger>
                          </Steps.Item>
                        ))}
                      </Steps>
                    </div>
                  )}
                </div>
              </Inspector.Page>
            </Inspector.Panel>
          </Inspector>
        </div>
      </div>
    </div>
  );
}
