// Tiến độ theo tài khoản. Client gửi "hành động" (đã xem từ, làm xong một bài) thay vì ghi đè cả cục
// tiến độ → học trên điện thoại và máy tính cùng lúc không xóa mất của nhau.
// XP và sao do SERVER tính bằng cùng hàm trong @meow/core.

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { AttemptInput, xpForAttempt, starsForAttempt, starScope, isGraded, isMyUnit, type Progress, type Stars } from '@meow/core';
import type { Db } from '../db/client.ts';
import * as t from '../db/schema.ts';
import { parse, requireUser, HttpError, noContent } from '../lib/http.ts';

export async function loadProgress(db: Db, userId: number): Promise<Progress> {
  const [[u], seen, practiced, stars] = await Promise.all([
    db.select({ xp: t.users.xp }).from(t.users).where(eq(t.users.id, userId)),
    db.select({ wordId: t.wordSeen.wordId }).from(t.wordSeen).where(eq(t.wordSeen.userId, userId)),
    db.select({ unitId: t.practiceDone.unitId, kind: t.practiceDone.kind }).from(t.practiceDone).where(eq(t.practiceDone.userId, userId)),
    db.select({ scope: t.bestStars.scope, stars: t.bestStars.stars }).from(t.bestStars).where(eq(t.bestStars.userId, userId)),
  ]);
  const p: Progress = { xp: u?.xp ?? 0, learned: {}, practiced: {}, stars: {} };
  seen.forEach((s) => (p.learned[s.wordId] = true));
  practiced.forEach((x) => ((p.practiced[x.unitId] ??= {})[x.kind as keyof Progress['practiced'][string]] = true));
  stars.forEach((s) => (p.stars[s.scope] = s.stars as Stars));
  return p;
}

const Learned = z.object({ wordIds: z.array(z.string().min(1).max(40)).min(1).max(500) });

export function progressRoutes(app: FastifyInstance, db: Db) {
  app.get('/api/progress', async (req) => loadProgress(db, requireUser(req).id));

  app.post('/api/progress/learned', async (req, reply) => {
    const user = requireUser(req);
    const { wordIds } = parse(Learned, req.body);
    // chỉ nhận id có thật (bỏ qua id lạ thay vì lỗi khóa ngoại)
    const known = await db.select({ id: t.words.id }).from(t.words).where(inArray(t.words.id, [...new Set(wordIds)]));
    if (known.length) {
      await db.insert(t.wordSeen).values(known.map((w) => ({ userId: user.id, wordId: w.id }))).onConflictDoNothing();
    }
    return noContent(reply);
  });

  app.post('/api/progress/attempts', async (req) => {
    const user = requireUser(req);
    const a = parse(AttemptInput, req.body);

    // bài / cấp độ phải tồn tại
    if (a.mode === 'level-test') {
      const [lv] = await db.select().from(t.levels).where(eq(t.levels.level, a.level));
      if (!lv) throw new HttpError(404, 'Không có cấp độ này', 'not_found');
          } else if (a.mode !== 'final-test') {
      // Bài "⭐ Từ của tôi" (vd "1-my") không nằm trong bảng units: chỉ hợp lệ khi người này có nội dung riêng ở cấp đó
      const found = isMyUnit(a.unitId)
        ? await db.select({ id: t.customItems.id }).from(t.customItems)
          .where(and(eq(t.customItems.userId, user.id), eq(t.customItems.level, Number.parseInt(a.unitId)), isNull(t.customItems.unitId))).limit(1)
        : await db.select({ id: t.units.id }).from(t.units).where(eq(t.units.id, a.unitId));
      if (!found.length) throw new HttpError(404, 'Không có bài này', 'not_found');
    }

    const xp = xpForAttempt(a);
    const stars = isGraded(a) ? starsForAttempt(a) : null;
    const scope = starScope(a);

    await db.transaction(async (tx) => {
      await tx.insert(t.attempts).values({
        userId: user.id, mode: a.mode, scope, kind: a.mode === 'practice' ? a.kind : null, correct: a.correct, total: a.total, xp,
      });
      await tx.update(t.users).set({ xp: sql`${t.users.xp} + ${xp}`, lastSeenAt: new Date() }).where(eq(t.users.id, user.id));
      if (a.mode === 'practice') {
        await tx.insert(t.practiceDone).values({ userId: user.id, unitId: a.unitId, kind: a.kind })
          .onConflictDoUpdate({ target: [t.practiceDone.userId, t.practiceDone.unitId, t.practiceDone.kind], set: { times: sql`${t.practiceDone.times} + 1`, lastAt: new Date() } });
      } else if (stars !== null) {
        // chỉ ghi khi tốt hơn kỷ lục cũ
        await tx.insert(t.bestStars).values({ userId: user.id, scope, stars })
          .onConflictDoUpdate({
            target: [t.bestStars.userId, t.bestStars.scope],
            set: { stars: sql`greatest(${t.bestStars.stars}, excluded.stars)`, at: sql`case when excluded.stars > ${t.bestStars.stars} then now() else ${t.bestStars.at} end` },
          });
      }
    });
    return { gained: { xp, stars }, progress: await loadProgress(db, user.id) };
  });
}
