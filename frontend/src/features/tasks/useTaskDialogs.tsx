import type { Task, TaskStatus } from '@deltask/shared';
import { useMemo, useState } from 'react';
import { DeleteTaskDialog } from './DeleteTaskDialog';
import { TaskDetailDialog } from './TaskDetailDialog';
import { TaskFormDialog } from './TaskFormDialog';

type FormState = { task: Task | null; defaults?: { status?: TaskStatus; date?: string } } | null;

/** Estado e renderização dos diálogos de tarefa, compartilhados por lista, Kanban e calendário. */
export function useTaskDialogs() {
  const [form, setForm] = useState<FormState>(null);
  const [detail, setDetail] = useState<Task | null>(null);
  const [toDelete, setToDelete] = useState<Task | null>(null);

  // Funções estáveis: podem entrar em dependências de efeitos.
  const actions = useMemo(
    () => ({
      create: (defaults?: { status?: TaskStatus; date?: string }) =>
        setForm({ task: null, defaults }),
      edit: (task: Task) => {
        setDetail(null);
        setForm({ task });
      },
      open: (task: Task) => setDetail(task),
      remove: (task: Task) => {
        setDetail(null);
        setToDelete(task);
      },
    }),
    [],
  );

  const dialogs = (
    <>
      <TaskFormDialog
        open={form !== null}
        onOpenChange={(open) => !open && setForm(null)}
        task={form?.task}
        defaults={form?.defaults}
      />
      <TaskDetailDialog
        task={detail}
        onOpenChange={(open) => !open && setDetail(null)}
        onEdit={actions.edit}
        onDelete={actions.remove}
      />
      <DeleteTaskDialog task={toDelete} onOpenChange={(open) => !open && setToDelete(null)} />
    </>
  );

  return { actions, dialogs };
}
