// Schema chuẩn cho dữ liệu Meow Meow.
// Đây là "hợp đồng" giữa dữ liệu và mọi phần còn lại (frontend, backend, DB seed, AI).
// Dùng zod: vừa validate lúc chạy, vừa suy ra type TypeScript (z.infer).

import { z } from 'zod';

const nonEmpty = z.string().trim().min(1);

/** Văn bản song ngữ Việt/Anh, có thể kèm tiếng Trung. */
export const I18n = z.object({ vi: nonEmpty, en: nonEmpty });
export const I18nZh = I18n.extend({ zh: nonEmpty });
export type I18n = z.infer<typeof I18n>;

/** Câu ví dụ. `segments` là câu đã tách từ (gốc: "你好|老师") — dùng cho bài sắp xếp câu / điền từ. */
export const Sentence = z.object({
  segments: z.array(nonEmpty).min(1),
  pinyin: z.string(),
  vi: z.string(),
  en: z.string(),
});
export type Sentence = z.infer<typeof Sentence>;

/** Một từ vựng — lưu MỘT lần duy nhất, các bài học tham chiếu bằng id. */
export const Word = z.object({
  id: nonEmpty,                       // thường chính là chữ Hán; trùng chữ khác âm sẽ có hậu tố
  hanzi: nonEmpty,
  pinyin: nonEmpty,
  meaning: I18n,
  emoji: z.string(),
  breakdown: z.string(),              // phân tích bộ thủ / chiết tự
  pos: z.array(z.string()),           // từ loại (n., v., ...) — có thể rỗng
  proper: z.boolean(),                // danh từ riêng
  level: z.number().int().min(1).max(9), // cấp HSK xuất hiện sớm nhất
  examples: z.array(Sentence),
});
export type Word = z.infer<typeof Word>;

export const GrammarPoint = z.object({
  pattern: nonEmpty,                  // ví dụ: "主语 + 是 + 名词"
  explain: I18n,
  examples: z.array(Sentence),
});

export const CommonError = z.object({
  wrong: nonEmpty,
  right: nonEmpty,
  explainVi: nonEmpty,
});

export const ChoiceQuestion = z
  .object({
    question: I18n,
    options: z.array(I18n).min(2),
    answerIndex: z.number().int().min(0),
  })
  .refine((q) => q.answerIndex < q.options.length, { message: 'answerIndex vượt quá số đáp án' });

export const DialogueLine = z.object({
  speaker: z.string(),
  segments: z.array(nonEmpty).min(1),
  pinyin: z.string(),
  vi: z.string(),
  en: z.string(),
});

export const Dialogue = z.object({
  title: I18n,
  lines: z.array(DialogueLine).min(1),
  quiz: z.array(ChoiceQuestion),
});

export const Unit = z.object({
  id: nonEmpty,                       // "1-3", "2-5"...
  level: z.number().int(),
  order: z.number().int().min(1),
  kind: z.enum(['lesson', 'topic']),  // lesson = bài theo giáo trình/chủ đề chính, topic = bài ôn theo chủ đề
  zh: z.string().optional(),
  title: I18n,
  icon: z.string(),
  topicId: z.string().optional(),     // liên kết tới chuyên đề "quà của mèo"
  wordIds: z.array(nonEmpty),
  grammar: z.array(GrammarPoint),
  errors: z.array(CommonError),
  dialogue: Dialogue.nullable(),
});
export type Unit = z.infer<typeof Unit>;

export const Level = z.object({
  level: z.number().int(),
  name: nonEmpty,
  units: z.array(Unit),
});
export type Level = z.infer<typeof Level>;

/** Nội dung giáo trình (bài khóa, bài tập trong sách...) — tách riêng vì là phần PRIVATE. */
export const TextbookLesson = z.object({
  unitId: nonEmpty,
  objectives: z.array(I18nZh),
  warmup: z.object({ instruction: I18nZh, items: z.array(z.array(z.string())) }).optional(),
  texts: z.array(
    z.object({
      n: z.number().int(),
      scene: I18nZh,
      lines: z.array(
        z.object({
          speaker: z.string(),
          speakerPinyin: z.string(),
          segments: z.array(nonEmpty).min(1),
          pinyin: z.string(),
          vi: z.string(),
          en: z.string(),
        }),
      ),
      wordIds: z.array(nonEmpty),
      activities: z.array(I18nZh),
      tips: z.array(I18nZh),
    }),
  ),
  exercises: z.array(
    z.object({
      bank: z.array(nonEmpty),
      items: z.array(z.object({ before: z.string(), after: z.string(), answer: nonEmpty, vi: z.string() })),
    }),
  ),
  activities: z.array(I18nZh),
  numbers: z.array(z.object({ heading: I18nZh, note: I18n.optional(), cells: z.array(z.array(z.string())) })),
  twister: z.object({ lines: z.array(z.object({ text: nonEmpty, pinyin: z.string() })), vi: z.string(), en: z.string() }).optional(),
  bonus: z.object({ zh: z.string(), vi: z.string(), en: z.string(), note: I18n.optional() }).optional(),
  summary: z.array(I18nZh),
  summaryRange: z.string().optional(),
});
export type TextbookLesson = z.infer<typeof TextbookLesson>;

/** Chuyên đề "Quà của mèo" (小猫的彩蛋). items: [chữ Hán, pinyin, vi, en]. */
export const Topic = z.object({
  id: nonEmpty,
  icon: z.string(),
  color: z.enum(['pink', 'blue', 'green', 'yellow', 'purple']),
  zh: nonEmpty,
  title: I18n,
  intro: I18n,
  groups: z.array(
    z.object({
      heading: I18n,
      items: z.array(z.object({ hanzi: nonEmpty, pinyin: z.string(), vi: z.string(), en: z.string() })),
    }),
  ),
  tips: z.array(I18n),
  link: z.string().optional(),        // mục đặc biệt có màn hình riêng (vd: bảng pinyin)
});
export type Topic = z.infer<typeof Topic>;

/** Bảng từ vựng cuối sách (词语表). */
export const WordList = z.object({
  partsOfSpeech: z.array(z.object({ zh: nonEmpty, en: nonEmpty, abbr: nonEmpty })),
  words: z.array(z.object({ hanzi: nonEmpty, pinyin: nonEmpty, lessons: z.array(z.number().int()), beyondSyllabus: z.boolean() })),
  properNouns: z.array(z.object({ hanzi: nonEmpty, pinyin: nonEmpty, lessons: z.array(z.number().int()) })),
});

export const ContentBundle = z.object({
  words: z.array(Word),
  levels: z.array(Level),
  textbook: z.array(TextbookLesson),
  topics: z.array(Topic),
  wordList: WordList.nullable(),
});
export type ContentBundle = z.infer<typeof ContentBundle>;
