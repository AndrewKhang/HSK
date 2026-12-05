// Schema PostgreSQL (Drizzle ORM). Sinh migration: npm run db:generate -w @meow/api
//
// Nội dung học: khóa quan hệ + cột JSONB cho phần lồng nhau (ngữ pháp, hội thoại...) —
// đủ để truy vấn/tham chiếu, không phải tách 20 bảng cho dữ liệu chỉ đọc.
// Tiến độ: bảng quan hệ thuần, mỗi hành động là một dòng → không ghi đè lẫn nhau giữa các thiết bị.
import type { CustomWordData, CustomGrammarData } from '@meow/core';
import { sql } from 'drizzle-orm';
import {
  pgTable, pgEnum, text, integer, smallint, boolean, jsonb, timestamp, serial, primaryKey, index, check,
} from 'drizzle-orm/pg-core';
import type { Word, Unit, TextbookLesson, Topic, I18n } from '@meow/content';

export const roleEnum = pgEnum('role', ['admin', 'user']);

// ---------- tài khoản ----------
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  displayName: text('display_name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: roleEnum('role').notNull().default('user'),
  xp: integer('xp').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
});

/** Lưu SHA-256 của token, không lưu token gốc → lộ DB cũng không dùng được session. */
export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('sessions_user_idx').on(t.userId)]);

export const invites = pgTable('invites', {
  code: text('code').primaryKey(),
  role: roleEnum('role').notNull().default('user'),
  note: text('note'),
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
  usedBy: integer('used_by').references(() => users.id, { onDelete: 'set null' }),
  usedAt: timestamp('used_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---------- nội dung học ----------
export const levels = pgTable('levels', {
  level: integer('level').primaryKey(),
  name: text('name').notNull(),
});

export const words = pgTable('words', {
  id: text('id').primaryKey(),
  hanzi: text('hanzi').notNull(),
  pinyin: text('pinyin').notNull(),
  meaning: jsonb('meaning').$type<I18n>().notNull(),
  emoji: text('emoji').notNull().default(''),
  breakdown: text('breakdown').notNull().default(''),
  pos: jsonb('pos').$type<string[]>().notNull().default([]),
  proper: boolean('proper').notNull().default(false),
  level: integer('level').notNull(),
  examples: jsonb('examples').$type<Word['examples']>().notNull().default([]),
});

export const units = pgTable('units', {
  id: text('id').primaryKey(),
  level: integer('level').notNull().references(() => levels.level),
  ord: integer('ord').notNull(),
  kind: text('kind').$type<Unit['kind']>().notNull(),
  zh: text('zh'),
  title: jsonb('title').$type<I18n>().notNull(),
  icon: text('icon').notNull().default(''),
  topicId: text('topic_id'),
  grammar: jsonb('grammar').$type<Unit['grammar']>().notNull().default([]),
  errors: jsonb('errors').$type<Unit['errors']>().notNull().default([]),
  dialogue: jsonb('dialogue').$type<Unit['dialogue']>(),
  textbook: jsonb('textbook').$type<TextbookLesson>(),
}, (t) => [index('units_level_idx').on(t.level, t.ord)]);

export const unitWords = pgTable('unit_words', {
  unitId: text('unit_id').notNull().references(() => units.id, { onDelete: 'cascade' }),
  wordId: text('word_id').notNull().references(() => words.id),
  position: integer('position').notNull(),
}, (t) => [primaryKey({ columns: [t.unitId, t.wordId] })]);

export const topics = pgTable('topics', {
  id: text('id').primaryKey(),
  ord: integer('ord').notNull(),
  data: jsonb('data').$type<Topic>().notNull(),
});

/** Key-value nhỏ: hash nội dung đã seed, v.v. */
export const meta = pgTable('meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

// ---------- tiến độ ----------
export const wordSeen = pgTable('word_seen', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  wordId: text('word_id').notNull().references(() => words.id),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.wordId] })]);

export const practiceDone = pgTable('practice_done', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
   unitId: text('unit_id').notNull(),
  kind: text('kind').notNull(),
  times: integer('times').notNull().default(1),
  lastAt: timestamp('last_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.unitId, t.kind] })]);

/** scope = id bài ("1-3") hoặc "L1" cho kiểm tra cấp độ. */
export const bestStars = pgTable('best_stars', {
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  scope: text('scope').notNull(),
  stars: smallint('stars').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.scope] }), check('stars_range', sql`${t.stars} between 0 and 3`)]);

/** Từ vựng / ngữ pháp do từng người tự thêm ("Thêm từ của bạn"). Riêng tư theo tài khoản.
 *  unit_id null = bài riêng "⭐ Từ của tôi" của cấp đó. data đã được validate bằng schema của @meow/core. */
export const customItems = pgTable('custom_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'word' | 'grammar'>().notNull(),
  level: integer('level').notNull().references(() => levels.level),
  unitId: text('unit_id').references(() => units.id),
  data: jsonb('data').$type<CustomWordData | CustomGrammarData>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('custom_items_user_idx').on(t.userId, t.id)]);

/** Lịch sử làm bài — nền cho thống kê, SRS, AI cá nhân hóa ở các bước sau. */
export const attempts = pgTable('attempts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  mode: text('mode').notNull(),
  scope: text('scope').notNull(),
  kind: text('kind'),
  correct: integer('correct').notNull(),
  total: integer('total').notNull(),
  xp: integer('xp').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('attempts_user_idx').on(t.userId, t.at)]);
