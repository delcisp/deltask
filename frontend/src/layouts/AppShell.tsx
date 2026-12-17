import {
  Bot,
  CalendarDays,
  History,
  KanbanSquare,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Logo } from '@/components/common/Logo';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { AssistantLauncher, AssistantPanelProvider } from '@/features/assistant/AssistantPanel';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { useAuth } from '@/features/auth/AuthContext';
import { useSyncThemeWithProfile, useSaveTheme } from '@/features/settings/useSettings';
import { cn } from '@/lib/cn';

type NavItem = { to: string; label: string; icon: typeof ListTodo; available: boolean };

// Itens das próximas fases aparecem desabilitados, sem dados de mentira.
const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, available: true },
  { to: '/tasks', label: 'Tarefas', icon: ListTodo, available: true },
  { to: '/kanban', label: 'Kanban', icon: KanbanSquare, available: true },
  { to: '/calendar', label: 'Calendário', icon: CalendarDays, available: true },
  { to: '/assistant', label: 'Assistente', icon: Bot, available: true },
  { to: '/history', label: 'Histórico', icon: History, available: true },
  { to: '/settings', label: 'Configurações', icon: Settings, available: true },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const saveTheme = useSaveTheme();
  useSyncThemeWithProfile();

  return (
    <AssistantPanelProvider>
      <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
        >
          Pular para o conteúdo
        </a>

        {mobileOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/50 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
        )}

        <aside
          id="sidebar"
          className={cn(
            'fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col border-r border-border bg-surface px-3 py-5 transition-transform duration-300 ease-out lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0',
            mobileOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <div className="mb-8 flex items-center justify-between px-2">
            <Logo />
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(false)}
              aria-label="Fechar menu"
            >
              <X />
            </Button>
          </div>
          <nav aria-label="Principal" className="grid gap-1" onClick={() => setMobileOpen(false)}>
            {NAV.map(({ to, label, icon: Icon, available }) =>
              available ? (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-accent-soft text-accent'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )
                  }
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                </NavLink>
              ) : (
                <span
                  key={to}
                  aria-disabled
                  className="flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground/60"
                >
                  <Icon className="size-4" aria-hidden />
                  {label}
                  <Badge className="ml-auto">Em breve</Badge>
                </span>
              ),
            )}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-background/85 px-4 backdrop-blur sm:px-6">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu"
              aria-controls="sidebar"
              aria-expanded={mobileOpen}
            >
              <Menu />
            </Button>
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell />
              <ThemeToggle onChange={(theme) => saveTheme.mutate(theme)} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="gap-2 px-2">
                    {/* Nome acessível = texto visível + "menu da conta" (WCAG 2.5.3). */}
                    <Avatar name={user?.name ?? ''} />
                    <span className="hidden max-w-36 truncate text-sm sm:inline">{user?.name}</span>
                    <span className="sr-only">Menu da conta</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel className="truncate">{user?.email}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <NavLink to="/settings">
                      <Settings /> Configurações
                    </NavLink>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void logout()}>
                    <LogOut /> Sair
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main id="conteudo" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
            <Outlet />
          </main>
        </div>
        <AssistantLauncher />
      </div>
    </AssistantPanelProvider>
  );
}
