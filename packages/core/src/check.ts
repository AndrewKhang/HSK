// Chấm câu trả lời và tính điểm — hàm thuần, dùng chung cho UI và (sau này) server.

import type { Question, MCQuestion, BuildQuestion, TypeQuestion, MatchQuestion } from './types.ts';

/** Chuẩn hóa câu tiếng Trung để so sánh: bỏ khoảng trắng và dấu câu. */
export const normZh = (t: string) => String(t).replace(/[\s，。？！、,.?!；;：:“”"'‘’…·—\-（）()]/g, '');

export type Answer =
  | { kind: 'mc'; index: number }
  | { kind: 'build'; picked: string[] }
  | { kind: 'type'; text: string }
  | { kind: 'match'; mistakes: number };

/** Nối từ được sai tối đa 1 lần (giống bản gốc). */
export const MATCH_MAX_MISTAKES = 1;

export function checkAnswer(q: Question, a: Answer): boolean {
  switch (q.kind) {
    case 'mc': return a.kind === 'mc' && !!(q as MCQuestion).options[a.index]?.correct;
    case 'build': return a.kind === 'build' && a.picked.join('|') === (q as BuildQuestion).target.join('|');
    case 'type': return a.kind === 'type' && normZh(a.text) !== '' && normZh(a.text) === normZh((q as TypeQuestion).target);
    case 'match': return a.kind === 'match' && a.mistakes <= MATCH_MAX_MISTAKES && (q as MatchQuestion).pairs.length > 0;
  }
}

// ---------- điểm, sao, XP ----------
export const XP_PER_CORRECT = 10;
export const XP_TEST_MULTIPLIER = 2;

export const percent = (correct: number, total: number) => (total ? Math.round((correct / total) * 100) : 0);

/** ≥90% → 3 sao, ≥80% → 2, ≥60% → 1 (giống bản gốc). */
export const starsFor = (pct: number): 0 | 1 | 2 | 3 => (pct >= 90 ? 3 : pct >= 80 ? 2 : pct >= 60 ? 1 : 0);

export const passed = (pct: number) => pct >= 60;
