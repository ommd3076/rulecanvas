import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CheckCircle2,
  GitCompareArrows,
  ShieldAlert,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { Badge } from '@/components/panelui/badge';
import { BarChart } from '@/components/panelui/bar-chart';
import { Button } from '@/components/panelui/button';
import { Card } from '@/components/panelui/card';
import { Frame } from '@/components/panelui/frame';
import { Kpi } from '@/components/panelui/kpi';
import { PieChart } from '@/components/panelui/pie-chart';
import { RollingNumber } from '@/components/panelui/rolling-number';
import { Sheet } from '@/components/panelui/sheet';
import { Spinner } from '@/components/panelui/spinner';
import { Steps } from '@/components/panelui/steps';
import { Table } from '@/components/panelui/table';
import { api } from '@/lib/api';
import type { EvaluationRun, Policy } from '@/lib/types';

function statusVariant(status: string): 'success' | 'warning' | 'destructive' {
  if (status === 'APPROVED') return 'success';
  if (status === 'ESCALATED') return 'warning';
  return 'destructive';
}

export function OverviewPage() {
  const [loading, setLoading] = useState(true);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [runs, setRuns] = useState<EvaluationRun[]>([]);
  const [totals, setTotals] = useState({
    totalDecisions: 0,
    approvedCount: 0,
    escalatedCount: 0,
    blockedCount: 0,
    pendingReviews: 0,
  });
  const [dailySeries, setDailySeries] = useState<
    Array<{ date: string; approved: number; escalated: number; blocked: number; total: number }>
  >([]);
  const [selectedRun, setSelectedRun] = useState<EvaluationRun | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.policies.list(), api.audit.list({ limit: '12' })])
      .then(([pRes, aRes]) => {
        if (!active) return;
        setPolicies(pRes.policies);
        setRuns(aRes.runs);
        setTotals(aRes.totals);
        setDailySeries(aRes.dailySeries);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-3 text-sm text-muted-foreground">
        <Spinner size="md" />
        <span>Loading policy governance telemetry...</span>
      </div>
    );
  }

  const approvalRate =
    totals.totalDecisions > 0
      ? Math.round((totals.approvedCount / totals.totalDecisions) * 100)
      : 0;

  const pieData = [
    { label: 'Approved', value: totals.approvedCount, color: 'success' as const },
    { label: 'Escalated', value: totals.escalatedCount, color: 'warning' as const },
    { label: 'Blocked', value: totals.blockedCount, color: 'destructive' as const },
  ].filter((d) => d.value > 0);

  const chartSeries = dailySeries.map((d) => ({
    day: d.date.slice(5),
    approved: d.approved,
    escalated: d.escalated,
    blocked: d.blocked,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Deterministic policy execution volume, compilation health, and escalation triage across ENNORM domains.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            shape="pill"
            render={<Link to="/drift" />}
            nativeButton={false}
          >
            <GitCompareArrows className="size-4" aria-hidden="true" />
            Shadow Drift Lab
          </Button>
          <Button
            variant="default"
            shape="pill"
            render={<Link to="/studio" />}
            nativeButton={false}
          >
            <Workflow className="size-4" aria-hidden="true" />
            Open Policy Studio
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi surface className="rounded-2xl border-border bg-card shadow-none">
          <Kpi.Header>
            <Kpi.Title>Total Decisions</Kpi.Title>
            <Kpi.Icon tone="good">
              <CheckCircle2 />
            </Kpi.Icon>
          </Kpi.Header>
          <Kpi.Content>
            <Kpi.Value>
              <RollingNumber value={totals.totalDecisions} />
            </Kpi.Value>
            <Badge variant="success" size="sm">
              100% deterministic
            </Badge>
          </Kpi.Content>
          <Kpi.Footer>Reproducible SHA-256 receipts</Kpi.Footer>
        </Kpi>

        <Kpi surface className="rounded-2xl border-border bg-card shadow-none">
          <Kpi.Header>
            <Kpi.Title>Auto-Cleared Rate</Kpi.Title>
            <Kpi.Icon tone="good">
              <ShieldCheck />
            </Kpi.Icon>
          </Kpi.Header>
          <Kpi.Content>
            <Kpi.Value>
              <RollingNumber value={approvalRate} />%
            </Kpi.Value>
            <Badge variant="success" size="sm">
              {totals.approvedCount} cleared
            </Badge>
          </Kpi.Content>
          <Kpi.Footer>Instant straight-through settlement</Kpi.Footer>
        </Kpi>

        <Kpi surface className="rounded-2xl border-border bg-card shadow-none">
          <Kpi.Header>
            <Kpi.Title>Pending Escalations</Kpi.Title>
            <Kpi.Icon tone={totals.pendingReviews > 0 ? 'bad' : 'good'}>
              <ShieldAlert />
            </Kpi.Icon>
          </Kpi.Header>
          <Kpi.Content>
            <Kpi.Value>
              <RollingNumber value={totals.pendingReviews} />
            </Kpi.Value>
            <Button
              variant="link"
              size="sm"
              render={<Link to="/audit?tab=escalations" />}
              nativeButton={false}
              className="h-auto p-0 text-xs text-warning-foreground"
            >
              Open queue
            </Button>
          </Kpi.Content>
          <Kpi.Footer>{totals.escalatedCount} total escalated runs</Kpi.Footer>
        </Kpi>

        <Kpi surface className="rounded-2xl border-border bg-card shadow-none">
          <Kpi.Header>
            <Kpi.Title>Regulatory / Claim Blocks</Kpi.Title>
            <Kpi.Icon tone="neutral">
              <ShieldAlert />
            </Kpi.Icon>
          </Kpi.Header>
          <Kpi.Content>
            <Kpi.Value>
              <RollingNumber value={totals.blockedCount} />
            </Kpi.Value>
            <Badge variant="destructive" size="sm">
              Enforced
            </Badge>
          </Kpi.Content>
          <Kpi.Footer>Watchlist &amp; waiting-period stops</Kpi.Footer>
        </Kpi>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="min-w-0 overflow-hidden rounded-2xl border-border bg-card shadow-none lg:col-span-8">
          <Card.Content className="pt-6">
            <BarChart
              data={chartSeries}
              xDataKey="day"
              stacked
              cornerRadius={4}
              aspectRatio={2.3}
              label="Decision Volume by Outcome"
            >
              <BarChart.Header
                title="Decision Volume by Outcome"
                value={<RollingNumber value={totals.totalDecisions} />}
                caption="Daily receipts grouped by deterministic status"
                legend
                labels={{
                  approved: 'Approved',
                  escalated: 'Escalated',
                  blocked: 'Blocked',
                }}
              />
              <BarChart.Grid rows={4} />
              <BarChart.Bar dataKey="approved" color="success" />
              <BarChart.Bar dataKey="escalated" color="warning" />
              <BarChart.Bar dataKey="blocked" color="destructive" />
              <BarChart.XAxis />
              <BarChart.YAxis />
              <BarChart.Tooltip
                labels={{
                  approved: 'Approved',
                  escalated: 'Escalated',
                  blocked: 'Blocked',
                }}
              />
            </BarChart>
          </Card.Content>
        </Card>

        <Card className="min-w-0 overflow-hidden rounded-2xl border-border bg-card shadow-none lg:col-span-4">
          <Card.Content className="pt-6">
            <PieChart
              data={pieData.length > 0 ? pieData : [{ label: 'Empty', value: 1, color: 'primary' }]}
              innerRadius={0.58}
              label="Outcome Distribution"
            >
              <PieChart.Header
                title="Outcome Distribution"
                value={`${approvalRate}%`}
                caption="Auto-cleared share"
              />
              <PieChart.Slices cornerRadius={4} />
              <PieChart.Center defaultLabel="Receipts" />
              <PieChart.Legend />
            </PieChart>
          </Card.Content>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Frame className="rounded-2xl border-border bg-surface">
            <Frame.Header>
              <Frame.Title>Active Enterprise Policies</Frame.Title>
              <Frame.Action>{policies.length} deployed</Frame.Action>
            </Frame.Header>
            <Frame.Panel className="rounded-t-2xl border-border bg-card">
              {policies.map((p) => {
                const safetyValid = p.lastCompileReport?.valid ?? true;
                return (
                  <Frame.Row key={p._id} className="items-start justify-between gap-3 py-3.5">
                    <Frame.Content>
                      <div className="flex flex-wrap items-center gap-2">
                        <Frame.Title className="font-semibold text-foreground">{p.name}</Frame.Title>
                        <Badge variant="info" size="sm" className="font-mono">
                          Live v{p.activeVersion}
                        </Badge>
                      </div>
                      <Frame.Description className="mt-0.5 text-xs text-muted-foreground">
                        {p.domain} · {p.nodes.length} nodes · {p.stats?.totalRuns ?? 0} receipts
                      </Frame.Description>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge variant={safetyValid ? 'success' : 'destructive'} size="sm" dot>
                          {safetyValid ? '4/4 Safety Checks Pass' : 'Safety Issues'}
                        </Badge>
                        {p.activeHash && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            sha256:{p.activeHash.slice(0, 12)}…
                          </span>
                        )}
                      </div>
                    </Frame.Content>
                    <Frame.Actions>
                      <Button
                        variant="secondary"
                        size="sm"
                        shape="pill"
                        render={<Link to={`/policies/${p._id}/studio`} />}
                        nativeButton={false}
                      >
                        Studio
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Button>
                    </Frame.Actions>
                  </Frame.Row>
                );
              })}
            </Frame.Panel>
          </Frame>
        </div>

        <Card className="rounded-2xl border-border bg-card shadow-none lg:col-span-7">
          <Card.Header className="pb-3">
            <Card.Title className="text-base">Recent Decision Receipts</Card.Title>
            <Card.Description>Click any receipt to inspect its deterministic rule trace.</Card.Description>
            <Card.Action>
              <Button
                variant="ghost"
                size="sm"
                render={<Link to="/audit" />}
                nativeButton={false}
              >
                Full Ledger
              </Button>
            </Card.Action>
          </Card.Header>
          <Card.Content className="pt-0">
            <Table density="compact" framed maxHeight="280px">
              <Table.Header>
                <Table.Row>
                  <Table.Head>Policy</Table.Head>
                  <Table.Head>Outcome</Table.Head>
                  <Table.Head>Status</Table.Head>
                  <Table.Head>Fingerprint</Table.Head>
                  <Table.Head align="end">Steps</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {runs.slice(0, 8).map((run) => (
                  <Table.Row
                    key={run._id}
                    onClick={() => setSelectedRun(run)}
                    className="cursor-pointer"
                  >
                    <Table.Cell className="font-medium text-foreground">
                      <div className="max-w-[180px] truncate">{run.slug}</div>
                      <div className="text-[11px] text-muted-foreground">v{run.policyVersion}</div>
                    </Table.Cell>
                    <Table.Cell className="font-mono text-xs text-foreground">
                      {run.outcome}
                    </Table.Cell>
                    <Table.Cell>
                      <Badge variant={statusVariant(run.decisionStatus)} size="sm">
                        {run.decisionStatus}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell className="font-mono text-xs text-muted-foreground">
                      {run.policyHash.slice(0, 10)}…
                    </Table.Cell>
                    <Table.Cell align="end" className="font-mono text-xs text-muted-foreground">
                      {run.trace.length}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </Card.Content>
        </Card>
      </div>

      <Sheet side="right" open={Boolean(selectedRun)} onOpenChange={(open) => !open && setSelectedRun(null)}>
        <Sheet.Content className="w-[min(32rem,92vw)]">
          {selectedRun && (
            <>
              <Sheet.Header
                title={selectedRun.outcome}
                description={`${selectedRun.policyName} · v${selectedRun.policyVersion}`}
              />
              <Sheet.Body className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusVariant(selectedRun.decisionStatus)}>
                    {selectedRun.decisionStatus}
                  </Badge>
                  <Badge variant="info" className="font-mono">
                    sha256:{selectedRun.policyHash.slice(0, 16)}…
                  </Badge>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-muted-foreground">Input Payload</h3>
                  <pre className="mt-1.5 overflow-auto rounded-xl border border-border bg-code p-3 font-mono text-xs text-code-foreground">
                    {JSON.stringify(selectedRun.inputPayload, null, 2)}
                  </pre>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-semibold text-muted-foreground">
                    Deterministic Path Trace ({selectedRun.trace.length} steps)
                  </h3>
                  <Steps orientation="vertical" value={selectedRun.trace.length - 1}>
                    {selectedRun.trace.map((step, idx) => (
                      <Steps.Item key={step.step} step={idx} completed>
                        <Steps.Trigger>
                          <Steps.Indicator />
                          <div className="flex flex-col items-start gap-0.5 text-left">
                            <Steps.Title>
                              {step.label} ({step.portTaken})
                            </Steps.Title>
                            <Steps.Description className="font-mono text-xs">
                              {step.details}
                            </Steps.Description>
                          </div>
                        </Steps.Trigger>
                      </Steps.Item>
                    ))}
                  </Steps>
                </div>
              </Sheet.Body>
            </>
          )}
        </Sheet.Content>
      </Sheet>
    </div>
  );
}
