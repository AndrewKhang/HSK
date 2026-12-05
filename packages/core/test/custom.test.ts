import { describe, it, expect } from 'vitest';
import {
  splitExample, parseBulk, CustomItemInput, withCustom, myUnit, practiceSet, unitTest, seededRng, isMyUnit,
  type CustomItem, type LessonData,
} from '../src/index.ts';

const word = (id: number, hanzi: string, unitId: string | null, level = 1): CustomItem => ({
  id, kind: 'word', level, unitId, createdAt: '',
  data: { hanzi, pinyin: 'māo', meaning: { vi: 'mèo ' + id, en: 'cat ' + id }, emoji: '🐱', breakdown: '', example: { segments: ['我', '的', hanzi], pinyin: '', vi: 'của tôi', en: '' } },
});
const base: LessonData = { id: '1-1', level: 1, order: 1, kind: 'lesson', title: { vi: 'A', en: 'A' }, icon: '', wordIds: [], words: [], grammar: [], errors: [], dialogue: null };

describe('tách câu ví dụ (giống normSeg bản gốc)', () => {
  it('không có | → tách quanh từ', () => {
    expect(splitExample('我的猫喜欢睡觉', '猫')).toEqual(['我的', '猫', '喜欢睡觉']);
    expect(splitExample('猫很可爱', '猫')).toEqual(['猫', '很可爱']);
  });
  it('có | → tách theo |, phải có mảnh đúng bằng từ', () => {
    expect(splitExample('我|的|猫|喜欢', '猫')).toEqual(['我', '的', '猫', '喜欢']);
    expect(splitExample('我|的猫|喜欢', '猫')).toBeNull();
  });
  it('bỏ khoảng trắng; câu không chứa từ → null', () => {
    expect(splitExample(' 我 的 猫 ', '猫')).toEqual(['我的', '猫']);
    expect(splitExample('我喜欢狗', '猫')).toBeNull();
  });
});

describe('schema', () => {
  it('câu ví dụ phải chứa từ', () => {
    const it0 = word(1, '猫', null);
    expect(CustomItemInput.safeParse(it0).success).toBe(true);
    const bad = { ...it0, data: { ...(it0 as any).data, example: { segments: ['我喜欢狗'], pinyin: '', vi: '', en: '' } } };
    const r = CustomItemInput.safeParse(bad);
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].path).toEqual(['data', 'example']);
  });
});

describe('nhập hàng loạt', () => {
  it('tab (dán từ Excel) hoặc dấu ;, báo đúng dòng lỗi', () => {
    const r = parseBulk('猫\tmāo\tmèo\tcat\t犭+苗\t我的猫\n\n狗;gǒu;chó\n鱼;yú;cá;fish;;我喜欢吃肉');
    expect(r.map((l) => [l.line, l.ok])).toEqual([[1, true], [3, false], [4, false]]);
    expect(r[1]).toMatchObject({ reason: 'columns' });
    expect(r[2]).toMatchObject({ reason: 'example' });
  });
});

describe('ghép vào bài', () => {
  it('withCustom chỉ thêm nội dung của đúng bài; myUnit gom "Từ của tôi" theo cấp', () => {
    const items = [word(1, '猫', '1-1'), word(2, '狗', null), word(3, '鱼', null)];
    expect(withCustom(base, items).words.map((w) => w.id)).toEqual(['my:1']);
    const m = myUnit(1, items)!;
    expect(isMyUnit(m.id)).toBe(true);
    expect(m.words.map((w) => w.hanzi)).toEqual(['狗', '鱼']);
    expect(myUnit(3, items)).toBeNull();
  });
  it('từ riêng dùng được cho luyện tập và kiểm tra', () => {
    const m = myUnit(1, Array.from({ length: 6 }, (_, i) => word(10 + i, '猫狗鱼鸟虎马'[i], null)))!;
    expect(practiceSet('fill', m, { rng: seededRng(1) }).length).toBeGreaterThan(0);
    expect(unitTest(m, { rng: seededRng(1) }).length).toBeGreaterThan(5);
  });
  it('từ trùng chỉ giữ một; nối từ không bao giờ có 2 ô giống nhau', () => {
    expect(myUnit(1, [word(4, '鱼', null), word(5, '鱼', null)])!.words).toHaveLength(1);
    const m0 = myUnit(1, [word(1, '猫', null), word(2, '狗', null), word(3, '鱼', null)])!;
    const m = { ...m0, words: [...m0.words, { ...m0.words[0], id: 'x' }] }; // ép trùng
    for (let s = 1; s < 20; s++) for (const q of practiceSet('match', m, { rng: seededRng(s) })) {
      if (q.kind === 'match') expect(new Set(q.pairs.map((p) => p.left)).size).toBe(q.pairs.length);
    }
  });
});