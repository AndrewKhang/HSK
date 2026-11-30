// Mật khẩu (scrypt, có sẵn trong Node — không cần thư viện native) và session (token ngẫu nhiên, lưu hash).

import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { eq, and, gt, isNull, count } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { users, sessions, invites } from '../db/schema.ts';

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number, opts: crypto.ScryptOptions) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/** Định dạng: scrypt$N$r$p$salt$hash (base64url) — lưu tham số để sau này tăng độ khó vẫn kiểm tra được hash cũ. */
export async function hashPassword(pw: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 32, SCRYPT);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [algo, N, r, p, salt, hash] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const key = await scrypt(pw, Buffer.from(salt, 'base64url'), expected.length, { N: +N, r: +r, p: +p, maxmem: SCRYPT.maxmem });
  return crypto.timingSafeEqual(key, expected);
}

/** Hash giả để so khi không có user → thời gian phản hồi như nhau, không dò được username. */
let dummyHash: Promise<string> | null = null;
export const dummyVerify = async (pw: string) => verifyPassword(pw, await (dummyHash ??= hashPassword('dummy-password')));

// ---------- session ----------
export const SESSION_COOKIE = 'meow_sid';
export const SESSION_DAYS = 30;
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export async function createSession(db: Db, userId: number) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.insert(sessions).values({ id: sha256(token), userId, expiresAt });
  return { token, expiresAt };
}

export async function userFromToken(db: Db, token: string | undefined) {
  if (!token) return null;
  const [row] = await db
    .select({ id: users.id, username: users.username, displayName: users.displayName, role: users.role })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sha256(token)), gt(sessions.expiresAt, new Date())));
  return row ?? null;
}
export type SessionUser = NonNullable<Awaited<ReturnType<typeof userFromToken>>>;

export const deleteSession = (db: Db, token: string) => db.delete(sessions).where(eq(sessions.id, sha256(token)));

// ---------- mã mời ----------
/** 10 ký tự, bỏ các chữ dễ nhầm (0/O, 1/I/L). */
export function newInviteCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 10 }, () => alphabet[crypto.randomInt(alphabet.length)]).join(''); // randomInt: không bị lệch phân bố như b % n
}

/** DB chưa có ai → tạo (hoặc lấy lại) mã mời admin đầu tiên để in ra log khi khởi động. */
export async function bootstrapAdminInvite(db: Db): Promise<string | null> {
  const [{ n }] = await db.select({ n: count() }).from(users);
  if (n > 0) return null;
  const [existing] = await db.select().from(invites).where(and(eq(invites.role, 'admin'), isNull(invites.usedBy)));
  if (existing) return existing.code;
  const code = newInviteCode();
  await db.insert(invites).values({ code, role: 'admin', note: 'Admin đầu tiên (tự tạo khi khởi động)' });
  return code;
}
