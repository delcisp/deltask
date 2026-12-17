import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import {
  activityListSchema,
  dashboardSummarySchema,
  listNotificationsQuerySchema,
  listTaskHistoryQuerySchema,
  notificationPageSchema,
  productivityQuerySchema,
  productivitySchema,
  taskHistoryPageSchema,
  upcomingSchema,
  authResponseSchema,
  calendarQuerySchema,
  calendarResponseSchema,
  changeTaskStatusInputSchema,
  createTaskInputSchema,
  listTasksQuerySchema,
  taskHistoryEntrySchema,
  taskPageSchema,
  taskSchema,
  updateTaskInputSchema,
  changePasswordInputSchema,
  deleteAccountInputSchema,
  loginInputSchema,
  problemSchema,
  refreshResponseSchema,
  registerInputSchema,
  updatePreferencesInputSchema,
  updateProfileInputSchema,
  userSchema,
  agentRunDetailSchema,
  agentRunPageSchema,
  confirmPendingActionResponseSchema,
  conversationPageSchema,
  conversationSchema,
  createConversationInputSchema,
  listConversationsQuerySchema,
  listMessagesQuerySchema,
  listRunsQuerySchema,
  messagePageSchema,
  providersResponseSchema,
  renameConversationInputSchema,
  sendMessageInputSchema,
  sendMessageResponseSchema,
} from '@deltask/shared';
import { z, type ZodType } from 'zod';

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

  const Task = taskSchema.meta({ id: 'Task' });
  const taskParams = { params: z.object({ id: z.uuid() }) };
  const notFound = problem('Tarefa não encontrada (ou de outro usuário)');

  registry.registerPath({
    method: 'get',
    path: `${BASE}/tasks`,
    tags: ['Tasks'],
    summary: 'Lista com filtros, busca sem acentos, ordenação e paginação',
    description:
      '`status` e `priority` aceitam vários valores (`?status=PENDING,IN_PROGRESS`). `dueFrom`/`dueTo` são dias no fuso do usuário.',
    security: secured,
    request: { query: listTasksQuerySchema },
    responses: {
      200: json(taskPageSchema.meta({ id: 'TaskPage' })),
      422: problem('Filtro inválido'),
    },
  });
  registry.registerPath({
    method: 'post',
    path: `${BASE}/tasks`,
    tags: ['Tasks'],
    summary: 'Cria uma tarefa',
    description:
      'Com o header `Idempotency-Key`, repetir a requisição devolve a tarefa já criada (200 e `Idempotent-Replayed: true`).',
    security: secured,
    request: {
      ...body(createTaskInputSchema),
      headers: z.object({ 'Idempotency-Key': z.string().max(100).optional() }),
    },
    responses: {
      201: json(Task, 'Criada'),
      200: json(Task, 'Repetição com a mesma Idempotency-Key'),
      422: problem('Dados inválidos'),
    },
  });
  registry.registerPath({
    method: 'get',
    path: `${BASE}/tasks/{id}`,
    tags: ['Tasks'],
    security: secured,
    request: taskParams,
    responses: { 200: json(Task), 404: notFound },
  });
  registry.registerPath({
    method: 'patch',
    path: `${BASE}/tasks/{id}`,
    tags: ['Tasks'],
    summary: 'Edita campos; `null` limpa descrição e vencimento',
    security: secured,
    request: { ...taskParams, ...body(updateTaskInputSchema) },
    responses: {
      200: json(Task),
      404: notFound,
      409: problem('Transição de status inválida'),
      422: problem('Dados inválidos'),
    },
  });
  registry.registerPath({
    method: 'delete',
    path: `${BASE}/tasks/{id}`,
    tags: ['Tasks'],
    summary: 'Exclusão lógica (fica no histórico)',
    security: secured,
    request: taskParams,
    responses: { 204: { description: 'Excluída' }, 404: notFound },
  });
  registry.registerPath({
    method: 'patch',
    path: `${BASE}/tasks/{id}/status`,
    tags: ['Tasks'],
    summary: 'Kanban: muda a coluna e, opcionalmente, a posição',
    security: secured,
    request: { ...taskParams, ...body(changeTaskStatusInputSchema) },
    responses: { 200: json(Task), 404: notFound, 409: problem('Transição de status inválida') },
  });
  registry.registerPath({
    method: 'post',
    path: `${BASE}/tasks/{id}/complete`,
    tags: ['Tasks'],
    summary: 'Conclui (idempotente)',
    security: secured,
    request: taskParams,
    responses: { 200: json(Task), 404: notFound, 409: problem('Tarefa cancelada') },
  });
  registry.registerPath({
    method: 'get',
    path: `${BASE}/tasks/{id}/history`,
    tags: ['Tasks'],
    summary: 'Linha do tempo da tarefa (mais recente primeiro)',
    security: secured,
    request: taskParams,
    responses: {
      200: json(
        z.object({ items: z.array(taskHistoryEntrySchema.meta({ id: 'TaskHistoryEntry' })) }),
      ),
      404: notFound,
    },
  });
  registry.registerPath({
    method: 'get',
    path: `${BASE}/calendar`,
    tags: ['Tasks'],
    summary: 'Tarefas agrupadas pelo dia de vencimento no fuso do usuário (até 62 dias)',
    security: secured,
    request: { query: calendarQuerySchema },
    responses: { 200: json(calendarResponseSchema), 422: problem('Intervalo inválido') },
  });

  const dashboard = (path: string, summary: string, schema: ZodType, query?: ZodType) =>
    registry.registerPath({
      method: 'get',
      path: `${BASE}/dashboard/${path}`,
      tags: ['Dashboard'],
      summary,
      security: secured,
      ...(query && { request: { query: query as typeof productivityQuerySchema } }),
      responses: { 200: json(schema) },
    });
  dashboard('summary', 'Totais, atrasadas e prioridades abertas', dashboardSummarySchema);
  dashboard(
    'productivity',
    'Conclusões por dia no fuso do usuário, taxa no prazo e sequência',
    productivitySchema,
    productivityQuerySchema,
  );
  dashboard('activity', 'Últimos 10 eventos do histórico', activityListSchema);
  dashboard('upcoming', 'Tarefas abertas que vencem nos próximos 7 dias', upcomingSchema);

  registry.registerPath({
    method: 'get',
    path: `${BASE}/notifications`,
    tags: ['Notifications'],
    summary: 'Lista as notificações, com o total de não lidas',
    security: secured,
    request: { query: listNotificationsQuerySchema },
    responses: { 200: json(notificationPageSchema) },
  });
  registry.registerPath({
    method: 'post',
    path: `${BASE}/notifications/{id}/read`,
    tags: ['Notifications'],
    summary: 'Marca como lida (idempotente)',
    security: secured,
    request: { params: z.object({ id: z.uuid() }) },
    responses: { 204: { description: 'Lida' }, 404: problem('Notificação não encontrada') },
  });
  registry.registerPath({
    method: 'post',
    path: `${BASE}/notifications/read-all`,
    tags: ['Notifications'],
    summary: 'Marca todas como lidas',
    security: secured,
    responses: { 204: { description: 'Todas lidas' } },
  });
  registry.registerPath({
    method: 'get',
    path: `${BASE}/history/tasks`,
    tags: ['History'],
    summary: 'Todas as alterações em tarefas do usuário, mais recentes primeiro',
    security: secured,
    request: { query: listTaskHistoryQuerySchema },
    responses: { 200: json(taskHistoryPageSchema), 422: problem('Filtro inválido') },
  });

  const idParams = { params: z.object({ id: z.uuid() }) };
  const assistantPath = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    summary: string,
    config: { request?: object; responses: Record<number, object> },
  ) =>
    registry.registerPath({
      method,
      path: `${BASE}/assistant${path}`,
      tags: ['Assistant'],
      summary,
      security: secured,
      request: config.request,
      responses: config.responses,
    });

  assistantPath(
    'get',
    '/providers',
    'Provedores configurados, status, cota de hoje (sem chaves nem URLs)',
    {
      responses: { 200: json(providersResponseSchema) },
    },
  );
  assistantPath('get', '/conversations', 'Lista as conversas (`?q=` busca no título)', {
    request: { query: listConversationsQuerySchema },
    responses: { 200: json(conversationPageSchema) },
  });
  assistantPath('post', '/conversations', 'Cria uma conversa', {
    request: body(createConversationInputSchema),
    responses: { 201: json(conversationSchema, 'Criada') },
  });
  assistantPath('patch', '/conversations/{id}', 'Renomeia', {
    request: { ...idParams, ...body(renameConversationInputSchema) },
    responses: { 200: json(conversationSchema), 404: problem('Conversa não encontrada') },
  });
  assistantPath('delete', '/conversations/{id}', 'Exclui a conversa e as mensagens', {
    request: idParams,
    responses: { 204: { description: 'Excluída' }, 404: problem('Conversa não encontrada') },
  });
  assistantPath(
    'get',
    '/conversations/{id}/messages',
    'Mensagens visíveis, com ações e cartão de confirmação',
    {
      request: { ...idParams, query: listMessagesQuerySchema },
      responses: { 200: json(messagePageSchema), 404: problem('Conversa não encontrada') },
    },
  );
  assistantPath('post', '/conversations/{id}/messages', 'Envia uma mensagem ao Deltask AI', {
    request: { ...idParams, ...body(sendMessageInputSchema) },
    responses: {
      200: json(sendMessageResponseSchema),
      404: problem('Conversa não encontrada'),
      422: problem('Mensagem vazia ou com mais de 2.000 caracteres'),
      429: problem(
        'Limite por minuto, limite diário do usuário (AI_USER_QUOTA) ou cota do provedor (AI_QUOTA_EXCEEDED)',
      ),
      503: problem(
        'Nenhum provedor configurado (AI_NOT_CONFIGURED) ou disponível (AI_UNAVAILABLE)',
      ),
    },
  });
  assistantPath(
    'post',
    '/pending-actions/{id}/confirm',
    'Confirma a ação pendente (exclusão ou lote)',
    {
      request: idParams,
      responses: {
        200: json(confirmPendingActionResponseSchema),
        404: problem('Ação não encontrada'),
        409: problem(
          'Já resolvida (PENDING_ACTION_CLOSED) ou tarefa alterada depois da prévia (TASK_CHANGED)',
        ),
        410: problem('Expirada: 10 min ou substituída por um cartão mais novo'),
      },
    },
  );
  assistantPath('post', '/pending-actions/{id}/reject', 'Recusa a ação pendente', {
    request: idParams,
    responses: {
      204: { description: 'Recusada' },
      404: problem('Ação não encontrada'),
      409: problem('Já resolvida'),
    },
  });
  assistantPath('get', '/runs', 'Execuções do agente (Histórico → Agente)', {
    request: { query: listRunsQuerySchema },
    responses: { 200: json(agentRunPageSchema), 422: problem('Filtro inválido') },
  });
  assistantPath('get', '/runs/{id}', 'Trace completo de uma execução (AI Activity Trace)', {
    request: idParams,
    responses: { 200: json(agentRunDetailSchema), 404: problem('Execução não encontrada') },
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
