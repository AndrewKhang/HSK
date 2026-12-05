// Test tích hợp: Postgres thật (DB riêng cho test) + app.inject() (không mở cổng).
// Chạy: TEST_DATABASE_URL=postgres://... npm test -w @meow/api

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { createDb, runMigrations, type Db } from '../src/db/client.ts';
import { loadBundle, seedContent, ensureContent } from '../src/lib/content.ts';
import { bootstrapAdminInvite, hashPassword, verifyPassword } from '../src/lib/auth.ts';
import { buildApp } from '../src/app.ts';

const URL = process.env.TEST_DATABASE_URL ?? 'postgres://postgres@localhost:5432/meow_test';
const SAMPLE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../packages/content/data/sample');

let db: Db;
let app: Awaited<ReturnType<typeof buildApp>>;

/** Client giả lập trình duyệt: tự giữ cookie giữa các request. */
function client() {
  let cookie = '';
    const req = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object, headers: Record<string, string> = {}) => {
    const res = await app.inject({ method, url, payload, headers: { ...(cookie ? { cookie } : {}), ...headers } });
    const set = res.headers['set-cookie'];
    if (set) cookie = String(Array.isArray(set) ? set[0] : set).split(';')[0];
    return { status: res.statusCode, body: res.body ? res.json() : null, headers: res.headers };
  };
  return { req, get cookie() { return cookie; } };
}

beforeAll(async () => {
  db = createDb(URL);
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await runMigrations(db);
  const { bundle, hash } = loadBundle(SAMPLE);
  await seedContent(db, bundle, hash, 'sample');
  app = await buildApp({ db, rateLimit: false });
});
afterAll(async () => { await app?.close(); await db?.$client.end(); });

// state dùng xuyên suốt các test theo thứ tự
const admin = client();
const member = client();
let adminCode = '';
let memberCode = '';

describe('mật khẩu', () => {
  it('hash khác nhau mỗi lần, verify đúng/sai', async () => {
    const a = await hashPassword('meowmeow1'), b = await hashPassword('meowmeow1');
    expect(a).not.toBe(b);
    expect(await verifyPassword('meowmeow1', a)).toBe(true);
    expect(await verifyPassword('meowmeow2', a)).toBe(false);
  });
});

describe('khởi tạo', () => {
  it('DB trống → tạo mã mời admin đầu tiên, gọi lại vẫn trả cùng mã', async () => {
    adminCode = (await bootstrapAdminInvite(db))!;
    expect(adminCode).toMatch(/^[A-Z2-9]{10}$/);
    expect(await bootstrapAdminInvite(db)).toBe(adminCode);
  });
  it('nội dung không đổi → không seed lại', async () => {
    process.env.CONTENT_DIR = SAMPLE;
    expect(await ensureContent(db, () => {})).toBeNull();
    delete process.env.CONTENT_DIR;
  });
  it('health', async () => {
    expect((await client().req('GET', '/api/health')).body).toEqual({ ok: true });
  });
});

