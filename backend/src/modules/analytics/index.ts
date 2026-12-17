// API pública do módulo analytics (dashboard).
export { AnalyticsService, type AnalyticsRepository } from './application/AnalyticsService.js';
export { PrismaAnalyticsRepository } from './infrastructure/PrismaAnalyticsRepository.js';
export { createDashboardRouter } from './http/dashboard.routes.js';
