// Phát âm bằng giọng đọc của trình duyệt (giống bản gốc).
// Sau này có thể thay bằng file audio tạo sẵn mà không đổi chỗ gọi `say()`.

let zhVoice: SpeechSynthesisVoice | null = null;

function initVoice() {
  try {
    const vs = speechSynthesis.getVoices();
    zhVoice = vs.find((v) => /zh[-_]CN/i.test(v.lang)) ?? vs.find((v) => /^zh/i.test(v.lang)) ?? null;
  } catch { /* trình duyệt không hỗ trợ */ }
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  initVoice();
  speechSynthesis.onvoiceschanged = initVoice;
}

export const hasChineseVoice = () => !!zhVoice;

export function say(text: string): boolean {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  u.rate = 0.8;
  if (zhVoice) u.voice = zhVoice;
  speechSynthesis.speak(u);
  return true;
}
