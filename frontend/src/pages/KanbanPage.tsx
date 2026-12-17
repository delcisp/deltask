import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/Button';
import { KanbanBoard } from '@/features/kanban/KanbanBoard';
import { useTaskDialogs } from '@/features/tasks/useTaskDialogs';

export function KanbanPage() {
  const { actions, dialogs } = useTaskDialogs();
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Kanban"
        description="Arraste os cartões entre as colunas, ou use o menu de cada cartão."
        actions={
          <Button onClick={() => actions.create()}>
            <Plus /> Nova tarefa
          </Button>
        }
      />
      <KanbanBoard
        actions={{
          onOpen: actions.open,
          onEdit: actions.edit,
          onDelete: actions.remove,
          onCreate: (status) => actions.create({ status }),
        }}
      />
      {dialogs}
    </div>
  );
}
