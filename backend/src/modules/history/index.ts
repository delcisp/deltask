// API pública do módulo history.
export { HistoryService, type HistoryRepository } from './application/HistoryService.js';
export { PrismaHistoryRepository } from './infrastructure/PrismaHistoryRepository.js';
export { createHistoryRouter } from './http/history.routes.js';
