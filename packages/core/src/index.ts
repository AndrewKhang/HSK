import type { Word, Level } from '@meow/content';
import type { LessonData } from './types.ts';

export * from './types.ts';
export * from './random.ts';
export * from './prompts.ts';
export * from './questions.ts';
export * from './grammar.ts';
export * from './sets.ts';
export * from './check.ts';
export * from './progress.ts';
export * from './custom.ts';

/** Gắn danh sách từ vào từng bài (bài lưu wordIds, quiz cần object Word). */
export function resolveLevels(levels: Level[], words: Word[]): (Omit<Level, 'units'> & { units: LessonData[] })[] {
  const byId = new Map(words.map((w) => [w.id, w]));
  return levels.map((lv) => ({
    ...lv,
    units: lv.units.map((u) => ({
      ...u,
      words: u.wordIds.map((id) => {
        const w = byId.get(id);
        if (!w) throw new Error(`Bài ${u.id} tham chiếu từ không tồn tại: ${id}`);
        return w;
      }),
    })),
  }));
}
