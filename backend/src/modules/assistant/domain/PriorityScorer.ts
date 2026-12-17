import type { TaskPriority, TaskStatus } from '@deltask/shared';
import { addDays, dateInTimeZone } from '../../../shared/time.js';

export type ScorableTask = {
  id: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  /** Dia do vencimento no fuso do usuário. */
  dueDay: string | null;
  isOverdue: boolean;
};

export type PrioritySuggestion = {
  taskId: string;
  title: string;
  score: number;
  current: TaskPriority;
  suggested: TaskPriority;
  /** Motivo em template (RN-12): nunca vem do modelo. */
  reason: string;
};

const RANK: Record<TaskPriority, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, URGENT: 3 };
const WEIGHT: Record<TaskPriority, number> = { LOW: 0, MEDIUM: 10, HIGH: 25, URGENT: 40 };
export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  LOW: 'baixa',
  MEDIUM: 'média',
  HIGH: 'alta',
  URGENT: 'urgente',
};

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function maxPriority(a: TaskPriority, b: TaskPriority): TaskPriority {
  return RANK[a] >= RANK[b] ? a : b;
}

/**
 * Pontuação determinística (ai-agents.md §3, Priority Agent): atraso, proximidade do prazo,
 * prioridade atual e status. Só sugere subir a prioridade, nunca baixar uma escolha do usuário.
 */
export function scoreTask(task: ScorableTask, now: Date, timeZone: string): PrioritySuggestion {
  const today = dateInTimeZone(now, timeZone);
  let score = WEIGHT[task.priority] + (task.status === 'IN_PROGRESS' ? 5 : 0);
  let floor: TaskPriority = 'LOW';
  let why: string;

  if (task.dueDay === null) {
    why = 'não tem prazo';
  } else if (task.isOverdue) {
    const late = Math.max(1, daysBetween(task.dueDay, today));
    score += 100 + Math.min(late, 30) * 2;
    floor = 'URGENT';
    why = `está atrasada há ${late} ${late === 1 ? 'dia' : 'dias'}`;
  } else {
    const days = daysBetween(today, task.dueDay);
    if (days <= 0) {
      score += 80;
      floor = 'HIGH';
      why = 'vence hoje';
    } else if (days === 1) {
      score += 70;
      floor = 'HIGH';
      why = 'vence amanhã';
    } else if (days <= 3) {
      score += 50;
      floor = 'MEDIUM';
      why = `vence em ${days} dias`;
    } else if (days <= 7) {
      score += 30;
      why = `vence em ${days} dias`;
    } else {
      score += 10;
      why = `vence em ${days} dias (${task.dueDay})`;
    }
  }

  const suggested = maxPriority(task.priority, floor);
  const reason =
    suggested === task.priority
      ? `Manter ${PRIORITY_LABEL[task.priority]}: ${why}`
      : `Subir de ${PRIORITY_LABEL[task.priority]} para ${PRIORITY_LABEL[suggested]}: ${why}`;
  return { taskId: task.id, title: task.title, score, current: task.priority, suggested, reason };
}

/** Ordena pela pontuação (maior primeiro); empate: prazo mais próximo, depois título. */
export function rankTasks(
  tasks: ScorableTask[],
  now: Date,
  timeZone: string,
): PrioritySuggestion[] {
  const due = new Map(
    tasks.map((t) => [t.id, t.dueDay ?? addDays(dateInTimeZone(now, timeZone), 9999)]),
  );
  return tasks
    .map((task) => scoreTask(task, now, timeZone))
    .sort(
      (a, b) =>
        b.score - a.score ||
        due.get(a.taskId)!.localeCompare(due.get(b.taskId)!) ||
        a.title.localeCompare(b.title),
    );
}
