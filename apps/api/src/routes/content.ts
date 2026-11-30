// Nội dung học — yêu cầu đăng nhập (dữ liệu giáo trình là private).
// Có ETag theo hash nội dung: trình duyệt hỏi lại sẽ nhận 304, không tải lại.

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { asc, eq, inArray } from 'drizzle-orm';
import type { LessonData } from '@meow/core';
import type { Db } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { requireUser, HttpError } from '../lib/http.ts';
import { getMeta } from '../lib/content.ts';

type UnitRow = typeof t.units.$inferSelect;

function toLesson(u: UnitRow, words: LessonData['words']): LessonData & { wordIds: string[] } {
  return {
    id: u.id, level: u.level, order: u.ord, kind: u.kind, zh: u.zh ?? undefined, title: u.title, icon: u.icon,
    topicId: u.topicId ?? undefined, grammar: u.grammar, errors: u.errors, dialogue: u.dialogue ?? null,
    wordIds: words.map((w) => w.id), words,
  };
}

export function contentRoutes(app: FastifyInstance, db: Db) {
  /** Trả 304 nếu client đã có đúng phiên bản nội dung. */
  async function cached(req: FastifyRequest, reply: FastifyReply) {
    requireUser(req);
    const etag = `"${(await getMeta(db, 'content_hash')) ?? 'none'}"`;
    reply.header('etag', etag).header('cache-control', 'private, no-cache');
    if (req.headers['if-none-match'] === etag) { reply.code(304).send(); return true; }
    return false;
  }

  /** Bài kèm danh sách từ (đúng thứ tự trong bài). */
  async function lessons(rows: UnitRow[]) {
    if (!rows.length) return [];
    const links = await db.select({ unitId: t.unitWords.unitId, word: t.words }).from(t.unitWords)
      .innerJoin(t.words, eq(t.words.id, t.unitWords.wordId))
      .where(inArray(t.unitWords.unitId, rows.map((r) => r.id)))
      .orderBy(asc(t.unitWords.unitId), asc(t.unitWords.position));
    const byUnit = new Map<string, LessonData['words']>();
    for (const l of links) (byUnit.get(l.unitId) ?? byUnit.set(l.unitId, []).get(l.unitId)!).push(l.word);
    return rows.map((r) => toLesson(r, byUnit.get(r.id) ?? []));
  }

  /** Mục lục: cấp độ → bài (chỉ id từ, không kèm nội dung) — nhẹ, đủ cho trang chủ/cấp độ/tiến độ. */
  app.get('/api/catalog', async (req, reply) => {
    if (await cached(req, reply)) return;
    const [lv, us, links] = await Promise.all([
      db.select().from(t.levels).orderBy(asc(t.levels.level)),
      db.select({ id: t.units.id, level: t.units.level, ord: t.units.ord, kind: t.units.kind, zh: t.units.zh, title: t.units.title, icon: t.units.icon, topicId: t.units.topicId })
        .from(t.units).orderBy(asc(t.units.level), asc(t.units.ord)),
      db.select().from(t.unitWords).orderBy(asc(t.unitWords.unitId), asc(t.unitWords.position)),
    ]);
    const ids = new Map<string, string[]>();
    for (const l of links) (ids.get(l.unitId) ?? ids.set(l.unitId, []).get(l.unitId)!).push(l.wordId);
    return {
      set: (await getMeta(db, 'content_set')) ?? 'unknown',
      levels: lv.map((l) => ({
        level: l.level, name: l.name,
        units: us.filter((u) => u.level === l.level).map((u) => ({
          id: u.id, level: u.level, order: u.ord, kind: u.kind, zh: u.zh ?? undefined, title: u.title, icon: u.icon,
          topicId: u.topicId ?? undefined, wordIds: ids.get(u.id) ?? [],
        })),
      })),
    };
  });

  app.get('/api/units/:id', async (req, reply) => {
    if (await cached(req, reply)) return;
    const { id } = req.params as { id: string };
    const [row] = await db.select().from(t.units).where(eq(t.units.id, id));
    if (!row) throw new HttpError(404, 'Không có bài này', 'not_found');
    const [unit] = await lessons([row]);
    return { unit, textbook: row.textbook ?? null };
  });

  /** Toàn bộ bài của một cấp — cho bài kiểm tra cấp độ. */
  app.get('/api/levels/:n', async (req, reply) => {
    if (await cached(req, reply)) return;
    const n = Number((req.params as { n: string }).n);
    const [lv] = Number.isInteger(n) ? await db.select().from(t.levels).where(eq(t.levels.level, n)) : [];
    if (!lv) throw new HttpError(404, 'Không có cấp độ này', 'not_found');
    const rows = await db.select().from(t.units).where(eq(t.units.level, n)).orderBy(asc(t.units.ord));
    return { level: lv.level, name: lv.name, units: await lessons(rows) };
  });
}
