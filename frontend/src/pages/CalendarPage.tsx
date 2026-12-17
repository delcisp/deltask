import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/Button';
import { CalendarView } from '@/features/calendar/CalendarView';
import { useTaskDialogs } from '@/features/tasks/useTaskDialogs';

export function CalendarPage() {
  const { actions, dialogs } = useTaskDialogs();
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Calendário"
        description="Prazos no seu fuso horário. Escolha um dia para ver as tarefas."
        actions={
          <Button onClick={() => actions.create()}>
            <Plus /> Nova tarefa
          </Button>
        }
      />
      <CalendarView onOpen={actions.open} onCreate={(date) => actions.create({ date })} />
      {dialogs}
    </div>
  );
}
