import type { Word, Unit, I18n, TextbookLesson } from '@meow/content';

export type { Word, Unit, I18n, TextbookLesson };

/** Chuỗi tiếng Trung/pinyin (giống nhau mọi ngôn ngữ giao diện) hoặc văn bản song ngữ. */
export type Label = string | I18n;
export type Lang = 'vi' | 'en';

export const text = (l: Label, lang: Lang): string => (typeof l === 'string' ? l : l[lang]);
export const labelKey = (l: Label): string => (typeof l === 'string' ? l : `${l.vi}\u0000${l.en}`);

/** Bài học đã gắn sẵn danh sách từ (thay vì chỉ có wordIds). */
export type LessonData = Unit & { words: Word[] };

export type PromptKey =
  | 'meaning' | 'hanzi' | 'pinyin' | 'listen' | 'fill' | 'trans' | 'build' | 'error'
  | 'match' | 'matchPinyin' | 'dialogue' | 'dialogueListen' | 'dialogueOrder' | 'tone'
  | 'typeWord' | 'typeSentence' | 'dictation' | 'listenSentence'
  | 'grammarFill' | 'grammarOrder' | 'grammarPick' | 'bookFill';

export type Option = { label: Label; correct: boolean };

/** Phần "đề" của câu trắc nghiệm. */
export type Stem =
  | { type: 'text'; text: Label; sub?: string; small?: boolean }          // chữ to (từ/câu) + dòng phụ (pinyin)
  | { type: 'fill'; parts: (string | null)[]; pinyin: string; hint: Label } // câu có chỗ trống (null)
  | { type: 'dialogue'; lines: string[]; question: Label }                  // đọc hội thoại rồi trả lời
  | { type: 'audio'; question?: Label };                                   // chỉ nghe

type Base = {
  id: string;
  prompt: PromptKey;
  explain: Label;        // hiện sau khi trả lời
  say?: string;          // câu đọc bằng TTS
  autoplay?: boolean;    // tự phát âm khi hiện câu hỏi
};

export type MCQuestion = Base & { kind: 'mc'; stem: Stem; options: Option[]; zhOptions?: boolean };
export type BuildQuestion = Base & { kind: 'build'; stem: Label; pinyin?: string; target: string[]; bank: string[] };
export type MatchQuestion = Base & { kind: 'match'; pairs: { left: string; right: Label }[] };
export type TypeQuestion = Base & { kind: 'type'; show?: Label; pinyin: string; showPinyin: boolean; target: string };

export type Question = MCQuestion | BuildQuestion | MatchQuestion | TypeQuestion;

/** Câu hỏi chưa gắn id (id được gán khi ghép thành bộ đề). */
export type Draft<Q extends Question = Question> = Q extends Question ? Omit<Q, 'id'> : never;
