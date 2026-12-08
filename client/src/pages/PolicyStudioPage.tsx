import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Layers,
  Play,
  Plus,
  Rocket,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Alert } from '@/components/panelui/alert';
import { AlertDialog } from '@/components/panelui/alert-dialog';
import { Badge } from '@/components/panelui/badge';
import { Button } from '@/components/panelui/button';
import { Dialog } from '@/components/panelui/dialog';
import { Field } from '@/components/panelui/field';
import { Flow, type FlowConnection } from '@/components/panelui/flow';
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
  PolicyEdge,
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
        const requestedId = searchParams.get('policy');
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
  }, [loadPolicyDetail, searchParams]);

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
      position: { x: 320 + (activePolicy.nodes.length % 4) * 90, y: 120 + (activePolicy.nodes.length % 3) * 110 },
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
      toast.add({ title: 'Field exists', description: `Field "${cleanName}" is already defined.`, type: 'warning' });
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
      <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-[#748078]">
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

  return (
    <div className="flex flex-col gap-4">
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4EBE6] bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-72 sm:w-80">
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

          <span className="rounded-full bg-[#ECE7FF] px-2.5 py-1 font-mono-code text-xs font-medium text-[#442E96]">
            Live v{activePolicy.activeVersion}
          </span>

          {activePolicy.activeHash && (
            <span className="hidden font-mono-code text-xs text-[#748078] xl:inline">
              sha256:{activePolicy.activeHash.slice(0, 14)}…
            </span>
          )}

          {dirty && (
            <span className="rounded-full bg-[#FFF4C9] px-2.5 py-0.5 text-xs font-medium text-[#7A5600]">
              Unsaved draft edits
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <Dialog open={newPolicyOpen} onOpenChange={setNewPolicyOpen}>
                <Dialog.Trigger
                  render={
                    <Button variant="outline" size="sm" shape="pill" className="border-[#E4EBE6]" />
                  }
                >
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
                      <Dialog.Close render={<Button variant="secondary" />}>Cancel</Dialog.Close>
                      <Button type="submit" className="bg-[#18221D] text-white">
                        Create Policy
                      </Button>
                    </Dialog.Footer>
                  </form>
                </Dialog.Content>
              </Dialog>

              <Button
                variant="outline"
                size="sm"
                shape="pill"
                loading={saving}
                onClick={handleSaveDraft}
                className="border-[#E4EBE6]"
              >
                <Save className="size-3.5" aria-hidden="true" />
                Save Draft
              </Button>

              <Button
                variant="outline"
                size="sm"
                shape="pill"
                onClick={handleCompileCheck}
                className="border-[#E4EBE6]"
              >
                <ShieldAlert className="size-3.5" aria-hidden="true" />
                Run Safety Check
              </Button>

              <AlertDialog>
                <AlertDialog.Trigger
                  render={
                    <Button
                      size="sm"
                      shape="pill"
                      loading={publishing}
                      className="bg-[#18221D] text-white hover:bg-[#27362E]"
                    />
                  }
                >
                  <Rocket className="size-3.5" aria-hidden="true" />
                  Compile & Publish v{activePolicy.activeVersion + 1}
                </AlertDialog.Trigger>
                <AlertDialog.Content tone="success">
                  <AlertDialog.Title>
                    Publish v{activePolicy.activeVersion + 1} for {activePolicy.slug}?
                  </AlertDialog.Title>
                  <AlertDialog.Description>
                    The 4-Point Logic Safety Checker will verify all paths, freeze an immutable
                    snapshot with a canonical SHA-256 hash, and route live JWT evaluations to this
                    version.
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
                      Compile & Publish
                    </AlertDialog.Action>
                  </AlertDialog.Footer>
                </AlertDialog.Content>
              </AlertDialog>
            </>
          )}
        </div>
      </div>

      {!canEdit && (
        <Alert tone="info" variant="plain">
          <Alert.Icon />
          <Alert.Title>Read-only reviewer view</Alert.Title>
          <Alert.Description>
            Your current role ({user?.role}) can run live traces and inspect safety diagnostics. Switch
            to Architect or Admin to modify and publish Policy Graphs.
          </Alert.Description>
        </Alert>
      )}

      {/* 3-Zone Studio Workspace */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Zone 1: Typed Schema Fields + Node Palette */}
        <aside className="flex flex-col gap-4 lg:col-span-3">
          <div className="rounded-2xl border border-[#E4EBE6] bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#18221D]">Typed Input Schema</h2>
              {canEdit && (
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
                        <Dialog.Close render={<Button variant="secondary" />}>Cancel</Dialog.Close>
                        <Button type="submit" className="bg-[#18221D] text-white">
                          Add Field
                        </Button>
                      </Dialog.Footer>
                    </form>
                  </Dialog.Content>
                </Dialog>
              )}
            </div>

            <ul className="mt-3 flex flex-col gap-2">
              {activePolicy.fields.map((f) => (
                <li
                  key={f.name}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E4EBE6] bg-[#F2F8F5] px-3 py-2 text-xs"
                >
                  <span className="truncate font-mono-code font-medium text-[#18221D]">
                    {f.name}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-mono-code text-[11px] text-[#748078]">
                    {f.type}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-[#E4EBE6] bg-white p-4">
            <h2 className="text-sm font-semibold text-[#18221D]">Node Palette</h2>
            <p className="mt-0.5 text-xs text-[#748078]">
              Drag nodes on the canvas or wire true/false ports.
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!canEdit}
                onClick={() => handleAddNode('condition')}
                className="justify-start border-[#E4EBE6] bg-white text-[#18221D]"
              >
                <GitBranch className="size-3.5 text-[#30C777]" aria-hidden="true" />
                + Decision Rule
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!canEdit}
                onClick={() => handleAddNode('logic_group')}
                className="justify-start border-[#E4EBE6] bg-white text-[#18221D]"
              >
                <Layers className="size-3.5 text-[#6B53C9]" aria-hidden="true" />
                + Logic Group (AND/OR)
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!canEdit}
                onClick={() => handleAddNode('outcome')}
                className="justify-start border-[#E4EBE6] bg-white text-[#18221D]"
              >
                <CheckCircle2 className="size-3.5 text-[#145A32]" aria-hidden="true" />
                + Outcome Terminal
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E4EBE6] bg-white p-4">
            <h2 className="text-sm font-semibold text-[#18221D]">Published Snapshots</h2>
            <ul className="mt-2.5 flex flex-col gap-2">
              {versions.map((v) => (
                <li
                  key={v._id}
                  className="rounded-xl border border-[#E4EBE6] bg-[#F2F8F5] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#18221D]">v{v.versionNumber}</span>
                    <span className="font-mono-code text-[11px] text-[#442E96]">
                      {v.sha256Hash.slice(0, 10)}…
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#748078]">{v.releaseNotes}</p>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Zone 2: PanelUI Flow Canvas + 4-Point Safety Bar */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          <div className="rounded-2xl border border-[#E4EBE6] bg-white p-2">
            <Flow
              key={activePolicy._id}
              label={`${activePolicy.name} Policy Graph`}
              defaultViewport={{ x: 20, y: 20, zoom: 0.72 }}
              minZoom={0.25}
              fitViewOnMount
              fitViewPadding={36}
              onNodeDragEnd={(id, pos) => {
                if (!canEdit) return;
                mutatePolicy((prev) => ({
                  ...prev,
                  nodes: prev.nodes.map((n) => (n.id === id ? { ...n, position: pos } : n)),
                }));
              }}
              onConnect={handleCanvasConnect}
              className="h-[460px] rounded-xl border-[#E4EBE6] bg-[#F2F8F5]"
            >
              <Flow.Background variant="dots" gap={24} />

              {activePolicy.nodes.map((node) => {
                const isSelected = node.id === selectedNodeId;
                const isOffending = offendingSet.has(node.id);
                const isTraced = traceNodeIds.has(node.id);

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
                      'w-56 border-[#E4EBE6] bg-white shadow-none',
                      isTraced && 'border-[#30C777] ring-2 ring-[#30C777]/40',
                      isOffending && 'border-[#D95338] ring-2 ring-[#D95338]/40',
                      isSelected && 'border-[#18221D] ring-2 ring-[#18221D]/20'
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

                    <Flow.NodeHeader className="border-[#E4EBE6] px-3 py-2">
                      <Flow.NodeTitle className="truncate text-xs font-semibold text-[#18221D]">
                        {node.label}
                      </Flow.NodeTitle>
                      <Flow.NodeBadge color={badgeColor}>
                        {node.type === 'logic_group' ? 'GROUP' : node.type.toUpperCase()}
                      </Flow.NodeBadge>
                    </Flow.NodeHeader>
                    <Flow.NodeContent className="px-3 py-2">
                      <Flow.NodeDescription className="truncate font-mono-code text-[11px] text-[#748078]">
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
                    width={isTracedEdge ? 3 : 2}
                    color={edgeColor}
                    label={edge.port === 'next' ? 'NEXT' : edge.port.toUpperCase()}
                  />
                );
              })}

              <Flow.Controls position="bottom-right" />
              <Flow.MiniMap position="bottom-left" />
            </Flow>
          </div>

          {/* 4-Point Logic Safety Checker Bar */}
          <div className="rounded-2xl border border-[#E4EBE6] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#18221D]">
                  4-Point Pre-Publish Logic Safety Checker
                </h2>
                <p className="text-xs text-[#748078]">
                  O(V + E) static verification before immutable version minting
                </p>
              </div>
              {compileReport && (
                <Badge
                  variant={compileReport.valid ? 'success' : 'destructive'}
                  size="sm"
                >
                  {compileReport.valid ? 'Ready to Publish' : `${compileReport.summary.errors} Blocking Error(s)`}
                </Badge>
              )}
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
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
                        ? 'border-[#E4EBE6] bg-[#F2F8F5]'
                        : isWarn
                          ? 'border-[#F2DF95] bg-[#FFF4C9]'
                          : 'border-[#F5C5B3] bg-[#FFE5D9]'
                    )}
                  >
                    {isPass ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#145A32]" aria-hidden="true" />
                    ) : isWarn ? (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#7A5600]" aria-hidden="true" />
                    ) : (
                      <XCircle className="mt-0.5 size-4 shrink-0 text-[#8F2D14]" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#18221D]">{check.name}</span>
                        <span className="font-mono-code text-[10px] font-semibold">
                          {check.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#748078]">{check.message}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Zone 3: PanelUI Inspector (Node Config + Live Trace Runner) */}
        <div className="lg:col-span-3">
          <Inspector
            value={inspectorTab}
            onValueChange={(v) => setInspectorTab(v as 'edit' | 'trace')}
            className="w-full"
          >
            <Inspector.Rail className="border border-[#E4EBE6] bg-white shadow-none">
              <Inspector.Tab value="edit" label="Node & Branch Inspector">
                <SlidersHorizontal />
              </Inspector.Tab>
              <Inspector.Tab value="trace" label="Live Path Trace Runner">
                <Play />
              </Inspector.Tab>
            </Inspector.Rail>

            <Inspector.Panel className="min-h-[600px] w-full flex-1 border border-[#E4EBE6] bg-white shadow-none">
              {/* Inspector Page 1: Node Editor */}
              <Inspector.Page value="edit">
                {selectedNode ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[#E4EBE6] pb-3">
                      <div>
                        <span className="font-mono-code text-[11px] text-[#748078]">
                          {selectedNode.id}
                        </span>
                        <h3 className="text-sm font-semibold text-[#18221D]">
                          {selectedNode.label}
                        </h3>
                      </div>
                      {canEdit && selectedNode.type !== 'start' && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete selected node"
                          onClick={() => handleDeleteNode(selectedNode.id)}
                          className="text-[#8F2D14] hover:bg-[#FFE5D9]"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>

                    <Field name="nodeLabel">
                      <Field.Label>Node Label</Field.Label>
                      <Input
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
                            <Select.Trigger>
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
                            <Select.Trigger>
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
                                  <span className="font-mono-code text-xs">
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
                                  <Select.Trigger>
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
                                disabled={!canEdit}
                                type={fieldMeta?.type === 'number' ? 'number' : 'text'}
                                value={String(selectedNode.config?.value ?? '')}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const parsed =
                                    fieldMeta?.type === 'number' ? Number(raw) : raw;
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
                          <Field.Label>Group Combinator</Field.Label>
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
                            <Select.Trigger>
                              <Select.Value />
                            </Select.Trigger>
                            <Select.Content>
                              <Select.Item value="AND">ALL must match (AND)</Select.Item>
                              <Select.Item value="OR">ANY may match (OR)</Select.Item>
                            </Select.Content>
                          </Select>
                        </Field>

                        <div className="flex flex-col gap-2">
                          <span className="text-xs font-medium text-[#748078]">
                            Sub-Rules ({(selectedNode.config?.conditions || []).length})
                          </span>
                          {(selectedNode.config?.conditions || []).map((cond: any, idx: number) => {
                            const fMeta = activePolicy.fields.find((f) => f.name === cond.field);
                            return (
                              <div
                                key={idx}
                                className="flex flex-col gap-2 rounded-xl border border-[#E4EBE6] bg-[#F2F8F5] p-2.5 text-xs"
                              >
                                <div className="font-mono-code font-medium text-[#18221D]">
                                  {cond.field} {cond.operator}
                                </div>
                                <Input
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
                            <Select.Trigger>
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

                    {/* Branch Target Wiring */}
                    {selectedNode.type !== 'outcome' && (
                      <div className="mt-2 flex flex-col gap-2.5 border-t border-[#E4EBE6] pt-3">
                        <span className="text-xs font-semibold text-[#18221D]">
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
                              <Select.Trigger>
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
                                <Select.Trigger>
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
                                <Select.Trigger>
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
                  <p className="text-xs text-[#748078]">
                    Select any node on the canvas to inspect or edit its rules.
                  </p>
                )}
              </Inspector.Page>

              {/* Inspector Page 2: Live Path Trace Runner */}
              <Inspector.Page value="trace">
                <div className="flex flex-col gap-3">
                  <div className="border-b border-[#E4EBE6] pb-2">
                    <h3 className="text-sm font-semibold text-[#18221D]">
                      Live Path Trace Runner
                    </h3>
                    <p className="text-xs text-[#748078]">
                      Execute typed inputs against the current draft and highlight the traversal.
                    </p>
                  </div>

                  {activePolicy.fields.map((field) => (
                    <Field key={field.name} name={`test-${field.name}`}>
                      <Field.Label className="font-mono-code text-xs">{field.name}</Field.Label>
                      {field.type === 'boolean' ? (
                        <div className="flex items-center gap-2 pt-0.5">
                          <Switch
                            checked={Boolean(testPayload[field.name])}
                            onCheckedChange={(checked) =>
                              setTestPayload((prev) => ({ ...prev, [field.name]: checked }))
                            }
                            label={field.name}
                          />
                          <span className="font-mono-code text-xs text-[#748078]">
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
                          <Select.Trigger>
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

                  <Button
                    shape="pill"
                    onClick={handleRunTrace}
                    className="mt-1 w-full bg-[#18221D] text-white hover:bg-[#27362E]"
                  >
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
                    <div className="mt-2 flex flex-col gap-2 rounded-xl border border-[#E4EBE6] bg-[#F2F8F5] p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-code text-xs font-semibold text-[#18221D]">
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
                              <div>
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
