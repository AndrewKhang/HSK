// "Thêm từ của bạn" — port từ vAdd của bản gốc: 4 tab (từ vựng, ngữ pháp, nhập hàng loạt, nội dung của tôi).
// Mỗi người một danh sách riêng. Từ thêm vào sẽ xuất hiện trong bài đã chọn (hoặc bài "⭐ Từ của tôi")
// và được dùng luôn trong học / luyện tập / kiểm tra.

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  splitExample, parseBulk, CUSTOM_MAX_ITEMS,
  type CustomItem, type CustomItemInput, type CustomWordData, type CustomGrammarData,
} from '@meow/core';
import { api } from '../lib/api';
import { useCatalog, useMyItems, MY_ITEMS_KEY, type MergedCatalog } from '../lib/content';
import { useLang } from '../lib/i18n';
import { errorText } from '../lib/errors';
import { Loading, LoadError } from '../components/Status';

type Tab = 'word' | 'grammar' | 'bulk' | 'list';
type Place = { level: number; unitId: string | null };

// ---------- gợi ý pinyin (thư viện ~300KB → chỉ tải khi bấm nút lần đầu) ----------
async function suggestPinyin(text: string): Promise<string> {
  const { pinyin } = await import('pinyin-pro');
  const parts = text.includes('|') ? text.split('|') : [text];
  return parts.map((p) => pinyin(p.replace(/\s+/g, ''), { toneType: 'symbol', type: 'array', nonZh: 'removed' }).join('')).filter(Boolean).join(' ');
}

// ---------- ô nhập ----------
function Input({ label, value, onChange, error, full, placeholder, extra }: {
  label: string; value: string; onChange: (v: string) => void; error?: string; full?: boolean; placeholder?: string; extra?: ReactNode;
}) {
  return (
    <label className={full ? 'full' : undefined}>
      {label}
      <span style={{ display: 'flex', gap: 6 }}>
        <input type="text" value={value} placeholder={placeholder} autoComplete="off" aria-invalid={!!error}
          onChange={(e) => onChange(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
        {extra}
      </span>
      {error && <span className="err">{error}</span>}
    </label>
  );
}

function PinyinButton({ from, onFill }: { from: string; onFill: (p: string) => void }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="chip" disabled={!from.trim() || busy} title={t('Gợi ý pinyin từ chữ Hán', 'Suggest pinyin from the Chinese')}
      onClick={async () => { setBusy(true); try { onFill(await suggestPinyin(from)); } finally { setBusy(false); } }}>
      {busy ? '…' : '🔤'}
    </button>
  );
}

/** Chọn cấp độ + bài (hoặc bài riêng "⭐ Từ của tôi"). */
function PlacePicker({ cat, place, onChange }: { cat: MergedCatalog; place: Place; onChange: (p: Place) => void }) {
  const { t, lang } = useLang();
  const lv = cat.levels.find((l) => l.level === place.level) ?? cat.levels[0];
  return (<>
    <label>{t('Cấp độ', 'Level')}
      <select value={place.level} onChange={(e) => onChange({ level: Number(e.target.value), unitId: null })}>
        {cat.levels.map((l) => <option key={l.level} value={l.level}>{l.name}</option>)}
      </select>
    </label>
    <label>{t('Thêm vào bài', 'Add to unit')}
      <select value={place.unitId ?? ''} onChange={(e) => onChange({ ...place, unitId: e.target.value || null })}>
        <option value="">⭐ {t('Từ của tôi (bài riêng)', 'My words (own unit)')}</option>
        {lv?.units.map((u) => <option key={u.id} value={u.id}>{u.id} · {u.title[lang]}</option>)}
      </select>
    </label>
  </>);
}

const useSave = (onDone: () => void) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: CustomItemInput }) => (id ? api.updateItem(id, body) : api.createItem(body)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: MY_ITEMS_KEY }); onDone(); },
  });
};

// ---------- tab: từ vựng ----------
const emptyWord = { hanzi: '', pinyin: '', vi: '', en: '', emoji: '', breakdown: '', ex: '', exPinyin: '', exVi: '', exEn: '' };

