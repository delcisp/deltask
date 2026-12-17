import {
  canTransitionTask,
  TASK_DESCRIPTION_MAX,
  TASK_TITLE_MAX,
  TaskPriority,
  TaskStatus,
  type Task,
} from '@deltask/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/Select';
import { useAuth } from '@/features/auth/AuthContext';
import { applyServerErrors } from '@/lib/formErrors';
import { fromDueDate, toDueDate } from './dates';
import { PRIORITY_LABEL, STATUS_LABEL } from './labels';
import { useCreateTask, useUpdateTask } from './queries';

const formSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Informe um título')
      .max(TASK_TITLE_MAX, `Use até ${TASK_TITLE_MAX} caracteres`),
    description: z.string().max(TASK_DESCRIPTION_MAX, `Use até ${TASK_DESCRIPTION_MAX} caracteres`),
    priority: z.enum(TaskPriority),
    status: z.enum(TaskStatus),
    date: z.string(),
    time: z.string(),
  })
  .refine((v) => !v.time || v.date, { message: 'Escolha a data antes da hora', path: ['date'] });
type FormValues = z.infer<typeof formSchema>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sem `task`, cria. Com `task`, edita. */
  task?: Task | null;
  /** Valores iniciais na criação (ex.: status da coluna do Kanban, dia do calendário). */
  defaults?: Partial<Pick<FormValues, 'status' | 'date'>>;
};

export function TaskFormDialog({ open, onOpenChange, task, defaults }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={task ? 'Editar tarefa' : 'Nova tarefa'} className="max-w-lg">
        {open && (
          <TaskForm task={task ?? null} defaults={defaults} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({
  task,
  defaults,
  onDone,
}: {
  task: Task | null;
  defaults?: Props['defaults'];
  onDone: () => void;
}) {
  const { user } = useAuth();
  const timeZone = user?.timezone ?? 'UTC';
  const create = useCreateTask();
  const update = useUpdateTask();
  const [formError, setFormError] = useState<string | null>(null);
  const due = task ? fromDueDate(task, timeZone) : { date: defaults?.date ?? '', time: '' };

  const ids = useId();
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: task?.title ?? '',
      description: task?.description ?? '',
      priority: task?.priority ?? 'MEDIUM',
      status: task?.status ?? defaults?.status ?? 'PENDING',
      date: due.date,
      time: due.time,
    },
  });
  const { errors, isSubmitting, dirtyFields } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const dueChanged = !task || dirtyFields.date || dirtyFields.time;
    const payload = {
      title: values.title,
      description: values.description.trim() || null,
      priority: values.priority,
      status: values.status,
      // Na edição, só manda o vencimento se ele mudou: reconstruir em minutos poderia alterar
      // um horário com segundos e registrar uma edição que ninguém fez.
      ...(dueChanged && { dueDate: toDueDate(values.date, values.time, timeZone) }),
    };
    try {
      if (task) await update.mutateAsync({ id: task.id, input: payload });
      else await create.mutateAsync(payload);
      onDone();
    } catch (error) {
      setFormError(
        applyServerErrors(error, form.setError, ['title', 'description', 'priority', 'status']),
      );
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <Field label="Título" error={errors.title?.message}>
        <Input autoFocus placeholder="Ex.: Estudar Node.js" {...form.register('title')} />
      </Field>
      <Field label="Descrição (opcional)" error={errors.description?.message}>
        <Textarea rows={3} {...form.register('description')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Prioridade" error={errors.priority?.message} controlId={`${ids}-priority`}>
          <Controller
            control={form.control}
            name="priority"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id={`${ids}-priority`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TaskPriority.map((p) => (
                    <SelectItem key={p} value={p}>
                      {PRIORITY_LABEL[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field label="Status" error={errors.status?.message} controlId={`${ids}-status`}>
          <Controller
            control={form.control}
            name="status"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id={`${ids}-status`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TaskStatus.map((s) => (
                    <SelectItem
                      key={s}
                      value={s}
                      // Na edição, só os status que a regra permite a partir do atual.
                      disabled={task ? !canTransitionTask(task.status, s) : false}
                    >
                      {STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field label="Vencimento" error={errors.date?.message}>
          <Input type="date" {...form.register('date')} />
        </Field>
        <Field
          label="Hora (opcional)"
          hint="Sem hora, vale o dia inteiro."
          error={errors.time?.message}
        >
          <Input type="time" {...form.register('time')} />
        </Field>
      </div>
      {formError && (
        <p role="alert" className="text-sm text-danger">
          {formError}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {task ? 'Salvar' : 'Criar tarefa'}
        </Button>
      </DialogFooter>
    </form>
  );
}
