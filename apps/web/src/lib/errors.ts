// Dịch lỗi từ API theo ngôn ngữ đang chọn.
// API trả mã lỗi ổn định (error: 'bad_credentials'...) → giao diện dịch theo mã,
// đổi ngôn ngữ là thông báo đổi theo. `message` của server chỉ là dự phòng.

import type { I18n } from '@meow/content';
import type { Lang } from '@meow/core';
import { ApiError } from './api';

const ERRORS: Record<string, I18n> = {
  bad_credentials: { vi: 'Sai tên đăng nhập hoặc mật khẩu', en: 'Wrong username or password' },
  user_not_found: { vi: 'Tài khoản không tồn tại. Kiểm tra lại chính tả, hoặc xin admin mã mời để đăng ký.', en: 'Account not found. Check the spelling, or ask an admin for an invite code.' },
  wrong_password: { vi: 'Sai mật khẩu. Quên mật khẩu thì nhờ admin đặt lại giúp nhé.', en: 'Wrong password. If you forgot it, ask an admin to reset it.' },
  invalid_invite: { vi: 'Mã mời không đúng, đã dùng hoặc đã hết hạn', en: 'Invite code is invalid, used or expired' },
  username_taken: { vi: 'Tên đăng nhập đã có người dùng', en: 'That username is already taken' },
  invalid_input: { vi: 'Dữ liệu gửi lên không hợp lệ', en: 'Some fields are invalid' },
  unauthenticated: { vi: 'Bạn cần đăng nhập', en: 'Please log in' },
  forbidden: { vi: 'Chỉ admin mới làm được việc này', en: 'Only admins can do this' },
  not_found: { vi: 'Không tìm thấy', en: 'Not found' },
  rate_limited: { vi: 'Thử quá nhiều lần, đợi 1 phút rồi thử lại nhé', en: 'Too many attempts, please wait a minute' },
  network: { vi: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại nhé.', en: 'Cannot reach the server. Check your connection and try again.' },
  internal: { vi: 'Lỗi máy chủ', en: 'Server error' },
    invalid_unit: { vi: 'Bài học không tồn tại hoặc không thuộc cấp đã chọn', en: 'That unit does not exist or is not in this level' },
  invalid_level: { vi: 'Cấp độ không tồn tại', en: 'That level does not exist' },
  quota_exceeded: { vi: 'Bạn đã thêm tối đa số mục cho phép', en: 'You have reached the maximum number of items' },
};

/** Lỗi theo từng trường của form (path trong issues từ API). */
const FIELDS: Record<string, I18n> = {
  username: { vi: 'Tên đăng nhập 2–30 ký tự: chữ thường, số, . _ -', en: 'Username: 2–30 characters — lowercase letters, digits, . _ -' },
  password: { vi: 'Mật khẩu tối thiểu 8 ký tự', en: 'Password must be at least 8 characters' },
  displayName: { vi: 'Nhập tên hiển thị (tối đa 40 ký tự)', en: 'Enter a display name (max 40 characters)' },
  code: { vi: 'Mã mời không hợp lệ', en: 'Invalid invite code' },
};

export function errorText(e: unknown, lang: Lang): string {
  if (e instanceof ApiError) {
    const m = ERRORS[e.code] ?? (e.status === 429 ? ERRORS.rate_limited : undefined); // 429 do @fastify/rate-limit trả
    return m ? m[lang] : e.message;
  }
  return e instanceof Error ? e.message : String(e);
}

/** Lỗi chung nhưng gắn được vào một ô cụ thể của form → hiện ngay dưới ô đó. */
export const FIELD_OF_CODE: Record<string, string> = {
  user_not_found: 'username',
  wrong_password: 'password',
  username_taken: 'username',
  invalid_invite: 'code',
};

export const fieldText = (path: string, fallback: string, lang: Lang) => FIELDS[path]?.[lang] ?? fallback;