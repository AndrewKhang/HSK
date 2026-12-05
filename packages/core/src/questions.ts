// Các hàm tạo câu hỏi — port từ "question makers" của bản HTML gốc.
// Khác biệt có chủ đích so với bản gốc:
//  - Hàm thuần: nhận rng, không đọc state/ngôn ngữ global → test được, chạy được cả ở server.
//  - Văn bản giao diện để dạng {vi, en}, UI tự chọn ngôn ngữ.
//  - Lọc đáp án nhiễu trùng nhau (bản gốc có thể ra 2 đáp án giống hệt nhau).
//  - Một từ có thể có nhiều câu ví dụ → chọn ngẫu nhiên trong các câu hợp lệ.

import type { Word, LessonData, Draft, MCQuestion, BuildQuestion, MatchQuestion, TypeQuestion, Option, Label } from './types.ts';
import { labelKey } from './types.ts';
import { type Rng, shuffle, pick, pickOne } from './random.ts';

type Example = Word['examples'][number];
type Err = LessonData['errors'][number];

export const HAN = /[一-鿿]/;
export const plain = (segments: string[]) => segments.join('');
const meaning = (w: Word): Label => w.meaning;

// ---------- chọn câu ví dụ phù hợp ----------
const hasTrans = (e: Example) => !!(e.segments.length && e.vi);
const canFill = (w: Word) => (e: Example) => hasTrans(e) && e.segments.includes(w.hanzi);
const canBuild = (e: Example) => e.segments.length >= 3 && e.segments.length <= 8;

export const okEx = (w: Word) => w.examples.some(hasTrans);
export const okFill = (w: Word) => w.examples.some(canFill(w));
export const okBuild = (w: Word) => w.examples.some(canBuild);

const exampleFor = (rng: Rng, w: Word, ok: (e: Example) => boolean) => pickOne(rng, w.examples.filter(ok));

// ---------- đáp án nhiễu ----------
/** Các từ khác nghĩa với w (khác cả chữ và nghĩa, cả tiếng Việt lẫn tiếng Anh). */
const others = (w: Word, pool: Word[]) =>
  pool.filter((x) => x.hanzi !== w.hanzi && x.meaning.vi !== w.meaning.vi && x.meaning.en !== w.meaning.en);

/** Ghép đáp án đúng + tối đa n đáp án nhiễu KHÔNG trùng nhau rồi xáo. */
function options(rng: Rng, correct: Label, candidates: Label[], n = 3): Option[] {
  const seen = new Set([labelKey(correct)]);
  const wrong: Label[] = [];
  for (const c of shuffle(rng, candidates)) {
    const k = labelKey(c);
    if (seen.has(k)) continue;
    seen.add(k);
    wrong.push(c);
    if (wrong.length === n) break;
  }
  return shuffle(rng, [{ label: correct, correct: true }, ...wrong.map((label) => ({ label, correct: false }))]);
}

// ---------- từ vựng ----------
export function qMeaning(rng: Rng, w: Word, pool: Word[]): Draft<MCQuestion> {
  return {
    kind: 'mc', prompt: 'meaning', say: w.hanzi,
    stem: { type: 'text', text: w.hanzi, sub: w.pinyin },
    options: options(rng, meaning(w), others(w, pool).map(meaning)),
    explain: `${w.hanzi} (${w.pinyin}) = ${w.meaning.vi} / ${w.meaning.en}`,
  };
}

export function qHanzi(rng: Rng, w: Word, pool: Word[]): Draft<MCQuestion> {
  const e = w.emoji ? w.emoji + ' ' : '';
  return {
    kind: 'mc', prompt: 'hanzi', zhOptions: true,
    stem: { type: 'text', text: { vi: e + w.meaning.vi, en: e + w.meaning.en } },
    options: options(rng, w.hanzi, others(w, pool).map((x) => x.hanzi)),
    explain: `${w.hanzi} (${w.pinyin})`,
  };
}

export function qPinyin(rng: Rng, w: Word, pool: Word[]): Draft<MCQuestion> {
  return {
    kind: 'mc', prompt: 'pinyin', say: w.hanzi,
    stem: { type: 'text', text: w.hanzi },
    options: options(rng, w.pinyin, pool.filter((x) => x.pinyin !== w.pinyin).map((x) => x.pinyin)),
    explain: `${w.hanzi} = ${w.pinyin}`,
  };
}

