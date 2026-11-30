import { readCookie, sessionCookieAsBearer, SESSION_COOKIE } from './session-cookie.js';
import type { Request, Response } from 'express';

describe('readCookie', () => {
  it('finds a cookie among others', () => {
    expect(readCookie(`a=1; ${SESSION_COOKIE}=tok.en; b=2`, SESSION_COOKIE)).toBe('tok.en');
  });
  it('returns undefined when absent or no header', () => {
    expect(readCookie('a=1', SESSION_COOKIE)).toBeUndefined();
    expect(readCookie(undefined, SESSION_COOKIE)).toBeUndefined();
  });
  it('does not match a cookie whose name only ends with the same text', () => {
    expect(readCookie(`x${SESSION_COOKIE}=evil`, SESSION_COOKIE)).toBeUndefined();
  });
});

describe('sessionCookieAsBearer', () => {
  const run = (headers: Record<string, string>) => {
    const req = { headers: { ...headers } } as unknown as Request;
    const next = vi.fn();
    sessionCookieAsBearer(req, {} as Response, next);
    expect(next).toHaveBeenCalledOnce();
    return req.headers.authorization;
  };

  it('turns the session cookie into a bearer header', () => {
    expect(run({ cookie: `${SESSION_COOKIE}=abc` })).toBe('Bearer abc');
  });
  it('keeps an explicit Authorization header', () => {
    expect(run({ cookie: `${SESSION_COOKIE}=abc`, authorization: 'Bearer explicit' })).toBe('Bearer explicit');
  });
  it('leaves requests without the cookie alone', () => {
    expect(run({})).toBeUndefined();
  });
});
