import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useLang } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { useProgress, ProgressProvider } from '../lib/progress';
import { useCatalog } from '../lib/content';
import { Cat } from './Cat';
import { Loading } from './Status';

const DECO: [string, string, string, string][] = [
  ['🐾', '12%', '78%', '0s'], ['⭐', '40%', '6%', '-2s'], ['🐟', '72%', '84%', '-4s'],
  ['🐾', '86%', '30%', '-1s'], ['✨', '25%', '45%', '-3s'], ['🌸', '60%', '55%', '-5s'],
];

function LangButton() {
  const { lang, setLang, t } = useLang();
  return (
    <button className="chip" onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')} aria-label={t('Đổi ngôn ngữ', 'Switch language')}>
      {lang === 'vi' ? '🇻🇳 VI' : '🇬🇧 EN'}
    </button>
  );
}

function UserChips() {
  const { t } = useLang();
  const { user, logout } = useAuth();
  const { progress } = useProgress();
  return (<>
    <Link className="chip" to="/progress" title={t('Tiến độ', 'Progress')}>👤 {user?.displayName} · ⭐ {progress.xp}</Link>
    {user?.role === 'admin' && <Link className="chip" to="/admin">🛠 Admin</Link>}
    <button className="chip" onClick={() => logout()}>{t('Đăng xuất', 'Log out')}</button>
  </>);
}

function SampleNotice() {
  const { t } = useLang();
  const cat = useCatalog();
  if (cat.data?.set !== 'sample') return null;
  return <p className="note" style={{ margin: '0 0 12px' }}>🧪 {t('Máy chủ đang dùng bộ dữ liệu mẫu.', 'The server is running on the sample dataset.')}</p>;
}

/** Khung chung: nền, header, nội dung. `auth` = trang cần đăng nhập. */
export function Layout({ auth }: { auth: boolean }) {
  const { t } = useLang();
  const { user, loading } = useAuth();
  const location = useLocation();

  if (auth && !loading && !user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;

  const shell = (right: React.ReactNode, body: React.ReactNode) => (
    <>
      <div className="bg" aria-hidden="true">
        {['b1', 'b2', 'b3', 'b4', 'b5'].map((b) => <div key={b} className={`blob ${b}`} />)}
        {DECO.map(([e, top, left, delay], i) => <span key={i} className="deco" style={{ top, left, animationDelay: delay }}>{e}</span>)}
      </div>
      <div className="wrap">
        <header className="top">
          <Link className="brand" to="/" aria-label={t('Trang chủ', 'Home')}><span id="logo"><Cat /></span><span>Meow Meow</span></Link>
          <span className="sp" />
          {right}
          <LangButton />
        </header>
        <main id="app">{body}</main>
      </div>
    </>
  );

  if (loading) return shell(null, <Loading />);
  if (!auth) return shell(null, <Outlet />);
  return (
    <ProgressProvider>
      {shell(<UserChips />, (<><SampleNotice /><Outlet /></>))}
    </ProgressProvider>
  );
}
