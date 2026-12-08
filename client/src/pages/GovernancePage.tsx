import { useCallback, useEffect, useState } from 'react';
import { Copy, KeyRound, Play, ShieldCheck, Users } from 'lucide-react';
import { Alert } from '@/components/panelui/alert';
import { Badge } from '@/components/panelui/badge';
import { Button } from '@/components/panelui/button';
import { Card } from '@/components/panelui/card';
import { Field } from '@/components/panelui/field';
import { Frame } from '@/components/panelui/frame';
import { Select } from '@/components/panelui/select';
import { Spinner } from '@/components/panelui/spinner';
import { Switch } from '@/components/panelui/switch';
import { Table } from '@/components/panelui/table';
import { Textarea } from '@/components/panelui/textarea';
import { Usage } from '@/components/panelui/usage';
import { useToast } from '@/components/panelui/toast';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { Policy, User, UserRole } from '@/lib/types';

const SAMPLE_PAYLOADS: Record<string, string> = {
  'treasury-aml-wire': JSON.stringify(
    {
      amount_usd: 38500,
      kyc_tier: 'TIER_2',
      velocity_24h: 3,
      sanction_match: false,
      jurisdiction_risk: 'MEDIUM',
    },
    null,
    2
  ),
  'freight-parametric-claim': JSON.stringify(
    {
      claim_usd: 11200,
      delay_hours: 22,
      sensor_verified: true,
      policy_active_days: 90,
      prior_claims: 1,
    },
    null,
    2
  ),
};

