export const TaskPriority = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type TaskPriority = (typeof TaskPriority)[number];

export const TaskStatus = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type TaskStatus = (typeof TaskStatus)[number];

/**
 * Transições de status permitidas (requirements.md, RF-TASK). O backend é a fonte da verdade;
 * o frontend usa a mesma tabela só para não oferecer movimentos que seriam recusados.
 */
export const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  PENDING: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
  IN_PROGRESS: ['PENDING', 'COMPLETED', 'CANCELLED'],
  COMPLETED: ['PENDING', 'IN_PROGRESS'],
  CANCELLED: ['PENDING'],
};

export function canTransitionTask(from: TaskStatus, to: TaskStatus): boolean {
  return from === to || TASK_TRANSITIONS[from].includes(to);
}

export const ThemePreference = ['SYSTEM', 'LIGHT', 'DARK'] as const;
export type ThemePreference = (typeof ThemePreference)[number];

export const AiProviderId = ['OLLAMA', 'GEMINI', 'GROQ'] as const;
export type AiProviderId = (typeof AiProviderId)[number];

export const TaskAction = [
  'CREATED',
  'UPDATED',
  'STATUS_CHANGED',
  'COMPLETED',
  'REOPENED',
  'DELETED',
  'RESTORED',
] as const;
export type TaskAction = (typeof TaskAction)[number];

export const ChangeSource = ['USER', 'AGENT'] as const;
export type ChangeSource = (typeof ChangeSource)[number];

export const NotificationType = ['DUE_SOON', 'OVERDUE', 'COMPLETED', 'AGENT_ACTION'] as const;
export type NotificationType = (typeof NotificationType)[number];
