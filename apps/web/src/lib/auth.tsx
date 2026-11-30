import { createContext, useContext, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, type User } from './api';

type Ctx = {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (b: { code: string; username: string; displayName: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try { return (await api.me()).user; }
      catch (e) { if (e instanceof ApiError && e.status === 401) return null; throw e; }
    },
    staleTime: Infinity,
    retry: 1,
  });

  /** Đổi người dùng → xóa cache (tiến độ, nội dung, admin) của người trước.
   *  Không dùng qc.clear(): nó xóa luôn query ['me'] mà useQuery ở trên đang theo dõi →
   *  setQueryData tạo query mới nhưng component không thấy → kẹt ở trang đăng nhập (test e2e bắt được). */
  const switchUser = (user: User | null) => {
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    qc.setQueryData(['me'], user);
  };

  const value: Ctx = {
    user: me.data ?? null,
    loading: me.isPending,
    login: async (u, p) => switchUser((await api.login(u, p)).user),
    register: async (b) => switchUser((await api.register(b)).user),
    logout: async () => { await api.logout(); switchUser(null); },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth phải nằm trong <AuthProvider>');
  return c;
}