describe('đăng ký / đăng nhập', () => {
  it('chưa đăng nhập → 401 ở nội dung và tiến độ', async () => {
    const anon = client();
    expect((await anon.req('GET', '/api/catalog')).status).toBe(401);
    expect((await anon.req('GET', '/api/progress')).status).toBe(401);
    expect((await anon.req('GET', '/api/auth/me')).status).toBe(401);
  });
  it('kiểm tra mã mời', async () => {
    expect((await client().req('GET', `/api/invites/${adminCode}`)).body).toEqual({ valid: true, role: 'admin' });
    expect((await client().req('GET', '/api/invites/SAIMA12345')).body).toEqual({ valid: false });
  });
  it('mã sai → 400; dữ liệu bậy → 400 kèm lỗi từng trường', async () => {
    const r = await client().req('POST', '/api/auth/register', { code: 'SAIMA12345', username: 'ai', displayName: 'X', password: 'meowmeow1' });
    expect(r.status).toBe(400);
    const bad = await client().req('POST', '/api/auth/register', { code: adminCode, username: 'A B!', displayName: '', password: '123' });
    expect(bad.status).toBe(400);
    expect(bad.body.issues.map((i: { path: string }) => i.path).sort()).toEqual(['displayName', 'password', 'username']);
  });
  it('đăng ký admin bằng mã đầu tiên → có cookie httpOnly', async () => {
    const r = await admin.req('POST', '/api/auth/register', { code: adminCode.toLowerCase(), username: 'Chi.Gai', displayName: 'Chị', password: 'meowmeow1' });
    expect(r.status).toBe(201);
    expect(r.body.user).toMatchObject({ username: 'chi.gai', role: 'admin' });
    expect(String(r.headers['set-cookie'])).toMatch(/HttpOnly/i);
    expect((await admin.req('GET', '/api/auth/me')).body.user.username).toBe('chi.gai');
  });
  it('mã đã dùng → không dùng lại được; đã có user → không tạo mã admin tự động nữa', async () => {
    const r = await client().req('POST', '/api/auth/register', { code: adminCode, username: 'ke_gian', displayName: 'X', password: 'meowmeow1' });
    expect(r.status).toBe(400);
    expect(await bootstrapAdminInvite(db)).toBeNull();
  });
  it('admin tạo mã thành viên; thành viên đăng ký; trùng tên → 409', async () => {
    const inv = await admin.req('POST', '/api/admin/invites', { note: 'Em', expiresInDays: 7 });
    expect(inv.status).toBe(201);
    memberCode = inv.body.code;
    const dup = await client().req('POST', '/api/auth/register', { code: memberCode, username: 'chi.gai', displayName: 'X', password: 'meowmeow1' });
    expect(dup.status).toBe(409);
    const r = await member.req('POST', '/api/auth/register', { code: memberCode, username: 'em', displayName: 'Em', password: 'meowmeow2' });
    expect(r.body.user.role).toBe('user');
  });
  it('đăng nhập: báo riêng "không có tài khoản" và "sai mật khẩu"', async () => {
    const a = await client().req('POST', '/api/auth/login', { username: 'em', password: 'sai-mat-khau' });
    const b = await client().req('POST', '/api/auth/login', { username: 'khong-co', password: 'sai-mat-khau' });
    expect([a.status, a.body.error]).toEqual([401, 'wrong_password']);
    expect([b.status, b.body.error]).toEqual([401, 'user_not_found']);
    expect((await client().req('POST', '/api/auth/login', { username: 'EM', password: 'meowmeow2' })).status).toBe(200);
  });
  it('đăng xuất → session cũ hết hiệu lực', async () => {
    const c = client();
    await c.req('POST', '/api/auth/login', { username: 'em', password: 'meowmeow2' });
    const old = c.cookie;
    expect((await c.req('POST', '/api/auth/logout')).status).toBe(204);
    expect((await client().req('GET', '/api/auth/me', undefined, { cookie: old })).status).toBe(401);
  });
});

describe('nội dung', () => {
  it('mục lục: cấp độ → bài → wordIds, có ETag → lần sau 304', async () => {
    const r = await member.req('GET', '/api/catalog');
    expect(r.status).toBe(200);
    expect(r.body.set).toBe('sample');
    const units = r.body.levels.flatMap((l: { units: unknown[] }) => l.units);
    expect(units.map((u: { id: string }) => u.id)).toEqual(['2-1', '2-2', '3-5']);
    expect(units[0].wordIds.length).toBeGreaterThan(0);
    const again = await member.req('GET', '/api/catalog', undefined, { 'if-none-match': String(r.headers.etag) });
    expect(again.status).toBe(304);
  });
  it('bài học kèm đủ từ, đúng thứ tự', async () => {
    const cat = await member.req('GET', '/api/catalog');
    const ids = cat.body.levels[0].units[0].wordIds;
    const r = await member.req('GET', '/api/units/2-1');
    expect(r.body.unit.words.map((w: { id: string }) => w.id)).toEqual(ids);
    expect(r.body.unit.words[0]).toHaveProperty('examples');
    expect((await member.req('GET', '/api/units/9-9')).status).toBe(404);
  });
  it('cấp độ (cho bài kiểm tra cấp độ)', async () => {
    const r = await member.req('GET', '/api/levels/2');
    expect(r.body.units).toHaveLength(2);
    expect((await member.req('GET', '/api/levels/abc')).status).toBe(404);
  });
});

