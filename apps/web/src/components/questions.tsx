// Giao diện cho từng loại câu hỏi. Mỗi component chỉ lo tương tác;
// việc chấm đúng/sai gọi checkAnswer() trong @meow/core.

import { useEffect, useMemo, useState } from 'react';
import {
  checkAnswer, shuffle, defaultRng,
  type MCQuestion, type BuildQuestion, type MatchQuestion, type TypeQuestion, type Question, type Answer,
} from '@meow/core';
import { useLang } from '../lib/i18n';
import { say } from '../lib/speech';

export type ResultFn = (correct: boolean) => void;
type Props<Q> = { q: Q; locked: boolean; onResult: ResultFn };

function SayButton({ text, label }: { text?: string; label?: string }) {
  const { t } = useLang();
  if (!text) return null;
  return <p><button className="chip" onClick={() => say(text)}>🔊 {label ?? t('Nghe', 'Listen')}</button></p>;
}

function useAutoplay(q: Question) {
  useEffect(() => {
    if (q.autoplay && q.say) {
      const id = setTimeout(() => say(q.say!), 300);
      return () => clearTimeout(id);
    }
  }, [q]);
}

// ---------- trắc nghiệm ----------
export function MC({ q, locked, onResult }: Props<MCQuestion>) {
  const { t } = useLang();
  const [picked, setPicked] = useState<number | null>(null);
  useAutoplay(q);

  const choose = (i: number) => {
    if (locked || picked !== null) return;
    setPicked(i);
    onResult(checkAnswer(q, { kind: 'mc', index: i }));
  };

  const s = q.stem;
  return (
    <>
      {s.type === 'text' && (<>
        <div className={s.small ? 'zh' : 'bigzh'} style={s.small ? { fontSize: 26, fontWeight: 700 } : undefined}>{t(s.text)}</div>
        {s.sub && <div className="py" style={{ color: 'var(--purple-d)', fontWeight: 800 }}>{s.sub}</div>}
      </>)}
      {s.type === 'fill' && (<>
        <div className="bigzh" style={{ fontSize: 'clamp(28px,7vw,44px)' }}>
          {s.parts.map((p, i) => (p === null ? <span key={i} className="blank">&nbsp;?&nbsp;</span> : <span key={i}>{p}</span>))}
        </div>
        {s.pinyin && <div className="note">{s.pinyin}</div>}
        <div>💬 {t(s.hint)}</div>
      </>)}
      {s.type === 'dialogue' && (<>
        <div className="ctx">{s.lines.map((l, i) => <div key={i}>{l}</div>)}</div>
        <div className="zh" style={{ fontSize: 22, fontWeight: 700 }}>{t(s.question)}</div>
      </>)}
      {s.type === 'audio' && (<>
        <div style={{ fontSize: 72, lineHeight: 1.1, margin: '6px 0' }}>🎧</div>
        {s.question && <div style={{ fontSize: 20, fontWeight: 700 }}>{t(s.question)}</div>}
      </>)}
      <SayButton text={q.say} />
      <div className="opts">
        {q.options.map((o, i) => {
          const cls = ['opt', q.zhOptions ? 'zh' : '', picked !== null && o.correct ? 'ok' : '', picked === i && !o.correct ? 'bad' : ''].join(' ');
          return <button key={i} className={cls} disabled={picked !== null} onClick={() => choose(i)}>{t(o.label)}</button>;
        })}
      </div>
    </>
  );
}

