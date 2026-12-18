import type { Task } from '@deltask/shared';
import { AlarmClock, CheckCircle2, CircleDashed, Flame, ListTodo, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { EmptyState, ErrorState } from '@/components/common/States';
import { PriorityBadge } from '@/components/common/TaskBadges';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useAuth } from '@/features/auth/AuthContext';
import {
  useActivity,
  useDashboardSummary,
  useProductivity,
  useUpcoming,
  type Range,
} from '@/features/dashboard/api';
import { PriorityBars } from '@/features/dashboard/PriorityBars';
import { ProductivityChart } from '@/features/dashboard/ProductivityChart';
import { HistoryItem } from '@/features/tasks/TaskHistoryTimeline';
import { TaskDue } from '@/features/tasks/TaskDue';
import { useTaskDialogs } from '@/features/tasks/useTaskDialogs';

function greeting(timeZone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(
      new Date(),
    ),
  );
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function DashboardPage() {
  const { user } = useAuth();
  const summary = useDashboardSummary();
  const { actions, dialogs } = useTaskDialogs();
  if (!user) return null;
  const firstName = user.name.split(' ')[0];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={`${greeting(user.timezone)}, ${firstName}`}
        description="O resumo das suas tarefas, com números reais."
        actions={
          <Button onClick={() => actions.create()}>
            <Plus /> Nova tarefa
          </Button>
        }
      />

      {summary.isError ? (
        <ErrorState
          message="Não foi possível carregar o resumo."
          onRetry={() => void summary.refetch()}
        />
      ) : summary.isPending ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : summary.data.total === 0 ? (
        <EmptyState
          title="Nenhuma tarefa ainda"
          description="Crie a primeira tarefa e os indicadores começam a aparecer aqui."
          action={
            <Button onClick={() => actions.create()}>
              <Plus /> Criar tarefa
            </Button>
          }
        />
      ) : (
        <>
          <section aria-label="Totais" className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <StatCard label="Total" value={summary.data.total} icon={<ListTodo />} />
            <StatCard label="Pendentes" value={summary.data.pending} icon={<Flame />} />
            <StatCard
              label="Em andamento"
              value={summary.data.inProgress}
              icon={<CircleDashed />}
            />
            <StatCard
              label="Concluídas"
              value={summary.data.completed}
              icon={<CheckCircle2 />}
              tone="success"
            />
            <StatCard
              label="Atrasadas"
              value={summary.data.overdue}
              icon={<AlarmClock />}
              tone={summary.data.overdue > 0 ? 'danger' : 'default'}
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
            <ProductivityCard />
            <Card>
              <CardHeader>
                <CardTitle>Prioridades em aberto</CardTitle>
                <CardDescription>Pendentes e em andamento.</CardDescription>
              </CardHeader>
              <CardContent>
                <PriorityBars data={summary.data.byPriority} />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <UpcomingCard onOpen={actions.open} />
            <ActivityCard />
          </div>
        </>
      )}
      {dialogs}
    </div>
  );
}

function ProductivityCard() {
  const [range, setRange] = useState<Range>('7d');
  const productivity = useProductivity(range);
  const data = productivity.data;
  const total = data?.completedPerDay.reduce((sum, d) => sum + d.count, 0) ?? 0;
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <CardTitle>Produtividade</CardTitle>
          <CardDescription>Tarefas concluídas por dia, no seu fuso.</CardDescription>
        </div>
        <SegmentedControl<Range>
          label="Período"
          value={range}
          onValueChange={setRange}
          options={[
            { value: '7d', label: '7 dias' },
            { value: '30d', label: '30 dias' },
          ]}
        />
      </CardHeader>
      <CardContent className="grid gap-5">
        {productivity.isError ? (
          <ErrorState onRetry={() => void productivity.refetch()} />
        ) : !data ? (
          <Skeleton className="h-48" />
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-3">
              <Metric label="Concluídas" value={String(total)} />
              <Metric
                label="No prazo"
                value={data.onTimeRate === null ? '—' : `${Math.round(data.onTimeRate * 100)}%`}
                hint={data.onTimeRate === null ? 'Sem tarefas com prazo concluídas' : undefined}
              />
              <Metric
                label="Sequência"
                value={`${data.streakDays} ${data.streakDays === 1 ? 'dia' : 'dias'}`}
              />
            </dl>
            <ProductivityChart data={data.completedPerDay} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="grid gap-0.5" title={hint}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular font-display text-xl font-bold">{value}</dd>
    </div>
  );
}

function UpcomingCard({ onOpen }: { onOpen: (task: Task) => void }) {
  const upcoming = useUpcoming();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Próximos prazos</CardTitle>
        <CardDescription>Abertas que vencem nos próximos 7 dias.</CardDescription>
      </CardHeader>
      <CardContent>
        {upcoming.isError ? (
          <ErrorState onRetry={() => void upcoming.refetch()} />
        ) : !upcoming.data ? (
          <Skeleton className="h-32" />
        ) : upcoming.data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nada vence nos próximos 7 dias.</p>
        ) : (
          <ul className="grid gap-1">
            {upcoming.data.items.map((task) => (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={() => onOpen(task)}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-muted/50 focus-visible:shadow-glow focus-visible:outline-none"
                >
                  <span className="grid min-w-0 gap-1">
                    <span className="truncate text-sm font-medium">{task.title}</span>
                    <TaskDue task={task} className="text-xs" />
                  </span>
                  <PriorityBadge priority={task.priority} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function ActivityCard() {
  const activity = useActivity();
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div className="grid gap-1">
          <CardTitle>Atividade recente</CardTitle>
          <CardDescription>As últimas alterações nas suas tarefas.</CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/history">Ver tudo</Link>
        </Button>
      </CardHeader>
      <CardContent>
        {activity.isError ? (
          <ErrorState onRetry={() => void activity.refetch()} />
        ) : !activity.data ? (
          <Skeleton className="h-32" />
        ) : activity.data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma atividade ainda.</p>
        ) : (
          <ol className="ml-2 grid gap-3 border-l border-border pl-4">
            {activity.data.items.map((item) => (
              <HistoryItem key={item.id} entry={item} title={item.taskTitle} />
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
