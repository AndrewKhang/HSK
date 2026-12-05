// Gọi API backend. Cookie session đi kèm tự động (cùng domain).

import type { I18n, TextbookLesson } from '@meow/content';
import type { LessonData, Progress, AttemptInput, Stars, CustomItem, CustomItemInput, CustomBulkInput } from '@meow/core';

export class ApiError extends Error {
  status: number;
  code: string;
  issues?: { path: string; message: string }[];
  constructor(status: number, code: string, message: string, issues?: { path: string; message: string }[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network', 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại nhé.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'error', data.message ?? `Lỗi ${res.status}`, data.issues);
  return data as T;
}

// ---------- kiểu dữ liệu trả về ----------
export type User = { id: number; username: string; displayName: string; role: 'admin' | 'user' };
export type CatalogUnit = Pick<LessonData, 'id' | 'level' | 'order' | 'kind' | 'zh' | 'title' | 'icon' | 'topicId'> & { wordIds: string[] };
export type Catalog = { set: string; levels: { level: number; name: string; units: CatalogUnit[] }[] };
export type UnitResponse = { unit: LessonData & { wordIds: string[] }; textbook: TextbookLesson | null };
export type LevelResponse = { level: number; name: string; units: (LessonData & { wordIds: string[] })[] };
export type AttemptResult = { gained: { xp: number; stars: Stars | null }; progress: Progress };
export type Invite = { code: string; role: 'admin' | 'user'; note: string | null; createdAt: string; expiresAt: string | null; usedAt: string | null; usedBy: string | null; createdBy: string | null };
export type Member = { id: number; username: string; displayName: string; role: 'admin' | 'user'; xp: number; createdAt: string; lastSeenAt: string | null; wordsSeen: number; stars: number; attempts: number };

export const api = {
  me: () => request<{ user: User }>('GET', '/api/auth/me'),
  login: (username: string, password: string) => request<{ user: User }>('POST', '/api/auth/login', { username, password }),
  register: (b: { code: string; username: string; displayName: string; password: string }) => request<{ user: User }>('POST', '/api/auth/register', b),
  logout: () => request<void>('POST', '/api/auth/logout'),
  checkInvite: (code: string) => request<{ valid: boolean; role?: string }>('GET', `/api/invites/${encodeURIComponent(code)}`),

  catalog: () => request<Catalog>('GET', '/api/catalog'),
  unit: (id: string) => request<UnitResponse>('GET', `/api/units/${encodeURIComponent(id)}`),
  level: (n: number) => request<LevelResponse>('GET', `/api/levels/${n}`),

  progress: () => request<Progress>('GET', '/api/progress'),
  learned: (wordIds: string[]) => request<void>('POST', '/api/progress/learned', { wordIds }),
  attempt: (a: AttemptInput) => request<AttemptResult>('POST', '/api/progress/attempts', a),

  invites: () => request<Invite[]>('GET', '/api/admin/invites'),
  createInvite: (b: { role: 'admin' | 'user'; note?: string; expiresInDays?: number }) => request<Invite>('POST', '/api/admin/invites', b),
  deleteInvite: (code: string) => request<void>('DELETE', `/api/admin/invites/${encodeURIComponent(code)}`),
  members: () => request<Member[]>('GET', '/api/admin/users'),

  myItems: () => request<CustomItem[]>('GET', '/api/my/items'),
  createItem: (b: CustomItemInput) => request<CustomItem>('POST', '/api/my/items', b),
  updateItem: (id: number, b: CustomItemInput) => request<CustomItem>('PUT', `/api/my/items/${id}`, b),
  deleteItem: (id: number) => request<void>('DELETE', `/api/my/items/${id}`),
  bulkItems: (b: CustomBulkInput) => request<CustomItem[]>('POST', '/api/my/items/bulk', b),
};

export type { I18n };
