import type { Notification, NotificationPage } from '@deltask/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, Bell, Bot, CheckCheck, CircleCheck, Clock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { api } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { timeAgo } from './timeAgo';

const KEY = ['notifications', 'bell'] as const;
/** RF-NOTIF-03: polling a cada 60 s (ADR-010). */
const POLL_MS = 60_000;

const ICON: Record<Notification['type'], typeof Bell> = {
  DUE_SOON: Clock,
  OVERDUE: AlarmClock,
  COMPLETED: CircleCheck,
  AGENT_ACTION: Bot,
};

export function NotificationBell() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: KEY,
    queryFn: () => api.get<NotificationPage>('/notifications?pageSize=15'),
    refetchInterval: POLL_MS,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] });
  const markRead = useMutation({
    mutationFn: (id: string) => api.post<void>(`/notifications/${id}/read`),
    onSettled: refresh,
  });
  const markAll = useMutation({
    mutationFn: () => api.post<void>('/notifications/read-all'),
    onSettled: refresh,
  });

  const unread = query.data?.unreadCount ?? 0;
  const items = query.data?.items ?? [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? `Notificações: ${unread} não lidas` : 'Notificações'}
        >
          <Bell />
          {unread > 0 && (
            <span className="tabular absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#dc2626] px-1 text-[10px] font-bold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))]">
        <div className="flex items-center justify-between gap-2">
          <DropdownMenuLabel>Notificações</DropdownMenuLabel>
          {unread > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={(event) => {
                event.preventDefault();
                markAll.mutate();
              }}
            >
              <CheckCheck /> Marcar todas como lidas
            </Button>
          )}
        </div>
        <DropdownMenuSeparator />
        {query.isError ? (
          <p className="px-2 py-4 text-sm text-muted-foreground">Não foi possível carregar.</p>
        ) : items.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">
            {query.isPending ? 'Carregando…' : 'Nenhuma notificação.'}
          </p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {items.map((item) => {
              const Icon = ICON[item.type];
              return (
                <DropdownMenuItem
                  key={item.id}
                  className="items-start gap-3 py-2"
                  onSelect={(event) => {
                    event.preventDefault();
                    if (!item.readAt) markRead.mutate(item.id);
                  }}
                >
                  <Icon
                    className={cn(
                      'mt-0.5',
                      item.type === 'OVERDUE' ? 'text-danger' : 'text-muted-foreground',
                    )}
                    aria-hidden
                  />
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className={cn('text-sm', !item.readAt && 'font-medium')}>
                      {item.title}
                    </span>
                    <span className="text-xs text-muted-foreground">{timeAgo(item.createdAt)}</span>
                  </span>
                  {!item.readAt && (
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent">
                      <span className="sr-only">Não lida</span>
                    </span>
                  )}
                </DropdownMenuItem>
              );
            })}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
