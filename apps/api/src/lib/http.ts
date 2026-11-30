import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import type { SessionUser } from './auth.ts';

export class HttpError extends Error {
  // Không dùng `constructor(public status ...)`: Node chạy .ts trực tiếp không hỗ trợ parameter properties
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Validate input bằng zod, sai → 400 kèm danh sách lỗi. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const e = new HttpError(400, 'Dữ liệu gửi lên không hợp lệ', 'invalid_input') as HttpError & { issues?: unknown };
    e.issues = r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw e;
  }
  return r.data;
}

declare module 'fastify' {
  interface FastifyRequest { user: SessionUser | null }
}

export function requireUser(req: FastifyRequest): SessionUser {
  if (!req.user) throw new HttpError(401, 'Bạn cần đăng nhập', 'unauthenticated');
  return req.user;
}

export function requireAdmin(req: FastifyRequest): SessionUser {
  const u = requireUser(req);
  if (u.role !== 'admin') throw new HttpError(403, 'Chỉ admin mới làm được việc này', 'forbidden');
  return u;
}

export const noContent = (reply: FastifyReply) => reply.code(204).send();
