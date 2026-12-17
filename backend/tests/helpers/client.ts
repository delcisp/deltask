import type { Express } from 'express';
import request from 'supertest';
import { registerUser, type validUser } from './testApp.js';

/** Cliente autenticado para os testes de integração. */
export function apiClient(app: Express, token: string) {
  const auth = { Authorization: `Bearer ${token}` };
  return {
    create: (body: object, headers: Record<string, string> = {}) =>
      request(app)
        .post('/api/v1/tasks')
        .set({ ...auth, ...headers })
        .send(body),
    get: (path: string) => request(app).get(`/api/v1${path}`).set(auth),
    patch: (path: string, body: object) =>
      request(app).patch(`/api/v1${path}`).set(auth).send(body),
    post: (path: string) => request(app).post(`/api/v1${path}`).set(auth),
    delete: (path: string) => request(app).delete(`/api/v1${path}`).set(auth),
  };
}

export type ApiClient = ReturnType<typeof apiClient>;

export async function registerClient(app: Express, overrides: Partial<typeof validUser> = {}) {
  const { accessToken, user } = await registerUser(app, overrides);
  return { client: apiClient(app, accessToken), user };
}
