import type { I18n } from '@meow/content';
import type { PromptKey } from './types.ts';

/** Lời dẫn cho từng dạng câu hỏi — dùng chung cho web, mobile, server. */
export const PROMPTS: Record<PromptKey, I18n> = {
  meaning: { vi: 'Từ này nghĩa là gì?', en: 'What does this word mean?' },
  hanzi: { vi: 'Chọn chữ Hán đúng cho nghĩa:', en: 'Choose the right Chinese word for:' },
  pinyin: { vi: 'Chọn phiên âm (pinyin) đúng:', en: 'Pick the correct pinyin:' },
  listen: { vi: 'Nghe và chọn chữ Hán bạn nghe được:', en: 'Listen and choose the word you hear:' },
  fill: { vi: 'Điền từ còn thiếu:', en: 'Fill in the blank:' },
  trans: { vi: 'Câu tiếng Trung này nghĩa là gì?', en: 'What does this sentence mean?' },
  build: { vi: 'Dịch sang tiếng Trung (chạm các từ theo đúng thứ tự):', en: 'Translate into Chinese (tap the words in order):' },
  error: { vi: 'Sửa lỗi sai: câu nào đúng?', en: 'Error correction: which sentence is correct?' },
  match: { vi: 'Nối từ với nghĩa:', en: 'Match words with meanings:' },
  matchPinyin: { vi: 'Nối chữ Hán với phiên âm:', en: 'Match characters with pinyin:' },
  dialogue: { vi: 'Đọc/nghe hội thoại rồi trả lời:', en: 'Read/listen to the dialogue, then answer:' },
  dialogueListen: { vi: 'Nghe hội thoại rồi trả lời:', en: 'Listen to the dialogue, then answer:' },
  dialogueOrder: { vi: 'Sắp xếp các câu thành hội thoại đúng thứ tự:', en: 'Put the lines of the dialogue in order:' },
  tone: { vi: 'Nghe và chọn đúng thanh điệu:', en: 'Listen and pick the correct tone:' },
  typeWord: { vi: 'Gõ từ tiếng Trung có nghĩa:', en: 'Type the Chinese word that means:' },
  typeSentence: { vi: 'Gõ câu này bằng tiếng Trung:', en: 'Type this sentence in Chinese:' },
  dictation: { vi: 'Nghe rồi gõ lại bằng chữ Hán:', en: 'Listen, then type it in Chinese:' },
  listenSentence: { vi: 'Nghe câu và chọn nghĩa đúng:', en: 'Listen and pick the meaning:' },
  grammarFill: { vi: 'Ngữ pháp: điền từ thích hợp', en: 'Grammar: fill in the blank' },
  grammarOrder: { vi: 'Sắp xếp thành câu đúng ngữ pháp:', en: 'Put the words in the right order:' },
  grammarPick: { vi: 'Câu nào đúng ngữ pháp?', en: 'Which sentence is grammatically correct?' },
  bookFill: { vi: 'Chọn từ thích hợp điền vào chỗ trống:', en: 'Choose the proper word to fill in the blank:' },
};
