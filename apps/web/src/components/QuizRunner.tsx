import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PROMPTS, percent, passed, starScope, type Question, type AttemptInput, type Stars } from '@meow/core';
import { useLang } from '../lib/i18n';
import { useProgress, starStr } from '../lib/progress';
import { ApiError } from '../lib/api';
import { Cat, type Mood } from './Cat';
import { QuestionView } from './questions';

/** Bài đang làm là gì (để server ghi nhận khi xong). */
export type AttemptTarget =
  | { mode: 'practice'; unitId: string; kind: Extract<AttemptInput, { mode: 'practice' }>['kind'] }
  | { mode: 'unit-test'; unitId: string }
  | { mode: 'level-test'; level: number }
  | { mode: 'final-test' };

type Props = { title: string; questions: Question[]; backTo: string; attempt: AttemptTarget; onRetry: () => void };

type Saved =
  | { state: 'saving' }
  | { state: 'saved'; xp: number; stars: Stars | null; improved: boolean }
  | { state: 'error'; message: string };

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const e = ['🐾', '⭐', '🌸', '🐟', '✨', '💖', '🍀'];
  for (let i = 0; i < 22; i++) {
    const s = document.createElement('span');
    s.className = 'fall';
    s.textContent = e[i % e.length];
    s.style.left = Math.random() * 100 + 'vw';
    s.style.animationDelay = Math.random() * 0.8 + 's';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 3500);
  }
}

export function QuizRunner({ title, questions, backTo, attempt, onRetry }: Props) {
  const { t } = useLang();
  const { progress, recordAttempt } = useProgress();
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [result, setResult] = useState<boolean | null>(null);
  const [saved, setSaved] = useState<Saved>({ state: 'saving' });
  const bestBefore = useRef(attempt.mode === 'practice' ? 0 : progress.stars[starScope({ ...attempt, correct: 0, total: 1 } as AttemptInput)] ?? 0);
  const sent = useRef(false); // StrictMode chạy effect 2 lần ở dev → chỉ gửi 1 lần

  const q = questions[i];
  const finished = questions.length > 0 && i >= questions.length;

  const save = () => {
    setSaved({ state: 'saving' });
    recordAttempt({ ...attempt, correct: score, total: questions.length } as AttemptInput)
      .then((r) => setSaved({ state: 'saved', xp: r.gained.xp, stars: r.gained.stars, improved: (r.gained.stars ?? 0) > bestBefore.current }))
      .catch((e) => setSaved({ state: 'error', message: e instanceof ApiError ? e.message : String(e) }));
  };

  useEffect(() => {
    if (!finished || sent.current) return;
    sent.current = true;
    save();
    if (passed(percent(score, questions.length))) confetti();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const onResult = (ok: boolean) => {
    setResult(ok);
    if (ok) setScore((s) => s + 1);
  };
  const next = () => { setResult(null); setI((x) => x + 1); window.scrollTo(0, 0); };

  if (!questions.length) {
    return (
      <div className="card res">
        <div style={{ width: 120, margin: '0 auto' }}><Cat mood="sad" /></div>
        <p>{t('Bài này chưa có nội dung cho dạng luyện tập này.', 'No content for this exercise type yet.')}</p>
        <Link className="btn" to={backTo}>← {t('Quay lại', 'Back')}</Link>
      </div>
    );
  }

  if (finished) {
    const p = percent(score, questions.length);
    return (
      <div className="card res">
        <div style={{ width: 130, margin: '0 auto' }}><Cat mood={passed(p) ? 'happy' : 'sad'} /></div>
        <h2>{title}</h2>
        <div className="score">{p}%</div>
        <p>{score}/{questions.length} {t('câu đúng', 'correct')}</p>
        {saved.state === 'saving' && <p className="note">{t('Đang lưu kết quả…', 'Saving…')}</p>}
        {saved.state === 'saved' && (<>
          {saved.stars !== null && (
            <p className="stars" style={{ fontSize: 30 }}>
              {starStr(saved.stars)} {saved.improved && <span className="note">{t('Kỷ lục mới!', 'New best!')}</span>}
            </p>
          )}
          <p><b>+{saved.xp} XP</b></p>
        </>)}
        {saved.state === 'error' && (
          <p className="fb bad">{t('Chưa lưu được kết quả', 'Could not save your result')}: {saved.message}{' '}
            <button className="btn sm" onClick={save}>{t('Thử lại', 'Retry')}</button></p>
        )}
        <p className="note">{passed(p) ? t('Giỏi lắm! Meow tự hào về bạn.', 'Great job! Meow is proud of you.') : t('Ôn lại một chút rồi thử lần nữa nhé!', 'Review a bit and try again!')}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={onRetry}>↻ {t('Làm lại', 'Try again')}</button>
          <Link className="btn alt" to={backTo}>← {t('Quay lại', 'Back')}</Link>
        </div>
      </div>
    );
  }

  const mood: Mood = result === null ? 'wink' : result ? 'happy' : 'sad';
  return (
    <>
      <div className="qtop">
        <Link className="chip" to={backTo} aria-label={t('Thoát', 'Quit')}>✕</Link>
        <div className="prog" role="progressbar" aria-valuenow={i} aria-valuemax={questions.length}>
          <i style={{ width: `${(i / questions.length) * 100}%` }} />
        </div>
        <b>{i + 1}/{questions.length}</b>
      </div>
      <div className="q">
        <div className="mc"><Cat mood={mood} /></div>
        <div className="bubble">
          <div className="qp">{t(PROMPTS[q.prompt])}</div>
          <QuestionView key={q.id} q={q} locked={result !== null} onResult={onResult} />
          {result !== null && (<>
            <div className={`fb ${result ? 'ok' : 'bad'}`}>
              {result ? '🎉 ' + t('Giỏi quá!', 'Great job!') : '😿 ' + t('Chưa đúng rồi.', 'Not quite.')} {t(q.explain)}
            </div>
            <p><button className="btn" onClick={next} autoFocus>{i + 1 < questions.length ? t('Tiếp tục →', 'Next →') : t('Xem kết quả', 'See results')}</button></p>
          </>)}
        </div>
      </div>
    </>
  );
}
