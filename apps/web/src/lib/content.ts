// Nội dung học lấy qua API (React Query lo cache + trạng thái đang tải).
// Nội dung chỉ đổi khi deploy → staleTime vô hạn; server có ETag nên tải lại cũng rẻ.

import { useQuery } from '@tanstack/react-query';
import { api, type CatalogUnit } from './api';

const forever = { staleTime: Infinity, gcTime: 30 * 60_000 } as const;

export const useCatalog = () => useQuery({ queryKey: ['catalog'], queryFn: api.catalog, ...forever });
export const useUnit = (id: string) => useQuery({ queryKey: ['unit', id], queryFn: () => api.unit(id), ...forever });
export const useLevelData = (n: number) => useQuery({ queryKey: ['level', n], queryFn: () => api.level(n), ...forever, enabled: Number.isInteger(n) });

export const LEVEL_COLOR: Record<number, string> = { 1: 'pink', 2: 'blue', 3: 'green' };
export const COLORS = ['pink', 'blue', 'green', 'yellow', 'purple'] as const;
export const colorOf = (i: number) => COLORS[i % COLORS.length];

export function unitName(u: Pick<CatalogUnit, 'id' | 'kind'>, lang: 'vi' | 'en') {
  const n = Number(u.id.split('-')[1]);
  return u.kind === 'topic' ? (lang === 'vi' ? 'Chủ đề' : 'Topic') : (lang === 'vi' ? 'Bài' : 'Unit') + ' ' + n;
}
