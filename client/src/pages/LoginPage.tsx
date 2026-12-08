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
    summary: 'Full governance, RBAC administration, compile, publish, and adjudication',
    icon: ShieldCheck,
  },
  {
    role: 'Architect',
    badgeVariant: 'success' as const,
    name: 'Marcus Chen',
    email: 'architect@ennorm.io',
    pass: 'Architect@123',
    summary: 'Author Policy Graphs, run 4-Point Safety Checker, publish, and simulate drift',
    icon: Workflow,
  },
  {
    role: 'Reviewer',
    badgeVariant: 'warning' as const,
    name: 'Priya Nair',
    email: 'reviewer@ennorm.io',
    pass: 'Reviewer@123',
    summary: 'Inspect rule traces and adjudicate Escalation Review Queue cases',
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
          title: `Signed in as ${user.name}`,
          description: `Active role: ${user.role}`,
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
    <div className="min-h-dvh bg-[#F2F8F5] px-4 py-8 text-[#18221D] sm:px-6 lg:py-10">
      <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1.15fr_0.95fr] lg:items-start">
        {/* Left: Product Positioning, Interactive PanelUI Flow Preview & Quick Role Access */}
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-[#18221D] text-[#30C777]">
              <Activity className="size-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold text-[#18221D]">
                  RuleCanvas by ENNORM
                </h1>
                <Badge variant="success" size="sm" dot="pulse">
                  Deterministic Engine
                </Badge>
              </div>
              <p className="text-sm text-[#748078]">
                Decision Automation Compiler & Policy Governance Console
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold text-[#18221D]">
              Compile, verify, and govern enterprise decision policies with zero guesswork.
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-[#748078]">
              Every policy graph passes a 4-point static safety check, freezes under a canonical
              SHA-256 version fingerprint, replays against historical receipts in shadow mode, and
              routes escalations to human reviewers.
            </p>
          </div>

          {/* Interactive PanelUI Flow Preview Card */}
          <Card size="sm" className="rounded-2xl border-[#E4EBE6] bg-white shadow-none">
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
                fitViewPadding={24}
                panOnDrag={false}
                zoomOnPinch={false}
                className="h-56 rounded-xl border-[#E4EBE6] bg-[#F2F8F5]"
              >
                <Flow.Background variant="dots" gap={20} />

                <Flow.Node
                  id="p_start"
                  position={{ x: 16, y: 84 }}
                  draggable={false}
                  shape="pill"
                  className="border-[#E4EBE6] bg-white shadow-none"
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
                  className="w-40 border-[#E4EBE6] bg-white shadow-none"
                >
                  <Flow.Handle id="in" position="left" />
                  <Flow.Handle id="true" position="right" offset={0.33} />
                  <Flow.Handle id="false" position="right" offset={0.68} />
                  <Flow.NodeHeader className="px-3 py-1.5">
                    <Flow.NodeTitle className="text-xs">Watchlist</Flow.NodeTitle>
                  </Flow.NodeHeader>
                  <Flow.NodeContent className="px-3 py-1.5">
                    <Flow.NodeDescription className="font-mono text-[11px]">
                      sanction == true
                    </Flow.NodeDescription>
                  </Flow.NodeContent>
                </Flow.Node>

                <Flow.Node
                  id="p_cap"
                  position={{ x: 365, y: 112 }}
                  draggable={false}
                  className="w-36 border-[#E4EBE6] bg-white shadow-none"
                >
                  <Flow.Handle id="in" position="left" />
                  <Flow.Handle id="true" position="right" offset={0.33} />
                  <Flow.Handle id="false" position="right" offset={0.68} />
                  <Flow.NodeHeader className="px-3 py-1.5">
                    <Flow.NodeTitle className="text-xs">Wire Cap</Flow.NodeTitle>
                  </Flow.NodeHeader>
                  <Flow.NodeContent className="px-3 py-1.5">
                    <Flow.NodeDescription className="font-mono text-[11px]">
                      usd &gt;= 50000
                    </Flow.NodeDescription>
                  </Flow.NodeContent>
                </Flow.Node>

                <Flow.Node
                  id="p_block"
                  position={{ x: 375, y: 14 }}
                  draggable={false}
                  className="border-[#E4EBE6] bg-white shadow-none"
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
                  className="border-[#E4EBE6] bg-white shadow-none"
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
                  className="border-[#E4EBE6] bg-white shadow-none"
                >
                  <Flow.Handle id="in" position="left" />
                  <Flow.NodeContent className="px-3 py-1.5">
                    <Flow.NodeBadge color="success">CLEAR</Flow.NodeBadge>
                  </Flow.NodeContent>
                </Flow.Node>

                <Flow.Edge
                  from="p_start.next"
                  to="p_watch.in"
                  variant="smoothstep"
                  arrow
                  animated={isEdgeActive('ingress-watchlist')}
                  color={isEdgeActive('ingress-watchlist') ? 'primary' : undefined}
                />
                <Flow.Edge
                  from="p_watch.true"
                  to="p_block.in"
                  variant="smoothstep"
                  arrow
                  animated={isEdgeActive('watchlist-block')}
                  color={isEdgeActive('watchlist-block') ? 'destructive' : undefined}
                />
                <Flow.Edge
                  from="p_watch.false"
                  to="p_cap.in"
                  variant="smoothstep"
                  arrow
                  animated={isEdgeActive('watchlist-cap')}
                  color={isEdgeActive('watchlist-cap') ? 'primary' : undefined}
                />
                <Flow.Edge
                  from="p_cap.true"
                  to="p_hold.in"
                  variant="smoothstep"
                  arrow
                  animated={isEdgeActive('cap-hold')}
                  color={isEdgeActive('cap-hold') ? 'warning' : undefined}
                />
                <Flow.Edge
                  from="p_cap.false"
                  to="p_clear.in"
                  variant="smoothstep"
                  arrow
                  animated={isEdgeActive('cap-clear')}
                  color={isEdgeActive('cap-clear') ? 'success' : undefined}
                />
              </Flow>
            </Card.Content>
          </Card>

          <div className="flex flex-col gap-2.5">
            <p className="text-xs font-medium text-[#748078]">
              One-click workspace access (Express Session + Passport + JWT)
            </p>
            <div className="grid gap-2.5">
              {DEMO_ACCOUNTS.map((acct, index) => {
                const Icon = acct.icon;
                return (
                  <motion.button
                    key={acct.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoSignIn(acct.email, acct.pass)}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.25,
                      delay: index * 0.05,
                      ease: [0.23, 1, 0.32, 1],
                    }}
                    whileTap={{ scale: 0.985 }}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#E4EBE6] bg-white p-3.5 text-left transition-colors duration-150 hover:border-[#30C777] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#30C777] disabled:opacity-60"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#F2F8F5] text-[#18221D]">
                        <Icon className="size-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#18221D]">{acct.name}</span>
                          <Badge variant={acct.badgeVariant} size="sm">
                            {acct.role}
                          </Badge>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#748078]">{acct.summary}</p>
                        <p className="mt-1 font-mono text-[11px] text-[#748078]">
                          {acct.email}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="size-4 shrink-0 text-[#748078]" aria-hidden="true" />
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Auth Card */}
        <Card className="rounded-2xl border-[#E4EBE6] bg-white shadow-none lg:sticky lg:top-8">
          <Card.Header>
            <Card.Title className="flex items-center gap-2 text-lg">
              <KeyRound className="size-4 text-[#30C777]" aria-hidden="true" />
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
              <Tabs.List className="w-full bg-[#F2F8F5]">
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
                className="mt-2 w-full bg-[#18221D] text-white hover:bg-[#27362E]"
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
