/** Hàm sinh số ngẫu nhiên [0, 1). Truyền vào mọi hàm tạo câu hỏi để test được (seed cố định). */
export type Rng = () => number;

/** mulberry32 — RNG nhỏ, đủ tốt cho việc xáo đề, có seed. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const defaultRng: Rng = Math.random;

export function shuffle<T>(rng: Rng, list: readonly T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const pick = <T>(rng: Rng, list: readonly T[], n: number): T[] => shuffle(rng, list).slice(0, n);

export const pickOne = <T>(rng: Rng, list: readonly T[]): T | undefined => list[Math.floor(rng() * list.length)];

/** Lấy n phần tử, phủ hết danh sách trước khi lặp lại (giống `cover` trong code gốc). */
export function cover<T>(rng: Rng, list: readonly T[], n: number): T[] {
  const a = shuffle(rng, list);
  const out: T[] = [];
  for (let i = 0; i < n && a.length; i++) out.push(a[i % a.length]);
  return out;
}
