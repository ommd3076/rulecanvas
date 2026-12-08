import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Search } from 'lucide-react';
import { Alert } from '@/components/panelui/alert';
import { AlertDialog } from '@/components/panelui/alert-dialog';
import { Badge } from '@/components/panelui/badge';
import { Button } from '@/components/panelui/button';
import { Chip } from '@/components/panelui/chip';
import { Field } from '@/components/panelui/field';
import { Input } from '@/components/panelui/input';
import { LaneBoard, type LaneBoardCard, type LaneBoardLane } from '@/components/panelui/lane-board';
import { Pagination } from '@/components/panelui/pagination';
import { Select } from '@/components/panelui/select';
import { Sheet } from '@/components/panelui/sheet';
import { Spinner } from '@/components/panelui/spinner';
import { Steps } from '@/components/panelui/steps';
import { Table } from '@/components/panelui/table';
import { Tabs } from '@/components/panelui/tabs';
import { Textarea } from '@/components/panelui/textarea';
import { useToast } from '@/components/panelui/toast';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { EvaluationRun, Policy, ReviewStatus } from '@/lib/types';

interface EscalationCard extends LaneBoardCard {
  run: EvaluationRun;
}

const PAGE_SIZE = 12;

function statusBadgeVariant(status: string): 'success' | 'warning' | 'destructive' {
  if (status === 'APPROVED') return 'success';
  if (status === 'ESCALATED') return 'warning';
  return 'destructive';
}