function WordForm({ cat, place, setPlace, editing, onSaved }: {
  cat: MergedCatalog; place: Place; setPlace: (p: Place) => void; editing?: Extract<CustomItem, { kind: 'word' }>; onSaved: (msg: string) => void;
}) {
  const { t, lang } = useLang();
  const [f, setF] = useState(emptyWord);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof typeof emptyWord) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    // sửa ô nào thì bỏ báo lỗi của ô đó (đổi chữ Hán cũng có thể làm câu ví dụ hợp lệ trở lại)
    setErrs(({ [k]: _, ...rest }) => (k === 'hanzi' ? (({ ex: __, ...r }) => r)(rest) : rest));
  };

  useEffect(() => {
    if (!editing) { setF(emptyWord); return; }
    const d = editing.data;
    setF({ hanzi: d.hanzi, pinyin: d.pinyin, vi: d.meaning.vi, en: d.meaning.en === d.meaning.vi ? '' : d.meaning.en, emoji: d.emoji, breakdown: d.breakdown,
      ex: d.example.segments.join('|'), exPinyin: d.example.pinyin, exVi: d.example.vi, exEn: d.example.en });
    setPlace({ level: editing.level, unitId: editing.unitId });
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useSave(() => { onSaved(editing ? t('Đã cập nhật! 🎉', 'Updated! 🎉') : t(`Đã lưu "${f.hanzi}"! 🎉`, `Saved "${f.hanzi}"! 🎉`)); setF(emptyWord); });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    const need = t('Bắt buộc', 'Required');
    if (!f.hanzi.trim()) er.hanzi = need;
    if (!f.pinyin.trim()) er.pinyin = need;
    if (!f.vi.trim()) er.vi = need;
    const segments = splitExample(f.ex, f.hanzi.trim());
    if (!f.ex.trim()) er.ex = need;
    else if (f.hanzi.trim() && !segments) er.ex = t(`Câu ví dụ phải chứa từ "${f.hanzi.trim()}"`, `The example must contain "${f.hanzi.trim()}"`);
    setErrs(er);
    if (Object.keys(er).length || !segments) return;
    const data: CustomWordData = {
      hanzi: f.hanzi.trim(), pinyin: f.pinyin.trim(), meaning: { vi: f.vi.trim(), en: f.en.trim() || f.vi.trim() },
      emoji: f.emoji.trim(), breakdown: f.breakdown.trim(),
      example: { segments, pinyin: f.exPinyin.trim(), vi: f.exVi.trim() || f.exEn.trim(), en: f.exEn.trim() || f.exVi.trim() },
    };
    save.mutate({ id: editing?.id, body: { kind: 'word', ...place, data } });
  };

  return (
    <form className="form" onSubmit={submit}>
      <PlacePicker cat={cat} place={place} onChange={setPlace} />
      <Input label={t('Chữ Hán *', 'Chinese *')} value={f.hanzi} onChange={set('hanzi')} placeholder="猫" error={errs.hanzi} />
      <Input label="Pinyin *" value={f.pinyin} onChange={set('pinyin')} placeholder="māo" error={errs.pinyin}
        extra={<PinyinButton from={f.hanzi} onFill={set('pinyin')} />} />
      <Input label={t('Nghĩa tiếng Việt *', 'Vietnamese meaning *')} value={f.vi} onChange={set('vi')} placeholder="mèo" error={errs.vi} />
      <Input label={t('Nghĩa tiếng Anh', 'English meaning')} value={f.en} onChange={set('en')} placeholder="cat" />
      <Input label={t('Emoji (hình minh họa)', 'Emoji (picture)')} value={f.emoji} onChange={set('emoji')} placeholder="🐱" />
      <Input label={t('Phân tích bộ thủ', 'Radical analysis')} value={f.breakdown} onChange={set('breakdown')}
        placeholder={t('猫 = 犭(khuyển: thú) + 苗 (miêu)', '猫 = 犭 (animal) + 苗')} />
      <Input full label={t('Câu ví dụ (chữ Hán) *', 'Example sentence (Chinese) *')} value={f.ex} onChange={set('ex')} error={errs.ex}
        placeholder={t('我的猫喜欢睡觉 (có thể ngăn từ bằng |)', '我的猫喜欢睡觉 (words may be split with |)')} />
      <Input full label={t('Pinyin của câu ví dụ', 'Example pinyin')} value={f.exPinyin} onChange={set('exPinyin')} placeholder="wǒ de māo xǐhuan shuìjiào"
        extra={<PinyinButton from={f.ex} onFill={set('exPinyin')} />} />
      <Input label={t('Dịch tiếng Việt', 'Vietnamese translation')} value={f.exVi} onChange={set('exVi')} placeholder="Mèo của tôi thích ngủ" />
      <Input label={t('Dịch tiếng Anh', 'English translation')} value={f.exEn} onChange={set('exEn')} placeholder="My cat likes to sleep" />
      <div className="full row">
        <button className="btn" disabled={save.isPending}>💾 {editing ? t('Cập nhật', 'Update') : t('Lưu từ', 'Save word')}</button>
        <button type="button" className="btn alt" disabled title={t('Cần AI qua backend (bước sau)', 'Needs AI on the server (later step)')}>
          🤖 {t('AI điền giúp', 'AI auto-fill')} <span className="soon-tag">{t('sắp có', 'soon')}</span></button>
        {editing && <Link className="btn alt sm" to="/add?tab=list">{t('Hủy', 'Cancel')}</Link>}
      </div>
      {save.isError && <p className="fb bad full">{errorText(save.error, lang)}</p>}
      <p className="note full" style={{ margin: 0 }}>
        {t('Mẹo: bấm 🔤 để Meow gợi ý pinyin từ chữ Hán, rồi kiểm tra lại (chữ đa âm như 了, 还 có thể sai).',
          'Tip: tap 🔤 to suggest pinyin from the Chinese, then check it (polyphonic characters like 了, 还 may be wrong).')}
      </p>
    </form>
  );
}

