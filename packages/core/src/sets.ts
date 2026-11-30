// Ghép câu hỏi thành bộ luyện tập / bài kiểm tra (port từ practice, unitQs, mixQs, levelTest).

import type { LessonData, Draft, Question, Word, TextbookLesson } from './types.ts';
import type { I18n } from '@meow/content';
import { type Rng, shuffle, pick, cover, defaultRng } from './random.ts';
import {
  qMeaning, qHanzi, qPinyin, qListen, qFill, qTrans, qListenSentence, qBuild, qError, qMatch,
  qDialogue, qDialogueOrder, qTone, qTypeWord, qTypeSentence, lessonSentences, okFill, okBuild, okEx,
} from './questions.ts';
import { grammarQuestions } from './grammar.ts';
import { PRACTICE_KIND_IDS } from './progress.ts';

/** Gán id và bỏ các câu không tạo được (null). */
export function finalize(qs: (Draft<Question> | null | undefined)[]): Question[] {
  return qs.filter((q): q is Draft<Question> => !!q).map((q, i) => ({ ...q, id: `q${i + 1}` }) as Question);
}

// ---------- danh mục dạng luyện tập ----------
/** Danh sách dạng luyện tập khai báo một chỗ trong progress.ts (dùng chung với API). */
export type PracticeKind = (typeof PRACTICE_KIND_IDS)[number];

export type PracticeInfo = { kind: PracticeKind; icon: string; title: I18n; desc: I18n };

export const PRACTICE_KINDS: PracticeInfo[] = [
  { kind: 'match', icon: '🔗', title: { vi: 'Nối từ', en: 'Match words' }, desc: { vi: 'Nối chữ Hán với nghĩa', en: 'Match words to meanings' } },
  { kind: 'matchPinyin', icon: '🔤', title: { vi: 'Nối chữ', en: 'Match pinyin' }, desc: { vi: 'Nối chữ Hán với pinyin', en: 'Match characters to pinyin' } },
  { kind: 'fill', icon: '✏️', title: { vi: 'Điền từ', en: 'Fill in' }, desc: { vi: 'Điền từ vào câu', en: 'Complete the sentence' } },
  { kind: 'error', icon: '🔍', title: { vi: 'Sửa lỗi sai', en: 'Fix mistakes' }, desc: { vi: 'Chọn câu đúng', en: 'Pick the correct sentence' } },
  { kind: 'build', icon: '🧩', title: { vi: 'Việt → Trung', en: 'Build sentences' }, desc: { vi: 'Ghép từ thành câu', en: 'Tap words in order' } },
  { kind: 'translate', icon: '🌏', title: { vi: 'Trung → Việt', en: 'Translate' }, desc: { vi: 'Hiểu nghĩa câu và từ', en: 'Understand words & sentences' } },
  { kind: 'listen', icon: '🎧', title: { vi: 'Luyện nghe', en: 'Listening' }, desc: { vi: 'Nghe và chọn chữ Hán', en: 'Hear and pick the word' } },
  { kind: 'listenSentence', icon: '👂', title: { vi: 'Nghe câu', en: 'Listen to sentences' }, desc: { vi: 'Nghe câu và chọn nghĩa', en: 'Hear and pick the meaning' } },
  { kind: 'grammar', icon: '🧠', title: { vi: 'Ngữ pháp', en: 'Grammar' }, desc: { vi: 'Điền, sắp xếp, chọn câu đúng', en: 'Fill, order, pick' } },
  { kind: 'dialogue', icon: '💬', title: { vi: 'Hiểu hội thoại', en: 'Dialogue' }, desc: { vi: 'Đọc hội thoại, trả lời', en: 'Read and answer' } },
  { kind: 'dialogueOrder', icon: '🗂️', title: { vi: 'Sắp xếp hội thoại', en: 'Order the dialogue' }, desc: { vi: 'Xếp câu đúng thứ tự', en: 'Put lines in order' } },
  { kind: 'tone', icon: '🎵', title: { vi: 'Thanh điệu', en: 'Tones' }, desc: { vi: 'Nghe và chọn thanh', en: 'Hear the tone' } },
  { kind: 'typeWord', icon: '⌨️', title: { vi: 'Gõ từ', en: 'Type words' }, desc: { vi: 'Gõ chữ Hán theo nghĩa', en: 'Type the Chinese word' } },
  { kind: 'typeSentence', icon: '📝', title: { vi: 'Gõ câu', en: 'Type sentences' }, desc: { vi: 'Dịch và gõ cả câu', en: 'Translate by typing' } },
  { kind: 'dictation', icon: '🎙️', title: { vi: 'Nghe và gõ', en: 'Dictation' }, desc: { vi: 'Nghe rồi gõ lại', en: 'Listen then type' } },
  { kind: 'book', icon: '📘', title: { vi: 'Bài tập trong sách', en: 'Textbook exercises' }, desc: { vi: 'Điền từ theo sách', en: 'From the textbook' } },
];

