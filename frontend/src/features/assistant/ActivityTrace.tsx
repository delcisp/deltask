import type { AgentName, AgentStep, ExecutionStatus } from '@deltask/shared';
import {
  Ban,
  CheckCircle2,
  CheckSquare,
  Clock,
  Flag,
  Map as MapIcon,
  User,
  XCircle,
} from 'lucide-react';
import { DeltaMark } from '@/components/common/Logo';
import { cn } from '@/lib/cn';
import { AGENT_LABEL, EXECUTION_LABEL, STEP_LABEL, formatDuration, formatTime } from './labels';

const AGENT_STYLE: Record<AgentName, { className: string; icon: React.ReactNode }> = {
  ORCHESTRATOR: {
    className: 'bg-accent-soft text-accent',
    icon: <DeltaMark className="size-3.5" />,
  },
  TASK: {
    className: 'bg-success-soft text-success',
    icon: <CheckSquare className="size-3.5" aria-hidden />,
  },
  PLANNING: {
    className: 'bg-info-soft text-info',
    icon: <MapIcon className="size-3.5" aria-hidden />,
  },
  PRIORITY: {
    className: 'bg-warning-soft text-warning',
    icon: <Flag className="size-3.5" aria-hidden />,
  },
  USER: { className: 'bg-muted text-foreground', icon: <User className="size-3.5" aria-hidden /> },
};

const STATUS_ICON: Record<ExecutionStatus, React.ReactNode> = {
  SUCCESS: <CheckCircle2 className="size-3.5 text-success" aria-hidden />,
  FAILED: <XCircle className="size-3.5 text-danger" aria-hidden />,
  PENDING_CONFIRMATION: <Clock className="size-3.5 text-warning" aria-hidden />,
  REJECTED: <Ban className="size-3.5 text-muted-foreground" aria-hidden />,
};

/**
 * AI Activity Trace (RF-AI-13): o que o sistema fez, passo a passo, com agente, etapa,
 * ferramenta, status, resultado e horário. Nunca o raciocínio do modelo (ADR-011).
 */
export function ActivityTrace({ steps, timeZone }: { steps: AgentStep[]; timeZone: string }) {
  if (!steps.length)
    return <p className="text-sm text-muted-foreground">Nenhum passo registrado.</p>;
  return (
    <ol className="grid gap-3" aria-label="Passos do assistente">
      {steps.map((step) => {
        const agent = AGENT_STYLE[step.agent];
        const duration = formatDuration(step.durationMs);
        return (
          <li key={step.id} className="grid grid-cols-[auto_1fr] gap-3">
            <span
              className={cn('mt-0.5 grid size-6 place-items-center rounded-full', agent.className)}
              title={AGENT_LABEL[step.agent]}
            >
              {agent.icon}
            </span>
            <div className="grid min-w-0 gap-0.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{AGENT_LABEL[step.agent]}</span>
                <span>·</span>
                <span>{STEP_LABEL[step.stepType]}</span>
                {step.toolName && (
                  <code className="rounded bg-muted px-1 font-mono">{step.toolName}</code>
                )}
                <span className="inline-flex items-center gap-1">
                  {STATUS_ICON[step.status]}
                  {EXECUTION_LABEL[step.status]}
                </span>
              </div>
              <p className="text-sm break-words">{step.summary}</p>
              <p className="text-xs text-muted-foreground">
                <time dateTime={step.createdAt}>{formatTime(step.createdAt, timeZone)}</time>
                {duration && ` · ${duration}`}
                {step.errorCode && <span className="font-mono"> · {step.errorCode}</span>}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
