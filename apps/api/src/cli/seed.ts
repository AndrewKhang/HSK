// npm run seed -w @meow/api  — ép nạp lại nội dung (bình thường server tự nạp khi nội dung đổi)
import { createDb, runMigrations } from '../db/client.ts';
import { resolveContentDir, loadBundle, seedContent } from '../lib/content.ts';

const db = createDb(process.env.DATABASE_URL ?? 'postgres://postgres@localhost:5432/meow');
await runMigrations(db);
const { dir, set } = resolveContentDir();
const { bundle, hash } = loadBundle(dir);
const r = await seedContent(db, bundle, hash, set);
console.log(`Đã nạp "${set}" từ ${dir}: ${r.words} từ, ${r.units} bài`);
await db.$client.end();
