// Câu hỏi ngữ pháp tạo từ chính câu ví dụ của mỗi điểm ngữ pháp (port từ qGFill/qGOrder/qGPick).

import type { LessonData, Draft, MCQuestion, BuildQuestion, Question } from './types.ts';
import { type Rng, shuffle, pick, pickOne } from './random.ts';
import { HAN, plain } from './questions.ts';

type Grammar = LessonData['grammar'][number];
type Ex = Grammar['examples'][number];

/** Hư từ hay dùng làm chỗ trống / đáp án nhiễu khi điểm ngữ pháp không chỉ rõ từ khóa. */
const FUNCTION_WORDS = ['吗', '呢', '吧', '了', '的', '都', '也', '很', '不', '没', '在', '正在', '会', '能', '可以', '想', '要', '太', '还', '和', '有', '是', '怎么', '怎么样', '几', '多少', '什么', '哪', '谁', '一下', '个', '岁', '们', '这', '那'];

const hint = (e: Ex) => ({ vi: e.vi, en: e.en || e.vi });

/** Kho từ ngắn trong các bài → làm đáp án nhiễu cho câu điền từ. */
export function segmentPool(units: LessonData[]): string[] {
  const set = new Set<string>();
  for (const u of units) {
    u.grammar.forEach((g) => g.examples.forEach((e) => e.segments.forEach((s) => set.add(s))));
    u.words.forEach((w) => [...w.hanzi].length <= 2 && set.add(w.hanzi));
  }
  return [...set].filter((s) => HAN.test(s));
}

export function qGrammarFill(rng: Rng, g: Grammar, e: Ex, pool: string[]): Draft<MCQuestion> | null {
  const segs = e.segments;
  let idx = segs.map((_, i) => i).filter((i) => g.pattern.includes(segs[i]) && HAN.test(segs[i]));
  if (!idx.length) idx = segs.map((_, i) => i).filter((i) => FUNCTION_WORDS.includes(segs[i]));
  const i = pickOne(rng, idx);
  if (i === undefined) return null;
  const ans = segs[i];
  const wrong = pick(rng, [...new Set(pool.length ? pool : FUNCTION_WORDS)].filter((w) => w !== ans && !segs.includes(w) && [...w].length <= Math.max(2, [...ans].length)), 3);
  if (wrong.length < 2) return null;
  return {
    kind: 'mc', prompt: 'grammarFill', say: plain(segs), zhOptions: true,
    stem: { type: 'fill', parts: segs.map((s, k) => (k === i ? null : s)), pinyin: e.pinyin, hint: hint(e) },
    options: shuffle(rng, [{ label: ans, correct: true }, ...wrong.map((w) => ({ label: w, correct: false }))]),
    explain: `${plain(segs)} — ${g.pattern}`,
  };
}

export function qGrammarOrder(rng: Rng, g: Grammar, e: Ex): Draft<BuildQuestion> | null {
  if (e.segments.length < 3 || e.segments.length > 8) return null;
  return {
    kind: 'build', prompt: 'grammarOrder',
    stem: hint(e), pinyin: e.pinyin, target: e.segments, bank: shuffle(rng, e.segments),
    explain: `${plain(e.segments)} (${e.pinyin}) — ${g.pattern}`,
  };
}

/** Câu đúng vs. câu bị đổi chỗ 2 cụm từ cạnh nhau. */
export function qGrammarPick(rng: Rng, g: Grammar, e: Ex): Draft<MCQuestion> | null {
  const segs = e.segments;
  if (segs.length < 3) return null;
  const right = plain(segs);
  let wrong: string | null = null;
  for (let k = 0; k < segs.length - 1 && !wrong; k++) {
    if (segs[k] !== segs[k + 1] && !/[，。？！]/.test(segs[k] + segs[k + 1])) {
      const a = segs.slice();
      [a[k], a[k + 1]] = [a[k + 1], a[k]];
      if (a.join('') !== right) wrong = a.join('');
    }
  }
  if (!wrong) return null;
  return {
    kind: 'mc', prompt: 'grammarPick', zhOptions: true,
    stem: { type: 'text', text: { vi: '🧠 ' + e.vi, en: '🧠 ' + (e.en || e.vi) }, small: true },
    options: shuffle(rng, [{ label: right, correct: true }, { label: wrong, correct: false }]),
    explain: `${right} — ${g.pattern}`,
  };
}

/** Tối đa `perPoint` câu cho mỗi điểm ngữ pháp, thử lần lượt điền từ → sắp xếp → chọn câu đúng. */
export function grammarQuestions(rng: Rng, units: LessonData[], perPoint: number): Draft<Question>[] {
  const pool = segmentPool(units);
  const out: Draft<Question>[] = [];
  for (const u of units) for (const g of u.grammar) {
    const ex = shuffle(rng, g.examples.filter((e) => e.segments.length > 1));
    if (!ex.length) continue;
    const makers = [
      () => qGrammarFill(rng, g, ex[0], pool),
      () => qGrammarOrder(rng, g, ex[Math.min(1, ex.length - 1)]),
      () => qGrammarPick(rng, g, ex[Math.min(2, ex.length - 1)]),
    ];
    let got = 0;
    for (const make of makers) {
      if (got >= perPoint) break;
      const q = make();
      if (q) { out.push(q); got++; }
    }
  }
  return out;
}
