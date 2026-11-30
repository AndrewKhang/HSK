// Bước 1c: tạo bộ dữ liệu MẪU (public) từ bộ đầy đủ (private) + kiểm tra toàn vẹn cả hai.
//  - content/full/   → giữ private (có nội dung giáo trình 新HSK教程), KHÔNG commit lên repo public
//  - content/sample/ → commit được, để ai clone repo cũng chạy thử được
// Bộ mẫu KHÔNG chứa textbook, 词语表, và chỉ giữ câu ví dụ đến từ chính các bài mẫu.
//
// Dùng: node scripts/split.ts [content]

import fs from 'node:fs';
import path from 'node:path';
import { ContentBundle, type Word, type Level } from './schema.ts';

// ===== Chọn nội dung cho bộ mẫu ở đây =====
const SAMPLE_UNITS = ['2-1', '2-2', '3-5'];       // bài do tác giả tự soạn (không lấy từ giáo trình)
const SAMPLE_TOPICS = ['pinyin', 'countries', 'number']; // chuyên đề kiến thức chung
// ==========================================

const dir = process.argv[2] ?? 'data';
const read = (sub: string, f: string) => JSON.parse(fs.readFileSync(path.join(dir, sub, f), 'utf8'));
const full = {
  words: read('full', 'words.json') as Word[],
  levels: read('full', 'levels.json') as Level[],
  textbook: read('full', 'textbook.json'),
  topics: read('full', 'topics.json'),
  wordList: read('full', 'hsk1-wordlist.json'),
};
const raw = JSON.parse(fs.readFileSync(path.join(dir, 'raw.json'), 'utf8'));

// ---------- kiểm tra toàn vẹn ----------
function integrity(name: string, b: typeof full): string[] {
  const errs: string[] = [];
  const parsed = ContentBundle.safeParse(b);
  if (!parsed.success) errs.push(...parsed.error.issues.slice(0, 20).map((i) => `schema: ${i.path.join('.')} ${i.message}`));
  const ids = new Set(b.words.map((w) => w.id));
  if (ids.size !== b.words.length) errs.push('id từ vựng bị trùng');
  const unitIds = new Set<string>();
  const used = new Set<string>();
  for (const lv of b.levels) for (const u of lv.units) {
    if (unitIds.has(u.id)) errs.push(`id bài trùng: ${u.id}`);
    unitIds.add(u.id);
    for (const id of u.wordIds) { used.add(id); if (!ids.has(id)) errs.push(`bài ${u.id} trỏ tới từ không tồn tại: ${id}`); }
    if (u.topicId && !b.topics.some((t: any) => t.id === u.topicId)) errs.push(`bài ${u.id} trỏ tới chuyên đề không tồn tại: ${u.topicId}`);
  }
  for (const tb of b.textbook) {
    if (!unitIds.has(tb.unitId)) errs.push(`giáo trình trỏ tới bài không tồn tại: ${tb.unitId}`);
    for (const t of tb.texts) for (const id of t.wordIds) if (!ids.has(id)) errs.push(`bài khóa ${tb.unitId} trỏ tới từ không tồn tại: ${id}`);
  }
  const orphan = b.words.filter((w) => !used.has(w.id));
  if (orphan.length) errs.push(`${orphan.length} từ không thuộc bài nào: ${orphan.slice(0, 10).map((w) => w.id).join(' ')}`);
  console.log(`${name}: ${errs.length ? '❌ ' + errs.length + ' lỗi' : '✅ toàn vẹn'} — ${b.words.length} từ, ${b.levels.reduce((a, l) => a + l.units.length, 0)} bài, ${b.textbook.length} bài giáo trình, ${b.topics.length} chuyên đề`);
  errs.forEach((e) => console.log('   ' + e));
  return errs;
}

// Không mất dữ liệu: mọi từ trong mọi bài của file gốc đều phải có mặt trong bộ full.
const rawCount = raw.levels.reduce((a: number, l: any) => a + l.units.reduce((b: number, u: any) => b + u.words.length, 0), 0);
const fullRefs = full.levels.reduce((a, l) => a + l.units.reduce((b, u) => b + u.wordIds.length, 0), 0);
const rawHanzi = new Set<string>(raw.levels.flatMap((l: any) => l.units.flatMap((u: any) => u.words.map((w: any) => String(w.h).trim()))));
const missing = [...rawHanzi].filter((h) => !full.words.some((w) => w.hanzi === h));
console.log(`Đối chiếu file gốc: ${rawCount} lượt từ trong các bài → ${fullRefs} tham chiếu sau chuẩn hóa; thiếu ${missing.length} từ`);

let failed = integrity('full', full).length > 0 || missing.length > 0 || rawCount !== fullRefs;

// ---------- tạo bộ mẫu ----------
const rawUnit = new Map<string, any>(raw.levels.flatMap((l: any) => l.units.map((u: any) => [u.id, u])));
const sampleExamples = new Set<string>(
  SAMPLE_UNITS.flatMap((id) => (rawUnit.get(id)?.words ?? []).map((w: any) => String(w.ex?.s ?? '').replace(/\|/g, ''))),
);

const levels: Level[] = full.levels
  .map((lv) => ({ ...lv, units: lv.units.filter((u) => SAMPLE_UNITS.includes(u.id)).map((u, i) => ({ ...u, order: i + 1, topicId: SAMPLE_TOPICS.includes(u.topicId ?? '') ? u.topicId : undefined })) }))
  .filter((lv) => lv.units.length);
const usedIds = new Set(levels.flatMap((l) => l.units.flatMap((u) => u.wordIds)));
const words = full.words
  .filter((w) => usedIds.has(w.id))
  .map((w) => ({ ...w, examples: w.examples.filter((e) => sampleExamples.has(e.segments.join(''))) }));

const sample = { words, levels, textbook: [], topics: full.topics.filter((t: any) => SAMPLE_TOPICS.includes(t.id)), wordList: null };
failed = integrity('sample', sample).length > 0 || failed;

const out = path.join(dir, 'sample');
fs.mkdirSync(out, { recursive: true });
const write = (f: string, d: unknown) => fs.writeFileSync(path.join(out, f), JSON.stringify(d, null, 1) + '\n');
write('words.json', sample.words);
write('levels.json', sample.levels);
write('textbook.json', sample.textbook);
write('topics.json', sample.topics);
write('hsk1-wordlist.json', sample.wordList);
console.log(`Đã ghi ${out}/`);
process.exit(failed ? 1 : 0);
