// Hợp đồng tiến độ dùng chung cho web và API: cùng kiểu dữ liệu, cùng luật tính XP/sao.
// Server là nguồn sự thật; web dùng applyAttempt() để cập nhật ngay (optimistic) và khi chạy offline.

import { z } from 'zod';
import { starsFor, percent, XP_PER_CORRECT, XP_TEST_MULTIPLIER } from './check.ts';
import type { LessonData } from './types.ts';

export const PRACTICE_KIND_IDS = [
  'match', 'matchPinyin', 'fill', 'error', 'build', 'translate', 'listen', 'listenSentence',
  'dialogue', 'dialogueOrder', 'tone', 'typeWord', 'typeSentence', 'dictation', 'grammar', 'book',
] as const;

export type Stars = 0 | 1 | 2 | 3;

export type Progress = {
  xp: number;
  /** id bài ("1-3") hoặc "L1" (kiểm tra cấp độ) → số sao tốt nhất */
  stars: Record<string, Stars>;
  /** wordId đã xem */
  learned: Record<string, true>;
  /** unitId → các dạng luyện tập đã làm */
  practiced: Record<string, Partial<Record<(typeof PRACTICE_KIND_IDS)[number], true>>>;
};

export const emptyProgress = (): Progress => ({ xp: 0, stars: {}, learned: {}, practiced: {} });

/** Một lần làm bài gửi lên server khi kết thúc. */
export const AttemptInput = z
  .discriminatedUnion('mode', [
    z.object({ mode: z.literal('practice'), unitId: z.string().min(1).max(20), kind: z.enum(PRACTICE_KIND_IDS), correct: z.number().int().min(0), total: z.number().int().min(1).max(200) }),
    z.object({ mode: z.literal('unit-test'), unitId: z.string().min(1).max(20), correct: z.number().int().min(0), total: z.number().int().min(1).max(200) }),
    z.object({ mode: z.literal('level-test'), level: z.number().int().min(1).max(9), correct: z.number().int().min(0), total: z.number().int().min(1).max(200) }),
    z.object({ mode: z.literal('final-test'), correct: z.number().int().min(0), total: z.number().int().min(1).max(200) }),

  ])
  .refine((a) => a.correct <= a.total, { message: 'correct không được lớn hơn total' });
export type AttemptInput = z.infer<typeof AttemptInput>;

export const isGraded = (a: AttemptInput) => a.mode !== 'practice';
/** Khóa lưu sao: id bài, "L<n>" cho kiểm tra cấp độ, "final" cho bài test tổng. */
export const starScope = (a: AttemptInput) =>a.mode === 'level-test' ? `L${a.level}` : a.mode === 'final-test' ? 'final' : a.unitId;

/** XP của một lần làm bài: 10/câu đúng, bài kiểm tra cộng thêm 2/câu đúng (giống bản gốc). */
export const xpForAttempt = (a: AttemptInput) => a.correct * XP_PER_CORRECT + (isGraded(a) ? a.correct * XP_TEST_MULTIPLIER : 0);
export const starsForAttempt = (a: AttemptInput): Stars => starsFor(percent(a.correct, a.total));

/** Áp một lần làm bài vào tiến độ (hàm thuần). Sao chỉ tăng, không bao giờ giảm. */
export function applyAttempt(p: Progress, a: AttemptInput): Progress {
  const next: Progress = { ...p, xp: p.xp + xpForAttempt(a) };
  if (a.mode === 'practice') {
    next.practiced = { ...p.practiced, [a.unitId]: { ...p.practiced[a.unitId], [a.kind]: true } };
  } else {
    const scope = starScope(a), s = starsForAttempt(a);
    if (s > (p.stars[scope] ?? 0)) next.stars = { ...p.stars, [scope]: s };
  }
  return next;
}

export function applyLearned(p: Progress, wordIds: string[]): Progress {
  if (wordIds.every((id) => p.learned[id])) return p;
  const learned = { ...p.learned };
  wordIds.forEach((id) => (learned[id] = true));
  return { ...p, learned };
}

// ---------- chỉ số tiến độ (giống công thức bản gốc) ----------
type UnitRef = Pick<LessonData, 'id'> & { wordIds: string[] };

/** (tỉ lệ từ đã xem + min(1, số dạng luyện/3) + có sao) / 3 */
export function unitProgress(p: Progress, u: UnitRef): number {
  const n = u.wordIds.length || 1;
  const learned = u.wordIds.filter((id) => p.learned[id]).length / n;
  const practiced = Math.min(1, Object.keys(p.practiced[u.id] ?? {}).length / 3);
  const tested = (p.stars[u.id] ?? 0) > 0 ? 1 : 0;
  return (learned + practiced + tested) / 3;
}
export const levelProgress = (p: Progress, units: UnitRef[]) =>
  units.length ? Math.round((units.reduce((a, u) => a + unitProgress(p, u), 0) / units.length) * 100) : 0;
