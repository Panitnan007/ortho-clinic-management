import type { NextFunction, Request, Response } from 'express';

/** httpOnly cookie that carries the access token for the web app. */
export const SESSION_COOKIE = 'ortho_session';
const COOKIE_PATH = '/api';

/** Value of one cookie from the raw Cookie header (no cookie-parser dependency needed for a single cookie). */
export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}

/**
 * HttpOnly: page scripts can't read it. SameSite=Strict: other sites can't make the browser send it,
 * so no CSRF token is needed. Secure whenever the request came over HTTPS (or COOKIE_SECURE=true).
 */
export function setSessionCookie(req: Request, res: Response, token: string, expiresInSeconds: number) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure || process.env.COOKIE_SECURE === 'true',
    path: COOKIE_PATH,
    maxAge: expiresInSeconds * 1000,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'strict', path: COOKIE_PATH });
}

/**
 * Lets the standard bearer-token provider authenticate cookie requests: when a request has no
 * Authorization header, the session cookie is presented as `Bearer <token>`. An explicit header
 * (Swagger, scripts) always wins.
 */
export function sessionCookieAsBearer(req: Request, _res: Response, next: NextFunction) {
  if (!req.headers.authorization) {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (token) req.headers.authorization = `Bearer ${token}`;
  }
  next();
}
