import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Word, Level, TextbookLesson } from '@meow/content';
import {
  resolveLevels, seededRng, shuffle, cover, practiceSet, unitTest, levelTest, PRACTICE_KINDS,
  checkAnswer, starsFor, percent, normZh, swapNeighbours, labelKey, qMeaning, plain,
  xpForAttempt, applyAttempt, applyLearned, emptyProgress, unitProgress, AttemptInput,
  type Question, type LessonData,
} from '../src/index.ts';

// Dùng bộ dữ liệu đầy đủ nếu có (máy dev), không thì bộ mẫu (CI / repo public).
const dataRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../content/data');
const set = fs.existsSync(path.join(dataRoot, 'full/words.json')) ? 'full' : 'sample';
const load = <T>(f: string): T => JSON.parse(fs.readFileSync(path.join(dataRoot, set, f), 'utf8'));
const words = load<Word[]>('words.json');
const levels = resolveLevels(load<Level[]>('levels.json'), words);
const textbook = new Map(load<TextbookLesson[]>('textbook.json').map((t) => [t.unitId, t]));
const units = levels.flatMap((l) => l.units);

/** Các bất biến mọi câu hỏi phải thỏa, bất kể dữ liệu hay seed. */
function assertValid(q: Question, where: string) {
  const ctx = `${where} · ${q.id} · ${q.prompt}`;
  switch (q.kind) {
    case 'mc': {
      expect(q.options.length, ctx).toBeGreaterThanOrEqual(2);
      expect(q.options.filter((o) => o.correct).length, `${ctx}: đúng 1 đáp án đúng`).toBe(1);
      const keys = q.options.map((o) => labelKey(o.label));
      expect(new Set(keys).size, `${ctx}: đáp án không trùng`).toBe(keys.length);
      if (q.stem.type === 'fill') expect(q.stem.parts.filter((p) => p === null).length, ctx).toBe(1);
      break;
    }
    case 'build': {
      expect(q.target.length, ctx).toBeGreaterThan(0);
      // kho chữ phải chứa đủ mọi mảnh của đáp án (tính cả số lần lặp)
      const bank = [...q.bank];
      for (const t of q.target) {
        const i = bank.indexOf(t);
        expect(i, `${ctx}: thiếu mảnh "${t}"`).toBeGreaterThanOrEqual(0);
        bank.splice(i, 1);
      }
      break;
    }
    case 'match':
      expect(q.pairs.length, ctx).toBeGreaterThanOrEqual(2);
      expect(new Set(q.pairs.map((p) => p.left)).size, ctx).toBe(q.pairs.length);
      break;
    case 'type':
      expect(normZh(q.target), ctx).not.toBe('');
      break;
  }
}

describe(`dữ liệu (${set})`, () => {
  it('nạp được và mọi bài đều có từ', () => {
    expect(units.length).toBeGreaterThan(0);
    for (const u of units) expect(u.words.length, u.id).toBeGreaterThan(0);
  });
});

describe('random', () => {
  it('cùng seed → cùng kết quả', () => {
    expect(shuffle(seededRng(42), [1, 2, 3, 4, 5])).toEqual(shuffle(seededRng(42), [1, 2, 3, 4, 5]));
  });
  it('cover phủ hết danh sách trước khi lặp', () => {
    const out = cover(seededRng(1), ['a', 'b', 'c'], 5);
    expect(new Set(out.slice(0, 3)).size).toBe(3);
  });
});

describe('bất biến của câu hỏi trên toàn bộ dữ liệu', () => {
  const seeds = [1, 2, 3, 7, 42];
  for (const kind of PRACTICE_KINDS.map((p) => p.kind)) {
    it(`luyện tập: ${kind}`, () => {
      for (const u of units) for (const s of seeds) {
        const qs = practiceSet(kind, u, { rng: seededRng(s), textbook: textbook.get(u.id) });
        qs.forEach((q) => assertValid(q, `${u.id}#${s}`));
      }
    });
  }
  it('kiểm tra cuối bài', () => {
    for (const u of units) for (const s of seeds) {
      const qs = unitTest(u, { rng: seededRng(s) });
      if (u.words.length >= 4) expect(qs.length, u.id).toBeGreaterThanOrEqual(10);
      qs.forEach((q) => assertValid(q, `${u.id}#${s}`));
      expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
    }
  });
  it('kiểm tra cấp độ', () => {
    for (const lv of levels) for (const s of seeds) {
      const qs = levelTest(lv.units, { rng: seededRng(s) });
      expect(qs.length, lv.name).toBeGreaterThanOrEqual(20);
      qs.forEach((q) => assertValid(q, `${lv.name}#${s}`));
    }
  });
  it('cùng seed → cùng đề', () => {
    const u = units.find((x) => x.words.length >= 4)!;
    const strip = (qs: Question[]) => JSON.stringify(qs);
    expect(strip(unitTest(u, { rng: seededRng(9) }))).toBe(strip(unitTest(u, { rng: seededRng(9) })));
  });
});

