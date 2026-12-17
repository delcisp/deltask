import type { Task } from '@deltask/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { PriorityBadge, StatusBadge } from '@/components/common/TaskBadges';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Separator } from '@/components/ui/Separator';
import { TaskDue } from './TaskDue';
import { TaskHistoryTimeline } from './TaskHistoryTimeline';

/** Detalhes da tarefa com o histórico (TaskDetailSheet). */
export function TaskDetailDialog({
  task,
  onOpenChange,
  onEdit,
  onDelete,
}: {
  task: Task | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}) {
  return (
    <Dialog open={Boolean(task)} onOpenChange={onOpenChange}>
      {task && (
        <DialogContent title={task.title} className="max-h-[85dvh] max-w-xl overflow-y-auto">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            <TaskDue task={task} />
          </div>
          {task.description ? (
            <p className="whitespace-pre-wrap text-sm">{task.description}</p>
          ) : (
            <p className="text-sm text-muted-foreground">Sem descrição.</p>
          )}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => onEdit(task)}>
              <Pencil /> Editar
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-danger"
              onClick={() => onDelete(task)}
            >
              <Trash2 /> Excluir
            </Button>
          </div>
          <Separator />
          <section className="grid gap-3">
            <h3 className="font-display text-sm font-medium">Histórico</h3>
            <TaskHistoryTimeline taskId={task.id} />
          </section>
        </DialogContent>
      )}
    </Dialog>
  );
}
