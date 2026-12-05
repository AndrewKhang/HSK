import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Invite } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { Loading, LoadError } from '../components/Status';
import { errorText } from '../lib/errors';

const fmt = (d: string | null, lang: string) => (d ? new Date(d).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB') : '—');

export function AdminPage() {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const qc = useQueryClient();
  const invites = useQuery({ queryKey: ['admin', 'invites'], queryFn: api.invites, enabled: user?.role === 'admin' });
  const members = useQuery({ queryKey: ['admin', 'members'], queryFn: api.members, enabled: user?.role === 'admin' });
  const [note, setNote] = useState('');
  const [role, setRole] = useState<'user' | 'admin'>('user');
  const [days, setDays] = useState('7');
  const [copied, setCopied] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => api.createInvite({ role, note: note || undefined, expiresInDays: days ? Number(days) : undefined }),
    onSuccess: () => { setNote(''); qc.invalidateQueries({ queryKey: ['admin', 'invites'] }); },
  });
  const remove = useMutation({
    mutationFn: api.deleteInvite,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'invites'] }),
  });

  if (user?.role !== 'admin') return <Navigate to="/" replace />;

  const link = (code: string) => `${location.origin}/register?code=${code}`;
  const copy = async (inv: Invite) => {
    try { await navigator.clipboard.writeText(link(inv.code)); setCopied(inv.code); setTimeout(() => setCopied(null), 1500); } catch { /* trình duyệt chặn */ }
  };
  const status = (i: Invite) =>
    i.usedBy ? `✅ ${i.usedBy}` : i.expiresAt && new Date(i.expiresAt) < new Date() ? `⌛ ${t('hết hạn', 'expired')}` : `🟢 ${t('chưa dùng', 'unused')}`;

  return (
    <>
      <div className="crumb">
        <Link className="chip" to="/">← {t('Trang chủ', 'Home')}</Link>
        <h2>🛠 {t('Quản trị', 'Admin')}</h2>
      </div>

      <section className="card" style={{ marginBottom: 18 }}>
        <h3>✉️ {t('Tạo mã mời', 'New invite')}</h3>
        <form className="form" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
          <label>{t('Ghi chú (mời ai?)', 'Note (for whom?)')}<input type="text" value={note} maxLength={100} onChange={(e) => setNote(e.target.value)} placeholder={t('VD: Mẹ', 'e.g. Mom')} style={{ fontFamily: 'var(--f-body)' }} /></label>
          <label>{t('Quyền', 'Role')}<select value={role} onChange={(e) => setRole(e.target.value as 'user' | 'admin')}>
            <option value="user">{t('Thành viên', 'Member')}</option><option value="admin">Admin</option></select></label>
          <label>{t('Hết hạn sau', 'Expires in')}<select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">1 {t('ngày', 'day')}</option><option value="7">7 {t('ngày', 'days')}</option><option value="30">30 {t('ngày', 'days')}</option><option value="">{t('Không hết hạn', 'Never')}</option></select></label>
          <div className="full"><button className="btn" disabled={create.isPending}>+ {t('Tạo mã', 'Create')}</button></div>
        </form>
        {create.isError && <p className="fb bad">{errorText(create.error, lang)}</p>}
      </section>

      <section style={{ marginBottom: 18 }}>
        <h3 className="sub">🎟 {t('Mã mời', 'Invites')}</h3>
        {invites.isPending ? <Loading /> : invites.isError ? <LoadError error={invites.error} /> : (
          <div style={{ display: 'grid', gap: 8 }}>
            {invites.data.length === 0 && <p className="note">{t('Chưa có mã nào.', 'No invites yet.')}</p>}
            {invites.data.map((i) => (
              <div key={i.code} className="item">
                <b className="zh" style={{ letterSpacing: 1 }}>{i.code}</b>
                <span className="grow note">{i.note ?? ''}{i.role === 'admin' ? ' · admin' : ''} · {t('hạn', 'expires')} {fmt(i.expiresAt, lang)}</span>
                <span>{status(i)}</span>
                {!i.usedBy && (<>
                  <button className="chip" onClick={() => copy(i)}>{copied === i.code ? '✔' : '🔗'} {t('Chép link', 'Copy link')}</button>
                  <button className="chip" onClick={() => remove.mutate(i.code)} aria-label={t('Xóa mã', 'Delete invite')}>🗑</button>
                </>)}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="sub">👨‍👩‍👧 {t('Thành viên', 'Members')}</h3>
        {members.isPending ? <Loading /> : members.isError ? <LoadError error={members.error} /> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="card" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr style={{ textAlign: 'left' }}>
                <th>{t('Tên', 'Name')}</th><th>XP</th><th>{t('Từ đã học', 'Words')}</th><th>★</th><th>{t('Lượt làm bài', 'Attempts')}</th><th>{t('Hoạt động', 'Last seen')}</th>
              </tr></thead>
              <tbody>
                {members.data.map((m) => (
                  <tr key={m.id} style={{ borderTop: '1px solid var(--line)' }}>
                    <td><b>{m.displayName}</b> <span className="note">@{m.username}{m.role === 'admin' ? ' · admin' : ''}</span></td>
                    <td>{m.xp}</td><td>{m.wordsSeen}</td><td>{m.stars}</td><td>{m.attempts}</td><td>{fmt(m.lastSeenAt, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
