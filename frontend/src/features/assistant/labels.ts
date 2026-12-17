import type {
  AgentName,
  AiProviderId,
  ExecutionStatus,
  RunStatus,
  StepType,
} from '@deltask/shared';

export const AGENT_LABEL: Record<AgentName, string> = {
  ORCHESTRATOR: 'Orquestrador',
  TASK: 'Task Agent',
  PLANNING: 'Planning Agent',
  PRIORITY: 'Priority Agent',
  USER: 'Você',
};

export const STEP_LABEL: Record<StepType, string> = {
  INTENT: 'Intenção',
  DELEGATION: 'Delegação',
  TOOL_CALL: 'Ferramenta',
  VALIDATION_ERROR: 'Validação',
  CONFIRMATION_REQUESTED: 'Confirmação pedida',
  CONFIRMED: 'Confirmado',
  REJECTED: 'Recusado',
  EXPIRED: 'Expirado',
  EXECUTION: 'Execução',
  PROVIDER_FALLBACK: 'Troca de provedor',
  QUOTA_EXCEEDED: 'Cota',
  RESPONSE: 'Resposta',
  ERROR: 'Erro',
};

export const EXECUTION_LABEL: Record<ExecutionStatus, string> = {
  SUCCESS: 'Sucesso',
  FAILED: 'Falhou',
  REJECTED: 'Recusado',
  PENDING_CONFIRMATION: 'Aguardando',
};

export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  RUNNING: 'Em andamento',
  COMPLETED: 'Concluída',
  AWAITING_CONFIRMATION: 'Aguardando confirmação',
  FAILED: 'Falhou',
};

export const RUN_STATUS_TONE: Record<RunStatus, 'success' | 'warning' | 'danger' | 'info'> = {
  RUNNING: 'info',
  COMPLETED: 'success',
  AWAITING_CONFIRMATION: 'warning',
  FAILED: 'danger',
};

export const PROVIDER_LABEL: Record<AiProviderId, string> = {
  OLLAMA: 'Ollama (local)',
  GEMINI: 'Gemini',
  GROQ: 'Groq',
};

export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso));
}

export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatDuration(ms: number | null): string | null {
  if (ms === null) return null;
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}
