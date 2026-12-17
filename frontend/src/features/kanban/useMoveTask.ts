import type { Task, TaskPage, TaskStatus } from '@deltask/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/Toaster';
import { errorMessage } from '@/features/settings/useSettings';
import { tasksApi, type TaskListParams } from '@/features/tasks/api';
import { taskKeys } from '@/features/tasks/queries';
import { COLUMN_LIMIT } from './constants';

export const columnParams = (status: TaskStatus): TaskListParams => ({
  status,
  sort: 'position:asc',
  pageSize: String(COLUMN_LIMIT),
});

type MoveInput = {
  task: Task;
  to: TaskStatus;
  /** Posição mostrada na hora. */
  position: number;
  /** Se falso, o servidor põe no fim real da coluna (que pode ter cartões não carregados). */
  sendPosition: boolean;
};

/**
 * Move um cartão com atualização otimista: cancela buscas em voo, guarda as colunas, aplica a
 * mudança e, se o servidor recusar, devolve o que estava antes.
 */
export function useMoveTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ task, to, position, sendPosition }: MoveInput) =>
      tasksApi.changeStatus(task.id, { status: to, ...(sendPosition && { position }) }),
    onMutate: async ({ task, to, position }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.all });
      const fromKey = taskKeys.list(columnParams(task.status));
      const toKey = taskKeys.list(columnParams(to));
      const snapshot = [
        [fromKey, queryClient.getQueryData<TaskPage>(fromKey)],
        [toKey, queryClient.getQueryData<TaskPage>(toKey)],
      ] as const;
      const sameColumn = task.status === to;
      queryClient.setQueryData<TaskPage>(
        fromKey,
        (page) =>
          page && {
            ...page,
            items: page.items.filter((t) => t.id !== task.id),
            total: page.total - (sameColumn ? 0 : 1),
          },
      );
      queryClient.setQueryData<TaskPage>(
        toKey,
        (page) =>
          page && {
            ...page,
            items: [
              ...page.items.filter((t) => t.id !== task.id),
              { ...task, status: to, position },
            ].sort((a, b) => a.position - b.position),
            total: page.total + (sameColumn ? 0 : 1),
          },
      );
      return { snapshot };
    },
    onError: (error, _input, context) => {
      context?.snapshot.forEach(([key, data]) => queryClient.setQueryData(key, data));
      toast.error(errorMessage(error, 'Não foi possível mover a tarefa.'));
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: taskKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['history'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]),
  });
}