export function AuditQueuePage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const canAdjudicate = user?.role === 'admin' || user?.role === 'reviewer';

  const initialTab = searchParams.get('tab') === 'escalations' ? 'escalations' : 'ledger';
  const [activeTab, setActiveTab] = useState<'ledger' | 'escalations'>(initialTab);

  const [loading, setLoading] = useState(true);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [runs, setRuns] = useState<EvaluationRun[]>([]);
  const [reviews, setReviews] = useState<EvaluationRun[]>([]);

  const [slugFilter, setSlugFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);

  const [selectedRun, setSelectedRun] = useState<EvaluationRun | null>(null);
  const [reviewerNote, setReviewerNote] = useState('');
  const [adjudicating, setAdjudicating] = useState(false);

  const refreshAll = useCallback(async () => {
    const [pRes, aRes, rRes] = await Promise.all([
      api.policies.list(),
      api.audit.list({
        slug: slugFilter,
        decisionStatus: statusFilter,
        search: searchText,
        limit: '120',
      }),
      api.reviews.list(slugFilter),
    ]);
    setPolicies(pRes.policies);
    setRuns(aRes.runs);
    setReviews(rRes.items);
    setPage(1);
  }, [slugFilter, statusFilter, searchText]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    refreshAll()
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshAll]);

  const totalPages = Math.max(1, Math.ceil(runs.length / PAGE_SIZE));
  const pagedRuns = useMemo(
    () => runs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [runs, page]
  );

  const lanes = useMemo<LaneBoardLane<EscalationCard>[]>(() => {
    const byStatus = (status: ReviewStatus) =>
      reviews
        .filter((r) => r.reviewStatus === status)
        .map((r) => ({ id: r._id, run: r }));

    return [
      {
        id: 'PENDING_REVIEW',
        title: 'Pending Review',
        color: 'warning',
        cards: byStatus('PENDING_REVIEW'),
      },
      {
        id: 'INFO_REQUESTED',
        title: 'Info Requested',
        color: 'info',
        cards: byStatus('INFO_REQUESTED'),
      },
      {
        id: 'APPROVED',
        title: 'Approved Override',
        color: 'success',
        cards: byStatus('APPROVED'),
      },
      {
        id: 'REJECTED',
        title: 'Rejected / Blocked',
        color: 'destructive',
        cards: byStatus('REJECTED'),
      },
    ];
  }, [reviews]);

  const openReceiptSheet = (run: EvaluationRun) => {
    setSelectedRun(run);
    setReviewerNote(run.reviewerNote || '');
  };

  const handleAdjudicate = async (decision: 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED') => {
    if (!selectedRun || !canAdjudicate) return;
    if (reviewerNote.trim().length < 3) {
      toast.add({
        title: 'Reviewer note required',
        description: 'Enter at least 3 characters explaining the decision.',
        type: 'warning',
      });
      return;
    }

    setAdjudicating(true);
    try {
      const res = await api.reviews.adjudicate(selectedRun._id, decision, reviewerNote.trim());
      setReviews((prev) => prev.map((r) => (r._id === res.item._id ? res.item : r)));
      setRuns((prev) => prev.map((r) => (r._id === res.item._id ? res.item : r)));
      setSelectedRun(res.item);
      toast.add({
        title: `Case ${decision.replace('_', ' ')}`,
        description: `Recorded by ${user?.email}`,
        type: decision === 'APPROVED' ? 'success' : decision === 'REJECTED' ? 'destructive' : 'info',
      });
    } catch (err: any) {
      toast.add({
        title: 'Adjudication failed',
        description: err?.message || 'Could not save review decision.',
        type: 'destructive',
      });
    } finally {
      setAdjudicating(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Audit Ledger &amp; Escalations
          </h1>
          <p className="text-xs text-muted-foreground">
            Immutable SHA-256 execution receipts and compliance review queue
          </p>
        </div>

        <div className="w-56">
          <Select
            value={slugFilter}
            items={[
              { value: 'all', label: 'All Policies' },
              ...policies.map((p) => ({ value: p.slug, label: p.name })),
            ]}
            onValueChange={(v) => v && setSlugFilter(v)}
          >
            <Select.Trigger size="sm" aria-label="Filter by Policy">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="all">All Policies</Select.Item>
              {policies.map((p) => (
                <Select.Item key={p._id} value={p.slug}>
                  {p.name}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(val) => {
          const next = val as 'ledger' | 'escalations';
          setActiveTab(next);
          setSearchParams(next === 'escalations' ? { tab: 'escalations' } : {});
        }}
        variant="segmented"
      >
        <Tabs.List className="border border-border bg-surface">
          <Tabs.Trigger value="ledger">
            Audit Ledger <Tabs.Badge>{runs.length}</Tabs.Badge>
          </Tabs.Trigger>
          <Tabs.Trigger value="escalations">
            Escalation Queue{' '}
            <Tabs.Badge>
              {reviews.filter((r) => r.reviewStatus === 'PENDING_REVIEW').length}
            </Tabs.Badge>
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="ledger">
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div className="w-full max-w-xs">
                <Input.Group>
                  <Input.Addon>
                    <Search />
                  </Input.Addon>
                  <Input
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search outcome, hash, or actor…"
                    aria-label="Search audit receipts"
                  />
                </Input.Group>
              </div>

              <Chip.Group
                multiple={false}
                value={[statusFilter]}
                onValueChange={(vals) => {
                  const next = vals[0] || 'all';
                  setStatusFilter(next);
                }}
                aria-label="Filter decision status"
              >
                <Chip value="all" size="sm">
                  All
                </Chip>
                <Chip value="APPROVED" size="sm" color="success">
                  Approved
                </Chip>
                <Chip value="ESCALATED" size="sm" color="warning">
                  Escalated
                </Chip>
                <Chip value="BLOCKED" size="sm" color="destructive">
                  Blocked
                </Chip>
              </Chip.Group>
            </div>

            <div className="flex flex-col gap-3 p-3.5">
              {loading ? (
                <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                  <Spinner size="md" />
                </div>
              ) : (
                <>
                  <Table density="compact" framed maxHeight="480px">
                    <Table.Header>
                      <Table.Row>
                        <Table.Head>Timestamp</Table.Head>
                        <Table.Head>Policy</Table.Head>
                        <Table.Head>Outcome</Table.Head>
                        <Table.Head>Status</Table.Head>
                        <Table.Head>Hash</Table.Head>
                        <Table.Head>Review</Table.Head>
                        <Table.Head align="end">Steps</Table.Head>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {pagedRuns.map((run) => (
                        <Table.Row
                          key={run._id}
                          onClick={() => openReceiptSheet(run)}
                          className="cursor-pointer"
                        >
                          <Table.Cell className="font-mono text-xs text-muted-foreground tabular-nums">
                            {new Date(run.createdAt).toLocaleString()}
                          </Table.Cell>
                          <Table.Cell>
                            <div className="text-xs font-medium text-foreground">{run.slug}</div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              v{run.policyVersion} · {run.mode}
                            </div>
                          </Table.Cell>
                          <Table.Cell className="font-mono text-xs font-medium text-foreground">
                            {run.outcome}
                          </Table.Cell>
                          <Table.Cell>
                            <Badge variant={statusBadgeVariant(run.decisionStatus)} size="sm">
                              {run.decisionStatus}
                            </Badge>
                          </Table.Cell>
                          <Table.Cell className="font-mono text-xs text-muted-foreground">
                            {run.policyHash.slice(0, 12)}…
                          </Table.Cell>
                          <Table.Cell className="font-mono text-xs text-muted-foreground">
                            {run.reviewStatus}
                          </Table.Cell>
                          <Table.Cell align="end" className="font-mono text-xs text-muted-foreground tabular-nums">
                            {run.trace.length}
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>

                  <Pagination
                    count={totalPages}
                    page={page}
                    onPageChange={setPage}
                    size="sm"
                    aria-label="Audit ledger pagination"
                  >
                    <Pagination.Status pageSize={PAGE_SIZE} total={runs.length} />
                  </Pagination>
                </>
              )}
            </div>
          </section>
        </Tabs.Content>

        <Tabs.Content value="escalations">
          {!canAdjudicate && (
            <div className="mb-4">
              <Alert tone="info" variant="plain">
                <Alert.Icon />
                <Alert.Title>Reviewer or Admin role required to adjudicate</Alert.Title>
                <Alert.Description>
                  Sign in as Reviewer or Admin to Approve, Reject, or Request Info.
                </Alert.Description>
              </Alert>
            </div>
          )}

          <LaneBoard
            lanes={lanes}
            height="34rem"
            label="Escalation Review Queue"
            renderLaneFooter={(lane) =>
              lane.cards.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">No cases</p>
              ) : null
            }
            cardName={(card) => `${card.run.outcome} (${card.run.slug})`}
            onMove={(move) => {
              const targetLane = move.to.lane as ReviewStatus;
              if (!canAdjudicate) return;
              if (
                targetLane === 'APPROVED' ||
                targetLane === 'REJECTED' ||
                targetLane === 'INFO_REQUESTED'
              ) {
                openReceiptSheet(move.card.run);
              }
            }}
            renderCard={(card) => {
              const run = card.run;
              const highlightMetric =
                run.inputPayload.amount_usd !== undefined
                  ? `$${Number(run.inputPayload.amount_usd).toLocaleString()}`
                  : run.inputPayload.claim_usd !== undefined
                    ? `$${Number(run.inputPayload.claim_usd).toLocaleString()}`
                    : run.slug;
              return (
                <div onClick={() => openReceiptSheet(run)} className="cursor-pointer">
                  <div className="flex items-center justify-between gap-2">
                    <LaneBoard.Title className="text-sm font-semibold text-foreground">
                      {run.outcome}
                    </LaneBoard.Title>
                    <LaneBoard.Meta className="font-mono text-xs font-semibold text-foreground tabular-nums">
                      {highlightMetric}
                    </LaneBoard.Meta>
                  </div>
                  <LaneBoard.Code className="text-xs text-muted-foreground">
                    {run.slug} · v{run.policyVersion}
                  </LaneBoard.Code>
                  <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                    {run.reviewerNote ||
                      run.trace[run.trace.length - 2]?.details ||
                      'Awaiting human review'}
                  </p>
                  <LaneBoard.Row>
                    <LaneBoard.Tag
                      color={
                        run.reviewStatus === 'APPROVED'
                          ? 'success'
                          : run.reviewStatus === 'REJECTED'
                            ? 'destructive'
                            : run.reviewStatus === 'INFO_REQUESTED'
                              ? 'info'
                              : 'warning'
                      }
                    >
                      {run.reviewStatus}
                    </LaneBoard.Tag>
                    <LaneBoard.Meta className="text-[11px] text-muted-foreground tabular-nums">
                      {run.trace.length} steps
                    </LaneBoard.Meta>
                  </LaneBoard.Row>
                </div>
              );
            }}
          />
        </Tabs.Content>
      </Tabs>

      <Sheet side="right" open={Boolean(selectedRun)} onOpenChange={(open) => !open && setSelectedRun(null)}>
        <Sheet.Content className="w-[min(34rem,92vw)]">
          {selectedRun && (
            <>
              <Sheet.Header
                title={selectedRun.outcome}
                description={`${selectedRun.policyName} · v${selectedRun.policyVersion}`}
              />
              <Sheet.Body className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={statusBadgeVariant(selectedRun.decisionStatus)}>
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
                    Execution Trace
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

                {selectedRun.reviewStatus !== 'NONE' && (
                  <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        Escalation Adjudication
                      </span>
                      <Badge variant="outline" size="sm" className="font-mono">
                        {selectedRun.reviewStatus}
                      </Badge>
                    </div>

                    {selectedRun.reviewedBy && (
                      <p className="text-xs text-muted-foreground">
                        Last adjudicated by <strong className="text-foreground">{selectedRun.reviewedBy}</strong>
                      </p>
                    )}

                    <Field name="reviewerNote">
                      <Field.Label required>Compliance Reviewer Note</Field.Label>
                      <Textarea
                        disabled={!canAdjudicate}
                        value={reviewerNote}
                        onChange={(e) => setReviewerNote(e.target.value)}
                        placeholder="Record audit rationale before approving, rejecting, or requesting documents…"
                      />
                    </Field>

                    {canAdjudicate && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          shape="pill"
                          loading={adjudicating}
                          onClick={() => handleAdjudicate('APPROVED')}
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          shape="pill"
                          variant="secondary"
                          loading={adjudicating}
                          onClick={() => handleAdjudicate('INFO_REQUESTED')}
                        >
                          Request Info
                        </Button>

                        <AlertDialog>
                          <AlertDialog.Trigger
                            render={
                              <Button
                                size="sm"
                                shape="pill"
                                variant="destructive"
                                loading={adjudicating}
                              />
                            }
                          >
                            Reject
                          </AlertDialog.Trigger>
                          <AlertDialog.Content tone="destructive">
                            <AlertDialog.Title>Confirm escalation rejection?</AlertDialog.Title>
                            <AlertDialog.Description>
                              Rejecting records an immutable compliance block attributed to your
                              reviewer account.
                            </AlertDialog.Description>
                            <AlertDialog.Footer>
                              <AlertDialog.Cancel />
                              <AlertDialog.Action onClick={() => handleAdjudicate('REJECTED')}>
                                Reject Case
                              </AlertDialog.Action>
                            </AlertDialog.Footer>
                          </AlertDialog.Content>
                        </AlertDialog>
                      </div>
                    )}
                  </div>
                )}
              </Sheet.Body>
            </>
          )}
        </Sheet.Content>
      </Sheet>
    </div>
  );
}
