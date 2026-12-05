// "Thêm từ của bạn": CRUD nội dung riêng của từng người. Mọi truy vấn đều lọc theo user đang đăng nhập
// → người này không xem/sửa/xóa được nội dung của người khác (trả 404 như thể không tồn tại).

import type { FastifyInstance } from 'fastify';
import { and, asc, count, eq } from 'drizzle-orm';
import { CustomItemInput, CustomBulkInput, CUSTOM_MAX_ITEMS, type CustomItem } from '@meow/core';
import type { Db } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { parse, requireUser, HttpError, noContent } from '../lib/http.ts';

type Row = typeof t.customItems.$inferSelect;
const toItem = (r: Row) => ({ id: r.id, kind: r.kind, level: r.level, unitId: r.unitId, data: r.data, createdAt: r.createdAt.toISOString() }) as CustomItem;

export function customRoutes(app: FastifyInstance, db: Db) {
  /** Cấp độ phải tồn tại; nếu chọn bài thì bài phải thuộc đúng cấp đó. */
  async function checkPlace(level: number, unitId: string | null) {
    if (unitId) {
      const [u] = await db.select({ level: t.units.level }).from(t.units).where(eq(t.units.id, unitId));
      if (!u || u.level !== level) throw new HttpError(400, 'Bài học không tồn tại hoặc không thuộc cấp này', 'invalid_unit');
    } else {
      const [lv] = await db.select().from(t.levels).where(eq(t.levels.level, level));
      if (!lv) throw new HttpError(400, 'Cấp độ không tồn tại', 'invalid_level');
    }
  }

  async function checkQuota(userId: number, adding: number) {
    const [{ n }] = await db.select({ n: count() }).from(t.customItems).where(eq(t.customItems.userId, userId));
    if (n + adding > CUSTOM_MAX_ITEMS) throw new HttpError(400, `Tối đa ${CUSTOM_MAX_ITEMS} mục cho mỗi người`, 'quota_exceeded');
  }

  const mine = (userId: number, id: number) => and(eq(t.customItems.id, id), eq(t.customItems.userId, userId));
  const idParam = (p: unknown) => {
    const id = Number((p as { id: string }).id);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(404, 'Không tìm thấy', 'not_found');
    return id;
  };

  app.get('/api/my/items', async (req) => {
    const user = requireUser(req);
    const rows = await db.select().from(t.customItems).where(eq(t.customItems.userId, user.id)).orderBy(asc(t.customItems.id));
    return rows.map(toItem);
  });

  app.post('/api/my/items', async (req, reply) => {
    const user = requireUser(req);
    const it = parse(CustomItemInput, req.body);
    await checkPlace(it.level, it.unitId);
    await checkQuota(user.id, 1);
    const [row] = await db.insert(t.customItems).values({ userId: user.id, kind: it.kind, level: it.level, unitId: it.unitId, data: it.data }).returning();
    return reply.code(201).send(toItem(row));
  });

  /** Nhập hàng loạt: tất cả hoặc không gì cả (một câu INSERT). */
  app.post('/api/my/items/bulk', async (req, reply) => {
    const user = requireUser(req);
    const b = parse(CustomBulkInput, req.body);
    await checkPlace(b.level, b.unitId);
    await checkQuota(user.id, b.words.length);
    const rows = await db.insert(t.customItems)
      .values(b.words.map((data) => ({ userId: user.id, kind: 'word' as const, level: b.level, unitId: b.unitId, data })))
      .returning();
    return reply.code(201).send(rows.map(toItem));
  });

  app.put('/api/my/items/:id', async (req) => {
    const user = requireUser(req);
    const id = idParam(req.params);
    const it = parse(CustomItemInput, req.body);
    await checkPlace(it.level, it.unitId);
    const [row] = await db.update(t.customItems)
      .set({ kind: it.kind, level: it.level, unitId: it.unitId, data: it.data, updatedAt: new Date() })
      .where(mine(user.id, id)).returning();
    if (!row) throw new HttpError(404, 'Không tìm thấy', 'not_found');
    return toItem(row);
  });

  app.delete('/api/my/items/:id', async (req, reply) => {
    const user = requireUser(req);
    const deleted = await db.delete(t.customItems).where(mine(user.id, idParam(req.params))).returning({ id: t.customItems.id });
    if (!deleted.length) throw new HttpError(404, 'Không tìm thấy', 'not_found');
    return noContent(reply);
  });
}