import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import {
  authResponseSchema,
  changePasswordInputSchema,
  deleteAccountInputSchema,
  loginInputSchema,
  problemSchema,
  refreshResponseSchema,
  registerInputSchema,
  updatePreferencesInputSchema,
  updateProfileInputSchema,
  userSchema,
} from '@deltask/shared';
import type { ZodType } from 'zod';

const BASE = '/api/v1';

/** Gera o documento OpenAPI 3.1 a partir dos mesmos schemas Zod usados na validação (ADR-003). */
export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();
  const bearer = registry.registerComponent('securitySchemes', 'bearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
  });

  // `.meta({ id })` do próprio Zod 4 vira um componente reutilizável ($ref) no documento.
  const User = userSchema.meta({ id: 'User' });
  const AuthResponse = authResponseSchema.meta({ id: 'AuthResponse' });
  const Problem = problemSchema.meta({ id: 'Problem' });
  const problem = (description: string) => ({
    description,
    content: { 'application/problem+json': { schema: Problem } },
  });
  const json = (schema: ZodType, description = 'OK') => ({
    description,
    content: { 'application/json': { schema } },
  });
  const body = (schema: ZodType) => ({
    body: { content: { 'application/json': { schema } } },
  });
  const secured = [{ [bearer.name]: [] }];

  registry.registerPath({
    method: 'post',
    path: `${BASE}/auth/register`,
    tags: ['Auth'],
    summary: 'Cria uma conta e abre a sessão (cookie de refresh httpOnly)',
    request: body(registerInputSchema),
    responses: {
      201: json(AuthResponse, 'Conta criada'),
      409: problem('E-mail em uso'),
      422: problem('Dados inválidos'),
      429: problem('Muitas tentativas'),
    },
  });
  registry.registerPath({
    method: 'post',
    path: `${BASE}/auth/login`,
    tags: ['Auth'],
    summary: 'Entra com e-mail e senha',
    request: body(loginInputSchema),
    responses: {
      200: json(AuthResponse),
      401: problem('Credenciais inválidas'),
      429: problem('Muitas tentativas'),
    },
  });
  registry.registerPath({
    method: 'post',
    path: `${BASE}/auth/refresh`,
    tags: ['Auth'],
    summary: 'Rotaciona o refresh token (cookie) e devolve um access token novo',
    responses: { 200: json(refreshResponseSchema), 401: problem('Sessão inválida') },
  });
  registry.registerPath({
    method: 'post',
    path: `${BASE}/auth/logout`,
    tags: ['Auth'],
    summary: 'Encerra a sessão atual',
    responses: { 204: { description: 'Sessão encerrada' } },
  });

  registry.registerPath({
    method: 'get',
    path: `${BASE}/users/me`,
    tags: ['Users'],
    security: secured,
    responses: { 200: json(User), 401: problem('Não autenticado') },
  });
  registry.registerPath({
    method: 'patch',
    path: `${BASE}/users/me`,
    tags: ['Users'],
    summary: 'Atualiza nome, e-mail (exige senha atual) e fuso horário',
    security: secured,
    request: body(updateProfileInputSchema),
    responses: {
      200: json(User),
      403: problem('Senha atual incorreta'),
      409: problem('E-mail em uso'),
      422: problem('Dados inválidos'),
    },
  });
  registry.registerPath({
    method: 'patch',
    path: `${BASE}/users/me/preferences`,
    tags: ['Users'],
    summary: 'Atualiza tema, provedor de IA e antecedência do aviso de vencimento',
    security: secured,
    request: body(updatePreferencesInputSchema),
    responses: { 200: json(User), 422: problem('Dados inválidos') },
  });
  registry.registerPath({
    method: 'patch',
    path: `${BASE}/users/me/password`,
    tags: ['Users'],
    summary: 'Troca a senha, encerra as outras sessões e abre uma nova',
    security: secured,
    request: body(changePasswordInputSchema),
    responses: { 200: json(refreshResponseSchema), 403: problem('Senha atual incorreta') },
  });
  registry.registerPath({
    method: 'delete',
    path: `${BASE}/users/me`,
    tags: ['Users'],
    summary: 'Exclui a conta e todos os dados',
    security: secured,
    request: body(deleteAccountInputSchema),
    responses: { 204: { description: 'Conta excluída' }, 403: problem('Senha atual incorreta') },
  });

  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'Deltask API',
      version: '0.1.0',
      description: 'API REST do Deltask. Erros no formato RFC 9457 (application/problem+json).',
    },
    servers: [{ url: '/' }],
  });
}