export function qListen(rng: Rng, w: Word, pool: Word[]): Draft<MCQuestion> {
  return {
    kind: 'mc', prompt: 'listen', say: w.hanzi, autoplay: true, zhOptions: true,
    stem: { type: 'audio' },
    options: options(rng, w.hanzi, others(w, pool).map((x) => x.hanzi)),
    explain: { vi: `${w.hanzi} (${w.pinyin}) = ${w.meaning.vi}`, en: `${w.hanzi} (${w.pinyin}) = ${w.meaning.en}` },
  };
}

export function qFill(rng: Rng, w: Word, pool: Word[]): Draft<MCQuestion> | null {
  const ex = exampleFor(rng, w, canFill(w));
  if (!ex) return null;
  const i = ex.segments.indexOf(w.hanzi);
  return {
    kind: 'mc', prompt: 'fill', say: plain(ex.segments), zhOptions: true,
    stem: { type: 'fill', parts: ex.segments.map((s, k) => (k === i ? null : s)), pinyin: ex.pinyin, hint: { vi: ex.vi, en: ex.en || ex.vi } },
    options: options(rng, w.hanzi, others(w, pool).filter((x) => !ex.segments.includes(x.hanzi)).map((x) => x.hanzi)),
    explain: `${plain(ex.segments)} (${ex.pinyin})`,
  };
}

export function qTrans(rng: Rng, w: Word, pool: Word[]): Draft<MCQuestion> | null {
  const ex = exampleFor(rng, w, hasTrans);
  if (!ex) return null;
  const tr = (e: Example): Label => ({ vi: e.vi, en: e.en || e.vi });
  const distract = pool.filter((x) => x.hanzi !== w.hanzi).flatMap((x) => x.examples.filter(hasTrans).slice(0, 1).map(tr));
  return {
    kind: 'mc', prompt: 'trans', say: plain(ex.segments),
    stem: { type: 'text', text: plain(ex.segments), sub: ex.pinyin, small: true },
    options: options(rng, tr(ex), distract),
    explain: `${plain(ex.segments)} = ${ex.vi} / ${ex.en}`,
  };
}

/** Nghe câu ví dụ rồi chọn nghĩa (bản gốc: "listen2"). */
export function qListenSentence(rng: Rng, w: Word, pool: Word[]): Draft<MCQuestion> | null {
  const q = qTrans(rng, w, pool);
  if (!q) return null;
  return { ...q, prompt: 'listenSentence', autoplay: true, stem: { type: 'audio' } };
}

export function qBuild(rng: Rng, w: Word, pool: Word[]): Draft<BuildQuestion> | null {
  const ex = exampleFor(rng, w, canBuild);
  if (!ex) return null;
  const extra = pick(
    rng,
    [...new Set(pool.filter((x) => x.hanzi !== w.hanzi).flatMap((x) => x.examples.flatMap((e) => e.segments)))].filter((s) => !ex.segments.includes(s)),
    2,
  );
  return {
    kind: 'build', prompt: 'build',
    stem: { vi: ex.vi, en: ex.en || ex.vi }, pinyin: ex.pinyin,
    target: ex.segments, bank: shuffle(rng, [...ex.segments, ...extra]),
    explain: `${plain(ex.segments)} (${ex.pinyin})`,
  };
}

/** Câu sai được tạo bằng cách đổi chỗ 2 ký tự cạnh nhau (giống bản gốc). */
export function swapNeighbours(s: string): string {
  const a = [...s];
  for (let k = a.length - 2; k > 0; k--) {
    if (a[k] !== a[k + 1]) {
      [a[k], a[k + 1]] = [a[k + 1], a[k]];
      const r = a.join('');
      if (r !== s) return r;
      [a[k], a[k + 1]] = [a[k + 1], a[k]];
    }
  }
  return s + '了';
}

export function qError(rng: Rng, e: Err): Draft<MCQuestion> {
  return {
    kind: 'mc', prompt: 'error', zhOptions: true,
    stem: { type: 'text', text: '❌ ' + e.wrong, small: true },
    options: options(rng, e.right, [e.wrong, swapNeighbours(e.right)], 2),
    explain: `${e.right} — ${e.explainVi}`,
  };
}

export function qMatch(rng: Rng, words: Word[], mode: 'meaning' | 'pinyin'): Draft<MatchQuestion> {
    // Hai ô trùng chữ (hoặc trùng nghĩa/pinyin) thì không biết nối ô nào là đúng → chỉ lấy các từ phân biệt được
  const right = (w: Word) => (mode === 'pinyin' ? w.pinyin : labelKey(w.meaning));
  const distinct = words.filter((w, i) => words.findIndex((x) => x.hanzi === w.hanzi || right(x) === right(w)) === i);
  const ws = pick(rng, distinct, 5);
  return {
    kind: 'match', prompt: mode === 'pinyin' ? 'matchPinyin' : 'match',
    pairs: ws.map((w) => ({ left: w.hanzi, right: mode === 'pinyin' ? w.pinyin : w.meaning })),
    explain: '',
  };
}