// ---------- ghép câu / sắp xếp ----------
export function Build({ q, locked, onResult }: Props<BuildQuestion>) {
  const { t } = useLang();
  const [sel, setSel] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const done = locked || checked;

  const check = () => {
    setChecked(true);
    onResult(checkAnswer(q, { kind: 'build', picked: sel.map((i) => q.bank[i]) }));
  };

  return (
    <>
      <div className="zh" style={{ fontSize: 24, fontWeight: 700 }}>{t(q.stem)}</div>
      <div className="chips ans" aria-label={t('Câu trả lời', 'Your answer')}>
        {sel.map((i) => (
          <button key={i} className="tile" disabled={done} onClick={() => setSel(sel.filter((x) => x !== i))}>{q.bank[i]}</button>
        ))}
      </div>
      <div className="chips">
        {q.bank.map((s, i) => (
          <button key={i} className="tile" disabled={done || sel.includes(i)} style={{ opacity: sel.includes(i) ? 0.35 : 1 }}
            onClick={() => setSel([...sel, i])}>{s}</button>
        ))}
      </div>
      {!done && (
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn" disabled={!sel.length} onClick={check}>✔ {t('Kiểm tra', 'Check')}</button>
          <button className="btn alt sm" onClick={() => setSel([])}>↺ {t('Làm lại', 'Reset')}</button>
        </div>
      )}
    </>
  );
}

// ---------- nối từ ----------
export function Match({ q, locked, onResult }: Props<MatchQuestion>) {
  const { t } = useLang();
  const right = useMemo(() => shuffle(defaultRng, q.pairs.map((_, i) => i)), [q]);
  const [l, setL] = useState<number | null>(null);
  const [done, setDone] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);

  const tryMatch = (li: number | null, ri: number | null) => {
    if (li === null || ri === null) return;
    if (li === ri) {
      const d = [...done, li];
      setDone(d);
      if (d.length === q.pairs.length) onResult(checkAnswer(q, { kind: 'match', mistakes } satisfies Answer));
    } else {
      setMistakes((m) => m + 1);
      setWrong(ri);
      setTimeout(() => setWrong(null), 350);
    }
    setL(null);
  };

  return (
    <div className="match">
      <div style={{ display: 'grid', gap: 10 }}>
        {q.pairs.map((p, i) => (
          <button key={i} className={`zh ${done.includes(i) ? 'done' : ''} ${l === i ? 'sel' : ''}`}
            disabled={locked || done.includes(i)} onClick={() => setL(i)}>{p.left}</button>
        ))}
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        {right.map((i) => (
          <button key={i} className={`${done.includes(i) ? 'done' : ''} ${wrong === i ? 'wrong' : ''}`}
            disabled={locked || done.includes(i) || l === null} onClick={() => tryMatch(l, i)}>{t(q.pairs[i].right)}</button>
        ))}
      </div>
    </div>
  );
}

// ---------- gõ chữ ----------
export function TypeIn({ q, locked, onResult }: Props<TypeQuestion>) {
  const { t } = useLang();
  const [v, setV] = useState('');
  const [hint, setHint] = useState(q.showPinyin);
  const [checked, setChecked] = useState(false);
  useAutoplay(q);

  const check = () => {
    if (!v.trim()) return;
    setChecked(true);
    onResult(checkAnswer(q, { kind: 'type', text: v }));
  };

  return (
    <>
      {q.show && <div style={{ fontSize: 22, fontWeight: 700 }}>{t(q.show)}</div>}
      <SayButton text={q.say} />
      {hint ? <div className="note">{q.pinyin}</div>
        : <button className="chip" onClick={() => setHint(true)}>💡 {t('Gợi ý pinyin', 'Pinyin hint')}</button>}
      <input className="inp" lang="zh-CN" value={v} disabled={locked || checked} autoFocus
        placeholder={t('Gõ chữ Hán…', 'Type in Chinese…')}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          // preventDefault: không để phím Enter này "rơi" sang nút Tiếp tục vừa được focus → nhảy câu
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); check(); }
        }} />
      {!checked && <button className="btn" disabled={!v.trim()} onClick={check}>✔ {t('Kiểm tra', 'Check')}</button>}
    </>
  );
}

export function QuestionView({ q, locked, onResult }: Props<Question>) {
  switch (q.kind) {
    case 'mc': return <MC q={q} locked={locked} onResult={onResult} />;
    case 'build': return <Build q={q} locked={locked} onResult={onResult} />;
    case 'match': return <Match q={q} locked={locked} onResult={onResult} />;
    case 'type': return <TypeIn q={q} locked={locked} onResult={onResult} />;
  }
}
