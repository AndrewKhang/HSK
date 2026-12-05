import { Link, useParams } from 'react-router-dom';
import { useCatalog, colorOf, unitName } from '../lib/content';
import type { CatalogUnit } from '../lib/api';
import { useLang } from '../lib/i18n';
import { useProgress, unitProgress, levelProgress, starStr } from '../lib/progress';
import { Loading, LoadError } from '../components/Status';
import { NotFound } from './NotFound';

export function LevelPage() {
  const { n } = useParams();
  const { t, lang } = useLang();
  const { progress } = useProgress();
  const cat = useCatalog();
  if (cat.isPending) return <Loading />;
  if (cat.isError) return <LoadError error={cat.error} retry={() => cat.refetch()} />;
  const lv = cat.data.levels.find((l) => l.level === Number(n));
  if (!lv) return <NotFound />;

  const lessons = lv.units.filter((u) => u.kind === 'lesson');
  const topics = lv.units.filter((u) => u.kind === 'topic');

  const card = (u: CatalogUnit, i: number) => (
    <Link key={u.id} to={`/unit/${u.id}`} className={`lvl c-${colorOf(i)}`}>
      <div style={{ fontSize: 34 }}>{u.icon}</div>
      <h3>{unitName(u, lang)}: {t(u.title)}</h3>
      {u.zh && <div className="zh note">{u.zh}</div>}
      <small>{u.wordIds.length} {t('từ', 'words')} · <span className="stars">{starStr(progress.stars[u.id])}</span></small>
      <div className="bar"><i style={{ width: `${Math.round(unitProgress(progress, u) * 100)}%` }} /></div>
    </Link>
  );

  return (
    <>
      <div className="crumb">
        <Link className="chip" to="/">← {t('Trang chủ', 'Home')}</Link>
        <h2>{lv.name}</h2>
        <span className="note">{levelProgress(progress, lv.units)}% · <span className="stars">{starStr(progress.stars[`L${lv.level}`])}</span></span>
      </div>
      <p><Link className="btn" to={`/hsk/${lv.level}/test`}>📝 {t(`Kiểm tra cả ${lv.name}`, `Full ${lv.name} test`)}</Link></p>
      <div className="grid">{lessons.map(card)}</div>
      {topics.length > 0 && (<>
        <h3 className="sub">🧺 {t('Ôn theo chủ đề', 'Review by topic')}</h3>
        <div className="grid">{topics.map((u, i) => card(u, i + lessons.length))}</div>
      </>)}
            <h3 className="sub">⭐ {t('Từ của tôi', 'My words')}</h3>
      {lv.mine ? (
        <div className="grid">
          <Link to={`/unit/${lv.mine.id}`} className="lvl c-yellow">
            <div style={{ fontSize: 34 }}>⭐</div>
            <h3>{t('Từ của tôi', 'My words')}</h3>
            <small>{lv.mine.wordIds.length} {t('từ', 'words')} · <span className="stars">{starStr(progress.stars[lv.mine.id])}</span></small>
          </Link>
        </div>
      ) : (
        <p className="note">{t('Bạn có thể tự thêm từ vào cấp này.', 'You can add your own words to this level.')}{' '}
          <Link to={`/add?level=${lv.level}`}>✍️ {t('Thêm từ của bạn', 'Add your words')}</Link></p>
      )}
    </>
  );
}
