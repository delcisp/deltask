// API pública do módulo auth.
export { AuthService } from './application/AuthService.js';
export { SessionService, ROTATION_GRACE_MS } from './application/SessionService.js';
export { PrismaRefreshTokenRepository } from './infrastructure/PrismaRefreshTokenRepository.js';
export { createAuthRouter } from './http/auth.routes.js';
export { clearRefreshCookie, setRefreshCookie, type CookieSettings } from './http/sessionCookie.js';
