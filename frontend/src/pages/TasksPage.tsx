import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState } from '@/components/common/States';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { tasksApi, type TaskListParams } from '@/features/tasks/api';
import { toast } from '@/components/ui/Toaster';
import { Pagination } from '@/features/tasks/Pagination';
import { useTaskList } from '@/features/tasks/queries';
import { TaskFilters } from '@/features/tasks/TaskFilters';
import { TaskList } from '@/features/tasks/TaskList';
import { useTaskDialogs } from '@/features/tasks/useTaskDialogs';
import { ApiError } from '@/lib/apiClient';

const FILTER_KEYS = ['status', 'priority', 'overdue', 'q', 'sort', 'page'] as const;
const PAGE_SIZE = '20';

export function TasksPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const params = useMemo(() => {
    const result: TaskListParams = { pageSize: PAGE_SIZE };
    for (const key of FILTER_KEYS) {
      const value = searchParams.get(key);
      if (value) Object.assign(result, { [key]: value });
    }
    return result;
  }, [searchParams]);

  const update = useCallback(
    (patch: Partial<TaskListParams>) =>
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          // Mudar um filtro volta para a primeira página.
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      ),
    [setSearchParams],
  );

  const list = useTaskList(params);
  const { actions, dialogs } = useTaskDialogs();

  // `?task=<id>` abre o detalhe (links dos chips do assistente).
  const linkedTask = searchParams.get('task');
  const openTask = actions.open;
  useEffect(() => {
    if (!linkedTask) return;
    tasksApi
      .get(linkedTask)
      .then(openTask)
      .catch(() => toast.error('Essa tarefa não existe mais.'));
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('task');
        return next;
      },
      { replace: true },
    );
  }, [linkedTask, openTask, setSearchParams]);
  const filtered = Boolean(params.q || params.status || params.priority || params.overdue);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Tarefas"
        description="Tudo o que você precisa fazer, com filtros e busca."
        actions={
          <Button onClick={() => actions.create()}>
            <Plus /> Nova tarefa
          </Button>
        }
      />
      <TaskFilters params={params} onChange={update} />

      {list.isPending ? (
        <div className="grid gap-2" aria-busy="true" aria-label="Carregando tarefas">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState
          message="Não foi possível carregar as tarefas."
          requestId={list.error instanceof ApiError ? list.error.problem?.requestId : undefined}
          onRetry={() => void list.refetch()}
        />
      ) : list.data.items.length === 0 ? (
        filtered ? (
          <EmptyState
            title="Nenhuma tarefa encontrada"
            description="Tente outros filtros ou limpe a busca."
          />
        ) : (
          <EmptyState
            title="Nenhuma tarefa ainda"
            description="Crie a primeira e acompanhe tudo por aqui, no Kanban e no calendário."
            action={
              <Button onClick={() => actions.create()}>
                <Plus /> Criar tarefa
              </Button>
            }
          />
        )
      ) : (
        <>
          <TaskList
            tasks={list.data.items}
            onOpen={actions.open}
            onEdit={actions.edit}
            onDelete={actions.remove}
          />
          <Pagination
            page={list.data.page}
            pageSize={list.data.pageSize}
            total={list.data.total}
            onPageChange={(page) => update({ page: String(page) })}
          />
        </>
      )}
      {dialogs}
    </div>
  );
}
