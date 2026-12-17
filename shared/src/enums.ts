export const TaskPriority = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type TaskPriority = (typeof TaskPriority)[number];

export const TaskStatus = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type TaskStatus = (typeof TaskStatus)[number];

export const ThemePreference = ['SYSTEM', 'LIGHT', 'DARK'] as const;
export type ThemePreference = (typeof ThemePreference)[number];

export const AiProviderId = ['OLLAMA', 'GEMINI', 'GROQ'] as const;
export type AiProviderId = (typeof AiProviderId)[number];
