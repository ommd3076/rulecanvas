import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, GitCompareArrows, RefreshCw, ShieldAlert } from 'lucide-react';
import { PieChart as PaneloPieChart } from '@/components/panelo-ui/blocks/charts/pie-chart';
import { Badge } from '@/components/panelui/badge';
import { BarChart } from '@/components/panelui/bar-chart';
import { Button } from '@/components/panelui/button';
import { Card } from '@/components/panelui/card';
import { Chip } from '@/components/panelui/chip';
import { Frame } from '@/components/panelui/frame';
import { Kpi } from '@/components/panelui/kpi';
import { RollingNumber } from '@/components/panelui/rolling-number';
import { Select } from '@/components/panelui/select';
import { Sheet } from '@/components/panelui/sheet';
import { Spinner } from '@/components/panelui/spinner';
import { Steps } from '@/components/panelui/steps';
import { Table } from '@/components/panelui/table';
import { useToast } from '@/components/panelui/toast';
import { api } from '@/lib/api';
import type { DriftCase, DriftReport, Policy, PolicyVersion } from '@/lib/types';

export function DriftLabPage() {
  const toast = useToast();
  const params = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  const [policies, setPolicies] = useState<Policy[]>([]);
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>('');
  const [versions, setVersions] = useState<PolicyVersion[]>([]);

  const [baselineRef, setBaselineRef] = useState<string>('1');
  const [candidateRef, setCandidateRef] = useState<string>('draft');

  const [baselineLabel, setBaselineLabel] = useState('Published v1');
  const [candidateLabel, setCandidateLabel] = useState('Draft v2');
  const [report, setReport] = useState<DriftReport | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'flipped' | 'unchanged'>('all');
  const [selectedCase, setSelectedCase] = useState<DriftCase | null>(null);

  const runSimulation = useCallback(
    async (policyId: string, base: string, cand: string, notify = false) => {
      setRunning(true);
      try {
        const res = await api.policies.drift(
          policyId,
          base === 'draft' ? 'draft' : Number(base),
          cand === 'draft' ? 'draft' : Number(cand)
        );
        setBaselineLabel(res.baseline.label);
        setCandidateLabel(res.candidate.label);
        setReport(res.report);
        if (notify) {
          toast.add({
            title: 'Shadow-mode replay complete',
            description: `${res.report.flippedCount} of ${res.report.totalReplayed} cases flipped (${res.report.flipRatePercent}%).`,
            type: res.report.flippedCount > 0 ? 'warning' : 'success',
          });
        }
      } catch (err: any) {
        toast.add({
          title: 'Drift replay failed',
          description: err?.message || 'Could not execute shadow-mode simulation.',
          type: 'destructive',
        });
      } finally {
        setRunning(false);
      }
    },
    [toast]
  );

  const handleSelectPolicy = useCallback(
    async (policyId: string) => {
      setSelectedPolicyId(policyId);
      const detail = await api.policies.get(policyId);
      setVersions(detail.versions);
      const base = detail.policy.activeVersion ? String(detail.policy.activeVersion) : 'draft';
      setBaselineRef(base);
      setCandidateRef('draft');
      await runSimulation(policyId, base, 'draft', false);
    },
    [runSimulation]
  );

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
          await handleSelectPolicy(target._id);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [handleSelectPolicy, params.id, searchParams]);

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-3 text-sm text-muted-foreground">
        <Spinner size="md" />
        <span>Initializing Shadow-Mode Drift Simulator...</span>
      </div>
    );
  }

  const versionOptions = [
    ...versions.map((v) => ({
      value: String(v.versionNumber),
      label: `Published v${v.versionNumber} (${v.sha256Hash.slice(0, 8)}…)`,
    })),
    { value: 'draft', label: 'Current Studio Draft (Unpublished)' },
  ];

  const visibleCases = (report?.cases || []).filter((c) => {
    if (filterMode === 'flipped') return c.flipped;
    if (filterMode === 'unchanged') return !c.flipped;
    return true;
  });

  const outcomeKeys = report
    ? Array.from(
        new Set([
          ...Object.keys(report.outcomeCounts.baseline),
          ...Object.keys(report.outcomeCounts.candidate),
        ])
      ).sort()
    : [];

  const comparisonData = outcomeKeys.map((outcome) => ({
    outcome,
    baseline: report?.outcomeCounts.baseline[outcome] || 0,
    candidate: report?.outcomeCounts.candidate[outcome] || 0,
  }));

  const candidateShareData = outcomeKeys
    .map((outcome) => ({
      label: outcome,
      value: report?.outcomeCounts.candidate[outcome] || 0,
    }))
    .filter((d) => d.value > 0);

  return (
    <div className="flex flex-col gap-6">
      <Card className="rounded-2xl border-border bg-card shadow-none">
        <Card.Content className="flex flex-wrap items-end justify-between gap-4 pt-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold text-foreground">
              Shadow-Mode Drift Lab
            </h1>
            <p className="text-sm text-muted-foreground">
              Replay historical MongoDB decision payloads across two policy versions before deploying.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="w-60">
              <Select
                value={selectedPolicyId}
                items={policies.map((p) => ({ value: p._id, label: p.name }))}
                onValueChange={(id) => id && handleSelectPolicy(id)}
              >
                <Select.Trigger aria-label="Select Policy">
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {policies.map((p) => (
                    <Select.Item key={p._id} value={p._id}>
                      {p.name}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>

            <div className="w-48">
              <Select
                value={baselineRef}
                items={versionOptions}
                onValueChange={(v) => v && setBaselineRef(v)}
              >
                <Select.Trigger aria-label="Baseline Version">
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {versionOptions.map((opt) => (
                    <Select.Item key={opt.value} value={opt.value}>
                      {opt.label}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>

            <span className="text-xs font-medium text-muted-foreground">vs</span>

            <div className="w-56">
              <Select
                value={candidateRef}
                items={versionOptions}
                onValueChange={(v) => v && setCandidateRef(v)}
              >
                <Select.Trigger aria-label="Candidate Version">
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {versionOptions.map((opt) => (
                    <Select.Item key={opt.value} value={opt.value}>
                      {opt.label}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>

            <Button
              shape="pill"
              loading={running}
              onClick={() => runSimulation(selectedPolicyId, baselineRef, candidateRef, true)}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Replay Cases
            </Button>
          </div>
        </Card.Content>
      </Card>

      {report && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi surface className="rounded-2xl border-border bg-card shadow-none">
              <Kpi.Header>
                <Kpi.Title>Historical Cases Replayed</Kpi.Title>
                <Kpi.Icon tone="neutral">
                  <GitCompareArrows />
                </Kpi.Icon>
              </Kpi.Header>
              <Kpi.Content>
                <Kpi.Value>
                  <RollingNumber value={report.totalReplayed} />
                </Kpi.Value>
              </Kpi.Content>
              <Kpi.Footer>Stored EvaluationRuns re-executed</Kpi.Footer>
            </Kpi>

            <Kpi surface className="rounded-2xl border-border bg-card shadow-none">
              <Kpi.Header>
                <Kpi.Title>Unchanged Outcomes</Kpi.Title>
              </Kpi.Header>
              <Kpi.Content>
                <Kpi.Value>
                  <RollingNumber value={report.unchangedCount} />
                </Kpi.Value>
                <Badge variant="success" size="sm">
                  Stable
                </Badge>
              </Kpi.Content>
              <Kpi.Footer>Identical outcome across versions</Kpi.Footer>
            </Kpi>

            <Kpi surface className="rounded-2xl border-border bg-card shadow-none">
              <Kpi.Header>
                <Kpi.Title>Flipped Decisions</Kpi.Title>
                <Kpi.Icon tone={report.flippedCount > 0 ? 'bad' : 'good'}>
                  <ShieldAlert />
                </Kpi.Icon>
              </Kpi.Header>
              <Kpi.Content>
                <Kpi.Value>
                  <RollingNumber value={report.flippedCount} />
                </Kpi.Value>
                <Badge variant="warning" size="sm">
                  Policy Impact
                </Badge>
              </Kpi.Content>
              <Kpi.Footer>Cases routed to a new outcome</Kpi.Footer>
            </Kpi>

            <Kpi surface className="rounded-2xl border-border bg-card shadow-none">
              <Kpi.Header>
                <Kpi.Title>Drift Flip Rate</Kpi.Title>
              </Kpi.Header>
              <Kpi.Content>
                <Kpi.Value>
                  <RollingNumber value={report.flipRatePercent} />%
                </Kpi.Value>
              </Kpi.Content>
              <Kpi.Footer>
                {baselineLabel} → {candidateLabel}
              </Kpi.Footer>
            </Kpi>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <Card className="min-w-0 overflow-hidden rounded-2xl border-border bg-card shadow-none lg:col-span-7">
              <Card.Content className="pt-6">
                <BarChart
                  data={comparisonData}
                  xDataKey="outcome"
                  cornerRadius={4}
                  aspectRatio={2.1}
                  label="Baseline vs Candidate Outcome Distribution"
                >
                  <BarChart.Header
                    title="Outcome Shift Comparison"
                    value={`${report.flipRatePercent}% drift`}
                    caption={`${baselineLabel} vs ${candidateLabel}`}
                    legend
                    labels={{
                      baseline: baselineLabel,
                      candidate: candidateLabel,
                    }}
                  />
                  <BarChart.Grid rows={4} />
                  <BarChart.Bar dataKey="baseline" color="info" />
                  <BarChart.Bar dataKey="candidate" color="warning" />
                  <BarChart.XAxis />
                  <BarChart.YAxis />
                  <BarChart.Tooltip
                    labels={{
                      baseline: baselineLabel,
                      candidate: candidateLabel,
                    }}
                  />
                </BarChart>
              </Card.Content>
            </Card>

            <div className="lg:col-span-5">
              <Frame className="h-full rounded-2xl border-border bg-surface">
                <Frame.Header>
                  <Frame.Title>Outcome Transition Matrix</Frame.Title>
                  <Frame.Action>{report.transitionMatrix.length} shift pattern(s)</Frame.Action>
                </Frame.Header>
                <Frame.Panel className="rounded-t-2xl border-border bg-card">
                  {report.transitionMatrix.length === 0 ? (
                    <div className="p-6 text-center text-sm text-muted-foreground">
                      Zero outcome flips detected between these two versions.
                    </div>
                  ) : (
                    report.transitionMatrix.map((tr) => (
                      <Frame.Row key={`${tr.from}-${tr.to}`} className="justify-between">
                        <Frame.Content>
                          <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-semibold text-foreground">
                            <span>{tr.from}</span>
                            <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                            <span className="text-warning-foreground">{tr.to}</span>
                          </div>
                          <Frame.Description className="text-xs text-muted-foreground">
                            Deterministic branch divergence
                          </Frame.Description>
                        </Frame.Content>
                        <Frame.Actions>
                          <Badge variant="warning" size="sm">
                            {tr.count} case{tr.count === 1 ? '' : 's'}
                          </Badge>
                        </Frame.Actions>
                      </Frame.Row>
                    ))
                  )}
                </Frame.Panel>
              </Frame>
            </div>
          </div>

          {candidateShareData.length > 0 && (
            <Card className="rounded-2xl border-border bg-card shadow-none">
              <Card.Content className="pt-6">
                <PaneloPieChart
                  data={candidateShareData}
                  title={`Candidate Outcome Share (${candidateLabel})`}
                />
              </Card.Content>
            </Card>
          )}

          <Card className="rounded-2xl border-border bg-card shadow-none">
            <Card.Header>
              <Card.Title className="text-base">Replayed Historical Payloads</Card.Title>
              <Card.Description>
                Select any row to inspect side-by-side rule trace differences.
              </Card.Description>
              <Card.Action>
                <Chip.Group
                  multiple={false}
                  value={[filterMode]}
                  onValueChange={(vals) => {
                    const next = vals[0] as 'all' | 'flipped' | 'unchanged' | undefined;
                    if (next) setFilterMode(next);
                  }}
                  aria-label="Filter drift cases"
                >
                  <Chip value="all" size="sm">
                    All ({report.cases.length})
                  </Chip>
                  <Chip value="flipped" size="sm" color="warning">
                    Flipped ({report.flippedCount})
                  </Chip>
                  <Chip value="unchanged" size="sm" color="success">
                    Unchanged ({report.unchangedCount})
                  </Chip>
                </Chip.Group>
              </Card.Action>
            </Card.Header>
            <Card.Content>
              <Table density="compact" framed maxHeight="380px">
                <Table.Header>
                  <Table.Row>
                    <Table.Head>Case Input Summary</Table.Head>
                    <Table.Head>{baselineLabel}</Table.Head>
                    <Table.Head>{candidateLabel}</Table.Head>
                    <Table.Head>Divergence</Table.Head>
                    <Table.Head align="end">Impact</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {visibleCases.map((c) => (
                    <Table.Row
                      key={c.runId}
                      onClick={() => setSelectedCase(c)}
                      className="cursor-pointer"
                    >
                      <Table.Cell className="max-w-xs truncate font-mono text-xs text-foreground">
                        {JSON.stringify(c.inputPayload)}
                      </Table.Cell>
                      <Table.Cell className="font-mono text-xs text-muted-foreground">
                        {c.baselineOutcome}
                      </Table.Cell>
                      <Table.Cell className="font-mono text-xs font-semibold text-foreground">
                        {c.candidateOutcome}
                      </Table.Cell>
                      <Table.Cell className="text-xs text-muted-foreground">
                        {c.firstDivergence
                          ? `Step ${c.firstDivergence.step}: ${c.firstDivergence.baselineNode}`
                          : 'Identical path'}
                      </Table.Cell>
                      <Table.Cell align="end">
                        <Badge variant={c.flipped ? 'warning' : 'success'} size="sm">
                          {c.flipped ? 'FLIPPED' : 'MATCH'}
                        </Badge>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            </Card.Content>
          </Card>
        </>
      )}

      <Sheet side="right" open={Boolean(selectedCase)} onOpenChange={(open) => !open && setSelectedCase(null)}>
        <Sheet.Content className="w-[min(46rem,calc(100vw-2rem))]">
          {selectedCase && (
            <>
              <Sheet.Header
                title={selectedCase.flipped ? 'Policy Drift Detected' : 'Identical Outcome'}
                description={`${selectedCase.baselineOutcome} → ${selectedCase.candidateOutcome}`}
              />
              <Sheet.Body className="flex flex-col gap-4">
                <div>
                  <h3 className="text-xs font-semibold text-muted-foreground">Historical Input Payload</h3>
                  <pre className="mt-1.5 overflow-auto rounded-xl border border-border bg-code p-3 font-mono text-xs text-code-foreground">
                    {JSON.stringify(selectedCase.inputPayload, null, 2)}
                  </pre>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <Card size="sm" className="rounded-2xl border-border bg-surface shadow-none">
                    <Card.Header className="pb-2">
                      <Card.Title className="text-xs">{baselineLabel}</Card.Title>
                      <Card.Description className="font-mono text-xs">
                        {selectedCase.baselineOutcome}
                      </Card.Description>
                    </Card.Header>
                    <Card.Content>
                      <Steps orientation="vertical" value={selectedCase.baselineTrace.length - 1}>
                        {selectedCase.baselineTrace.map((step, idx) => (
                          <Steps.Item key={step.step} step={idx} completed>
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
                    </Card.Content>
                  </Card>

                  <Card size="sm" className="rounded-2xl border-success/40 bg-surface shadow-none">
                    <Card.Header className="pb-2">
                      <Card.Title className="text-xs text-success-foreground">{candidateLabel}</Card.Title>
                      <Card.Description className="font-mono text-xs">
                        {selectedCase.candidateOutcome}
                      </Card.Description>
                    </Card.Header>
                    <Card.Content>
                      <Steps orientation="vertical" value={selectedCase.candidateTrace.length - 1}>
                        {selectedCase.candidateTrace.map((step, idx) => (
                          <Steps.Item key={step.step} step={idx} completed>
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
                    </Card.Content>
                  </Card>
                </div>
              </Sheet.Body>
            </>
          )}
        </Sheet.Content>
      </Sheet>
    </div>
  );
}
