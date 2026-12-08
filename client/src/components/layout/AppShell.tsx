import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  Scale,
  Search,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { Avatar } from '@/components/panelui/avatar';
import { Badge } from '@/components/panelui/badge';
import { Button } from '@/components/panelui/button';
import { Command } from '@/components/panelui/command';
import { Menu } from '@/components/panelui/menu';
import { NavRail } from '@/components/panelui/nav-rail';
import { useToast } from '@/components/panelui/toast';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { Policy } from '@/lib/types';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, shortcut: ['G', 'O'] as const },
  { to: '/studio', label: 'Policy Studio', icon: Workflow, shortcut: ['G', 'S'] as const },
  { to: '/drift', label: 'Drift Lab', icon: GitCompareArrows, shortcut: ['G', 'D'] as const },
  { to: '/audit', label: 'Audit & Queue', icon: Scale, shortcut: ['G', 'A'] as const },
  { to: '/governance', label: 'Governance', icon: ShieldCheck, shortcut: ['G', 'G'] as const },
];

function isPathActive(pathname: string, itemPath: string): boolean {
  if (itemPath === '/') return pathname === '/';
  if (itemPath === '/studio' && pathname.endsWith('/studio')) return true;
  if (itemPath === '/drift' && pathname.endsWith('/drift')) return true;
  return pathname.startsWith(itemPath);
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [cmdOpen, setCmdOpen] = useState(false);
  const [policies, setPolicies] = useState<Policy[]>([]);

  useEffect(() => {
    let mounted = true;
    api.policies
      .list()
      .then((res) => {
        if (mounted) setPolicies(res.policies);
      })
      .catch(() => {
        // Policy quick-jumps remain optional on connectivity blips.
      });
    return () => {
      mounted = false;
    };
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    toast.add({
      title: 'Signed out',
      description: 'Express session closed.',
      type: 'info',
    });
    navigate('/login');
  };

  const currentNav =
    NAV_ITEMS.find((item) => isPathActive(location.pathname, item.to)) || NAV_ITEMS[0];

  const roleBadgeVariant =
    user?.role === 'admin' ? 'info' : user?.role === 'architect' ? 'success' : 'warning';

  return (
    <NavRail.Provider storageKey="rulecanvas-nav-collapsed" className="min-h-dvh bg-background text-foreground">
      <NavRail aria-label="RuleCanvas navigation" variant="tonal" className="border-e border-border bg-sidebar">
        <NavRail.Header>
          <NavRail.Brand
            render={<Link to="/" />}
            icon={
              <span className="flex size-7 items-center justify-center rounded-lg border border-border bg-surface text-foreground">
                <Activity className="size-4" aria-hidden="true" />
              </span>
            }
          >
            RuleCanvas
          </NavRail.Brand>
          <NavRail.Trigger />
        </NavRail.Header>

        <NavRail.Content>
          <NavRail.Group label="Workspace">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = isPathActive(location.pathname, to);
              return (
                <NavRail.Item
                  key={to}
                  render={<Link to={to} />}
                  active={active}
                  icon={<Icon />}
                  label={label}
                >
                  {label}
                </NavRail.Item>
              );
            })}
          </NavRail.Group>
        </NavRail.Content>

        <NavRail.Footer>
          {user && (
            <Menu>
              <Menu.Trigger
                render={
                  <Button
                    variant="ghost"
                    className="h-auto w-full justify-start gap-2.5 rounded-lg px-2 py-1.5 text-left"
                  />
                }
              >
                <Avatar name={user.name} size="xs" />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                  {user.name}
                </span>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Menu.Trigger>
              <Menu.Content side="top" align="start">
                <Menu.Group>
                  <Menu.GroupLabel>{user.email}</Menu.GroupLabel>
                  <Menu.Item disabled>
                    Role
                    <Badge variant={roleBadgeVariant} size="sm" className="ms-auto capitalize">
                      {user.role}
                    </Badge>
                  </Menu.Item>
                </Menu.Group>
                <Menu.Separator />
                <Menu.Item variant="destructive" onClick={handleLogout}>
                  <LogOut />
                  Sign out
                </Menu.Item>
              </Menu.Content>
            </Menu>
          )}
        </NavRail.Footer>
      </NavRail>

      <NavRail.Inset className="min-w-0 bg-background">
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-3 border-b border-border bg-background px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <NavRail.Trigger className="md:hidden" />
            <span className="truncate text-sm font-medium text-foreground">{currentNav.label}</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCmdOpen(true)}
              aria-label="Open command launcher"
              className="h-8 gap-2 rounded-lg border border-border bg-card px-2.5 text-xs font-normal text-muted-foreground hover:text-foreground"
            >
              <Search className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Search…</span>
              <kbd className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
            </Button>

            {user && (
              <Menu>
                <Menu.Trigger
                  render={
                    <Button
                      variant="secondary"
                      size="sm"
                      className="h-8 gap-2 rounded-lg border border-border bg-card ps-1.5 pe-2.5 text-foreground"
                    />
                  }
                >
                  <Avatar name={user.name} size="xs" />
                  <span className="hidden text-xs font-medium sm:inline">{user.name}</span>
                  <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                </Menu.Trigger>
                <Menu.Content align="end">
                  <Menu.Group>
                    <Menu.GroupLabel>{user.email}</Menu.GroupLabel>
                    <Menu.Item disabled>
                      Role
                      <Badge variant={roleBadgeVariant} size="sm" className="ms-auto capitalize">
                        {user.role}
                      </Badge>
                    </Menu.Item>
                  </Menu.Group>
                  <Menu.Separator />
                  <Menu.Item onClick={() => setCmdOpen(true)}>
                    <Search />
                    Command launcher
                  </Menu.Item>
                  <Menu.Item variant="destructive" onClick={handleLogout}>
                    <LogOut />
                    Sign out
                  </Menu.Item>
                </Menu.Content>
              </Menu>
            )}
          </div>
        </header>

        <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6">{children}</div>
      </NavRail.Inset>

      <Command.Dialog
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        hotkey="mod+k"
        label="RuleCanvas Command Launcher"
      >
        <Command variant="compact">
          <Command.Input placeholder="Jump to view, policy graph, or session action…" />
          <Command.List>
            <Command.Empty>No matching commands or policies.</Command.Empty>

            <Command.Group heading="Workspace">
              {NAV_ITEMS.map(({ to, label, icon: Icon, shortcut }) => (
                <Command.Item
                  key={to}
                  value={`nav-${label}`}
                  icon={<Icon />}
                  shortcut={[...shortcut]}
                  onSelect={() => navigate(to)}
                >
                  {label}
                </Command.Item>
              ))}
            </Command.Group>

            {policies.length > 0 && (
              <Command.Group heading="Policy Graphs">
                {policies.flatMap((policy) => [
                  <Command.Item
                    key={`studio-${policy._id}`}
                    value={`studio ${policy.name} ${policy.slug}`}
                    icon={<Workflow />}
                    subtitle={`Studio · v${policy.activeVersion}`}
                    onSelect={() => navigate(`/policies/${policy._id}/studio`)}
                  >
                    {policy.name}
                  </Command.Item>,
                  <Command.Item
                    key={`drift-${policy._id}`}
                    value={`drift ${policy.name} ${policy.slug}`}
                    icon={<GitCompareArrows />}
                    subtitle={`Drift Lab · ${policy.domain}`}
                    onSelect={() => navigate(`/policies/${policy._id}/drift`)}
                  >
                    Shadow drift · {policy.name}
                  </Command.Item>,
                ])}
              </Command.Group>
            )}

            <Command.Group heading="Session">
              <Command.Item
                value="sign out logout"
                icon={<LogOut />}
                subtitle={user?.email}
                onSelect={handleLogout}
              >
                Sign out
              </Command.Item>
            </Command.Group>
          </Command.List>
          <Command.Footer>
            <span className="text-muted-foreground">RuleCanvas</span>
            <Command.Keys keys={['Esc']} />
          </Command.Footer>
        </Command>
      </Command.Dialog>
    </NavRail.Provider>
  );
}
