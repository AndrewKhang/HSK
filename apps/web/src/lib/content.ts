// Nội dung học lấy qua API (React Query lo cache + trạng thái đang tải).
// Nội dung chung chỉ đổi khi deploy → staleTime vô hạn; server có ETag nên tải lại cũng rẻ.
// Từ/ngữ pháp riêng của người dùng ("Thêm từ của bạn") được GHÉP vào ở đây, phía client,
// để API nội dung chung vẫn giống nhau cho mọi người (cache được).

import { useMemo } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { withCustom, myUnit, isMyUnit, type CustomItem } from '@meow/core';
import { api, ApiError, type Catalog, type CatalogUnit, type UnitResponse, type LevelResponse } from './api';

const forever = { staleTime: Infinity, gcTime: 30 * 60_000 } as const;

export const MY_ITEMS_KEY = ['my-items'];
export const useMyItems = () => useQuery({ queryKey: MY_ITEMS_KEY, queryFn: api.myItems, staleTime: 60_000 });

/** Kết quả gộp từ nhiều query, giữ kiểu "union" để TypeScript tự thu hẹp sau các lệnh return sớm. */
export type Loaded<T> =
  | { isPending: true; isError: false; data: undefined; error: null; refetch: () => void }
  | { isPending: false; isError: true; data: undefined; error: unknown; refetch: () => void }
  | { isPending: false; isError: false; data: T; error: null; refetch: () => void };

function combine<A, T>(a: UseQueryResult<A>, items: UseQueryResult<CustomItem[]>, f: (a: A, items: CustomItem[]) => T, deps: unknown[] = []): Loaded<T> {
  const refetch = () => { a.refetch(); items.refetch(); };
  const data = useMemo(() => (a.data !== undefined && items.data ? f(a.data, items.data) : undefined), [a.data, items.data, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  const error = a.error ?? items.error;
  if (error) return { isPending: false, isError: true, data: undefined, error, refetch };
  if (data === undefined) return { isPending: true, isError: false, data: undefined, error: null, refetch };
  return { isPending: false, isError: false, data, error: null, refetch };
}

export type MergedCatalog = Omit<Catalog, 'levels'> & { levels: (Catalog['levels'][number] & { mine?: CatalogUnit })[] };

/** Mục lục + bài "⭐ Từ của tôi" của từng cấp (để riêng ở `mine`, không tính vào % hoàn thành của cấp). */
export function useCatalog(): Loaded<MergedCatalog> {
  const cat = useQuery({ queryKey: ['catalog'], queryFn: api.catalog, ...forever });
  const items = useMyItems();
  return combine(cat, items, (c, its) => ({
    ...c,
    levels: c.levels.map((lv) => {
      const m = myUnit(lv.level, its);
      return m ? { ...lv, mine: { id: m.id, level: m.level, order: m.order, kind: m.kind, title: m.title, icon: m.icon, wordIds: m.wordIds } } : lv;
    }),
  }));
}

/** Một bài, đã ghép nội dung riêng. Bài "n-my" chỉ gồm nội dung riêng. */
export function useUnit(id: string): Loaded<UnitResponse> {
  const mine = isMyUnit(id);
  const q = useQuery({ queryKey: ['unit', id], queryFn: () => api.unit(id), ...forever, enabled: !mine });
  const items = useMyItems();
  // Bài riêng không gọi API nội dung chung → dùng một "query giả" luôn có dữ liệu rỗng
  const base = mine ? ({ data: null, error: null, refetch: () => {} } as unknown as UseQueryResult<UnitResponse | null>) : q;
  const r = combine(base, items, (u, its): UnitResponse | null => {
    if (!mine) return { ...u!, unit: withCustom(u!.unit, its) };
    const m = myUnit(Number.parseInt(id), its);
    return m ? { unit: m, textbook: null } : null;
  }, [id]);
  if (r.isPending || r.isError) return r;
  if (r.data === null) return { isPending: false, isError: true, data: undefined, error: new ApiError(404, 'not_found', 'Không tìm thấy'), refetch: r.refetch };
  return r as Loaded<UnitResponse>;
}

/** Ghép nội dung riêng vào dữ liệu của một cấp (dùng cho kiểm tra cấp độ và bài test tổng). */
export const mergeLevel = (l: LevelResponse, its: CustomItem[]): LevelResponse => {
  const m = myUnit(l.level, its);
  return { ...l, units: [...l.units.map((u) => withCustom(u, its)), ...(m ? [m] : [])] };
};

export function useLevelData(n: number): Loaded<LevelResponse> {
  const q = useQuery({ queryKey: ['level', n], queryFn: () => api.level(n), ...forever, enabled: Number.isInteger(n) });
  return combine(q, useMyItems(), mergeLevel);
}

export const LEVEL_COLOR: Record<number, string> = { 1: 'pink', 2: 'blue', 3: 'green' };
export const COLORS = ['pink', 'blue', 'green', 'yellow', 'purple'] as const;
export const colorOf = (i: number) => COLORS[i % COLORS.length];

export function unitName(u: Pick<CatalogUnit, 'id' | 'kind'>, lang: 'vi' | 'en') {
  if (isMyUnit(u.id)) return lang === 'vi' ? 'Bài riêng' : 'My unit';
  const n = Number(u.id.split('-')[1]);
  return u.kind === 'topic' ? (lang === 'vi' ? 'Chủ đề' : 'Topic') : (lang === 'vi' ? 'Bài' : 'Unit') + ' ' + n;
}