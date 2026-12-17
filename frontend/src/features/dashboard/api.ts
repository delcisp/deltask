import type { ActivityItem, DashboardSummary, Productivity, Task } from '@deltask/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';

export type Range = '7d' | '30d';

export function useDashboardSummary() {
  return useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => api.get<DashboardSummary>('/dashboard/summary'),
  });
}

export function useProductivity(range: Range) {
  return useQuery({
    queryKey: ['dashboard', 'productivity', range],
    queryFn: () => api.get<Productivity>(`/dashboard/productivity?range=${range}`),
  });
}

export function useUpcoming() {
  return useQuery({
    queryKey: ['dashboard', 'upcoming'],
    queryFn: () => api.get<{ items: Task[] }>('/dashboard/upcoming'),
  });
}

export function useActivity() {
  return useQuery({
    queryKey: ['dashboard', 'activity'],
    queryFn: () => api.get<{ items: ActivityItem[] }>('/dashboard/activity'),
  });
}