// ---------- tab: ngữ pháp ----------
type Ex = { s: string; p: string; vi: string; en: string };
const emptyEx = (): Ex => ({ s: '', p: '', vi: '', en: '' });

function GrammarForm({ cat, place, setPlace, editing, onSaved }: {
  cat: MergedCatalog; place: Place; setPlace: (p: Place) => void; editing?: Extract<CustomItem, { kind: 'grammar' }>; onSaved: (msg: string) => void;
}) {
  const { t, lang } = useLang();
  const [pattern, setPattern] = useState('');
  const [vi, setVi] = useState('');
  const [en, setEn] = useState('');
  const [ex, setEx] = useState<Ex[]>([emptyEx(), emptyEx()]);
  const [errs, setErrs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!editing) { setPattern(''); setVi(''); setEn(''); setEx([emptyEx(), emptyEx()]); return; }
    const d = editing.data;
    setPattern(d.pattern); setVi(d.explain.vi); setEn(d.explain.en === d.explain.vi ? '' : d.explain.en);
    setEx([0, 1].map((i) => { const e = d.examples[i]; return e ? { s: e.segments.join('|'), p: e.pinyin, vi: e.vi, en: e.en } : emptyEx(); }));
    setPlace({ level: editing.level, unitId: editing.unitId });
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useSave(() => { onSaved(editing ? t('Đã cập nhật! 🎉', 'Updated! 🎉') : t('Đã lưu ngữ pháp! 🎉', 'Grammar saved! 🎉')); setPattern(''); setVi(''); setEn(''); setEx([emptyEx(), emptyEx()]); });
  const setExField = (i: number, k: keyof Ex) => (v: string) => {
    setEx((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
    if (i === 0 && k === 's') setErrs(({ ex0: _, ...rest }) => rest);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const filled = ex.filter((x) => x.s.trim());
    const er: Record<string, string> = {};
    if (!pattern.trim()) er.pattern = t('Bắt buộc', 'Required');
    if (!vi.trim()) er.vi = t('Bắt buộc', 'Required');
    if (!filled.length) er.ex0 = t('Cần ít nhất một câu ví dụ', 'At least one example is required');
    setErrs(er);
    if (Object.keys(er).length) return;
    const data: CustomGrammarData = {
      pattern: pattern.trim(), explain: { vi: vi.trim(), en: en.trim() || vi.trim() },
      examples: filled.map((x) => ({
        segments: x.s.replace(/\s+/g, '').split('|').filter(Boolean), pinyin: x.p.trim(),
        vi: x.vi.trim() || x.en.trim(), en: x.en.trim() || x.vi.trim(),
      })),
    };
    save.mutate({ id: editing?.id, body: { kind: 'grammar', ...place, data } });
  };

  return (
    <form className="form" onSubmit={submit}>
      <PlacePicker cat={cat} place={place} onChange={setPlace} />
      <Input full label={t('Cấu trúc ngữ pháp *', 'Grammar pattern *')} value={pattern} onChange={(v) => { setPattern(v); setErrs(({ pattern: _, ...r }) => r); }} placeholder="A + 比 + B + tính từ" error={errs.pattern} />
      <label className="full">{t('Giải thích tiếng Việt *', 'Vietnamese explanation *')}
        <textarea rows={2} value={vi} onChange={(e) => { setVi(e.target.value); setErrs(({ vi: _, ...r }) => r); }} aria-invalid={!!errs.vi} />
        {errs.vi && <span className="err">{errs.vi}</span>}
      </label>
      <label className="full">{t('Giải thích tiếng Anh', 'English explanation')}
        <textarea rows={2} value={en} onChange={(e) => setEn(e.target.value)} />
      </label>
      {ex.map((x, i) => (
        <div key={i} className="full card" style={{ boxShadow: 'none', padding: 12 }}>
          <b>{t('Ví dụ', 'Example')} {i + 1}</b>
          <div className="form" style={{ marginTop: 8 }}>
            <Input label={t('Câu (chữ Hán)', 'Sentence')} value={x.s} onChange={setExField(i, 's')} placeholder="你|是|学生|吗" error={i === 0 ? errs.ex0 : undefined} />
            <Input label="Pinyin" value={x.p} onChange={setExField(i, 'p')} placeholder="nǐ shì xuésheng ma" extra={<PinyinButton from={x.s} onFill={setExField(i, 'p')} />} />
            <Input label={t('Tiếng Việt', 'Vietnamese')} value={x.vi} onChange={setExField(i, 'vi')} />
            <Input label="English" value={x.en} onChange={setExField(i, 'en')} />
          </div>
        </div>
      ))}
      <div className="full row">
        <button className="btn" disabled={save.isPending}>💾 {editing ? t('Cập nhật', 'Update') : t('Lưu ngữ pháp', 'Save grammar')}</button>
        {editing && <Link className="btn alt sm" to="/add?tab=list">{t('Hủy', 'Cancel')}</Link>}
      </div>
      {save.isError && <p className="fb bad full">{errorText(save.error, lang)}</p>}
      <p className="note full" style={{ margin: 0 }}>{t('Ngăn các từ trong câu bằng dấu | để Meow tạo được bài sắp xếp câu.', 'Split words with | so Meow can build word-order exercises.')}</p>
    </form>
  );
}

// ---------- tab: nhập hàng loạt ----------
function BulkForm({ cat, place, setPlace, onSaved }: { cat: MergedCatalog; place: Place; setPlace: (p: Place) => void; onSaved: (msg: string) => void }) {
  const { t, lang } = useLang();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const lines = useMemo(() => parseBulk(text), [text]);
  const ok = lines.filter((l) => l.ok);
  const bad = lines.filter((l) => !l.ok);
  const run = useMutation({
    mutationFn: () => api.bulkItems({ ...place, words: ok.map((l) => (l.ok ? l.data : null)!) }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: MY_ITEMS_KEY });
      onSaved(t(`Đã nhập ${r.length} từ! 🎉`, `Imported ${r.length} words! 🎉`) + (bad.length ? t(` Bỏ qua ${bad.length} dòng lỗi.`, ` Skipped ${bad.length} invalid lines.`) : ''));
      setText('');
    },
  });
  const reason = (r: 'columns' | 'example') => (r === 'columns' ? t('thiếu cột bắt buộc', 'missing required columns') : t('câu ví dụ không chứa từ', 'example does not contain the word'));

  return (
    <div className="form">
      <PlacePicker cat={cat} place={place} onChange={setPlace} />
      <label className="full">{t('Dán dữ liệu (mỗi dòng một từ)', 'Paste data (one word per line)')}
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} className="zh" style={{ fontSize: 16 }}
          placeholder={'猫;māo;mèo;cat;犭+苗;我的|猫|很可爱\n狗;gǒu;chó;dog;;我|家|有|一只|狗'} />
      </label>
      <p className="note full" style={{ margin: 0 }}>
        {t('Thứ tự cột: chữ Hán ; pinyin ; nghĩa Việt ; nghĩa Anh ; bộ thủ ; câu ví dụ ; pinyin câu ; dịch câu. Bắt buộc: 3 cột đầu và câu ví dụ. Có thể dán thẳng từ Excel (cột cách nhau bằng Tab).',
          'Columns: Chinese ; pinyin ; Vietnamese ; English ; radicals ; example ; example pinyin ; translation. Required: first 3 columns and the example. You can paste straight from Excel (tab-separated).')}
      </p>
      {lines.length > 0 && (
        <div className="full">
          <b>✅ {ok.length} {t('dòng hợp lệ', 'valid lines')}</b>
          {bad.length > 0 && <ul className="note" style={{ margin: '6px 0 0' }}>{bad.map((l) => <li key={l.line}>⚠️ {t('Dòng', 'Line')} {l.line}: {!l.ok && reason(l.reason)}</li>)}</ul>}
        </div>
      )}
      <div className="full row">
        <button className="btn" disabled={!ok.length || run.isPending} onClick={() => run.mutate()}>
          📋 {t(`Nhập ${ok.length} từ`, `Import ${ok.length} words`)}
        </button>
      </div>
      {run.isError && <p className="fb bad full">{errorText(run.error, lang)}</p>}
    </div>
  );
}

