// npm run invite -w @meow/api -- [--admin] [--note "Mẹ"] [--days 7]
import { parseArgs } from 'node:util';
import { createDb, runMigrations } from '../db/client.ts';
import { invites } from '../db/schema.ts';
import { newInviteCode } from '../lib/auth.ts';

const { values } = parseArgs({ options: { admin: { type: 'boolean' }, note: { type: 'string' }, days: { type: 'string' } } });
const db = createDb(process.env.DATABASE_URL ?? 'postgres://postgres@localhost:5432/meow');
await runMigrations(db);
const code = newInviteCode();
await db.insert(invites).values({
  code, role: values.admin ? 'admin' : 'user', note: values.note ?? null,
  expiresAt: values.days ? new Date(Date.now() + Number(values.days) * 864e5) : null,
});
console.log(`Mã mời ${values.admin ? 'ADMIN' : 'thành viên'}: ${code}   →  /register?code=${code}`);
await db.$client.end();
