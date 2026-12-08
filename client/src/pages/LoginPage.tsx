import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, KeyRound, ShieldCheck, UserCheck, Workflow } from 'lucide-react';
import { Alert } from '@/components/panelui/alert';
import { Badge } from '@/components/panelui/badge';
import { Button } from '@/components/panelui/button';
import { Card } from '@/components/panelui/card';
import { Chip } from '@/components/panelui/chip';
import { Field } from '@/components/panelui/field';
import { Flow } from '@/components/panelui/flow';
import { Input } from '@/components/panelui/input';
import { Tabs } from '@/components/panelui/tabs';
import { useToast } from '@/components/panelui/toast';
import { useAuth } from '@/lib/auth-context';

const DEMO_ACCOUNTS = [
  {
    role: 'Admin',
    badgeVariant: 'info' as const,
    name: 'Elena Vance',
    email: 'admin@ennorm.io',
    pass: 'Admin@123',
    summary: 'Governance, RBAC, publish, and escalation adjudication',
    icon: ShieldCheck,
  },
  {
    role: 'Architect',
    badgeVariant: 'success' as const,
    name: 'Marcus Chen',
    email: 'architect@ennorm.io',
    pass: 'Architect@123',
    summary: 'Author Policy Graphs, 4-point safety check, and drift replay',
    icon: Workflow,
  },
  {
    role: 'Reviewer',
    badgeVariant: 'warning' as const,
    name: 'Priya Nair',
    email: 'reviewer@ennorm.io',
    pass: 'Reviewer@123',
    summary: 'Audit rule traces and adjudicate Escalation Review Queue cases',
    icon: UserCheck,
  },
];

type PreviewScenario = 'clear' | 'hold' | 'block';

const PREVIEW_SCENARIOS: Record<
  PreviewScenario,
  {
    label: string;
    outcome: string;
    badge: 'success' | 'warning' | 'destructive';
    activeEdges: string[];
  }
> = {
  clear: {
    label: 'Wire $12.4k · Tier 2',
    outcome: 'CLEAR_INSTANT',
    badge: 'success',
    activeEdges: ['ingress-watchlist', 'watchlist-cap', 'cap-clear'],
  },
  hold: {
    label: 'Wire $68k · Tier 1',
    outcome: 'HOLD_COMPLIANCE',
    badge: 'warning',
    activeEdges: ['ingress-watchlist', 'watchlist-cap', 'cap-hold'],
  },
  block: {
    label: 'Watchlist Hit · OFAC',
    outcome: 'BLOCK_REGULATORY',
    badge: 'destructive',
    activeEdges: ['ingress-watchlist', 'watchlist-block'],
  },
};

