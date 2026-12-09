import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, GitCompareArrows, Workflow } from 'lucide-react';
import { AreaChart } from '@/components/panelui/area-chart';
import { Badge } from '@/components/panelui/badge';
import { BarChart } from '@/components/panelui/bar-chart';
import { Button } from '@/components/panelui/button';
import { Chip } from '@/components/panelui/chip';
import { PieChart } from '@/components/panelui/pie-chart';
import { RingChart } from '@/components/panelui/ring-chart';
import { RollingNumber } from '@/components/panelui/rolling-number';
import { Sheet } from '@/components/panelui/sheet';
import { Spinner } from '@/components/panelui/spinner';
import { Steps } from '@/components/panelui/steps';
import { Table } from '@/components/panelui/table';
import { MetricStrip } from '@/components/ui/MetricStrip';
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
  const [volumeStyle, setVolumeStyle] = useState<'area' | 'bars'>('area');
  const [shareStyle, setShareStyle] = useState<'rings' | 'donut'>('rings');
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
        <span>Loading governance telemetry...</span>
      </div>
    );
  }

  const approvalRate =
    totals.totalDecisions > 0
      ? Math.round((totals.approvedCount / totals.totalDecisions) * 100)
      : 0;

  const totalSafe = Math.max(totals.totalDecisions, 1);
  const ringData = [
    { label: 'Approved', value: totals.approvedCount, maxValue: totalSafe, color: 'success' as const },
    { label: 'Escalated', value: totals.escalatedCount, maxValue: totalSafe, color: 'warning' as const },
    { label: 'Blocked', value: totals.blockedCount, maxValue: totalSafe, color: 'destructive' as const },
  ];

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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Operations Overview</h1>
          <p className="text-xs text-muted-foreground">
            Deterministic receipts, safety compliance, and escalation triage
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            shape="pill"
            render={<Link to="/drift" />}
            nativeButton={false}
          >
            <GitCompareArrows className="size-3.5" aria-hidden="true" />
            Drift Lab
          </Button>
          <Button
            variant="default"
            size="sm"
            shape="pill"
            render={<Link to="/studio" />}
            nativeButton={false}
          >
            <Workflow className="size-3.5" aria-hidden="true" />
            Open Studio
          </Button>
        </div>
      </div>

      <MetricStrip
        items={[
          {
            label: 'Total Decisions',
            value: totals.totalDecisions,
            meta: 'SHA-256 traced',
            accent: 'neutral',
          },
          {
            label: 'Auto-Cleared Rate',
            value: approvalRate,
            suffix: '%',
            meta: `${totals.approvedCount} cleared`,
            accent: 'success',
          },
          {
            label: 'Pending Escalations',
            value: totals.pendingReviews,
            accent: totals.pendingReviews > 0 ? 'warning' : 'success',
            meta: (
              <Link
                to="/audit?tab=escalations"
                className="text-warning-foreground hover:underline"
              >
                Open queue →
              </Link>
            ),
          },
          {
            label: 'Policy Blocks',
            value: totals.blockedCount,
            meta: 'Terminal halts',
            accent: 'destructive',
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card p-5 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-medium text-muted-foreground">Decision Volume</h2>
              <div className="mt-0.5 flex items-baseline gap-2.5">
                <span className="font-heading text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                  <RollingNumber value={totals.totalDecisions} />
                </span>
                <span className="text-xs text-muted-foreground">
                  Daily receipts grouped by outcome
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-xs bg-success" aria-hidden="true" />
                  Approved
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-xs bg-warning" aria-hidden="true" />
                  Escalated
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-xs bg-destructive" aria-hidden="true" />
                  Blocked
                </span>
              </div>

              <Chip.Group
                multiple={false}
                value={[volumeStyle]}
                onValueChange={(vals) => {
                  const next = vals[0] as 'area' | 'bars' | undefined;
                  if (next) setVolumeStyle(next);
                }}
                aria-label="Decision volume chart style"
              >
                <Chip value="area" size="sm">
                  Area
                </Chip>
                <Chip value="bars" size="sm">
                  Bars
                </Chip>
              </Chip.Group>
            </div>
          </div>

          {volumeStyle === 'area' ? (
            <AreaChart
              data={chartSeries}
              xDataKey="day"
              stacked
              curve="monotone"
              aspectRatio={2.6}
              animationDuration={280}
              label="Decision Volume by Outcome"
            >
              <AreaChart.Grid rows={4} dashArray="3 5" opacity={0.75} />
              <AreaChart.Area
                dataKey="approved"
                color="success"
                texture="dots"
                dotSize={2}
                dotGap={5}
                fillOpacity={0.62}
                gradientToOpacity={0.05}
                strokeWidth={1.75}
              />
              <AreaChart.Area
                dataKey="escalated"
                color="warning"
                texture="dots"
                dotSize={2}
                dotGap={5}
                fillOpacity={0.62}
                gradientToOpacity={0.05}
                strokeWidth={1.75}
              />
              <AreaChart.Area
                dataKey="blocked"
                color="destructive"
                texture="dots"
                dotSize={2}
                dotGap={5}
                fillOpacity={0.62}
                gradientToOpacity={0.05}
                strokeWidth={1.75}
              />
              <AreaChart.XAxis />
              <AreaChart.YAxis />
              <AreaChart.Tooltip
                labels={{
                  approved: 'Approved',
                  escalated: 'Escalated',
                  blocked: 'Blocked',
                }}
              />
            </AreaChart>
          ) : (
            <BarChart
              data={chartSeries}
              xDataKey="day"
              stacked
              barWidth={24}
              stackGap={3}
              cornerRadius={5}
              aspectRatio={2.6}
              animationDuration={280}
              label="Decision Volume by Outcome"
            >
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
          )}
        </section>

        <section className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-border bg-card p-5 lg:col-span-4">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-xs font-medium text-muted-foreground">Outcome Share</h2>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="font-heading text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                  {approvalRate}%
                </span>
                <span className="text-xs text-muted-foreground">Auto-cleared</span>
              </div>
            </div>

            <Chip.Group
              multiple={false}
              value={[shareStyle]}
              onValueChange={(vals) => {
                const next = vals[0] as 'rings' | 'donut' | undefined;
                if (next) setShareStyle(next);
              }}
              aria-label="Outcome share chart style"
            >
              <Chip value="rings" size="sm">
                Rings
              </Chip>
              <Chip value="donut" size="sm">
                Donut
              </Chip>
            </Chip.Group>
          </div>

          {shareStyle === 'rings' ? (
            <RingChart
              data={ringData}
              size={196}
              strokeWidth={11}
              ringGap={8}
              animationDuration={320}
              label="Outcome Distribution Rings"
            >
              <RingChart.Ring index={0} />
              <RingChart.Ring index={1} />
              <RingChart.Ring index={2} />
              <RingChart.Center>
                {(ring) => {
                  const target = ring ?? ringData[0];
                  const pct = Math.round((target.value / Math.max(1, target.maxValue)) * 100);
                  return (
                    <>
                      <div className="text-[11px] text-muted-foreground">{target.label}</div>
                      <div className="font-heading text-xl font-semibold tracking-tight text-foreground tabular-nums">
                        {pct}%
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {target.value}/{target.maxValue}
                      </div>
                    </>
                  );
                }}
              </RingChart.Center>
              <RingChart.Legend showValue />
            </RingChart>
          ) : (
            <PieChart
              data={pieData.length > 0 ? pieData : [{ label: 'Empty', value: 1, color: 'primary' }]}
              size={196}
              innerRadius={0.78}
              padAngle={5}
              animationDuration={240}
              label="Outcome Distribution"
            >
              <PieChart.Slices cornerRadius={8} />
              <PieChart.Center defaultLabel="Receipts" />
              <PieChart.Legend />
            </PieChart>
          )}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-border bg-card lg:col-span-5">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">Deployed Policies</h2>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {policies.length} active
            </span>
          </div>
          <div className="divide-y divide-border">
            {policies.map((p) => {
              const safetyValid = p.lastCompileReport?.valid ?? true;
              return (
                <div
                  key={p._id}
                  className="flex items-start justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">{p.name}</span>
                      <Badge variant="outline" size="sm" className="font-mono">
                        v{p.activeVersion}
                      </Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>{p.domain}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{p.stats?.totalRuns ?? 0} receipts</span>
                      <span aria-hidden="true">·</span>
                      <span className={safetyValid ? 'text-success-foreground' : 'text-destructive-foreground'}>
                        {safetyValid ? '4/4 checks' : 'Safety issue'}
                      </span>
                    </div>
                    {p.activeHash && (
                      <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                        sha256:{p.activeHash.slice(0, 14)}…
                      </div>
                    )}
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    shape="pill"
                    render={<Link to={`/policies/${p._id}/studio`} />}
                    nativeButton={false}
                    className="shrink-0 text-xs"
                  >
                    Studio
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-border bg-card lg:col-span-7">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Recent Decision Receipts</h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              render={<Link to="/audit" />}
              nativeButton={false}
              className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              Full ledger →
            </Button>
          </div>
          <div className="p-3">
            <Table density="compact" framed maxHeight="288px">
              <Table.Header>
                <Table.Row>
                  <Table.Head>Policy</Table.Head>
                  <Table.Head>Outcome</Table.Head>
                  <Table.Head>Status</Table.Head>
                  <Table.Head>Hash</Table.Head>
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
                      <div className="max-w-[170px] truncate">{run.slug}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        v{run.policyVersion}
                      </div>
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
                    <Table.Cell align="end" className="font-mono text-xs text-muted-foreground tabular-nums">
                      {run.trace.length}
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </div>
        </section>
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
                  <Badge variant="outline" className="font-mono">
                    sha256:{selectedRun.policyHash.slice(0, 16)}…
                  </Badge>
                </div>

                <div>
                  <h3 className="text-xs font-medium text-muted-foreground">Input Payload</h3>
                  <pre className="mt-1.5 overflow-auto rounded-lg border border-border bg-code p-3 font-mono text-xs text-code-foreground">
                    {JSON.stringify(selectedRun.inputPayload, null, 2)}
                  </pre>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-medium text-muted-foreground">
                    Execution Trace ({selectedRun.trace.length} steps)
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
