// Bước 1b: chuẩn hóa content/raw.json → bộ dữ liệu sạch theo schema.ts
//  - Từ vựng lưu một lần (words.json), bài học tham chiếu bằng wordIds
//  - Tên trường rõ nghĩa (h → hanzi, p → pinyin, ex.s "a|b" → segments ["a","b"]...)
//  - Phần giáo trình (book) tách ra textbook.json
//  - Validate bằng zod + kiểm tra chéo, ghi báo cáo content/report.md
//
// Dùng: node scripts/normalize.ts [content]

import fs from 'node:fs';
import path from 'node:path';
import { pinyin as toPinyin } from 'pinyin-pro';
import { ContentBundle, type Word, type Sentence, type Unit, type TextbookLesson, type Topic } from './schema.ts';

const dir = process.argv[2] ?? 'data';
const raw = JSON.parse(fs.readFileSync(path.join(dir, 'raw.json'), 'utf8'));

// ---------- báo cáo ----------
type Issue = { group: string; where: string; msg: string };
const issues: Issue[] = [];
const warn = (group: string, where: string, msg: string) => issues.push({ group, where, msg });

// ---------- helpers ----------
const i18n = (vi: unknown, en: unknown) => ({ vi: String(vi ?? '').trim(), en: String(en ?? '').trim() });
const i18nZh = (o: any) => ({ zh: String(o?.zh ?? '').trim(), vi: String(o?.vi ?? '').trim(), en: String(o?.en ?? '').trim() });
const seg = (s: string) => String(s ?? '').split('|').map((x) => x.trim()).filter(Boolean);
const sentence = (ex: any): Sentence => ({ segments: seg(ex?.s), pinyin: ex?.p ?? '', vi: ex?.vi ?? '', en: ex?.en ?? '' });
const sameSentence = (a: Sentence, b: Sentence) => a.segments.join('') === b.segments.join('');
const posList = (p: unknown) => String(p ?? '').split(/[,/、]/).map((x) => x.trim()).filter(Boolean);

