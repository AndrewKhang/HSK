import { Link } from 'react-router-dom';
import { useCatalog, unitName } from '../lib/content';
import { useLang } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { useProgress, unitProgress, levelProgress, starStr } from '../lib/progress';
import { Loading, LoadError } from '../components/Status';

export function ProgressPage() {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const { progress } = useProgress();
  const cat = useCatalog();
  if (cat.isPending) return <Loading />;
  if (cat.isError) return <LoadError error={cat.error} retry={() => cat.refetch()} />;
  const learned = Object.keys(progress.learned).length;
  return (
    <>
      <div className="crumb">
        <Link className="chip" to="/">← {t('Trang chủ', 'Home')}</Link>
        <h2>📊 {t('Tiến độ của', 'Progress of')} {user?.displayName}</h2>
      </div>
      <div className="row" style={{ marginBottom: 16 }}>
        <div className="card">⭐ <b>{progress.xp}</b> XP</div>
        <div className="card">📖 <b>{learned}</b> {t('từ đã học', 'words seen')}</div>
      </div>
      {cat.data.levels.map((lv) => (
        <section key={lv.level} style={{ marginBottom: 18 }}>
          <h3 className="sub">{lv.name} · {levelProgress(progress, lv.units)}%</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {lv.units.map((u) => (
              <Link key={u.id} className="prow" to={`/unit/${u.id}`}>
                <span style={{ fontSize: 24 }}>{u.icon}</span>
                <span><b>{unitName(u, lang)}: {t(u.title)}</b>
                  <div className="bar"><i style={{ width: `${Math.round(unitProgress(progress, u) * 100)}%` }} /></div>
                </span>
                <small>
                  📖 {u.wordIds.filter((id) => progress.learned[id]).length}/{u.wordIds.length} {t('từ', 'words')} ·
                  🎯 {Object.keys(progress.practiced[u.id] ?? {}).length} {t('dạng luyện', 'practice types')} ·
                  <span className="stars"> {starStr(progress.stars[u.id])}</span>
                </small>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
