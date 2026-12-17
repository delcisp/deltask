import { addDays } from '../../../shared/time.js';
import { weekday } from './DateResolver.js';

export type PlanItem = {
  title: string;
  description?: string;
  estimateHours: number;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
};

export type ScheduledItem = PlanItem & { dueDate: string };

export type ScheduleInput = {
  items: PlanItem[];
  /** Primeiro dia que pode receber trabalho (`YYYY-MM-DD`). */
  start: string;
  deadline?: string;
  hoursPerDay: number;
  workDays: 'weekdays' | 'all';
  /** Tarefas abertas que já vencem em cada dia: cada uma ocupa 1 h da disponibilidade. */
  existingPerDay: Map<string, number>;
};

export type ScheduleResult = { items: ScheduledItem[]; warnings: string[]; totalHours: number };

const MAX_DAYS = 366;
const HOURS_PER_EXISTING_TASK = 1;

function isWorkDay(date: string, workDays: ScheduleInput['workDays']): boolean {
  const day = weekday(date);
  return workDays === 'all' || (day !== 0 && day !== 6);
}

function capacity(date: string, input: ScheduleInput): number {
  if (!isWorkDay(date, input.workDays)) return 0;
  const busy = (input.existingPerDay.get(date) ?? 0) * HOURS_PER_EXISTING_TASK;
  // Sempre sobra um pouco: um dia cheio não trava o plano, só fica mais apertado.
  return Math.max(input.hoursPerDay * 0.25, input.hoursPerDay - busy);
}

function fmt(hours: number): string {
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
}

/**
 * Distribui as datas do plano de forma determinística (ai-agents.md §3, Planning Agent): na
 * ordem do plano, consumindo a disponibilidade de cada dia útil. Se passar do prazo, comprime
 * as datas até o prazo e avisa o conflito.
 */
export function schedulePlan(input: ScheduleInput): ScheduleResult {
  const warnings: string[] = [];
  const totalHours = input.items.reduce((sum, item) => sum + item.estimateHours, 0);
  const items: ScheduledItem[] = [];

  let day = input.start;
  let left = capacity(day, input);
  for (const item of input.items) {
    let need = item.estimateHours;
    let guard = 0;
    while (need > left + 1e-9 && guard++ < MAX_DAYS) {
      need -= left;
      day = addDays(day, 1);
      left = capacity(day, input);
    }
    left -= need;
    items.push({ ...item, dueDate: day });
  }

  if (input.deadline && items.length && items.at(-1)!.dueDate > input.deadline) {
    const available = availableHours(input, input.deadline);
    warnings.push(
      `O plano soma ${fmt(totalHours)}, mas até o prazo (${input.deadline}) há cerca de ${fmt(available)} livres. As datas foram comprimidas até o prazo.`,
    );
    return { items: compress(input, items), warnings, totalHours };
  }
  return { items, warnings, totalHours };
}

function workDaysUntil(input: ScheduleInput, end: string): string[] {
  const days: string[] = [];
  for (let d = input.start; d <= end && days.length < MAX_DAYS; d = addDays(d, 1)) {
    if (isWorkDay(d, input.workDays)) days.push(d);
  }
  return days.length ? days : [end < input.start ? input.start : end];
}

function availableHours(input: ScheduleInput, end: string): number {
  return workDaysUntil(input, end).reduce((sum, d) => sum + capacity(d, input), 0);
}

/** Espalha as tarefas proporcionalmente às horas, entre o início e o prazo. */
function compress(input: ScheduleInput, items: ScheduledItem[]): ScheduledItem[] {
  const days = workDaysUntil(input, input.deadline!);
  const total = items.reduce((sum, item) => sum + item.estimateHours, 0) || 1;
  let acc = 0;
  return items.map((item) => {
    acc += item.estimateHours;
    const index = Math.min(
      days.length - 1,
      Math.max(0, Math.ceil((acc / total) * days.length) - 1),
    );
    return { ...item, dueDate: days[index]! };
  });
}
