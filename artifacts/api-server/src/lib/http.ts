import type { NextFunction, Request, Response, RequestHandler } from 'express';
import type { ZodTypeAny, infer as ZInfer } from 'zod';

declare module 'express-session' {
  interface SessionData {
    userId?: number;
  }
}

export class HttpError extends Error {
  /** `extra` is merged into the JSON error body (e.g. { attemptsLeft: 2 }). Never put card data in it. */
  constructor(public status: number, public code: string, message?: string, public extra?: Record<string, unknown>) {
    super(message ?? code);
  }
}

/** Parse and validate with Zod; throws a 400 with the issues. */
export function parse<S extends ZodTypeAny>(schema: S, data: unknown): ZInfer<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new HttpError(400, 'validation_error', first ? `${first.path.join('.')}: ${first.message}` : 'Invalid input');
  }
  return r.data;
}

/** Wrap an async handler so thrown errors reach the error middleware. */
export const ah = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.session.userId) return next(new HttpError(401, 'unauthenticated', 'Please log in.'));
  next();
}

/** The session user's id. Never read a user id from the request body. */
export function uid(req: Request): number {
  const id = req.session.userId;
  if (!id) throw new HttpError(401, 'unauthenticated');
  return id;
}

export const intParam = (v: unknown) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'validation_error', 'Invalid id');
  return n;
};
