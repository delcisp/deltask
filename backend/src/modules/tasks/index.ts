// API pública do módulo tasks. Outros módulos só importam daqui.
export type { TaskRecord } from './domain/Task.js';
export { isOverdue, toTaskDto, OPEN_STATUSES } from './domain/Task.js';
export { InvalidStatusTransitionError, TaskChangedError } from './domain/errors.js';
export { calendarDay } from './domain/Task.js';
export type { TaskRepository } from './application/TaskRepository.js';
export type { DueRange } from './application/TaskRepository.js';
export {
  TaskService,
  dueRange,
  type MutationOptions,
  type TaskBatchOperation,
  type TimeZoneLookup,
} from './application/TaskService.js';
export {
  PrismaTaskRepository,
  overdueWhere,
  deadlineSql,
} from './infrastructure/PrismaTaskRepository.js';
export { createTasksRouter } from './http/tasks.routes.js';