describe('tiến độ', () => {
  it('ban đầu trống', async () => {
    expect((await member.req('GET', '/api/progress')).body).toEqual({ xp: 0, stars: {}, learned: {}, practiced: {} });
  });
  it('đánh dấu đã xem từ: bỏ qua id lạ, gọi lặp không nhân đôi', async () => {
    const { body } = await member.req('GET', '/api/units/2-1');
    const ids = body.unit.words.slice(0, 3).map((w: { id: string }) => w.id);
    expect((await member.req('POST', '/api/progress/learned', { wordIds: [...ids, 'không-có-từ-này'] })).status).toBe(204);
    await member.req('POST', '/api/progress/learned', { wordIds: ids });
    expect(Object.keys((await member.req('GET', '/api/progress')).body.learned).sort()).toEqual([...ids].sort());
  });
  it('luyện tập: +10 XP/câu đúng, ghi nhận dạng đã làm', async () => {
    const r = await member.req('POST', '/api/progress/attempts', { mode: 'practice', unitId: '2-1', kind: 'fill', correct: 4, total: 5 });
    expect(r.body.gained).toEqual({ xp: 40, stars: null });
    expect(r.body.progress.practiced['2-1']).toEqual({ fill: true });
  });
  it('kiểm tra: tính sao ở server, sao chỉ tăng', async () => {
    let r = await member.req('POST', '/api/progress/attempts', { mode: 'unit-test', unitId: '2-1', correct: 17, total: 20 });
    expect(r.body.gained).toEqual({ xp: 17 * 12, stars: 2 });
    r = await member.req('POST', '/api/progress/attempts', { mode: 'unit-test', unitId: '2-1', correct: 2, total: 20 });
    expect(r.body.progress.stars['2-1']).toBe(2);
    r = await member.req('POST', '/api/progress/attempts', { mode: 'level-test', level: 2, correct: 20, total: 20 });
    expect(r.body.progress.stars.L2).toBe(3);
    expect(r.body.progress.xp).toBe(40 + 17 * 12 + 2 * 12 + 20 * 12);
  });
  it('từ chối dữ liệu gian lận / sai', async () => {
    expect((await member.req('POST', '/api/progress/attempts', { mode: 'unit-test', unitId: '2-1', correct: 30, total: 20 })).status).toBe(400);
    expect((await member.req('POST', '/api/progress/attempts', { mode: 'practice', unitId: '2-1', kind: 'hack', correct: 1, total: 1 })).status).toBe(400);
    expect((await member.req('POST', '/api/progress/attempts', { mode: 'unit-test', unitId: '9-9', correct: 1, total: 1 })).status).toBe(404);
  });
  it('tiến độ tách biệt giữa các tài khoản', async () => {
    expect((await admin.req('GET', '/api/progress')).body.xp).toBe(0);
  });
});

