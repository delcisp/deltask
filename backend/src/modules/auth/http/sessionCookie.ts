import type { CookieOptions, Request, Response } from 'express';

export const REFRESH_COOKIE = 'dt_refresh';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

export type CookieSettings = { secure: boolean };

export function setRefreshCookie(
  res: Response,
  token: string,
  expiresAt: Date,
  settings: CookieSettings,
): void {
  res.cookie(REFRESH_COOKIE, token, { ...baseOptions(settings), expires: expiresAt });
}

export function clearRefreshCookie(res: Response, settings: CookieSettings): void {
  res.clearCookie(REFRESH_COOKIE, baseOptions(settings));
}

export function readRefreshCookie(req: Request): string | null {
  const value: unknown = req.cookies?.[REFRESH_COOKIE];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function baseOptions({ secure }: CookieSettings): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'strict', path: REFRESH_COOKIE_PATH };
}
