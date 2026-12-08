import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ChevronDown,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  Scale,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { Avatar } from '@/components/panelui/avatar';
import { Badge } from '@/components/panelui/badge';
import { Button } from '@/components/panelui/button';
import { Menu } from '@/components/panelui/menu';
import { NavRail } from '@/components/panelui/nav-rail';
import { useToast } from '@/components/panelui/toast';
import { useAuth } from '@/lib/auth-context';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/studio', label: 'Policy Studio', icon: Workflow },
  { to: '/drift', label: 'Drift Lab', icon: GitCompareArrows },
  { to: '/audit', label: 'Audit & Escalations', icon: Scale },
  { to: '/governance', label: 'Governance', icon: ShieldCheck },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const handleLogout = async () => {
    await logout();
    toast.add({
      title: 'Signed out',
      description: 'Your Express session has been terminated.',
      type: 'info',
    });
    navigate('/login');
  };

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    ) || NAV_ITEMS[0];

  const roleBadgeVariant =
    user?.role === 'admin' ? 'info' : user?.role === 'architect' ? 'success' : 'warning';

  return (
    <NavRail.Provider storageKey="rulecanvas-nav-collapsed" className="min-h-dvh bg-[#F2F8F5] text-[#18221D]">
      <NavRail aria-label="RuleCanvas navigation" variant="solid" className="border-e border-[#E4EBE6] bg-white">
        <NavRail.Header>
          <NavRail.Brand
            render={<Link to="/" />}
            icon={
              <span className="flex size-7 items-center justify-center rounded-lg bg-[#18221D] text-[#30C777]">
                <Activity className="size-4" aria-hidden="true" />
              </span>
            }
          >
            RuleCanvas
          </NavRail.Brand>
          <NavRail.Trigger />
        </NavRail.Header>

        <NavRail.Content>
          <NavRail.Group label="Policy Platform">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active =
                to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);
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
                    className="h-auto w-full justify-start gap-2.5 rounded-xl px-2 py-1.5 text-left"
                  />
                }
              >
                <Avatar name={user.name} size="xs" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#18221D]">
                  {user.name}
                </span>
                <ChevronDown className="size-3.5 shrink-0 text-[#748078]" aria-hidden="true" />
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
                  Sign Out
                </Menu.Item>
              </Menu.Content>
            </Menu>
          )}
        </NavRail.Footer>
      </NavRail>

      <NavRail.Inset className="min-w-0 bg-[#F2F8F5]">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E4EBE6] bg-[#F2F8F5] px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <NavRail.Trigger className="md:hidden" />
            <span className="text-sm font-semibold text-[#18221D]">{currentNav.label}</span>
            <Badge variant="outline" size="sm" className="font-mono">
              ENNORM
            </Badge>
          </div>

          {user && (
            <Menu>
              <Menu.Trigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    shape="pill"
                    className="gap-2 border-[#E4EBE6] bg-white ps-1.5 pe-3 text-[#18221D]"
                  />
                }
              >
                <Avatar name={user.name} size="xs" />
                <span className="text-xs font-medium">{user.name}</span>
                <ChevronDown className="size-3.5 text-[#748078]" aria-hidden="true" />
              </Menu.Trigger>
              <Menu.Content align="end">
                <Menu.Group>
                  <Menu.GroupLabel>{user.email}</Menu.GroupLabel>
                  <Menu.Item disabled>
                    Permission
                    <Badge variant={roleBadgeVariant} size="sm" className="ms-auto capitalize">
                      {user.role}
                    </Badge>
                  </Menu.Item>
                </Menu.Group>
                <Menu.Separator />
                <Menu.Item variant="destructive" onClick={handleLogout}>
                  <LogOut />
                  Sign Out
                </Menu.Item>
              </Menu.Content>
            </Menu>
          )}
        </header>

        <div className="mx-auto max-w-[1380px] px-4 py-6 sm:px-6">{children}</div>
      </NavRail.Inset>
    </NavRail.Provider>
  );
}
