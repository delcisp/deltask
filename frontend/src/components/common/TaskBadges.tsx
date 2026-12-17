import type { TaskPriority, TaskStatus } from '@deltask/shared';
import {
  ArrowDown,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  Equal,
  Flame,
  ArrowUp,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge, type badgeVariants } from '@/components/ui/Badge';
import type { VariantProps } from 'class-variance-authority';

type Tone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;
type BadgeSpec = { label: string; tone: Tone; icon: ReactNode };

// Cor + ícone + texto: a cor nunca é a única pista (design-system.md §2.1).
const PRIORITY: Record<TaskPriority, BadgeSpec> = {
  LOW: { label: 'Baixa', tone: 'neutral', icon: <ArrowDown /> },
  MEDIUM: { label: 'Média', tone: 'info', icon: <Equal /> },
  HIGH: { label: 'Alta', tone: 'warning', icon: <ArrowUp /> },
  URGENT: { label: 'Urgente', tone: 'danger', icon: <Flame /> },
};

const STATUS: Record<TaskStatus, BadgeSpec> = {
  PENDING: { label: 'Pendente', tone: 'neutral', icon: <Circle /> },
  IN_PROGRESS: { label: 'Em andamento', tone: 'info', icon: <CircleDashed /> },
  COMPLETED: { label: 'Concluída', tone: 'success', icon: <CircleCheck /> },
  CANCELLED: { label: 'Cancelada', tone: 'neutral', icon: <CircleSlash /> },
};

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const spec = PRIORITY[priority];
  return (
    <Badge tone={spec.tone}>
      {spec.icon}
      {spec.label}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const spec = STATUS[status];
  return (
    <Badge tone={spec.tone} className={status === 'CANCELLED' ? 'line-through' : undefined}>
      {spec.icon}
      {spec.label}
    </Badge>
  );
}