describe('admin', () => {
  it('thành viên thường không vào được', async () => {
    expect((await member.req('GET', '/api/admin/users')).status).toBe(403);
    expect((await member.req('POST', '/api/admin/invites', {})).status).toBe(403);
  });
  it('danh sách thành viên kèm tóm tắt tiến độ', async () => {
    const r = await admin.req('GET', '/api/admin/users');
    const em = r.body.find((u: { username: string }) => u.username === 'em');
    expect(em).toMatchObject({ wordsSeen: 3, stars: 5, attempts: 4 });
    expect(em).not.toHaveProperty('passwordHash');
  });
  it('danh sách mã mời ghi rõ ai đã dùng; chỉ xóa được mã chưa dùng', async () => {
    const list = (await admin.req('GET', '/api/admin/invites')).body;
    expect(list.find((i: { code: string }) => i.code === memberCode).usedBy).toBe('Em');
    expect((await admin.req('DELETE', `/api/admin/invites/${memberCode}`)).status).toBe(404);
    const fresh = (await admin.req('POST', '/api/admin/invites', {})).body.code;
    expect((await admin.req('DELETE', `/api/admin/invites/${fresh}`)).status).toBe(204);
  });
});
describe('thêm từ của bạn', () => {
  const cat = (id = 'x') => ({
    kind: 'word', level: 2, unitId: '2-1',
    data: { hanzi: '猫', pinyin: 'māo', meaning: { vi: 'mèo', en: 'cat' }, emoji: '🐱', breakdown: '犭+苗', example: { segments: ['我的', '猫', '很可爱'], pinyin: 'wǒ de māo hěn kěài', vi: 'Mèo của tôi rất dễ thương ' + id, en: '' } },
  });
  let catId = 0;

  it('thêm từ vào một bài có sẵn → xuất hiện trong danh sách của mình', async () => {
    const r = await member.req('POST', '/api/my/items', cat());
    expect(r.status).toBe(201);
    catId = r.body.id;
    expect((await member.req('GET', '/api/my/items')).body).toHaveLength(1);
  });
  it('từ chối: bài không thuộc cấp đã chọn, câu ví dụ không chứa từ, chưa đăng nhập', async () => {
    expect((await member.req('POST', '/api/my/items', { ...cat(), level: 3 })).body.error).toBe('invalid_unit');
    const bad = cat();
    bad.data.example.segments = ['我喜欢狗'];
    const r = await member.req('POST', '/api/my/items', bad);
    expect(r.status).toBe(400);
    expect(r.body.issues[0].path).toBe('data.example');
    expect((await client().req('POST', '/api/my/items', cat())).status).toBe(401);
  });
  it('người khác không thấy, không sửa, không xóa được', async () => {
    expect((await admin.req('GET', '/api/my/items')).body).toEqual([]);
    expect((await admin.req('PUT', `/api/my/items/${catId}`, cat('hack'))).status).toBe(404);
    expect((await admin.req('DELETE', `/api/my/items/${catId}`)).status).toBe(404);
  });
  it('sửa được nội dung của mình', async () => {
    const r = await member.req('PUT', `/api/my/items/${catId}`, { ...cat('v2'), unitId: null });
    expect(r.body).toMatchObject({ unitId: null, data: { example: { vi: 'Mèo của tôi rất dễ thương v2' } } });
  });
  it('nhập hàng loạt: tất cả hoặc không gì cả', async () => {
    const w = (h: string) => ({ hanzi: h, pinyin: 'x', meaning: { vi: 'a', en: 'a' }, emoji: '', breakdown: '', example: { segments: ['我有', h], pinyin: '', vi: '', en: '' } });
    const bad = await member.req('POST', '/api/my/items/bulk', { level: 2, unitId: null, words: [w('狗'), { ...w('鱼'), example: { segments: ['没有'], pinyin: '', vi: '', en: '' } }] });
    expect(bad.status).toBe(400);
    expect((await member.req('GET', '/api/my/items')).body).toHaveLength(1);
    expect((await member.req('POST', '/api/my/items/bulk', { level: 2, unitId: null, words: [w('狗'), w('鱼')] })).body).toHaveLength(2);
  });
  it('luyện tập bài "⭐ Từ của tôi": lưu được khi có nội dung, 404 nếu chưa có gì', async () => {
    const r = await member.req('POST', '/api/progress/attempts', { mode: 'practice', unitId: '2-my', kind: 'fill', correct: 2, total: 3 });
    expect(r.body.progress.practiced['2-my']).toEqual({ fill: true });
    expect((await member.req('POST', '/api/progress/attempts', { mode: 'unit-test', unitId: '3-my', correct: 1, total: 1 })).status).toBe(404);
    expect((await admin.req('POST', '/api/progress/attempts', { mode: 'practice', unitId: '2-my', kind: 'fill', correct: 1, total: 1 })).status).toBe(404);
  });
  it('xóa', async () => {
    expect((await member.req('DELETE', `/api/my/items/${catId}`)).status).toBe(204);
    expect((await member.req('DELETE', `/api/my/items/${catId}`)).status).toBe(404);
  });
});