export type SetContext = { rng?: Rng; textbook?: TextbookLesson };

/** Bộ câu hỏi cho một dạng luyện tập của một bài. Trả mảng rỗng nếu bài không có nội dung cho dạng đó. */
export function practiceSet(kind: PracticeKind, u: LessonData, ctx: SetContext = {}): Question[] {
  const rng = ctx.rng ?? defaultRng;
  const ws = u.words;
  if (!ws.length && kind !== 'tone') return [];
  const each = (list: Word[], make: (w: Word) => Draft<Question> | null, n = 8) =>
    cover(rng, list, Math.min(n, Math.max(list.length, 1))).map(make);
  const fw = ws.filter(okFill), bw = ws.filter(okBuild), xw = ws.filter(okEx);
  const sents = lessonSentences(u);

  switch (kind) {
    case 'match': return finalize(ws.length >= 2 ? [0, 1, 2].map(() => qMatch(rng, ws, 'meaning')) : []);
    case 'matchPinyin': return finalize(ws.length >= 2 ? [0, 1, 2].map(() => qMatch(rng, ws, 'pinyin')) : []);
    case 'fill': return finalize(fw.length ? each(fw, (w) => qFill(rng, w, ws)) : []);
    case 'error': return finalize(shuffle(rng, u.errors).map((e) => qError(rng, e)));
    case 'build': return finalize(bw.length ? each(bw, (w) => qBuild(rng, w, ws)) : []);
    case 'translate': return finalize([...(xw.length ? each(xw, (w) => qTrans(rng, w, ws), 4) : []), ...each(ws, (w) => qMeaning(rng, w, ws), 4)]);
    case 'listen': return finalize(each(ws, (w) => qListen(rng, w, ws)));
    case 'listenSentence': return finalize(xw.length ? each(xw, (w) => qListenSentence(rng, w, ws)) : []);
    case 'grammar': return finalize(shuffle(rng, grammarQuestions(rng, [u], 3)));
    case 'dialogue': return finalize(u.dialogue ? u.dialogue.quiz.map((_, i) => qDialogue(u, i)) : []);
    case 'dialogueOrder': return finalize([qDialogueOrder(rng, u)]);
    case 'tone': return finalize(Array.from({ length: 8 }, () => qTone(rng)));
    case 'typeWord': return finalize(pick(rng, ws, 8).map(qTypeWord));
    case 'typeSentence': return finalize(pick(rng, sents, 6).map((t) => qTypeSentence(t, 'meaning')));
    case 'dictation': return finalize(pick(rng, sents, 6).map((t) => qTypeSentence(t, 'dictation')));
    case 'book':
      return finalize(
        (ctx.textbook?.exercises ?? []).flatMap((ex) =>
          ex.items.map((it) => ({
            kind: 'mc' as const, prompt: 'bookFill' as const, zhOptions: true,
            say: it.before + it.answer + it.after,
            stem: { type: 'fill' as const, parts: [it.before, null, it.after], pinyin: '', hint: it.vi },
            options: shuffle(rng, ex.bank.map((w) => ({ label: w, correct: w === it.answer }))),
            explain: it.before + it.answer + it.after,
          })),
        ),
      );
  }
}

/** Dạng luyện tập nào có nội dung cho bài này (để UI ẩn các nút trống). */
export const availablePractice = (u: LessonData, ctx: SetContext = {}) =>
  PRACTICE_KINDS.filter((p) => practiceSet(p.kind, u, { ...ctx, rng: () => 0.5 }).length > 0);

