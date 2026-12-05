import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { eq, and, isNull, or, gt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { users, invites } from '../db/schema.ts';
import { hashPassword, verifyPassword, createSession, deleteSession, SESSION_COOKIE } from '../lib/auth.ts';
import { parse, requireUser, HttpError, noContent } from '../lib/http.ts';

const Username = z.string().trim().toLowerCase().regex(/^[a-z0-9_.-]{2,30}$/, 'Tên đăng nhập 2–30 ký tự: chữ thường, số, . _ -');
const Password = z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(200);

const Register = z.object({
  code: z.string().trim().toUpperCase().min(4).max(40),
  username: Username,
  displayName: z.string().trim().min(1).max(40),
  password: Password,
});
const Login = z.object({ username: Username, password: z.string().min(1).max(200) });

/** Giới hạn thử: chống dò mật khẩu / mã mời. */
const LIMITED = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };

export function authRoutes(app: FastifyInstance, db: Db, cookieSecure: boolean) {
  const setCookie = (reply: FastifyReply, token: string, expires: Date) =>
    reply.setCookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: cookieSecure, path: '/', expires });

  const validInvite = (code: string) =>
    and(eq(invites.code, code), isNull(invites.usedBy), or(isNull(invites.expiresAt), gt(invites.expiresAt, new Date())));

  app.get('/api/invites/:code', LIMITED, async (req) => {
    const code = String((req.params as { code: string }).code).trim().toUpperCase();
    const [inv] = await db.select({ role: invites.role }).from(invites).where(validInvite(code));
    return inv ? { valid: true, role: inv.role } : { valid: false };
  });

  app.post('/api/auth/register', LIMITED, async (req, reply) => {
    const body = parse(Register, req.body);
    const passwordHash = await hashPassword(body.password);
    const user = await db.transaction(async (tx) => {
      // FOR UPDATE: 2 người dùng cùng một mã cùng lúc thì chỉ một người thành công
      const [inv] = await tx.select().from(invites).where(validInvite(body.code)).for('update');
      if (!inv) throw new HttpError(400, 'Mã mời không đúng, đã dùng hoặc đã hết hạn', 'invalid_invite');
      const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.username, body.username));
      if (taken) throw new HttpError(409, 'Tên đăng nhập đã có người dùng', 'username_taken');
      const [u] = await tx.insert(users).values({
        username: body.username, displayName: body.displayName, passwordHash, role: inv.role, lastSeenAt: new Date(),
      }).returning({ id: users.id, username: users.username, displayName: users.displayName, role: users.role });
      await tx.update(invites).set({ usedBy: u.id, usedAt: new Date() }).where(eq(invites.code, inv.code));
      return u;
    });
    const s = await createSession(db, user.id);
    setCookie(reply, s.token, s.expiresAt);
    return reply.code(201).send({ user });
  });

  app.post('/api/auth/login', LIMITED, async (req, reply) => {
    const body = parse(Login, req.body);
       const [u] = await db.select().from(users).where(eq(users.username, body.username));
    // Báo rõ "không có tài khoản" / "sai mật khẩu" cho đỡ bối rối. Đánh đổi: người ngoài dò được tên nào tồn tại —
    // chấp nhận được vì web nội bộ, đăng ký bằng mã mời, và vẫn giới hạn 10 lần thử/phút (LIMITED).
    if (!u) throw new HttpError(401, 'Không có tài khoản với tên đăng nhập này', 'user_not_found');
    if (!(await verifyPassword(body.password, u.passwordHash))) throw new HttpError(401, 'Sai mật khẩu', 'wrong_password');
    await db.update(users).set({ lastSeenAt: new Date() }).where(eq(users.id, u.id));
    const s = await createSession(db, u.id);
    setCookie(reply, s.token, s.expiresAt);
    return { user: { id: u.id, username: u.username, displayName: u.displayName, role: u.role } };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await deleteSession(db, token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return noContent(reply);
  });

  app.get('/api/auth/me', async (req) => {
    const user = requireUser(req);
    await db.update(users).set({ lastSeenAt: sql`now()` }).where(eq(users.id, user.id));
    return { user };
  });
}
