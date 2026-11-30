// Tiến độ của người đang đăng nhập.
// - Đọc/ghi qua ProgressStore (hiện là API; interface giữ để có thể thêm bản offline sau này).
// - Đánh dấu đã xem từ: cập nhật giao diện ngay (optimistic) rồi mới gửi lên.
// - Kết thúc bài: server tính XP/sao (cùng hàm @meow/core) và trả về tiến độ mới.

import { createContext, useContext, useCallback, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { applyLearned, emptyProgress, type Progress, type AttemptInput } from '@meow/core';
import { api, type AttemptResult } from './api';

export interface ProgressStore {
  load(): Promise<Progress>;
  markLearned(wordIds: string[]): Promise<void>;
  recordAttempt(a: AttemptInput): Promise<AttemptResult>;
}

export const apiProgressStore: ProgressStore = {
  load: api.progress,
  markLearned: api.learned,
  recordAttempt: api.attempt,
};

type Ctx = {
  progress: Progress;
  ready: boolean;
  markLearned: (wordIds: string[]) => void;
  recordAttempt: (a: AttemptInput) => Promise<AttemptResult>;
};

const ProgressContext = createContext<Ctx | null>(null);
const KEY = ['progress'];

export function ProgressProvider({ store = apiProgressStore, children }: { store?: ProgressStore; children: ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: store.load, staleTime: 60_000 });

  const markLearned = useCallback((ids: string[]) => {
    const cur = qc.getQueryData<Progress>(KEY);
    if (!ids.length || (cur && ids.every((id) => cur.learned[id]))) return;
    qc.setQueryData<Progress>(KEY, (p) => applyLearned(p ?? emptyProgress(), ids));
    store.markLearned(ids).catch(() => qc.invalidateQueries({ queryKey: KEY })); // lỗi → tải lại bản thật
  }, [qc, store]);

  const recordAttempt = useCallback(async (a: AttemptInput) => {
    const r = await store.recordAttempt(a);
    qc.setQueryData(KEY, r.progress);
    return r;
  }, [qc, store]);

  return (
    <ProgressContext.Provider value={{ progress: q.data ?? emptyProgress(), ready: q.isSuccess, markLearned, recordAttempt }}>
      {children}
    </ProgressContext.Provider>
  );
}

export function useProgress() {
  const c = useContext(ProgressContext);
  if (!c) throw new Error('useProgress phải nằm trong <ProgressProvider>');
  return c;
}

export const starStr = (n = 0) => '★'.repeat(n) + '☆'.repeat(3 - n);
export { unitProgress, levelProgress } from '@meow/core';