/** Bài kiểm tra cuối bài: trộn đủ các dạng (port từ unitQs). Cần ≥ 4 từ. */
export function unitTest(u: LessonData, ctx: SetContext = {}): Question[] {
  const rng = ctx.rng ?? defaultRng;
  const ws = u.words;
  if (ws.length < 4) return [];
  const fw = ws.filter(okFill), bw = ws.filter(okBuild), xw = ws.filter(okEx);
  const sents = lessonSentences(u);
  const qs: (Draft<Question> | null)[] = [
    ...cover(rng, ws, 2).map((w) => qMeaning(rng, w, ws)),
    ...cover(rng, ws, 2).map((w) => qHanzi(rng, w, ws)),
    qPinyin(rng, cover(rng, ws, 1)[0], ws),
    ...cover(rng, ws, 2).map((w) => qListen(rng, w, ws)),
    ...(fw.length ? cover(rng, fw, 2).map((w) => qFill(rng, w, ws)) : []),
    ...(xw.length ? [qTrans(rng, cover(rng, xw, 1)[0], ws)] : []),
    ...(bw.length ? cover(rng, bw, 2).map((w) => qBuild(rng, w, ws)) : []),
    qMatch(rng, ws, 'meaning'),
    ...shuffle(rng, u.errors).slice(0, 2).map((e) => qError(rng, e)),
    ...shuffle(rng, grammarQuestions(rng, [u], 1)).slice(0, 3),
    ...(u.dialogue?.quiz.length ? [qDialogue(u, 0), u.dialogue.quiz.length > 1 ? qDialogue(u, 1) : null] : []),
    ...pick(rng, ws, 2).map(qTypeWord),
    ...pick(rng, sents, 2).map((t) => qTypeSentence(t, 'meaning')),
  ];
  return finalize(shuffle(rng, qs));
}

/** Đề trộn nhiều dạng từ một danh sách từ (port từ mixQs) — dùng cho test cấp độ / test tổng. */
export function mixedSet(rng: Rng, words: Word[], pool: Word[], errors: LessonData['errors'], n: number): Draft<Question>[] {
  if (!words.length) return [];
  const ws = shuffle(rng, words);
  const ne = Math.min(errors.length, Math.round(n / 5));
  const qs: (Draft<Question> | null)[] = [];
  for (let i = 0; i < n - ne; i++) {
    const w = ws[i % ws.length];
    switch (i % 7) {
      case 0: qs.push(qMeaning(rng, w, pool)); break;
      case 1: qs.push(qHanzi(rng, w, pool)); break;
      case 2: qs.push(okFill(w) ? qFill(rng, w, pool) : qMeaning(rng, w, pool)); break;
      case 3: qs.push(qListen(rng, w, pool)); break;
      case 4: qs.push(okEx(w) ? qTrans(rng, w, pool) : qPinyin(rng, w, pool)); break;
      case 5: qs.push(okBuild(w) ? qBuild(rng, w, pool) : qHanzi(rng, w, pool)); break;
      case 6: qs.push(qPinyin(rng, w, pool)); break;
    }
  }
  shuffle(rng, errors).slice(0, ne).forEach((e) => qs.push(qError(rng, e)));
  return shuffle(rng, qs.filter((q): q is Draft<Question> => !!q));
}

/** Kiểm tra cả cấp độ: 20 câu trộn + tối đa 3 câu hội thoại (port từ levelTest). */
export function levelTest(units: LessonData[], ctx: SetContext = {}): Question[] {
  const rng = ctx.rng ?? defaultRng;
  const words = units.flatMap((u) => u.words);
  const qs: (Draft<Question> | null)[] = mixedSet(rng, words, words, units.flatMap((u) => u.errors), 20);
  shuffle(rng, units.filter((u) => u.dialogue?.quiz.length)).slice(0, 3)
    .forEach((u) => qs.push(qDialogue(u, Math.floor(rng() * u.dialogue!.quiz.length))));
  return finalize(shuffle(rng, qs));
}

/** Bài test tổng HSK 3.0: mỗi cấp 10 câu trộn, đáp án nhiễu lấy từ mọi cấp (port từ finalTest). */
export function finalTest(levels: { units: LessonData[] }[], ctx: SetContext = {}): Question[] {
  const rng = ctx.rng ?? defaultRng;
  const all = levels.flatMap((l) => l.units.flatMap((u) => u.words));
  const qs = levels.flatMap((l) => mixedSet(rng, l.units.flatMap((u) => u.words), all, l.units.flatMap((u) => u.errors), 10));
  return finalize(shuffle(rng, qs));
}