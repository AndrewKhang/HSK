import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq, and, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { newInviteCode } from '../lib/auth.ts';
import { parse, requireAdmin, HttpError, noContent } from '../lib/http.ts';

const NewInvite = z.object({
  role: z.enum(['user', 'admin']).default('user'),
  note: z.string().trim().max(100).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});

export function adminRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/admin/invites', async (req) => {
    requireAdmin(req);
    const creator = alias(t.users, 'creator');
    const usedBy = alias(t.users, 'used_by_user');
    return db.select({
      code: t.invites.code, role: t.invites.role, note: t.invites.note, createdAt: t.invites.createdAt, expiresAt: t.invites.expiresAt,
      usedAt: t.invites.usedAt, usedBy: usedBy.displayName, createdBy: creator.displayName,
    }).from(t.invites)
      .leftJoin(creator, eq(creator.id, t.invites.createdBy))
      .leftJoin(usedBy, eq(usedBy.id, t.invites.usedBy))
      .orderBy(desc(t.invites.createdAt));
  });

  app.post('/api/admin/invites', async (req, reply) => {
    const admin = requireAdmin(req);
    const body = parse(NewInvite, req.body ?? {});
    const [inv] = await db.insert(t.invites).values({
      code: newInviteCode(), role: body.role, note: body.note ?? null, createdBy: admin.id,
      expiresAt: body.expiresInDays ? new Date(Date.now() + body.expiresInDays * 864e5) : null,
    }).returning();
    return reply.code(201).send(inv);
  });

  app.delete('/api/admin/invites/:code', async (req, reply) => {
    requireAdmin(req);
    const { code } = req.params as { code: string };
    const deleted = await db.delete(t.invites).where(and(eq(t.invites.code, code), isNull(t.invites.usedBy))).returning();
    if (!deleted.length) throw new HttpError(404, 'Không có mã này hoặc mã đã được dùng', 'not_found');
    return noContent(reply);
  });

  /** Danh sách thành viên + tóm tắt tiến độ. */
  app.get('/api/admin/users', async (req) => {
    requireAdmin(req);
    // Ghi rõ "users"."id": trong subquery, Drizzle in ${t.users.id} thành "id" trần → Postgres hiểu nhầm
    // thành cột id của bảng bên trong (attempts.id) và đếm sai. Test admin đã bắt được lỗi này.
    const uid = sql.raw('"users"."id"');
    return db.select({
      id: t.users.id, username: t.users.username, displayName: t.users.displayName, role: t.users.role, xp: t.users.xp,
      createdAt: t.users.createdAt, lastSeenAt: t.users.lastSeenAt,
      wordsSeen: sql<number>`(select count(*)::int from ${t.wordSeen} where ${t.wordSeen.userId} = ${uid})`,
      stars: sql<number>`(select coalesce(sum(${t.bestStars.stars}), 0)::int from ${t.bestStars} where ${t.bestStars.userId} = ${uid})`,
      attempts: sql<number>`(select count(*)::int from ${t.attempts} where ${t.attempts.userId} = ${uid})`,
    }).from(t.users).orderBy(desc(t.users.xp));
  });
}
