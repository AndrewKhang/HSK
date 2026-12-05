// Trang chủ — dựng lại theo đúng bố cục bản HTML gốc (vHome).

import { Link } from 'react-router-dom';
import { levelProgress } from '@meow/core';
import { useCatalog, LEVEL_COLOR } from '../lib/content';
import type { Catalog } from '../lib/api';
import { useLang } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { useProgress, starStr } from '../lib/progress';
import { Cat } from '../components/Cat';
import { Loading, LoadError } from '../components/Status';

const LEVEL_DESC: Record<number, [string, string]> = {
  1: ['Sơ cấp: làm quen', 'Beginner: first steps'],
  2: ['Sơ cấp: giao tiếp cơ bản', 'Elementary: basic talk'],
  3: ['Sơ trung cấp: diễn đạt ý kiến', 'Pre-intermediate: opinions'],
};

/** Bài nên học tiếp: bài đầu tiên (theo thứ tự HSK 1 → 3) chưa có sao. */
function nextUnit(cat: Catalog, stars: Record<string, number>) {
  for (const lv of cat.levels) for (const u of lv.units) if (!stars[u.id]) return `/unit/${u.id}`;
  return `/hsk/${cat.levels[0]?.level ?? 1}`;
}

function Soon() {
  const { t } = useLang();
  return <span className="soon-tag">{t('sắp có', 'soon')}</span>;
}

export function Home() {
  const { t } = useLang();
  const { user } = useAuth();
  const { progress } = useProgress();
  const cat = useCatalog();
  if (cat.isPending) return <Loading />;
  if (cat.isError) return <LoadError error={cat.error} retry={() => cat.refetch()} />;

  const levels = cat.data.levels;
  const units = levels.flatMap((l) => l.units);
  const done = units.filter((u) => (progress.stars[u.id] ?? 0) > 0).length; // "hoàn thành" = có sao (giống bản gốc)

  return (
    <>
      <section className="hero card">
        <Cat />
        <div>
          <h1>{t('Học Tiếng Trung Cùng Meow Meow', 'Learn Chinese with Meow Meow')}</h1>
          <p style={{ margin: '0 0 6px', fontWeight: 800 }}>👋 {t('Chào', 'Hi')} {user?.displayName}!</p>
          <p>{t(
            'Chào bạn! Mình là Meow, mèo cam sẽ cùng bạn học tiếng Trung từ con số 0, theo lộ trình HSK 3.0. Mỗi ngày một chút, vui là chính!',
            'Hi! I am Meow, an orange cat who will learn Chinese with you from zero, following HSK 3.0. A little each day, and fun first!',
          )}</p>
          <div className="hero-actions">
            <Link className="btn alt" to={nextUnit(cat.data, progress.stars)}><span className="ic">🐾</span> {t('Bắt đầu học', 'Start learning')}</Link>
            <Link className="btn alt" to="/progress"><span className="ic">📊</span> {t('Tiến độ của tôi', 'My progress')}</Link>
            <button className="btn alt" disabled title={t('Tính năng AI đang được làm', 'AI coming soon')}><span className="ic">🤖</span> {t('Luyện nói chuyện với AI', 'Chat practice with AI')} <Soon /></button>
            <Link className="btn alt" to="/add"><span className="ic">✍️</span> {t('Thêm từ của bạn', 'Add your words')}</Link>
          </div>
          <p className="note" style={{ margin: '12px 0 0' }}>
            ⭐ {progress.xp} XP · {t('Hoàn thành', 'Done')} {done}/{units.length} {t('bài', 'units')}
          </p>
        </div>
      </section>

      <h2 style={{ margin: '6px 0 12px' }}>{t('Chọn cấp độ HSK 3.0', 'Pick your HSK 3.0 level')}</h2>
      <div className="grid">
        {levels.map((lv) => {
          const desc = LEVEL_DESC[lv.level];
          return (
            <Link key={lv.level} to={`/hsk/${lv.level}`} className={`lvl c-${LEVEL_COLOR[lv.level] ?? 'purple'}`}>
              <div className="big">{lv.name}</div>
              {desc && <b>{t(desc[0], desc[1])}</b>}
              <small>{lv.units.length} {t('bài', 'units')} · {new Set(lv.units.flatMap((u) => u.wordIds)).size} {t('từ', 'words')}</small>
              <div className="bar"><i style={{ width: `${levelProgress(progress, lv.units)}%` }} /></div>
            </Link>
          );
        })}
        <Link to="/final" className="lvl c-yellow">
          <div className="big">🏆</div>
          <b>{t('Bài test tổng HSK 3.0', 'Final HSK 3.0 exam')}</b>
          <small>{t(`${levels.length * 10} câu từ cả ${levels.length} cấp`, `${levels.length * 10} questions from all ${levels.length} levels`)} · <span className="stars">{starStr(progress.stars.final)}</span></small>
        </Link>
        <div className="lvl c-purple soon-card" aria-disabled="true">
          <div className="big">💬</div>
          <b>{t('Giao tiếp với AI', 'Talk with AI')} <Soon /></b>
          <small>{t('Đóng vai: quán trà, cửa hàng, hỏi đường…', 'Role-play: tea shop, shopping, directions…')}</small>
        </div>
      </div>
      <p className="note" style={{ marginTop: 20 }}>
        {t(`Bộ nội dung hiện có HSK 1 đến ${levels.length}, mỗi cấp 8 bài. HSK 4 trở lên sẽ được bổ sung sau.`, `Content covers HSK 1 to ${levels.length}, 8 units per level. HSK 4 and above will be added later.`)}
      </p>
    </>
  );
}