// ---------- tab: nội dung của tôi ----------
// ---------- tab: nội dung của tôi ----------
function MyList({ cat, items }: { cat: MergedCatalog; items: CustomItem[] }) {
  const { t, lang } = useLang();
  const qc = useQueryClient();
  const [armed, setArmed] = useState<number | null>(null); // bấm "Xóa" 2 lần mới xóa (giống bản gốc)
  const [q, setQ] = useState('');
  const del = useMutation({ mutationFn: api.deleteItem, onSuccess: () => qc.invalidateQueries({ queryKey: MY_ITEMS_KEY }) });

  const placeName = (level: number, unitId: string | null) => {
    const lv = cat.levels.find((l) => l.level === level);
    const u = unitId ? lv?.units.find((x) => x.id === unitId) : null;
    return { level: lv?.name ?? `HSK ${level}`, unit: u ? `${u.id} · ${u.title[lang]}` : `⭐ ${t('Từ của tôi', 'My words')}` };
  };

  // lọc theo chữ Hán / pinyin / nghĩa / cấu trúc; gom nhóm theo cấp + bài (mới thêm lên trước trong nhóm)
  const groups = useMemo(() => {
    const k = q.trim().toLowerCase();
    const hit = (it: CustomItem) => !k || (it.kind === 'word'
      ? [it.data.hanzi, it.data.pinyin, it.data.meaning.vi, it.data.meaning.en]
      : [it.data.pattern, it.data.explain.vi, it.data.explain.en]).some((x) => x.toLowerCase().includes(k));
    const m = new Map<string, CustomItem[]>();
    for (const it of [...items].reverse().filter(hit)) {
      const key = `${it.level}|${it.unitId ?? ''}`;
      m.set(key, [...(m.get(key) ?? []), it]);
    }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  }, [items, q]);

  if (!items.length) return <p className="note">{t('Bạn chưa thêm nội dung nào.', 'You have not added anything yet.')}</p>;
  return (
    <>
      <div className="my-head">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('🔍 Tìm chữ Hán, pinyin, nghĩa…', '🔍 Search Chinese, pinyin, meaning…')} />
        <span className="note">{items.length}/{CUSTOM_MAX_ITEMS} {t('mục', 'items')}</span>
      </div>
      {!groups.length && <p className="note">{t('Không có mục nào khớp.', 'Nothing matches.')}</p>}
      {groups.map(([key, list]) => {
        const p = placeName(list[0].level, list[0].unitId);
        return (
          <section key={key} className="my-group">
            <h3 className="sub">{p.level} · {p.unit} <span className="note">({list.length})</span></h3>
            <div className="my-grid">
              {list.map((it) => (
                <article key={it.id} className={`my-card ${it.kind === 'grammar' ? 'is-grammar' : ''}`}>
                  <div className="my-actions">
                    <Link className="icon-btn" to={`/add?tab=${it.kind}&edit=${it.id}`} title={t('Sửa', 'Edit')} aria-label={t('Sửa', 'Edit')}>✏️</Link>
                    <button className={`icon-btn ${armed === it.id ? 'danger' : ''}`} disabled={del.isPending}
                      title={armed === it.id ? t('Bấm lần nữa để xóa', 'Tap again to delete') : t('Xóa', 'Delete')}
                      onBlur={() => setArmed((a) => (a === it.id ? null : a))}
                      onClick={() => (armed === it.id ? (del.mutate(it.id), setArmed(null)) : setArmed(it.id))}>
                      {armed === it.id ? t('Xóa?', 'Delete?') : '🗑'}
                    </button>
                  </div>
                  {it.kind === 'word' ? (<>
                    <div className="my-word">
                      <span className="my-emoji">{it.data.emoji || '📝'}</span>
                      <div>
                        <div className="zh my-hz">{it.data.hanzi}</div>
                        <div className="py">{it.data.pinyin}</div>
                      </div>
                    </div>
                    <div className="my-mean">{it.data.meaning[lang]}</div>
                    <div className="my-ex zh">{it.data.example.segments.join('')}</div>
                  </>) : (<>
                    <div className="my-word"><span className="my-emoji">🧠</span><div className="zh my-pattern">{it.data.pattern}</div></div>
                    <div className="my-mean">{it.data.explain[lang]}</div>
                    {it.data.examples[0] && <div className="my-ex zh">{it.data.examples[0].segments.join('')}</div>}
                  </>)}
                </article>
              ))}
            </div>
          </section>
        );
      })}
      {del.isError && <p className="fb bad">{errorText(del.error, lang)}</p>}
    </>
  );
}

