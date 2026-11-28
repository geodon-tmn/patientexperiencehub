import type { NextFunction, Request, Response } from 'express';
import { z, type ZodType } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'error',
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Not found') => new HttpError(404, what, 'not_found');
export const badRequest = (msg: string, fields?: Record<string, string>) => new HttpError(400, msg, 'bad_request', fields);
export const conflict = (msg: string, code = 'conflict') => new HttpError(409, msg, code);

/** Parse and validate input; throws a 400 with per-field messages. */
export function parse<T extends ZodType>(schema: T, data: unknown): z.output<T> {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  throw badRequest(Object.values(fields)[0] ?? 'Invalid request', fields);
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.code, message: err.message, fields: err.fields });
    return;
  }
  // body-parser errors
  const anyErr = err as { type?: string; status?: number };
  if (anyErr?.type === 'entity.parse.failed' || anyErr?.type === 'entity.too.large') {
    res.status(anyErr.status ?? 400).json({ error: 'bad_request', message: 'Invalid request body' });
    return;
  }
  req.log?.error({ err }, 'Unhandled error');
  res.status(500).json({ error: 'server_error', message: 'Something went wrong. Please try again.' });
}

export const clientIp = (req: Request) => req.ip ?? null;
