// Nạp nội dung học (JSON từ @meow/content) vào PostgreSQL.
// - Validate bằng chính schema zod của @meow/content trước khi ghi.
// - Idempotent: upsert; chỉ chạy khi hash nội dung khác lần trước → deploy nội dung mới là tự cập nhật.
// - Không xóa từ/bài cũ (tiến độ người dùng có thể đang tham chiếu tới).

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sql, inArray, eq } from 'drizzle-orm';
import { ContentBundle } from '@meow/content';
import type { Db } from '../db/client.ts';
import * as t from '../db/schema.ts';

const FILES = ['words.json', 'levels.json', 'textbook.json', 'topics.json'] as const;
const DATA_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../packages/content/data');

/** CONTENT_DIR nếu có, không thì bộ đầy đủ (private) nếu tồn tại, cuối cùng là bộ mẫu. */
export function resolveContentDir(): { dir: string; set: string } {
  if (process.env.CONTENT_DIR) return { dir: path.resolve(process.env.CONTENT_DIR), set: path.basename(process.env.CONTENT_DIR) };
  const full = path.join(DATA_ROOT, 'full');
  return fs.existsSync(path.join(full, 'words.json')) ? { dir: full, set: 'full' } : { dir: path.join(DATA_ROOT, 'sample'), set: 'sample' };
}

export function loadBundle(dir: string) {
  const read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8');
  const raw = Object.fromEntries(FILES.map((f) => [f, read(f)]));
  const hash = crypto.createHash('sha256').update(FILES.map((f) => raw[f]).join('\n')).digest('hex').slice(0, 16);
  const parsed = ContentBundle.safeParse({
    words: JSON.parse(raw['words.json']),
    levels: JSON.parse(raw['levels.json']),
    textbook: JSON.parse(raw['textbook.json']),
    topics: JSON.parse(raw['topics.json']),
    wordList: null,
  });
  if (!parsed.success) throw new Error(`Nội dung ở ${dir} không hợp lệ: ${parsed.error.issues.slice(0, 3).map((i) => i.path.join('.') + ' ' + i.message).join('; ')}`);
  return { bundle: parsed.data, hash };
}

export async function getMeta(db: Db, key: string) {
  const [row] = await db.select().from(t.meta).where(eq(t.meta.key, key));
  return row?.value;
}
const setMeta = (db: Pick<Db, 'insert'>, key: string, value: string) =>
  db.insert(t.meta).values({ key, value }).onConflictDoUpdate({ target: t.meta.key, set: { value } });

export async function seedContent(db: Db, bundle: ContentBundle, hash: string, set: string) {
  const textbook = new Map(bundle.textbook.map((x) => [x.unitId, x]));
  const units = bundle.levels.flatMap((l) => l.units);
  const ex = (col: string) => sql.raw(`excluded.${col}`);

  await db.transaction(async (tx) => {
    await tx.insert(t.levels).values(bundle.levels.map((l) => ({ level: l.level, name: l.name })))
      .onConflictDoUpdate({ target: t.levels.level, set: { name: ex('name') } });

    await tx.insert(t.words).values(bundle.words.map((w) => ({
      id: w.id, hanzi: w.hanzi, pinyin: w.pinyin, meaning: w.meaning, emoji: w.emoji, breakdown: w.breakdown,
      pos: w.pos, proper: w.proper, level: w.level, examples: w.examples,
    }))).onConflictDoUpdate({
      target: t.words.id,
      set: Object.fromEntries(['hanzi', 'pinyin', 'meaning', 'emoji', 'breakdown', 'pos', 'proper', 'level', 'examples'].map((c) => [c, ex(c)])),
    });

    await tx.insert(t.units).values(units.map((u) => ({
      id: u.id, level: u.level, ord: u.order, kind: u.kind, zh: u.zh ?? null, title: u.title, icon: u.icon,
      topicId: u.topicId ?? null, grammar: u.grammar, errors: u.errors, dialogue: u.dialogue, textbook: textbook.get(u.id) ?? null,
    }))).onConflictDoUpdate({
      target: t.units.id,
      set: { level: ex('level'), ord: ex('ord'), kind: ex('kind'), zh: ex('zh'), title: ex('title'), icon: ex('icon'),
        topicId: ex('topic_id'), grammar: ex('grammar'), errors: ex('errors'), dialogue: ex('dialogue'), textbook: ex('textbook') },
    });

    await tx.delete(t.unitWords).where(inArray(t.unitWords.unitId, units.map((u) => u.id)));
    await tx.insert(t.unitWords).values(units.flatMap((u) => u.wordIds.map((wordId, position) => ({ unitId: u.id, wordId, position }))));

    if (bundle.topics.length) {
      await tx.insert(t.topics).values(bundle.topics.map((data, ord) => ({ id: data.id, ord, data })))
        .onConflictDoUpdate({ target: t.topics.id, set: { ord: ex('ord'), data: ex('data') } });
    }
    await setMeta(tx, 'content_hash', hash);
    await setMeta(tx, 'content_set', set);
  });
  return { words: bundle.words.length, units: units.length };
}

/** Seed nếu nội dung đổi so với lần trước. Trả về null nếu không cần. */
export async function ensureContent(db: Db, log: (msg: string) => void = console.log) {
  const { dir, set } = resolveContentDir();
  const { bundle, hash } = loadBundle(dir);
  if ((await getMeta(db, 'content_hash')) === hash) return null;
  const r = await seedContent(db, bundle, hash, set);
  log(`Đã nạp nội dung "${set}": ${r.words} từ, ${r.units} bài (hash ${hash})`);
  return r;
}