// ---------- trang ----------
export function AddPage() {
  const { t } = useLang();
  const [params, setParams] = useSearchParams();
  const cat = useCatalog();
  const items = useMyItems();
  const tab = (params.get('tab') as Tab) || 'word';
  const editId = Number(params.get('edit')) || 0;
  const [place, setPlace] = useState<Place>(() => ({ level: Number(params.get('level')) || 1, unitId: params.get('unit') || null }));
  const [msg, setMsg] = useState('');

  const editing = items.data?.find((i) => i.id === editId);
  useEffect(() => setMsg(''), [tab]);

  if (cat.isPending || items.isPending) return <Loading />;
  if (cat.isError) return <LoadError error={cat.error} retry={cat.refetch} />;
  if (items.isError) return <LoadError error={items.error} retry={() => items.refetch()} />;

  const onSaved = (m: string) => { setMsg(m); if (editId) setParams({ tab: 'list' }); window.scrollTo(0, 0); };
  const tabs: [Tab, string, string][] = [
    ['word', '📝', t('Thêm từ vựng', 'Add word')],
    ['grammar', '🧠', t('Thêm ngữ pháp', 'Add grammar')],
    ['bulk', '📋', t('Nhập hàng loạt', 'Bulk import')],
    ['list', '📚', `${t('Nội dung của tôi', 'My content')} (${items.data.length})`],
  ];

  return (
    <>
      <div className="crumb">
        <Link className="chip" to="/">← {t('Trang chủ', 'Home')}</Link>
        <h2>✍️ {t('Thêm từ của bạn', 'Add your words')}</h2>
      </div>
      <p className="note">{t('Từ bạn thêm chỉ mình bạn thấy, và được dùng luôn trong học, luyện tập và kiểm tra của bài đã chọn.',
        'Only you can see what you add. It shows up in learning, practice and tests of the chosen unit.')}</p>
      <nav className="tabs" role="tablist">
        {tabs.map(([k, ic, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setParams({ tab: k })}>{ic} {label}</button>
        ))}
      </nav>
      {msg && <p className="fb ok">{msg}</p>}
      {editId > 0 && !editing && <p className="fb bad">{t('Không tìm thấy mục cần sửa.', 'Item not found.')}</p>}
      <section className="card">
        {tab === 'word' && <WordForm cat={cat.data} place={place} setPlace={setPlace} editing={editing?.kind === 'word' ? editing : undefined} onSaved={onSaved} />}
        {tab === 'grammar' && <GrammarForm cat={cat.data} place={place} setPlace={setPlace} editing={editing?.kind === 'grammar' ? editing : undefined} onSaved={onSaved} />}
        {tab === 'bulk' && <BulkForm cat={cat.data} place={place} setPlace={setPlace} onSaved={onSaved} />}
        {tab === 'list' && <MyList cat={cat.data} items={items.data} />}
      </section>
    </>
  );
}