export function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('admin@ennorm.io');
  const [password, setPassword] = useState('Admin@123');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Compliance Engineering');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scenario, setScenario] = useState<PreviewScenario>('clear');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setScenario((prev) =>
        prev === 'clear' ? 'hold' : prev === 'hold' ? 'block' : 'clear'
      );
    }, 3400);
    return () => window.clearInterval(timer);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const user = await login(email, password);
        toast.add({
          title: `Welcome back, ${user.name}`,
          description: `Signed in as ${user.role.toUpperCase()}`,
          type: 'success',
        });
      } else {
        const user = await register({ name, email, password, department });
        toast.add({
          title: `Account created for ${user.name}`,
          description: 'Assigned default reviewer permissions.',
          type: 'success',
        });
      }
      navigate('/');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSignIn = async (demoEmail: string, demoPass: string) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const user = await login(demoEmail, demoPass);
      toast.add({
        title: `Signed in as ${user.name}`,
        description: `Express session + JWT ready (${user.role})`,
        type: 'success',
      });
      navigate('/');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Demo login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const activePreview = PREVIEW_SCENARIOS[scenario];
  const isEdgeActive = (id: string) => activePreview.activeEdges.includes(id);

  return (
    <div className="min-h-dvh bg-background px-4 py-8 text-foreground sm:px-6 lg:py-10">
      <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1.15fr_0.95fr] lg:items-start">
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-surface text-foreground">
              <Activity className="size-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold text-foreground">
                  RuleCanvas by ENNORM
                </h1>
                <Badge variant="success" size="sm" dot="pulse">
                  Deterministic Engine
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Decision Automation Compiler &amp; Policy Governance Console
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold text-foreground">
              Compile, verify, and govern enterprise decision policies with zero guesswork.
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Every policy graph passes a 4-point static safety check, freezes under a canonical
              SHA-256 version fingerprint, replays against historical receipts in shadow mode, and
              routes escalations to human reviewers.
            </p>
          </div>

          <Card size="sm" className="rounded-2xl border-border bg-card shadow-none">
            <Card.Header className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Card.Title className="text-sm">Live Policy Graph Routing</Card.Title>
                <Badge variant={activePreview.badge} size="sm" className="font-mono">
                  {activePreview.outcome}
                </Badge>
              </div>
              <div className="mt-2">
                <Chip.Group
                  multiple={false}
                  value={[scenario]}
                  onValueChange={(vals) => {
                    const next = vals[0] as PreviewScenario | undefined;
                    if (next) setScenario(next);
                  }}
                  aria-label="Preview routing scenario"
                >
                  {(Object.keys(PREVIEW_SCENARIOS) as PreviewScenario[]).map((key) => (
                    <Chip key={key} value={key} size="sm">
                      {PREVIEW_SCENARIOS[key].label}
                    </Chip>
                  ))}
                </Chip.Group>
              </div>
            </Card.Header>
            <Card.Content>
              <Flow
                label="Interactive Policy Graph preview"
                fitViewOnMount
                fitViewPadding={28}
                panOnDrag={false}
                zoomOnPinch={false}
                className="h-56 rounded-xl border border-border bg-background"
              >
                <Flow.Background variant="dots" gap={20} />

                <Flow.Node
                  id="p_start"
                  position={{ x: 16, y: 84 }}
                  draggable={false}
                  shape="pill"
                  className="border-border bg-popover text-popover-foreground shadow-none"
                >
                  <Flow.Handle id="next" position="right" />
                  <Flow.NodeContent className="px-3 py-2">
                    <Flow.NodeTitle className="text-xs">Wire Entry</Flow.NodeTitle>
                  </Flow.NodeContent>
                </Flow.Node>

                <Flow.Node
                  id="p_watch"
                  position={{ x: 155, y: 68 }}
                  draggable={false}
                  className="w-40 border-border bg-popover text-popover-foreground shadow-none"
                >
                  <Flow.Handle id="in" position="left" />
                  <Flow.Handle id="true" position="right" offset={0.33} />
                  <Flow.Handle id="false" position="right" offset={0.68} />
                  <Flow.NodeHeader className="px-3 py-1.5">
                    <Flow.NodeTitle className="text-xs">Watchlist</Flow.NodeTitle>
                  </Flow.NodeHeader>
                  <Flow.NodeContent className="px-3 py-1.5">
                    <Flow.NodeDescription className="font-mono text-[11px] text-muted-foreground">
                      sanction == true
                    </Flow.NodeDescription>
                  </Flow.NodeContent>
                </Flow.Node>

                <Flow.Node
                  id="p_cap"
                  position={{ x: 365, y: 112 }}
                  draggable={false}
                  className="w-36 border-border bg-popover text-popover-foreground shadow-none"
                >
                  <Flow.Handle id="in" position="left" />
                  <Flow.Handle id="true" position="right" offset={0.33} />
                  <Flow.Handle id="false" position="right" offset={0.68} />
                  <Flow.NodeHeader className="px-3 py-1.5">
                    <Flow.NodeTitle className="text-xs">Wire Cap</Flow.NodeTitle>
                  </Flow.NodeHeader>
                  <Flow.NodeContent className="px-3 py-1.5">
                    <Flow.NodeDescription className="font-mono text-[11px] text-muted-foreground">
                      usd &gt;= 50000
                    </Flow.NodeDescription>
                  </Flow.NodeContent>
                </Flow.Node>

                <Flow.Node
                  id="p_block"
                  position={{ x: 375, y: 14 }}
                  draggable={false}
                  className="border-border bg-popover text-popover-foreground shadow-none"
                >
                  <Flow.Handle id="in" position="left" />
                  <Flow.NodeContent className="px-3 py-1.5">
                    <Flow.NodeBadge color="destructive">BLOCK</Flow.NodeBadge>
                  </Flow.NodeContent>
                </Flow.Node>

                <Flow.Node
                  id="p_hold"
                  position={{ x: 560, y: 74 }}
                  draggable={false}
                  className="border-border bg-popover text-popover-foreground shadow-none"
                >
                  <Flow.Handle id="in" position="left" />
                  <Flow.NodeContent className="px-3 py-1.5">
                    <Flow.NodeBadge color="warning">HOLD</Flow.NodeBadge>
                  </Flow.NodeContent>
                </Flow.Node>

                <Flow.Node
                  id="p_clear"
                  position={{ x: 560, y: 146 }}
                  draggable={false}
                  className="border-border bg-popover text-popover-foreground shadow-none"
                >
                  <Flow.Handle id="in" position="left" />
                  <Flow.NodeContent className="px-3 py-1.5">
                    <Flow.NodeBadge color="success">CLEAR</Flow.NodeBadge>
                  </Flow.NodeContent>
                </Flow.Node>

                <Flow.Edge
                  from="p_start.next"
                  to="p_watch.in"
                  color={isEdgeActive('ingress-watchlist') ? 'primary' : undefined}
                  animated={isEdgeActive('ingress-watchlist')}
                />
                <Flow.Edge
                  from="p_watch.true"
                  to="p_block.in"
                  label="TRUE"
                  color={isEdgeActive('watchlist-block') ? 'destructive' : undefined}
                  animated={isEdgeActive('watchlist-block')}
                />
                <Flow.Edge
                  from="p_watch.false"
                  to="p_cap.in"
                  label="FALSE"
                  color={isEdgeActive('watchlist-cap') ? 'success' : undefined}
                  animated={isEdgeActive('watchlist-cap')}
                />
                <Flow.Edge
                  from="p_cap.true"
                  to="p_hold.in"
                  label="TRUE"
                  color={isEdgeActive('cap-hold') ? 'warning' : undefined}
                  animated={isEdgeActive('cap-hold')}
                />
                <Flow.Edge
                  from="p_cap.false"
                  to="p_clear.in"
                  label="FALSE"
                  color={isEdgeActive('cap-clear') ? 'success' : undefined}
                  animated={isEdgeActive('cap-clear')}
                />
              </Flow>
            </Card.Content>
          </Card>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              One-Click Demo Personas (Pre-Seeded MongoDB Accounts)
            </span>
            <div className="grid gap-3 sm:grid-cols-3">
              {DEMO_ACCOUNTS.map((acct) => {
                const Icon = acct.icon;
                return (
                  <motion.button
                    key={acct.email}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.985 }}
                    onClick={() => handleDemoSignIn(acct.email, acct.pass)}
                    disabled={submitting}
                    className="flex flex-col items-start justify-between rounded-2xl border border-border bg-card p-3.5 text-left transition-colors hover:border-foreground/25 hover:bg-surface disabled:opacity-50"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <Badge variant={acct.badgeVariant} size="sm">
                        {acct.role}
                      </Badge>
                      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                    </div>
                    <div className="mt-2.5">
                      <div className="text-sm font-semibold text-foreground">{acct.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">{acct.email}</div>
                    </div>
                    <div className="mt-2 flex items-center gap-1 text-xs font-medium text-foreground">
                      <span>Sign in as {acct.role}</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>

        <Card className="rounded-2xl border-border bg-card shadow-none">
          <Card.Header>
            <Card.Title className="flex items-center gap-2 text-lg">
              <KeyRound className="size-4 text-success" aria-hidden="true" />
              Operator Authentication
            </Card.Title>
            <Card.Description>
              Sign in with your organization credentials or create a reviewer account.
            </Card.Description>
          </Card.Header>

          <Card.Content>
            <Tabs
              value={mode}
              onValueChange={(v) => {
                setMode(v as 'login' | 'register');
                setErrorMsg(null);
              }}
              variant="segmented"
            >
              <Tabs.List className="w-full bg-surface">
                <Tabs.Trigger value="login" className="flex-1">
                  Sign In
                </Tabs.Trigger>
                <Tabs.Trigger value="register" className="flex-1">
                  Register Reviewer
                </Tabs.Trigger>
              </Tabs.List>
            </Tabs>

            {errorMsg && (
              <div className="mt-4">
                <Alert tone="destructive" variant="plain">
                  <Alert.Icon />
                  <Alert.Title>Authentication failed</Alert.Title>
                  <Alert.Description>{errorMsg}</Alert.Description>
                </Alert>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
              {mode === 'register' && (
                <>
                  <Field name="name">
                    <Field.Label required>Full Name</Field.Label>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Mehta"
                      required
                    />
                  </Field>
                  <Field name="department">
                    <Field.Label>Department</Field.Label>
                    <Input
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="Compliance Engineering"
                    />
                  </Field>
                </>
              )}

              <Field name="email">
                <Field.Label required>Work Email</Field.Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@ennorm.io"
                  required
                />
              </Field>

              <Field name="password">
                <Field.Label required>Password</Field.Label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                />
              </Field>

              <Button
                type="submit"
                loading={submitting}
                shape="pill"
                size="lg"
                className="mt-2 w-full"
              >
                {mode === 'login' ? 'Sign In to Workspace' : 'Create Account & Sign In'}
              </Button>
            </form>
          </Card.Content>
        </Card>
      </div>
    </div>
  );
}
