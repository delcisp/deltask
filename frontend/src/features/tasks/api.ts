import type {
  CalendarResponse,
  ChangeTaskStatusInput,
  CreateTaskInput,
  Task,
  TaskHistoryEntry,
  TaskPage,
  UpdateTaskInput,
} from '@deltask/shared';
import { api } from '@/lib/apiClient';

/** Filtros como ficam na URL (strings), repassados à API. */
export type TaskListParams = Partial<{
  status: string;
  priority: string;
  overdue: 'true';
  q: string;
  sort: string;
  page: string;
  pageSize: string;
  dueFrom: string;
  dueTo: string;
}>;

export function toQueryString(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const tasksApi = {
  list: (params: TaskListParams) => api.get<TaskPage>(`/tasks${toQueryString(params)}`),
  get: (id: string) => api.get<Task>(`/tasks/${id}`),
  create: (input: CreateTaskInput) => api.post<Task>('/tasks', input),
  update: (id: string, input: UpdateTaskInput) => api.patch<Task>(`/tasks/${id}`, input),
  remove: (id: string) => api.delete<void>(`/tasks/${id}`),
  changeStatus: (id: string, input: ChangeTaskStatusInput) =>
    api.patch<Task>(`/tasks/${id}/status`, input),
  complete: (id: string) => api.post<Task>(`/tasks/${id}/complete`),
  history: (id: string) => api.get<{ items: TaskHistoryEntry[] }>(`/tasks/${id}/history`),
  calendar: (from: string, to: string) =>
    api.get<CalendarResponse>(`/calendar${toQueryString({ from, to })}`),
};