// So pinyin không dấu cách, không phân biệt hoa thường, bỏ dấu câu. ü/v coi như nhau.
const normPy = (s: string) => s.toLowerCase().normalize('NFC').replace(/[\s'’·\-,.?!，。？！]/g, '').replace(/v/g, 'ü');

// Đối chiếu pinyin với pinyin-pro, chỉ báo khi khác thật sự. Chấp nhận:
//  - thanh nhẹ (dữ liệu "xièxie" vs từ điển "xièxiè") và ngược lại
//  - biến điệu 一/不 (có hoặc không áp dụng)
//  - âm cuốn lưỡi 儿 ("nǎr" vs "nǎér")
//  - nhiều cách đọc ghi bằng "/" ("shéi/shuí"), chữ đa âm đơn lẻ (了: le/liǎo)
const TONE = /[̀-̄̌]/;
function tonesCompatible(data: string, auto: string): 'ok' | 'tone' | 'sound' {
  const a = [...normPy(data).normalize('NFD')], b = [...normPy(auto).normalize('NFD')];
  const letters = (xs: string[]) => xs.filter((c) => !TONE.test(c)).join('');
  if (letters(a) !== letters(b)) return 'sound';
  // gắn dấu thanh vào chữ cái đứng trước nó rồi so từng vị trí
  const marks = (xs: string[]) => { const m: string[] = []; for (const c of xs) TONE.test(c) ? (m[m.length - 1] = c) : m.push(''); return m; };
  const ma = marks(a), mb = marks(b);
  return ma.every((x, i) => !x || !mb[i] || x === mb[i]) ? 'ok' : 'tone';
}
function checkPinyin(hanzi: string, data: string): { kind: string; auto: string } | null {
  if (!/[一-鿿]/.test(hanzi)) return null;
  const variants = data.split('/').map((s) => s.trim()).filter(Boolean);
  const opts = { toneType: 'symbol', type: 'array', nonZh: 'removed' } as const;
  const base = [
    toPinyin(hanzi, opts).join(''),
    toPinyin(hanzi, { ...opts, toneSandhi: false }).join(''),
    ...(hanzi.length === 1 ? (toPinyin(hanzi, { ...opts, multiple: true }) as string[]) : []),
  ];
  // 儿 cuối từ có thể đọc tách (女儿 nǚ'ér) hoặc cuốn lưỡi (哪儿 nǎr) → chấp nhận cả hai
  const autos = hanzi.length > 1 && hanzi.endsWith('儿') ? base.flatMap((s) => [s, s.replace(/[eé]r$/, 'r')]) : base;
  let worst: 'tone' | 'sound' = 'sound';
  for (const v of variants) for (const a of autos) {
    const r = tonesCompatible(v, a);
    if (r === 'ok') return null;
    if (r === 'tone') worst = 'tone';
  }
  return { kind: worst === 'tone' ? 'khác thanh điệu' : 'khác âm', auto: autos[0] };
}

// ---------- 1. Từ vựng: gom về một từ điển duy nhất ----------
const words = new Map<string, Word>();
const firstSeenAt = new Map<string, string>();

function upsertWord(w: any, level: number, where: string): string {
  const hanzi = String(w.h).trim();
  const ex = sentence(w.ex);
  const existing = words.get(hanzi);
  if (!existing) {
    words.set(hanzi, {
      id: hanzi,
      hanzi,
      pinyin: String(w.p ?? '').trim(),
      meaning: i18n(w.vi, w.en),
      emoji: w.e ?? '',
      breakdown: w.r === '—' ? '' : (w.r ?? ''),
      pos: posList(w.pos),
      proper: !!w.proper,
      level,
      examples: ex.segments.length ? [ex] : [],
    });
    firstSeenAt.set(hanzi, where);
    return hanzi;
  }
  // Đã có: kiểm tra xung đột, gộp ví dụ và từ loại.
  if (normPy(existing.pinyin) !== normPy(String(w.p ?? ''))) {
    warn('Xung đột pinyin giữa các bài', hanzi, `${firstSeenAt.get(hanzi)}: "${existing.pinyin}" ≠ ${where}: "${w.p}"`);
  }
  if (existing.meaning.vi !== String(w.vi ?? '').trim()) {
    warn('Nghĩa khác nhau giữa các bài (đã giữ bản đầu tiên)', hanzi, `${firstSeenAt.get(hanzi)}: "${existing.meaning.vi}" | ${where}: "${w.vi}"`);
  }
  if (ex.segments.length && !existing.examples.some((e) => sameSentence(e, ex))) existing.examples.push(ex);
  for (const p of posList(w.pos)) if (!existing.pos.includes(p)) existing.pos.push(p);
  if (!existing.emoji && w.e) existing.emoji = w.e;
  if (!existing.breakdown && w.r && w.r !== '—') existing.breakdown = w.r;
  existing.proper ||= !!w.proper;
  return hanzi;
}

// ---------- 2. Bài học ----------
const grammar = (g: any) => ({ pattern: g.t, explain: i18n(g.vi, g.en), examples: (g.ex ?? []).map(sentence) });
const quiz = (q: any) => ({ question: i18n(q.q, q.qEn), options: q.opts.map((o: any) => i18n(o.vi, o.en)), answerIndex: q.a });

const textbook: TextbookLesson[] = [];

const levels = raw.levels.map((lv: any) => ({
  level: lv.level,
  name: lv.name,
  units: lv.units.map((u: any, idx: number): Unit => {
    const where = `Bài ${u.id}`;
    const wordIds: string[] = [];
    for (const w of u.words) {
      const id = upsertWord(w, lv.level, where);
      if (wordIds.includes(id)) warn('Từ lặp lại trong cùng một bài', where, id);
      else wordIds.push(id);
    }
    if (u.book) {
      const b = u.book;
      textbook.push({
        unitId: u.id,
        objectives: (b.objectives ?? []).map(i18nZh),
        warmup: b.warmup ? { instruction: i18nZh(b.warmup), items: b.warmup.items } : undefined,
        texts: (b.texts ?? []).map((t: any) => ({
          n: t.n,
          scene: i18nZh(t.scene),
          lines: t.lines.map((l: any) => ({ speaker: l.sp, speakerPinyin: l.spPy ?? '', segments: seg(l.s), pinyin: l.p, vi: l.vi, en: l.en })),
          wordIds: (t.words ?? []).map((w: any) => String(w.h).trim()),
          activities: (t.acts ?? []).map(i18nZh),
          tips: (t.tips ?? []).map(i18nZh),
        })),
        exercises: (b.exercises ?? []).map((e: any) => ({
          bank: e.bank,
          items: e.items.map((it: any) => ({ before: it.pre, after: it.post, answer: it.a, vi: it.vi })),
        })),
        activities: (b.activities ?? []).map(i18nZh),
        numbers: (b.numbers ?? []).map((n: any) => ({
          heading: i18nZh(n.h),
          note: n.h.note ? i18n(n.h.note.vi, n.h.note.en) : undefined,
          cells: n.cells,
        })),
        twister: b.twister ? { lines: b.twister.lines.map((l: any) => ({ text: l.s, pinyin: l.p })), vi: b.twister.vi, en: b.twister.en } : undefined,
        bonus: b.bonus ? { zh: b.bonus.zh, vi: b.bonus.vi, en: b.bonus.en, note: b.bonus.note ? i18n(b.bonus.note.vi, b.bonus.note.en) : undefined } : undefined,
        summary: (b.summary ?? []).map(i18nZh),
        summaryRange: b.summaryRange,
      });
    }
    return {
      id: u.id,
      level: lv.level,
      order: idx + 1,
      kind: u.theme ? 'topic' : 'lesson',
      zh: u.zh,
      title: i18n(u.title, u.titleEn),
      icon: u.icon ?? '',
      topicId: u.gift || undefined,
      wordIds,
      grammar: (u.grammar ?? []).map(grammar),
      errors: (u.errors ?? []).map((e: any) => ({ wrong: e.wrong, right: e.right, explainVi: e.vi })),
      dialogue: u.dialogue
        ? {
            title: i18n(u.dialogue.title, u.dialogue.titleEn),
            lines: u.dialogue.lines.map((l: any) => ({ speaker: l.sp ?? '', segments: seg(l.s), pinyin: l.p ?? '', vi: l.vi ?? '', en: l.en ?? '' })),
            quiz: (u.dialogue.quiz ?? []).map(quiz),
          }
        : null,
    };
  }),
}));

// ---------- 3. Chuyên đề + bảng từ ----------
const topics: Topic[] = raw.gifts.map((g: any) => ({
  id: g.id,
  icon: g.icon,
  color: g.c,
  zh: g.zh,
  title: i18n(g.vi, g.en),
  intro: i18n(g.intro?.vi, g.intro?.en),
  groups: (g.groups ?? []).map((gr: any) => ({
    heading: i18n(gr.h.vi, gr.h.en),
    items: gr.items.map((it: string[]) => ({ hanzi: it[0], pinyin: it[1] ?? '', vi: it[2] ?? '', en: it[3] ?? '' })),
  })),
  tips: (g.tips ?? []).map((t: any) => i18n(t.vi, t.en)),
  link: g.link,
}));

const lessonsOf = (s: unknown) => String(s ?? '').split(',').map(Number).filter(Number.isFinite);
const t = raw.hsk1Table;
const wordList = t
  ? {
      partsOfSpeech: t.pos.map((p: string[]) => ({ zh: p[0], en: p[1], abbr: p[2] })),
      words: t.words.map((w: any[]) => ({ hanzi: w[0], pinyin: w[1], lessons: lessonsOf(w[2]), beyondSyllabus: !!w[3] })),
      properNouns: t.proper.map((w: any[]) => ({ hanzi: w[0], pinyin: w[1], lessons: lessonsOf(w[2]) })),
    }
  : null;

const bundle = { words: [...words.values()], levels, textbook, topics, wordList };

// ---------- 4. Validate schema ----------
const parsed = ContentBundle.safeParse(bundle);
if (!parsed.success) {
  for (const e of parsed.error.issues.slice(0, 200)) {
    const p = e.path;
    let where = p.join('.');
    // Đổi path kỹ thuật thành tên dễ đọc
    if (p[0] === 'words') where = `Từ ${bundle.words[p[1] as number]?.hanzi} → ${p.slice(2).join('.')}`;
    if (p[0] === 'levels') where = `Bài ${bundle.levels[p[1] as number]?.units[p[3] as number]?.id ?? '?'} → ${p.slice(4).join('.')}`;
    if (p[0] === 'topics') where = `Chuyên đề ${bundle.topics[p[1] as number]?.id} → ${p.slice(2).join('.')}`;
    warn('Vi phạm schema (thiếu/rỗng dữ liệu bắt buộc)', where, e.message);
  }
}

// ---------- 5. Kiểm tra chéo / chất lượng ----------
const wordIds = new Set(words.keys());
for (const w of words.values()) {
  if (!w.breakdown) warn('Thiếu phân tích bộ thủ', w.hanzi, `(${w.pinyin}) ${w.meaning.vi}`);
  if (!w.examples.length) warn('Thiếu câu ví dụ', w.hanzi, w.meaning.vi);
  for (const ex of w.examples) {
    if (!ex.pinyin || !ex.vi) warn('Câu ví dụ thiếu pinyin hoặc nghĩa', w.hanzi, ex.segments.join(''));
    if (!ex.segments.join('').includes(w.hanzi)) warn('Câu ví dụ không chứa chính từ đó', w.hanzi, ex.segments.join(''));
  }
  const res = checkPinyin(w.hanzi, w.pinyin);
  if (res) warn(`Pinyin khác từ điển tự động (${res.kind}) — cần xem lại`, w.hanzi, `dữ liệu: "${w.pinyin}" · pinyin-pro: "${res.auto}"`);
}
for (const lv of levels) for (const u of lv.units) {
  if (!u.wordIds.length) warn('Bài không có từ vựng', u.id, u.title.vi);
  if (u.grammar.length === 0 && u.kind === 'lesson') warn('Bài chưa có điểm ngữ pháp', u.id, u.title.vi);
  if (u.topicId && !topics.some((tp) => tp.id === u.topicId)) warn('Bài trỏ tới chuyên đề không tồn tại', u.id, u.topicId);
}
for (const tb of textbook) for (const tx of tb.texts) for (const id of tx.wordIds) {
  if (!wordIds.has(id)) warn('Bài khóa tham chiếu từ không có trong từ điển', `Bài ${tb.unitId} · bài khóa ${tx.n}`, id);
}
if (wordList) {
  for (const w of wordList.words) if (!wordIds.has(w.hanzi)) warn('Có trong 词语表 nhưng không có trong dữ liệu học', w.hanzi, `${w.pinyin} · bài ${w.lessons.join(',')}`);
}

// ---------- 6. Ghi kết quả ----------
const out = path.join(dir, 'full');
fs.mkdirSync(out, { recursive: true });
const write = (name: string, data: unknown) => fs.writeFileSync(path.join(out, name), JSON.stringify(data, null, 1) + '\n');
write('words.json', bundle.words);
write('levels.json', bundle.levels);
write('textbook.json', bundle.textbook);
write('topics.json', bundle.topics);
write('hsk1-wordlist.json', bundle.wordList);

const groups = new Map<string, Issue[]>();
for (const i of issues) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
const schemaErrors = groups.get('Vi phạm schema (thiếu/rỗng dữ liệu bắt buộc)')?.length ?? 0;

let md = `# Báo cáo kiểm tra dữ liệu Meow Meow\n\n`;
md += `Tạo lúc: ${new Date().toISOString()}\n\n`;
md += `## Tổng quan\n\n| | Số lượng |\n|---|---|\n`;
md += `| Từ vựng (đã gộp trùng) | ${bundle.words.length} |\n`;
for (const lv of levels) md += `| ${lv.name}: bài | ${lv.units.length} (${lv.units.filter((u: Unit) => u.kind === 'topic').length} bài chủ đề) |\n`;
md += `| Điểm ngữ pháp | ${levels.flatMap((l: any) => l.units).reduce((a: number, u: Unit) => a + u.grammar.length, 0)} |\n`;
md += `| Lỗi sai thường gặp | ${levels.flatMap((l: any) => l.units).reduce((a: number, u: Unit) => a + u.errors.length, 0)} |\n`;
md += `| Hội thoại | ${levels.flatMap((l: any) => l.units).filter((u: Unit) => u.dialogue).length} |\n`;
md += `| Bài giáo trình (textbook) | ${textbook.length} |\n`;
md += `| Chuyên đề | ${topics.length} |\n`;
md += `| Schema | ${schemaErrors ? `❌ ${schemaErrors} lỗi` : '✅ hợp lệ'} |\n\n`;
md += `## Vấn đề cần xem (${issues.length})\n\n`;
for (const [g, list] of groups) {
  md += `### ${g} — ${list.length}\n\n`;
  for (const i of list) md += `- **${i.where}**: ${i.msg}\n`;
  md += '\n';
}
fs.writeFileSync(path.join(dir, 'report.md'), md);

console.log(`Từ vựng: ${bundle.words.length} · Bài: ${levels.reduce((a: number, l: any) => a + l.units.length, 0)} · Giáo trình: ${textbook.length} · Chuyên đề: ${topics.length}`);
console.log(`Schema: ${schemaErrors ? schemaErrors + ' lỗi' : 'hợp lệ'}`);
for (const [g, list] of groups) console.log(`  - ${g}: ${list.length}`);
console.log(`Đã ghi ${out}/ và ${dir}/report.md`);
