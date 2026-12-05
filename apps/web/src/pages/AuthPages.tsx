import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useLang } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { api, ApiError } from '../lib/api';
import { errorText, fieldText, FIELD_OF_CODE } from '../lib/errors';
import { Cat } from '../components/Cat';

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="card" style={{ maxWidth: 440, margin: '20px auto' }}>
      <div style={{ width: 110, margin: '0 auto 8px' }}><Cat mood="wink" /></div>
      <h2 style={{ textAlign: 'center', marginBottom: 14 }}>{title}</h2>
      {children}
    </div>
  );
}

function Field({ label, error, ...input }: { label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label style={{ display: 'grid', gap: 4, fontWeight: 800, fontSize: 14, marginBottom: 12 }}>
      {label}
      <input type="text" {...input} aria-invalid={!!error} style={{ fontFamily: 'var(--f-body)' }} />
      {error && <span style={{ color: 'var(--bad)', fontWeight: 600 }}>{error}</span>}
    </label>
  );
}

/** Lỗi theo từng trường từ API (issues[].path) + lỗi chung. */
/** Lưu lỗi gốc, dịch lúc render → đổi ngôn ngữ là thông báo đổi theo. */
function useFormErrors() {
  const { lang } = useLang();
  const [error, setError] = useState<unknown>(null);
  const issues = error instanceof ApiError ? error.issues ?? [] : [];
  const errors: Record<string, string> = Object.fromEntries(issues.map((i) => [i.path, fieldText(i.path, i.message, lang)]));
  const field = error instanceof ApiError ? FIELD_OF_CODE[error.code] : undefined;
  if (error && !issues.length) errors[field ?? '_'] = errorText(error, lang); // có ô tương ứng thì hiện dưới ô đó
  return { errors, clear: () => setError(null), fromError: setError };
}

export function LoginPage() {
  const { t } = useLang();
  const { user, login } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const f = useFormErrors();
  if (user) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); f.clear();
    try { await login(username, password); nav(from, { replace: true }); }
    catch (err) { f.fromError(err); }
    finally { setBusy(false); }
  };

  return (
    <AuthCard title={t('Đăng nhập', 'Log in')}>
      <form onSubmit={submit}>
        <Field label={t('Tên đăng nhập', 'Username')} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" required error={f.errors.username} />
        <Field label={t('Mật khẩu', 'Password')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required error={f.errors.password} />
        {f.errors._ && <p className="fb bad">{f.errors._}</p>}
        <button className="btn" style={{ width: '100%' }} disabled={busy}>{busy ? '…' : t('Đăng nhập', 'Log in')}</button>
      </form>
      <p className="note" style={{ textAlign: 'center' }}>
        {t('Chưa có tài khoản? Xin mã mời từ admin rồi', "Haven't got an account yet? Ask an admin for an invite code, then")}{' '}
        <Link to="/register">{t('đăng ký', 'sign up')}</Link>.
      </p>
    </AuthCard>
  );
}

export function RegisterPage() {
  const { t } = useLang();
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [invite, setInvite] = useState<{ valid: boolean; role?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const f = useFormErrors();

  // Kiểm tra mã mời khi gõ đủ dài (để báo sớm, trước khi điền hết form)
  useEffect(() => {
    const c = code.trim();
    if (c.length < 8) { setInvite(null); return; }
    const id = setTimeout(() => api.checkInvite(c).then(setInvite).catch(() => setInvite(null)), 300);
    return () => clearTimeout(id);
  }, [code]);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); f.clear();
    try { await register({ code, username, displayName, password }); nav('/', { replace: true }); }
    catch (err) { f.fromError(err); }
    finally { setBusy(false); }
  };

  return (
    <AuthCard title={t('Tạo tài khoản', 'Create account')}>
      <form onSubmit={submit}>
        <Field label={t('Mã mời', 'Invite code')} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required autoCapitalize="characters"
          error={f.errors.code ?? (invite && !invite.valid ? t('Mã không đúng, đã dùng hoặc hết hạn', 'Invalid, used or expired code') : undefined)} />
        {invite?.valid && <p className="note" style={{ marginTop: -6 }}>✅ {t('Mã hợp lệ', 'Valid code')}{invite.role === 'admin' ? ' · admin' : ''}</p>}
        <Field label={t('Tên hiển thị', 'Display name')} value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={40} placeholder={t('VD: Bé Na', 'e.g. Na')} error={f.errors.displayName} />
        <Field label={t('Tên đăng nhập', 'Username')} value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" autoCapitalize="none" placeholder="na" error={f.errors.username} />
        <Field label={t('Mật khẩu (ít nhất 8 ký tự)', 'Password (min 8 characters)')} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" error={f.errors.password} />
        {f.errors._ && <p className="fb bad">{f.errors._}</p>}
        <button className="btn" style={{ width: '100%' }} disabled={busy}>{busy ? '…' : t('Đăng ký', 'Sign up')}</button>
      </form>
      <p className="note" style={{ textAlign: 'center' }}>{t('Đã có tài khoản?', 'Have an account?')} <Link to="/login">{t('Đăng nhập', 'Log in')}</Link></p>
    </AuthCard>
  );
}
