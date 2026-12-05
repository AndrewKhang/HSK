import { useEffect, useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { TextbookLesson } from '@meow/content';
import { availablePractice, plain, isCustomWordId, isMyUnit, type LessonData, type Word } from '@meow/core';
import { useUnit, colorOf, unitName, LEVEL_COLOR } from '../lib/content';
import { Loading, LoadError } from '../components/Status';
import { useLang } from '../lib/i18n';
import { useProgress, starStr } from '../lib/progress';
import { say } from '../lib/speech';

type Tab = 'learn' | 'grammar' | 'dialogue' | 'practice' | 'test';

function SayBtn({ text, small }: { text: string; small?: boolean }) {
  const { t } = useLang();
  return (
    <button className="say" style={small ? { width: 30, height: 30, fontSize: 14 } : undefined}
      onClick={() => say(text)} aria-label={t('Nghe', 'Listen')}>🔊</button>
  );
}

function WordCard({ w, color }: { w: Word; color: string }) {
  const { t, lang } = useLang();
  const ex = w.examples[0];
  return (
    <article className={`w c-${color}`}>
      <div className="top">
        <div className="em">{w.emoji || '📝'}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hz">{w.hanzi}</div>
          <div className="py">
            {w.pinyin}
            {w.pos.length > 0 && <span className="note"> ({w.pos.join(', ')})</span>}
            {w.proper && <span className="note"> · {t('danh từ riêng', 'proper noun')}</span>}
          </div>
        </div>
        <SayBtn text={w.hanzi} />
      </div>
      <div className="mean">{t(w.meaning)}<span>{lang === 'vi' ? w.meaning.en : w.meaning.vi}</span></div>
      {w.breakdown && <div className="rad">🧩 <b>{t('Bộ thủ', 'Radicals')}:</b> {w.breakdown}</div>}
      {ex && (
        <div className="exm">
          <div className="zh">
            {ex.segments.map((s, i) => (s === w.hanzi ? <mark key={i}>{s}</mark> : <span key={i}>{s}</span>))}{' '}
            <SayBtn text={plain(ex.segments)} small />
          </div>
          <div className="py">{ex.pinyin}</div>
          <div className="tr">{lang === 'vi' ? ex.vi : ex.en}<br /><span className="note">{lang === 'vi' ? ex.en : ex.vi}</span></div>
        </div>
      )}
    </article>
  );
}

function Grammar({ u, tb }: { u: LessonData; tb: TextbookLesson | null }) {
  const { t } = useLang();
  if (!u.grammar.length && !u.errors.length) return <p className="note">{t('Bài này chưa có điểm ngữ pháp.', 'No grammar points in this unit.')}</p>;
  return (
    <>
      <div className="gram">
        {u.grammar.map((g, i) => (
          <div key={i} className="card">
            <h3 className="zh">{g.pattern}</h3>
            <p>{t(g.explain)}</p>
            {g.examples.map((e, k) => (
              <div key={k} className="exm c-blue" style={{ marginTop: 8 }}>
                <div className="zh">{plain(e.segments)} <SayBtn text={plain(e.segments)} small /></div>
                <div className="py">{e.pinyin}</div>
                <div className="tr">{t({ vi: e.vi, en: e.en || e.vi })}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
      {u.errors.length > 0 && (<>
        <h3 className="sub">⚠️ {t('Lỗi hay gặp', 'Common mistakes')}</h3>
        {u.errors.map((e, i) => (
          <div key={i} className="item">
            <span className="zh">❌ {e.wrong}</span><span className="zh">✅ {e.right}</span>
            <span className="grow note">{e.explainVi}</span>
          </div>
        ))}
      </>)}
      {tb && tb.objectives.length > 0 && (<>
        <h3 className="sub">🎯 {t('Mục tiêu bài học', 'Learning objectives')}</h3>
        <ul>{tb.objectives.map((o, i) => <li key={i}><span className="zh">{o.zh}</span> — {t(o)}</li>)}</ul>
      </>)}
    </>
  );
}

function Dialogue({ u }: { u: LessonData }) {
  const { t } = useLang();
  const d = u.dialogue;
  if (!d) return <p className="note">{t('Bài này chưa có hội thoại.', 'No dialogue in this unit.')}</p>;
  const speakers = [...new Set(d.lines.map((l) => l.speaker))];
  return (
    <>
      <div className="row"><h3>💬 {t(d.title)}</h3>
        <button className="chip" onClick={() => say(d.lines.map((l) => plain(l.segments)).join('。'))}>🔊 {t('Nghe cả bài', 'Play all')}</button>
      </div>
      {d.lines.map((l, i) => (
        <div key={i} className={`dline ${speakers.indexOf(l.speaker) % 2 ? 'b' : 'a'}`}>
          <b className="zh">{l.speaker}</b>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="zh">{plain(l.segments)}</div>
            <div className="py">{l.pinyin}</div>
            <div className="note">{t({ vi: l.vi, en: l.en || l.vi })}</div>
          </div>
          <SayBtn text={plain(l.segments)} small />
        </div>
      ))}
    </>
  );
}

export function UnitPage() {
  const { id = '' } = useParams();
  const q = useUnit(id);
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadError error={q.error} retry={() => q.refetch()} />;
  return <UnitView u={q.data.unit} tb={q.data.textbook} />;
}

function UnitView({ u, tb }: { u: LessonData; tb: TextbookLesson | null }) {
  const [params, setParams] = useSearchParams();
  const { t, lang } = useLang();
  const { progress, ready, markLearned } = useProgress();
  const tab = (params.get('tab') as Tab) || 'learn';
  const practice = useMemo(() => availablePractice(u, { textbook: tb ?? undefined }), [u, tb]);

  // Mở tab "Học từ" = đã xem các từ trong bài (giống bản gốc). Chờ tải tiến độ xong để không gửi thừa.
    useEffect(() => {
    if (ready && tab === 'learn') markLearned(u.words.filter((w) => !isCustomWordId(w.id)).map((w) => w.id)); // từ riêng không tính vào "đã học"
    }, [u, tab, ready, markLearned]);

  const color = LEVEL_COLOR[u.level] ?? 'purple';
  const tabs: [Tab, string, string][] = [
    ['learn', '📖', t('Học từ', 'Words')],
    ['grammar', '🧠', t('Ngữ pháp', 'Grammar')],
    ['dialogue', '💬', t('Hội thoại', 'Dialogue')],
    ['practice', '🎯', t('Luyện tập', 'Practice')],
    ['test', '📝', t('Kiểm tra', 'Test')],
  ];

  return (
    <>
      <div className="crumb">
        <Link className="chip" to={`/hsk/${u.level}`}>← HSK {u.level}</Link>
        <h2>{u.icon} {unitName(u, lang)}: {t(u.title)}</h2>
        {u.zh && <span className="zh note">{u.zh}</span>}
      </div>
      <nav className="tabs" role="tablist">
        {tabs.map(([k, ic, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`}
            onClick={() => setParams({ tab: k }, { replace: true })}>{ic} {label}</button>
        ))}
      </nav>
      {tab === 'learn' && (
        <p style={{ margin: '0 0 12px' }}>
          <Link className="chip" to={isMyUnit(u.id) ? `/add?level=${u.level}` : `/add?level=${u.level}&unit=${u.id}`}>✍️ {t('Thêm từ vào bài này', 'Add a word to this unit')}</Link>
        </p>
      )}
      {tab === 'learn' && <div className="words">{u.words.map((w, i) => <WordCard key={w.id} w={w} color={i % 2 ? color : colorOf(i)} />)}</div>}
      {tab === 'grammar' && <Grammar u={u} tb={tb} />}
      {tab === 'dialogue' && <Dialogue u={u} />}
      {tab === 'practice' && (
        <div className="pr">
          {practice.map((p, i) => {
            const done = progress.practiced[u.id]?.[p.kind];
            return (
              <Link key={p.kind} to={`/unit/${u.id}/practice/${p.kind}`} className={`c-${colorOf(i)}`}>
                <span className="ic">{p.icon}</span>{t(p.title)} {done && '✅'}<small>{t(p.desc)}</small>
              </Link>
            );
          })}
        </div>
      )}
      {tab === 'test' && (
        <div className="card">
          <h3>📝 {t('Kiểm tra cuối bài', 'Unit test')}</h3>
          <p>{t('Trộn đủ các dạng: nghĩa, chữ Hán, nghe, điền từ, ghép câu, ngữ pháp, hội thoại, gõ chữ. ≥60% được 1 sao, ≥80% 2 sao, ≥90% 3 sao.',
            'Mixes every question type. ≥60% earns 1 star, ≥80% 2 stars, ≥90% 3 stars.')}</p>
          <p className="stars" style={{ fontSize: 26 }}>{starStr(progress.stars[u.id])}</p>
          {u.words.length >= 4
            ? <Link className="btn" to={`/unit/${u.id}/test`}>{t('Bắt đầu', 'Start')} →</Link>
            : <p className="note">{t('Cần ít nhất 4 từ vựng để làm bài kiểm tra.', 'You need at least 4 words for a test.')}</p>}
        </div>
      )}
    </>
  );
}
