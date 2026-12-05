// "Thêm từ của bạn": từ vựng / ngữ pháp do từng người tự thêm (port từ vAdd + rebuild của bản gốc).
// Schema dùng chung: web validate trước khi gửi, API validate lại trước khi lưu.
// Nội dung riêng được GHÉP vào bài ở phía client (withCustom / myUnit) để API nội dung chung vẫn cache được (ETag).

import { z } from 'zod';
import type { Word } from '@meow/content';
import type { LessonData } from './types.ts';

// ---------- bài riêng "⭐ Từ của tôi" (mỗi cấp một bài ảo) ----------
export const myUnitId = (level: number) => `${level}-my`;
export const isMyUnit = (id: string) => /^\d+-my$/.test(id);
export const customWordId = (itemId: number) => `my:${itemId}`;
export const isCustomWordId = (id: string) => id.startsWith('my:');

/**
 * Tách câu ví dụ thành các từ (giống normSeg bản gốc):
 * - có dấu | thì tách theo |, và một mảnh phải đúng bằng từ đang thêm;
 * - không có | thì tách thành [trước, từ, sau] quanh vị trí của từ.
 * Trả null nếu câu không chứa từ.
 */
export function splitExample(sentence: string, hanzi: string): string[] | null {
  const s = sentence.replace(/\s+/g, '');
  const h = hanzi.trim();
  if (!s || !h) return null;
  if (s.includes('|')) {
    const parts = s.split('|').filter(Boolean);
    return parts.includes(h) ? parts : null;
  }
  const i = s.indexOf(h);
  if (i < 0) return null;
  return [s.slice(0, i), h, s.slice(i + h.length)].filter(Boolean);
}

// ---------- schema ----------
const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => text(max).min(1);

const Sentence = z.object({
  segments: z.array(required(40)).min(1).max(40),
  pinyin: text(300),
  vi: text(300),
  en: text(300),
});

export const CustomWordData = z
  .object({
    hanzi: required(20),
    pinyin: required(80),
    meaning: z.object({ vi: required(120), en: required(120) }),
    emoji: text(16),
    breakdown: text(200),
    example: Sentence,
  })
  .refine((d) => d.example.segments.includes(d.hanzi), { message: 'Câu ví dụ phải chứa từ này', path: ['example'] });
export type CustomWordData = z.infer<typeof CustomWordData>;

export const CustomGrammarData = z.object({
  pattern: required(120),
  explain: z.object({ vi: required(600), en: required(600) }),
  examples: z.array(Sentence).min(1).max(3),
});
export type CustomGrammarData = z.infer<typeof CustomGrammarData>;

const Place = {
  level: z.number().int().min(1).max(9),
  /** null = bài riêng "⭐ Từ của tôi" của cấp đó */
  unitId: z.string().min(1).max(20).nullable(),
};

export const CustomItemInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('word'), ...Place, data: CustomWordData }),
  z.object({ kind: z.literal('grammar'), ...Place, data: CustomGrammarData }),
]);
export type CustomItemInput = z.infer<typeof CustomItemInput>;

export const CustomBulkInput = z.object({ ...Place, words: z.array(CustomWordData).min(1).max(200) });
export type CustomBulkInput = z.infer<typeof CustomBulkInput>;

export type CustomItem = CustomItemInput & { id: number; createdAt: string };

/** Giới hạn mỗi người (chống spam / lỡ tay dán file quá lớn). */
export const CUSTOM_MAX_ITEMS = 1000;

// ---------- nhập hàng loạt ----------
export type BulkLine = { line: number; ok: true; data: CustomWordData } | { line: number; ok: false; reason: 'columns' | 'example' };

/**
 * Mỗi dòng: chữ Hán ; pinyin ; nghĩa Việt ; nghĩa Anh ; bộ thủ ; câu ví dụ ; pinyin câu ; dịch câu
 * (phân cách bằng Tab — dán từ Excel — hoặc dấu ;). Bắt buộc 3 cột đầu + câu ví dụ, giống bản gốc.
 */
export function parseBulk(textValue: string): BulkLine[] {
  return textValue.split(/\r?\n/).map((raw, i) => ({ raw: raw.trim(), line: i + 1 })).filter((l) => l.raw).map(({ raw, line }): BulkLine => {
    const c = (raw.includes('\t') ? raw.split('\t') : raw.split(';')).map((x) => x.trim());
    const [hanzi, pinyin, vi, en, breakdown, ex, exPinyin, exVi] = c;
    if (!hanzi || !pinyin || !vi || !ex) return { line, ok: false, reason: 'columns' };
    const segments = splitExample(ex, hanzi);
    if (!segments) return { line, ok: false, reason: 'example' };
    return {
      line, ok: true,
      data: { hanzi, pinyin, meaning: { vi, en: en || vi }, emoji: '', breakdown: breakdown ?? '', example: { segments, pinyin: exPinyin ?? '', vi: exVi ?? '', en: exVi ?? '' } },
    };
  });
}

// ---------- ghép vào bài ----------
function toWord(it: Extract<CustomItem, { kind: 'word' }>): Word {
  const d = it.data;
  return {
    id: customWordId(it.id), hanzi: d.hanzi, pinyin: d.pinyin, meaning: d.meaning, emoji: d.emoji, breakdown: d.breakdown,
    pos: [], proper: false, level: it.level,
    examples: [{ ...d.example, vi: d.example.vi || d.example.en, en: d.example.en || d.example.vi }],
  };
}

/** Bỏ từ trùng chữ Hán: với từ đã có trong bài, hoặc từ riêng bị thêm 2 lần (giữ cái có trước). */
function dedupe(existing: Word[], added: Word[]): Word[] {
  const seen = new Set(existing.map((w) => w.hanzi));
  return added.filter((w) => !seen.has(w.hanzi) && !!seen.add(w.hanzi));
}

const isWord = (i: CustomItem): i is Extract<CustomItem, { kind: 'word' }> => i.kind === 'word';
const isGrammar = (i: CustomItem): i is Extract<CustomItem, { kind: 'grammar' }> => i.kind === 'grammar';

/** Thêm từ/ngữ pháp riêng của người dùng vào một bài có sẵn (thứ tự: cũ → mới). */
export function withCustom<U extends LessonData>(u: U, items: CustomItem[]): U {
  const mine = items.filter((i) => i.unitId === u.id);
  if (!mine.length) return u;
  const words = dedupe(u.words, mine.filter(isWord).map(toWord));
  return {
    ...u,
    words: [...u.words, ...words],
    wordIds: [...u.wordIds, ...words.map((w) => w.id)],
    grammar: [...u.grammar, ...mine.filter(isGrammar).map((g) => g.data)],
  };
}

/** Bài ảo "⭐ Từ của tôi" của một cấp, hoặc null nếu cấp đó chưa có nội dung riêng. */
export function myUnit(level: number, items: CustomItem[]): LessonData | null {
  const mine = items.filter((i) => i.level === level && i.unitId === null);
  if (!mine.length) return null;
  const words = dedupe([], mine.filter(isWord).map(toWord));
  return {
    id: myUnitId(level), level, order: 999, kind: 'topic', title: { vi: 'Từ của tôi', en: 'My words' }, icon: '⭐',
    wordIds: words.map((w) => w.id), words, grammar: mine.filter(isGrammar).map((g) => g.data), errors: [], dialogue: null,
  };
}