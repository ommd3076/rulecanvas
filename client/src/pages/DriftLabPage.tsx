import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { PieChart as PaneloPieChart } from '@/components/panelo-ui/blocks/charts/pie-chart';
import { Badge } from '@/components/panelui/badge';
import { BarChart } from '@/components/panelui/bar-chart';
import { Button } from '@/components/panelui/button';
import { Card } from '@/components/panelui/card';
import { Chip } from '@/components/panelui/chip';
import { Select } from '@/components/panelui/select';
import { Sheet } from '@/components/panelui/sheet';
import { Spinner } from '@/components/panelui/spinner';
import { Steps } from '@/components/panelui/steps';
import { Table } from '@/components/panelui/table';
import { useToast } from '@/components/panelui/toast';
import { MetricStrip } from '@/components/ui/MetricStrip';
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
            title: 'Shadow replay complete',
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
    { value: 'draft', label: 'Current Studio Draft' },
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
    <div className="flex flex-col gap-5">
      {/* Direct Toolbar Header (No Heavy Boxed Card) */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Shadow-Mode Drift Lab</h1>
          <p className="text-xs text-muted-foreground">
            Replay historical payloads across baseline and candidate policy versions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-56">
            <Select
              value={selectedPolicyId}
              items={policies.map((p) => ({ value: p._id, label: p.name }))}
              onValueChange={(id) => id && handleSelectPolicy(id)}
            >
              <Select.Trigger size="sm" aria-label="Select Policy">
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

          <div className="w-44">
            <Select
              value={baselineRef}
              items={versionOptions}
              onValueChange={(v) => v && setBaselineRef(v)}
            >
              <Select.Trigger size="sm" aria-label="Baseline Version">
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

          <span className="text-xs text-muted-foreground">vs</span>

          <div className="w-48">
            <Select
              value={candidateRef}
              items={versionOptions}
              onValueChange={(v) => v && setCandidateRef(v)}
            >
              <Select.Trigger size="sm" aria-label="Candidate Version">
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
            size="sm"
            shape="pill"
            loading={running}
            onClick={() => runSimulation(selectedPolicyId, baselineRef, candidateRef, true)}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Replay Cases
          </Button>
        </div>
      </div>

      {report && (
        <>
          <MetricStrip
            items={[
              {
                label: 'Cases Replayed',
                value: report.totalReplayed,
                meta: 'Stored payloads',
                accent: 'neutral',
              },
              {
                label: 'Unchanged Outcomes',
                value: report.unchangedCount,
                meta: 'Matches baseline',
                accent: 'success',
              },
              {
                label: 'Flipped Decisions',
                value: report.flippedCount,
                meta: 'Branch divergence',
                accent: report.flippedCount > 0 ? 'warning' : 'success',
              },
              {
                label: 'Drift Flip Rate',
                value: report.flipRatePercent,
                suffix: '%',
                meta: `${baselineLabel} → ${candidateLabel}`,
                accent: report.flipRatePercent > 0 ? 'warning' : 'neutral',
              },
            ]}
          />

          {/* Balanced 2-Column Visualization Row */}
          <div className="grid gap-4 lg:grid-cols-12">
            <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card p-5 lg:col-span-6">
              <BarChart
                data={comparisonData}
                xDataKey="outcome"
                cornerRadius={4}
                aspectRatio={2.0}
                label="Baseline vs Candidate Outcome Distribution"
              >
                <BarChart.Header
                  title="Outcome Comparison"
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
            </section>

            <section className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-border bg-card p-5 lg:col-span-6">
              {candidateShareData.length > 0 ? (
                <PaneloPieChart
                  data={candidateShareData}
                  title={`Candidate Outcome Share (${candidateLabel})`}
                />
              ) : (
                <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
                  No candidate outcomes recorded.
                </div>
              )}
            </section>
          </div>

          {/* Transition Matrix Strip + Replayed Payloads Table */}
          <div className="grid gap-4 lg:grid-cols-12">
            <section className="overflow-hidden rounded-xl border border-border bg-card lg:col-span-4">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold text-foreground">Transition Matrix</h2>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {report.transitionMatrix.length} shift(s)
                </span>
              </div>
              {report.transitionMatrix.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  Zero outcome flips between these versions.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {report.transitionMatrix.map((tr) => (
                    <div
                      key={`${tr.from}-${tr.to}`}
                      className="flex items-center justify-between gap-2 px-4 py-3"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-xs">
                        <span className="text-foreground">{tr.from}</span>
                        <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="font-semibold text-warning-foreground">{tr.to}</span>
                      </div>
                      <Badge variant="warning" size="sm" className="shrink-0 tabular-nums">
                        {tr.count} case{tr.count === 1 ? '' : 's'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-xl border border-border bg-card lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold text-foreground">Replayed Payloads</h2>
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
              </div>
              <div className="p-3">
                <Table density="compact" framed maxHeight="360px">
                  <Table.Header>
                    <Table.Row>
                      <Table.Head>Payload Summary</Table.Head>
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
              </div>
            </section>
          </div>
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
                  <h3 className="text-xs font-medium text-muted-foreground">Input Payload</h3>
                  <pre className="mt-1.5 overflow-auto rounded-lg border border-border bg-code p-3 font-mono text-xs text-code-foreground">
                    {JSON.stringify(selectedCase.inputPayload, null, 2)}
                  </pre>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <Card size="sm" className="rounded-xl border-border bg-surface shadow-none">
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

                  <Card size="sm" className="rounded-xl border-success/40 bg-surface shadow-none">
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
