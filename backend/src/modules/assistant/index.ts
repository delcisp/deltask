// API pública do módulo assistant. Outros módulos só importam daqui.
export {
  AssistantService,
  type AssistantConfig,
  type UserSettingsLookup,
} from './application/AssistantService.js';
export { ProviderRegistry } from './application/ProviderRegistry.js';
export { QuotaGuard } from './application/QuotaGuard.js';
export { CircuitBreaker } from './application/CircuitBreaker.js';
export { ToolRegistry } from './application/tools/ToolRegistry.js';
export { createToolDefinitions } from './application/tools/definitions.js';
export type { LlmProvider } from './application/ports/LlmProvider.js';
export { PrismaAssistantRepository } from './infrastructure/PrismaAssistantRepository.js';
export { buildProviders } from './infrastructure/providers/buildProviders.js';
export { createAssistantRouter, type AssistantRateLimit } from './http/assistant.routes.js';