describe('câu hỏi cụ thể', () => {
  const u: LessonData = units.find((x) => x.words.length >= 4)!;
  it('qMeaning: đáp án đúng là nghĩa của từ, đề là chữ Hán', () => {
    const w = u.words[0];
    const q = qMeaning(seededRng(5), w, u.words);
    expect(q.stem).toMatchObject({ type: 'text', text: w.hanzi, sub: w.pinyin });
    expect(q.options.find((o) => o.correct)!.label).toEqual(w.meaning);
  });
  it('điền từ: lắp đáp án đúng vào chỗ trống ra đúng câu ví dụ', () => {
    for (const q of practiceSet('fill', u, { rng: seededRng(3) })) {
      if (q.kind !== 'mc' || q.stem.type !== 'fill') continue;
      const ans = q.options.find((o) => o.correct)!.label as string;
      const sentence = q.stem.parts.map((p) => p ?? ans).join('');
      expect(u.words.some((w) => w.examples.some((e) => plain(e.segments) === sentence))).toBe(true);
    }
  });
  it('swapNeighbours luôn tạo câu khác câu gốc', () => {
    for (const s of ['我学汉语', '你叫什么', '好', '哈哈']) expect(swapNeighbours(s)).not.toBe(s);
  });
});

describe('chấm điểm', () => {
  const [q] = practiceSet('typeWord', units[0], { rng: seededRng(1) });
  it('gõ chữ: bỏ qua dấu câu và khoảng trắng, không nhận chuỗi rỗng', () => {
    if (q.kind !== 'type') throw new Error('expected type');
    expect(checkAnswer(q, { kind: 'type', text: ` ${q.target}。` })).toBe(true);
    expect(checkAnswer(q, { kind: 'type', text: '' })).toBe(false);
  });
  it('sắp xếp câu: đúng thứ tự mới đúng', () => {
    const b = practiceSet('build', units.find((x) => practiceSet('build', x).length)!, { rng: seededRng(1) })[0];
    if (b.kind !== 'build') throw new Error('expected build');
    expect(checkAnswer(b, { kind: 'build', picked: b.target })).toBe(true);
    expect(checkAnswer(b, { kind: 'build', picked: [...b.target].reverse() })).toBe(b.target.length === 1);
  });
  it('nối từ: sai tối đa 1 lần', () => {
    const m = practiceSet('match', units[0], { rng: seededRng(1) })[0];
    expect(checkAnswer(m, { kind: 'match', mistakes: 1 })).toBe(true);
    expect(checkAnswer(m, { kind: 'match', mistakes: 2 })).toBe(false);
  });
  it('sao: 60/80/90%', () => {
    expect([59, 60, 79, 80, 89, 90, 100].map(starsFor)).toEqual([0, 1, 1, 2, 2, 3, 3]);
    expect(percent(7, 10)).toBe(70);
    expect(percent(0, 0)).toBe(0);
  });
});

describe('tiến độ (dùng chung web/API)', () => {
  it('XP: luyện tập 10/câu, kiểm tra 12/câu', () => {
    expect(xpForAttempt({ mode: 'practice', unitId: '1-1', kind: 'fill', correct: 3, total: 5 })).toBe(30);
    expect(xpForAttempt({ mode: 'unit-test', unitId: '1-1', correct: 3, total: 5 })).toBe(36);
  });
  it('sao chỉ tăng, không giảm', () => {
    let p = emptyProgress();
    p = applyAttempt(p, { mode: 'unit-test', unitId: '1-1', correct: 9, total: 10 });
    expect(p.stars['1-1']).toBe(3);
    p = applyAttempt(p, { mode: 'unit-test', unitId: '1-1', correct: 1, total: 10 });
    expect(p.stars['1-1']).toBe(3);
    p = applyAttempt(p, { mode: 'level-test', level: 2, correct: 16, total: 20 });
    expect(p.stars.L2).toBe(2);
  });
  it('luyện tập ghi nhận dạng đã làm; tiến độ bài theo công thức gốc', () => {
    let p = applyAttempt(emptyProgress(), { mode: 'practice', unitId: 'u', kind: 'fill', correct: 0, total: 3 });
    p = applyLearned(p, ['a', 'b']);
    // (2/4 từ + 1/3 dạng + 0 sao) / 3
    expect(unitProgress(p, { id: 'u', wordIds: ['a', 'b', 'c', 'd'] })).toBeCloseTo((0.5 + 1 / 3) / 3);
  });
  it('AttemptInput từ chối dữ liệu bậy', () => {
    expect(AttemptInput.safeParse({ mode: 'unit-test', unitId: '1-1', correct: 11, total: 10 }).success).toBe(false);
    expect(AttemptInput.safeParse({ mode: 'practice', unitId: '1-1', kind: 'hack', correct: 1, total: 1 }).success).toBe(false);
  });
});
