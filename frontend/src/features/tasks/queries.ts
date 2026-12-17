import type {
  ChangeTaskStatusInput,
  CreateTaskInput,
  Task,
  UpdateTaskInput,
} from '@deltask/shared';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { toast } from '@/components/ui/Toaster';
import { errorMessage } from '@/features/settings/useSettings';
import { tasksApi, type TaskListParams } from './api';

export const taskKeys = {
  all: ['tasks'] as const,
  list: (params: TaskListParams) => ['tasks', 'list', params] as const,
  detail: (id: string) => ['tasks', 'detail', id] as const,
  history: (id: string) => ['tasks', 'history', id] as const,
  calendar: (from: string, to: string) => ['tasks', 'calendar', from, to] as const,
};

export function useTaskList(params: TaskListParams) {
  return useQuery({
    queryKey: taskKeys.list(params),
    queryFn: () => tasksApi.list(params),
    placeholderData: keepPreviousData,
  });
}

export function useTaskHistory(id: string | null) {
  return useQuery({
    queryKey: taskKeys.history(id ?? ''),
    queryFn: () => tasksApi.history(id!),
    enabled: Boolean(id),
  });
}

/** Tudo que depende de tarefas: listas, calendário, dashboard, histórico e notificações. */
function useInvalidateTaskData() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: taskKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['history'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
}

export function useCreateTask() {
  const invalidate = useInvalidateTaskData();
  return useMutation({
    mutationFn: (input: CreateTaskInput) => tasksApi.create(input),
    onSuccess: async (task) => {
      await invalidate();
      toast.success(`Tarefa criada: ${task.title}`);
    },
  });
}

export function useUpdateTask() {
  const invalidate = useInvalidateTaskData();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTaskInput }) =>
      tasksApi.update(id, input),
    onSuccess: async () => {
      await invalidate();
      toast.success('Tarefa atualizada');
    },
  });
}

export function useDeleteTask() {
  const invalidate = useInvalidateTaskData();
  return useMutation({
    mutationFn: (task: Task) => tasksApi.remove(task.id),
    onSuccess: async (_data, task) => {
      await invalidate();
      toast.success(`Tarefa excluída: ${task.title}`);
    },
    onError: (error) => toast.error(errorMessage(error, 'Não foi possível excluir a tarefa.')),
  });
}

/** Concluir ou reabrir com um clique. */
export function useToggleComplete() {
  const invalidate = useInvalidateTaskData();
  return useMutation({
    mutationFn: (task: Task) =>
      task.status === 'COMPLETED'
        ? tasksApi.update(task.id, { status: 'PENDING' })
        : tasksApi.complete(task.id),
    onSuccess: invalidate,
    onError: (error) => toast.error(errorMessage(error, 'Não foi possível mudar o status.')),
  });
}

export function useChangeStatus() {
  const invalidate = useInvalidateTaskData();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ChangeTaskStatusInput }) =>
      tasksApi.changeStatus(id, input),
    onSettled: invalidate,
    onError: (error) => toast.error(errorMessage(error, 'Não foi possível mover a tarefa.')),
  });
}
