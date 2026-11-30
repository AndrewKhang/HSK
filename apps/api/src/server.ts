// Điểm khởi động: migrate DB → nạp nội dung nếu đổi → in mã mời admin đầu tiên (nếu DB trống) → mở cổng.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb, runMigrations } from './db/client.ts';
import { ensureContent } from './lib/content.ts';
import { bootstrapAdminInvite } from './lib/auth.ts';
import { buildApp } from './app.ts';

const env = process.env;
if (!env.DATABASE_URL) {
  console.error('Thiếu DATABASE_URL (vd: postgres://meow:meow@localhost:5432/meow)');
  process.exit(1);
}
const production = env.NODE_ENV === 'production';
const here = path.dirname(fileURLToPath(import.meta.url));

const db = createDb(env.DATABASE_URL);
await runMigrations(db);
await ensureContent(db);

const app = await buildApp({
  db,
  logger: { level: env.LOG_LEVEL ?? 'info' },
  webDist: env.WEB_DIST ?? path.resolve(here, '../../web/dist'),
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : production,
  trustProxy: env.TRUST_PROXY === 'true',
});

if (production && env.COOKIE_SECURE === 'false') {
  app.log.warn('COOKIE_SECURE=false: cookie đăng nhập gửi qua HTTP thường — chỉ nên dùng khi thử trong mạng LAN.');
}

const code = await bootstrapAdminInvite(db);
if (code) {
  app.log.warn(`Chưa có tài khoản nào. Mã mời ADMIN đầu tiên: ${code}  →  mở /register?code=${code}`);
}

await app.listen({ host: env.HOST ?? '0.0.0.0', port: Number(env.PORT ?? 3000) });

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, async () => {
    await app.close();
    await db.$client.end();
    process.exit(0);
  });
}