// ---------- hội thoại ----------
export function qDialogue(u: LessonData, k: number, listenOnly = false): Draft<MCQuestion> | null {
  const d = u.dialogue;
  const it = d?.quiz[k];
  if (!d || !it) return null;
  const say = d.lines.map((l) => plain(l.segments)).join(listenOnly ? '。' : ' ');
  return {
    kind: 'mc', prompt: listenOnly ? 'dialogueListen' : 'dialogue', say, autoplay: listenOnly,
    stem: listenOnly ? { type: 'audio', question: it.question } : { type: 'dialogue', lines: d.lines.map((l) => `${l.speaker}: ${plain(l.segments)}`), question: it.question },
    options: it.options.map((o, i) => ({ label: o, correct: i === it.answerIndex })),
    explain: it.options[it.answerIndex],
  };
}

export function qDialogueOrder(rng: Rng, u: LessonData): Draft<BuildQuestion> | null {
  if (!u.dialogue) return null;
  const lines = u.dialogue.lines.map((l) => plain(l.segments));
  return {
    kind: 'build', prompt: 'dialogueOrder',
    stem: u.dialogue.title, target: lines, bank: shuffle(rng, lines),
    explain: lines.join(' / '),
  };
}

// ---------- thanh điệu ----------
const TONES: [string, string][] = [
  ['妈', 'mā'], ['麻', 'má'], ['马', 'mǎ'], ['骂', 'mà'],
  ['衣', 'yī'], ['姨', 'yí'], ['椅', 'yǐ'], ['意', 'yì'],
  ['书', 'shū'], ['熟', 'shú'], ['属', 'shǔ'], ['树', 'shù'],
];
const toneless = (p: string) => p.normalize('NFD').replace(/[̀-ͯ]/g, '');

export function qTone(rng: Rng): Draft<MCQuestion> {
  const [hz, py] = pickOne(rng, TONES)!;
  const family = TONES.filter(([, p]) => toneless(p) === toneless(py));
  return {
    kind: 'mc', prompt: 'tone', say: hz, autoplay: true,
    stem: { type: 'audio' },
    options: shuffle(rng, family.map(([h, p]) => ({ label: p, correct: h === hz }))),
    explain: `${hz} = ${py}`,
  };
}

// ---------- gõ chữ ----------
export type LessonSentence = { text: string; pinyin: string; vi: string; en: string };

export const qTypeWord = (w: Word): Draft<TypeQuestion> => ({
  kind: 'type', prompt: 'typeWord',
  show: { vi: (w.emoji ? w.emoji + ' ' : '') + w.meaning.vi, en: (w.emoji ? w.emoji + ' ' : '') + w.meaning.en },
  pinyin: w.pinyin, showPinyin: true, target: w.hanzi,
  explain: `${w.hanzi} (${w.pinyin})`,
});

export const qTypeSentence = (t: LessonSentence, mode: 'meaning' | 'dictation'): Draft<TypeQuestion> => ({
  kind: 'type', prompt: mode === 'dictation' ? 'dictation' : 'typeSentence',
  show: mode === 'dictation' ? undefined : { vi: t.vi, en: t.en },
  say: mode === 'dictation' ? t.text : undefined, autoplay: mode === 'dictation',
  pinyin: t.pinyin, showPinyin: false, target: t.text,
  explain: `${t.text} (${t.pinyin})`,
});

/** Các câu trong bài (hội thoại, ví dụ ngữ pháp, ví dụ từ vựng) dài 2–16 chữ Hán. */
export function lessonSentences(u: LessonData): LessonSentence[] {
  const out: LessonSentence[] = [];
  const seen = new Set<string>();
  const add = (segments: string[], pinyin: string, vi: string, en: string) => {
    const t = plain(segments);
    if (!t || seen.has(t) || !vi) return;
    const n = [...t].filter((c) => HAN.test(c)).length;
    if (n < 2 || n > 16) return;
    seen.add(t);
    out.push({ text: t, pinyin, vi, en: en || vi });
  };
  u.dialogue?.lines.forEach((l) => add(l.segments, l.pinyin, l.vi, l.en));
  u.grammar.forEach((g) => g.examples.forEach((e) => add(e.segments, e.pinyin, e.vi, e.en)));
  u.words.forEach((w) => w.examples.forEach((e) => add(e.segments, e.pinyin, e.vi, e.en)));
  return out;
}