export function GovernancePage() {
  const { user, sessionId, jwtToken, mintToken } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';

  const [loading, setLoading] = useState(true);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [sessions, setSessions] = useState<
    Array<{ sessionId: string; expires: string; passportUserId: string | null; isCurrentSession: boolean }>
  >([]);
  const [rateLimits, setRateLimits] = useState<
    Record<string, { windowMs: number; limit: number; scope: string }>
  >({});

  const [activeToken, setActiveToken] = useState<string>(jwtToken || '');
  const [selectedSlug, setSelectedSlug] = useState('treasury-aml-wire');
  const [payloadText, setPayloadText] = useState(SAMPLE_PAYLOADS['treasury-aml-wire']);
  const [apiResponse, setApiResponse] = useState<{
    status: number;
    ok: boolean;
    rateLimitHeader: string | null;
    data: any;
  } | null>(null);
  const [sendingJwt, setSendingJwt] = useState(false);

  const loadGovernance = useCallback(async () => {
    const [pRes, hRes] = await Promise.all([api.policies.list(), api.health()]);
    setPolicies(pRes.policies);
    setRateLimits(hRes.rateLimits || {});

    if (pRes.policies[0] && !SAMPLE_PAYLOADS[pRes.policies[0].slug]) {
      setSelectedSlug(pRes.policies[0].slug);
    }

    if (isAdmin) {
      const uRes = await api.users.list();
      setUsers(uRes.users);
      setSessions(uRes.activeSessions);
    }
  }, [isAdmin]);

  useEffect(() => {
    let active = true;
    loadGovernance()
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadGovernance]);

  const handleMintToken = async () => {
    try {
      const tok = await mintToken();
      setActiveToken(tok);
      toast.add({
        title: 'Stateless JWT minted',
        description: 'Valid for 12h against POST /api/v1/evaluate/:slug',
        type: 'success',
      });
    } catch (err: any) {
      toast.add({ title: 'Token mint failed', description: err?.message, type: 'destructive' });
    }
  };

  const handleCopyToken = async () => {
    if (!activeToken) return;
    await navigator.clipboard.writeText(activeToken);
    toast.add({ title: 'JWT copied to clipboard', type: 'info' });
  };

  const handleSendJwtEvaluate = async () => {
    setSendingJwt(true);
    setApiResponse(null);
    try {
      let parsed: Record<string, any>;
      try {
        parsed = JSON.parse(payloadText);
      } catch {
        toast.add({ title: 'Invalid JSON payload', type: 'destructive' });
        setSendingJwt(false);
        return;
      }

      const tokenToUse = activeToken || (await mintToken());
      if (!activeToken) setActiveToken(tokenToUse);

      const res = await api.evaluateLiveJwt(selectedSlug, tokenToUse, parsed);
      setApiResponse(res);
      toast.add({
        title: res.ok
          ? `Decision Receipt Created (${res.data?.receipt?.outcome})`
          : `API returned HTTP ${res.status}`,
        type: res.ok ? 'success' : 'warning',
      });
    } finally {
      setSendingJwt(false);
    }
  };

  const handleUpdateUser = async (id: string, role: UserRole, active?: boolean) => {
    try {
      const res = await api.users.updateRole(id, role, active);
      setUsers((prev) => prev.map((u) => (u.id === id ? res.user : u)));
      toast.add({
        title: 'RBAC permissions updated',
        description: `${res.user.email} is now ${res.user.role}`,
        type: 'success',
      });
    } catch (err: any) {
      toast.add({
        title: 'Role update blocked',
        description: err?.message || 'Unable to modify user permissions.',
        type: 'destructive',
      });
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-3 text-sm text-[#748078]">
        <Spinner size="md" />
        <span>Loading Governance & Security Telemetry...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#18221D]">
          Governance, RBAC & Live JWT API
        </h1>
        <p className="mt-1 text-sm text-[#748078]">
          Manage role permissions, inspect MongoDB-backed Express sessions, and invoke the stateless
          JWT Decision API with live rate-limit headers.
        </p>
      </div>

      {/* Top Row: Live Stateless JWT API Tester + Session & Rate-Limit Status */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="rounded-2xl border-[#E4EBE6] bg-white shadow-none lg:col-span-7">
          <Card.Header>
            <Card.Title className="flex items-center gap-2 text-base">
              <KeyRound className="size-4 text-[#30C777]" aria-hidden="true" />
              Live Stateless JWT Decision API Tester
            </Card.Title>
            <Card.Description>
              Calls <code className="font-mono">POST /api/v1/evaluate/:slug</code> with a
              signed Bearer JWT and persists a live Decision Receipt.
            </Card.Description>
          </Card.Header>
          <Card.Content className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                shape="pill"
                variant="outline"
                onClick={handleMintToken}
                className="border-[#E4EBE6] bg-white text-[#18221D]"
              >
                <KeyRound className="size-3.5" aria-hidden="true" />
                Mint Fresh Bearer JWT
              </Button>
              {activeToken && (
                <Button size="sm" shape="pill" variant="ghost" onClick={handleCopyToken}>
                  <Copy className="size-3.5" aria-hidden="true" />
                  Copy Token
                </Button>
              )}
              {activeToken && (
                <Badge variant="info" size="sm" className="max-w-xs truncate font-mono">
                  Bearer {activeToken.slice(0, 26)}…
                </Badge>
              )}
            </div>

            <Field name="evalSlug">
              <Field.Label>Published Policy Endpoint</Field.Label>
              <Select
                value={selectedSlug}
                items={policies.map((p) => ({
                  value: p.slug,
                  label: `/api/v1/evaluate/${p.slug} (v${p.activeVersion})`,
                }))}
                onValueChange={(slug) => {
                  if (!slug) return;
                  setSelectedSlug(slug);
                  if (SAMPLE_PAYLOADS[slug]) setPayloadText(SAMPLE_PAYLOADS[slug]);
                }}
              >
                <Select.Trigger>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {policies.map((p) => (
                    <Select.Item key={p._id} value={p.slug}>
                      /api/v1/evaluate/{p.slug} (v{p.activeVersion})
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </Field>

            <Field name="jwtPayload">
              <Field.Label>Typed JSON Input Payload</Field.Label>
              <Textarea
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                rows={7}
                className="font-mono text-xs"
              />
            </Field>

            <div className="flex items-center justify-between gap-3">
              <Button
                shape="pill"
                loading={sendingJwt}
                onClick={handleSendJwtEvaluate}
                className="bg-[#18221D] text-white hover:bg-[#27362E]"
              >
                <Play className="size-3.5" aria-hidden="true" />
                Send Stateless JWT Request
              </Button>
            </div>

            {apiResponse && (
              <div className="rounded-xl border border-[#E4EBE6] bg-[#F2F8F5] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant={apiResponse.ok ? 'success' : 'destructive'} size="sm">
                    HTTP {apiResponse.status}
                  </Badge>
                  {apiResponse.rateLimitHeader && (
                    <span className="font-mono text-[11px] text-[#748078]">
                      RateLimit: {apiResponse.rateLimitHeader}
                    </span>
                  )}
                </div>
                <pre className="mt-2 max-h-56 overflow-auto font-mono text-xs text-[#18221D]">
                  {JSON.stringify(apiResponse.data, null, 2)}
                </pre>
              </div>
            )}
          </Card.Content>
        </Card>

        <Card className="rounded-2xl border-[#E4EBE6] bg-white shadow-none lg:col-span-5">
          <Card.Header>
            <Card.Title className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-[#30C777]" aria-hidden="true" />
              Session & Rate-Limit Telemetry
            </Card.Title>
            <Card.Description>
              Stateful dashboard session store (connect-mongo) and API quota windows.
            </Card.Description>
          </Card.Header>
          <Card.Content className="flex flex-col gap-4">
            <Frame className="rounded-xl border-[#E4EBE6] bg-[#F2F8F5]">
              <Frame.Header>
                <Frame.Title>Current Express Session</Frame.Title>
                <Frame.Action>
                  <Badge variant="success" size="sm" dot>
                    Active
                  </Badge>
                </Frame.Action>
              </Frame.Header>
              <Frame.Panel className="bg-white">
                <Frame.Row className="justify-between text-xs">
                  <span className="text-[#748078]">Session ID</span>
                  <span className="font-mono text-[#18221D]">{sessionId || 'Active Cookie'}</span>
                </Frame.Row>
                <Frame.Row className="justify-between text-xs">
                  <span className="text-[#748078]">Authenticated User</span>
                  <span className="font-mono text-[#18221D]">{user?.email}</span>
                </Frame.Row>
                <Frame.Row className="justify-between text-xs">
                  <span className="text-[#748078]">RBAC Role</span>
                  <Badge variant="info" size="sm" className="capitalize">
                    {user?.role}
                  </Badge>
                </Frame.Row>
              </Frame.Panel>
            </Frame>

            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold text-[#748078]">Active Rate-Limit Policies</h3>
              {Object.entries(rateLimits).map(([key, cfg]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-xl border border-[#E4EBE6] bg-white px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-mono font-medium text-[#18221D]">{cfg.scope}</div>
                    <div className="text-[11px] text-[#748078]">
                      Window: {Math.round(cfg.windowMs / 60000)} min
                    </div>
                  </div>
                  <Usage limit={cfg.limit} value={key === 'evaluate' ? 1 : 2} label={`${cfg.scope} quota`} state="active">
                    <Usage.Trigger variant="pill" />
                    <Usage.Content>
                      <Usage.Summary label={cfg.scope} unit="req" />
                      <Usage.Section title="Quota Window">
                        <Usage.Meter
                          label="Burst capacity"
                          value={key === 'evaluate' ? 1 : 2}
                          limit={cfg.limit}
                          note={`Resets every ${Math.round(cfg.windowMs / 60000)} min`}
                        />
                      </Usage.Section>
                    </Usage.Content>
                  </Usage>
                </div>
              ))}
            </div>
          </Card.Content>
        </Card>
      </div>

      {/* RBAC Team Administration (Admin only) */}
      <Card className="rounded-2xl border-[#E4EBE6] bg-white shadow-none">
        <Card.Header>
          <Card.Title className="flex items-center gap-2 text-base">
            <Users className="size-4 text-[#6B53C9]" aria-hidden="true" />
            RBAC User & Session Administration
          </Card.Title>
          <Card.Description>
            Role-Based Access Control enforced across Express middleware and MongoDB sessions.
          </Card.Description>
        </Card.Header>
        <Card.Content>
          {!isAdmin ? (
            <Alert tone="info" variant="plain">
              <Alert.Icon />
              <Alert.Title>Administrator permission required</Alert.Title>
              <Alert.Description>
                You are signed in as <strong>{user?.role}</strong>. Sign in as{' '}
                <code className="font-mono">admin@ennorm.io</code> to manage team roles and
                inspect all MongoDB Express sessions.
              </Alert.Description>
            </Alert>
          ) : (
            <div className="flex flex-col gap-6">
              <Table density="compact" framed>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>Operator</Table.Head>
                    <Table.Head>Department</Table.Head>
                    <Table.Head>RBAC Role</Table.Head>
                    <Table.Head>Account Active</Table.Head>
                    <Table.Head align="end">Last Login</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {users.map((u) => (
                    <Table.Row key={u.id}>
                      <Table.Cell>
                        <div className="font-medium text-[#18221D]">{u.name}</div>
                        <div className="font-mono text-xs text-[#748078]">{u.email}</div>
                      </Table.Cell>
                      <Table.Cell className="text-xs text-[#748078]">
                        {u.department || 'Governance'}
                      </Table.Cell>
                      <Table.Cell>
                        <div className="w-36">
                          <Select
                            value={u.role}
                            items={[
                              { value: 'admin', label: 'admin' },
                              { value: 'architect', label: 'architect' },
                              { value: 'reviewer', label: 'reviewer' },
                            ]}
                            onValueChange={(nextRole) =>
                              nextRole && handleUpdateUser(u.id, nextRole as UserRole)
                            }
                          >
                            <Select.Trigger size="sm">
                              <Select.Value />
                            </Select.Trigger>
                            <Select.Content>
                              <Select.Item value="admin">admin</Select.Item>
                              <Select.Item value="architect">architect</Select.Item>
                              <Select.Item value="reviewer">reviewer</Select.Item>
                            </Select.Content>
                          </Select>
                        </div>
                      </Table.Cell>
                      <Table.Cell>
                        <Switch
                          size="sm"
                          checked={u.active}
                          onCheckedChange={(checked) =>
                            handleUpdateUser(u.id, u.role, checked)
                          }
                          label={`Toggle ${u.email} active status`}
                        />
                      </Table.Cell>
                      <Table.Cell align="end" className="font-mono text-xs text-[#748078]">
                        {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>

              <div>
                <h3 className="mb-2 text-xs font-semibold text-[#748078]">
                  Persisted MongoDB Sessions ({sessions.length})
                </h3>
                <Table density="compact" framed maxHeight="220px">
                  <Table.Header>
                    <Table.Row>
                      <Table.Head>Session ID</Table.Head>
                      <Table.Head>Bound User ID</Table.Head>
                      <Table.Head align="end">Expires</Table.Head>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {sessions.map((s) => (
                      <Table.Row key={s.sessionId}>
                        <Table.Cell className="font-mono text-xs text-[#18221D]">
                          {s.sessionId.slice(0, 18)}…{' '}
                          {s.isCurrentSession && (
                            <Badge variant="success" size="sm" className="ms-2">
                              Current
                            </Badge>
                          )}
                        </Table.Cell>
                        <Table.Cell className="font-mono text-xs text-[#748078]">
                          {s.passportUserId || '—'}
                        </Table.Cell>
                        <Table.Cell align="end" className="font-mono text-xs text-[#748078]">
                          {new Date(s.expires).toLocaleString()}
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              </div>
            </div>
          )}
        </Card.Content>
      </Card>
    </div>
  );
}
