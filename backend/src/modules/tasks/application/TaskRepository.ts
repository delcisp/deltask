import type { ChangeSource, TaskAction, TaskPriority, TaskSort, TaskStatus } from '@deltask/shared';
import type { TaskRecord, TaskSnapshot } from '../domain/Task.js';

export type NewTaskData = Pick<
  TaskRecord,
  'title' | 'description' | 'priority' | 'status' | 'dueDate' | 'dueHasTime' | 'completedAt'
>;

export type TaskUpdateData = Partial<
  Pick<
    TaskRecord,
    | 'title'
    | 'description'
    | 'priority'
    | 'status'
    | 'dueDate'
    | 'dueHasTime'
    | 'completedAt'
    | 'position'
    | 'deletedAt'
  >
>;

export type HistoryEntryData = {
  action: TaskAction;
  source: ChangeSource;
  previousData: Partial<TaskSnapshot> | null;
  newData: Partial<TaskSnapshot> | null;
};

export type HistoryEntryRecord = HistoryEntryData & {
  id: string;
  taskId: string;
  createdAt: Date;
};

/** Notificação gerada pelo próprio caso de uso, na mesma transação (ADR-010). */
export type TaskEventNotification = { type: 'COMPLETED'; title: string; dedupeKey: string };

/** O que uma mutação grava. `null` significa "nada mudou": nenhuma escrita acontece. */
export type TaskChange = {
  data: TaskUpdateData;
  history: HistoryEntryData | null;
  notification?: TaskEventNotification;
} | null;

export type MutationContext = {
  /** Próxima posição livre no fim de uma coluna do Kanban (dentro da mesma transação). */
  nextPosition(status: TaskStatus): Promise<number>;
};

/** Intervalo de vencimento já convertido para instantes (ADR-008). */
export type DueRange = {
  timed: { gte?: Date; lt?: Date };
  allDay: { gte?: Date; lt?: Date };
};

export type TaskListFilter = {
  statuses?: TaskStatus[];
  priorities?: TaskPriority[];
  due?: DueRange;
  /** `now` compara tarefas com hora; `allDayBefore` é a meia-noite UTC de "hoje" do usuário. */
  overdue?: { value: boolean; now: Date; allDayBefore: Date };
  search?: string;
};

export type MutationPlan = (
  task: TaskRecord,
  ctx: MutationContext,
) => Promise<TaskChange> | TaskChange;

/** Passo de um lote atômico (`batch`). */
export type BatchStep =
  | {
      kind: 'create';
      data: NewTaskData;
      idempotencyKey?: string;
      completedNotification?: boolean;
    }
  | { kind: 'mutate'; id: string; expectedUpdatedAt?: Date; plan: MutationPlan };

export interface TaskRepository {
  /**
   * Cria a tarefa e o histórico na mesma transação. Com `idempotencyKey`, uma repetição (ou
   * corrida) devolve a tarefa existente com `created: false` (RN-16).
   */
  create(
    userId: string,
    data: NewTaskData,
    options: {
      idempotencyKey?: string;
      source: ChangeSource;
      /** Aviso de "concluída" quando a tarefa já nasce concluída (RF-NOTIF-01). */
      completedNotification?: boolean;
    },
  ): Promise<{ task: TaskRecord; created: boolean }>;
  findById(userId: string, id: string): Promise<TaskRecord | null>;
  list(
    userId: string,
    filter: TaskListFilter,
    options: { sort: TaskSort; page: number; pageSize: number },
  ): Promise<{ items: TaskRecord[]; total: number }>;
  /** Trava a linha, aplica o plano e grava o histórico numa única transação. */
  mutate(userId: string, id: string, plan: MutationPlan): Promise<TaskRecord | null>;
  /**
   * Executa todos os passos numa transação. Tarefa inexistente → NotFoundError; tarefa
   * alterada desde `expectedUpdatedAt` → TaskChangedError. Qualquer erro desfaz o lote.
   */
  batch(
    userId: string,
    steps: BatchStep[],
    options: { source: ChangeSource },
  ): Promise<TaskRecord[]>;
  history(userId: string, taskId: string): Promise<HistoryEntryRecord[]>;
  listByDue(userId: string, due: DueRange): Promise<TaskRecord[]>;
  /** Apaga de vez as tarefas excluídas antes de `before` (o histórico vai junto). */
  purgeDeleted(before: Date): Promise<number>;
}
