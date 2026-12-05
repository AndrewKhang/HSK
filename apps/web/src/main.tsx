import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './styles.css';
import './extra.css';
import { LangProvider } from './lib/i18n';
import { AuthProvider } from './lib/auth';
import { ApiError } from './lib/api';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { LevelPage } from './pages/LevelPage';
import { UnitPage } from './pages/UnitPage';
import { PracticePage, UnitTestPage, LevelTestPage, FinalTestPage } from './pages/QuizPages';
import { ProgressPage } from './pages/ProgressPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { AdminPage } from './pages/AdminPage';
import { NotFound } from './pages/NotFound';
import { AddPage } from './pages/AddPage';


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Lỗi 4xx (chưa đăng nhập, không tồn tại) thì không thử lại; lỗi mạng thử lại 2 lần
      retry: (n, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && n < 2,
      refetchOnWindowFocus: false,
    },
  },
});

// Hết phiên giữa chừng (401) → về trang đăng nhập
queryClient.getQueryCache().subscribe((ev) => {
  const err = ev.query.state.error;
  if (err instanceof ApiError && err.status === 401 && ev.query.queryKey[0] !== 'me') queryClient.setQueryData(['me'], null);
});

const router = createBrowserRouter([
  {
    element: <Layout auth={false} />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  {
    element: <Layout auth />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/hsk/:n', element: <LevelPage /> },
      { path: '/hsk/:n/test', element: <LevelTestPage /> },
      { path: '/unit/:id', element: <UnitPage /> },
      { path: '/unit/:id/practice/:kind', element: <PracticePage /> },
      { path: '/unit/:id/test', element: <UnitTestPage /> },
      { path: '/final', element: <FinalTestPage /> },
      { path: '/progress', element: <ProgressPage /> },
      { path: '/admin', element: <AdminPage /> },
      { path: '/add', element: <AddPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LangProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </LangProvider>
    </QueryClientProvider>
  </StrictMode>,
);
