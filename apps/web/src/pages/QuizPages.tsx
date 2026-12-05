import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { practiceSet, unitTest, levelTest,finalTest, PRACTICE_KINDS, type PracticeKind, type LessonData } from '@meow/core';
import type { TextbookLesson } from '@meow/content';
import { useUnit, useLevelData, useCatalog, useMyItems, mergeLevel, unitName } from '../lib/content';
import { useLang } from '../lib/i18n';
import { QuizRunner } from '../components/QuizRunner';
import { Loading, LoadError } from '../components/Status';
import { NotFound } from './NotFound';
import { api } from '../lib/api';

/** Tăng `round` mỗi lần "làm lại" → tạo đề mới. */
function useRound() {
  const [round, setRound] = useState(0);
  return [round, () => setRound((r) => r + 1)] as const;
}

export function PracticePage() {
  const { id = '', kind = '' } = useParams();
  const q = useUnit(id);
  const info = PRACTICE_KINDS.find((p) => p.kind === kind);
  if (!info) return <NotFound />;
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadError error={q.error} retry={() => q.refetch()} />;
  return <Practice u={q.data.unit} tb={q.data.textbook} kind={info.kind} />;
}

function Practice({ u, tb, kind }: { u: LessonData; tb: TextbookLesson | null; kind: PracticeKind }) {
  const { t } = useLang();
  const [round, retry] = useRound();
  const info = PRACTICE_KINDS.find((p) => p.kind === kind)!;
  const qs = useMemo(() => practiceSet(kind, u, { textbook: tb ?? undefined }), [u, tb, kind, round]);
  return (
    <QuizRunner key={round} title={`${info.icon} ${t(info.title)}`} questions={qs}
      backTo={`/unit/${u.id}?tab=practice`} onRetry={retry} attempt={{ mode: 'practice', unitId: u.id, kind }} />
  );
}

export function UnitTestPage() {
  const { id = '' } = useParams();
  const q = useUnit(id);
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadError error={q.error} retry={() => q.refetch()} />;
  return <UnitTest u={q.data.unit} />;
}

function UnitTest({ u }: { u: LessonData }) {
  const { t, lang } = useLang();
  const [round, retry] = useRound();
  const qs = useMemo(() => unitTest(u), [u, round]);
  return (
    <QuizRunner key={round} title={`${t('Kiểm tra', 'Test')} ${unitName(u, lang)}`} questions={qs}
      backTo={`/unit/${u.id}?tab=test`} onRetry={retry} attempt={{ mode: 'unit-test', unitId: u.id }} />
  );
}

export function LevelTestPage() {
  const n = Number(useParams().n);
  const q = useLevelData(n);
  const [round, retry] = useRound();
  const qs = useMemo(() => (q.data ? levelTest(q.data.units) : []), [q.data, round]);
  if (!Number.isInteger(n)) return <NotFound />;
  if (q.isPending) return <Loading />;
  if (q.isError) return <LoadError error={q.error} retry={() => q.refetch()} />;
  return (
    <QuizRunner key={round} title={q.data.name} questions={qs}
      backTo={`/hsk/${n}`} onRetry={retry} attempt={{ mode: 'level-test', level: n }} />
  );
}
/** Bài test tổng: cần dữ liệu đầy đủ của mọi cấp (dùng chung cache với bài kiểm tra cấp độ) + nội dung riêng. */
export function FinalTestPage() {
  const { t } = useLang();
  const [round, retry] = useRound();
  const cat = useCatalog();
  const items = useMyItems();
  const nums = cat.data?.levels.map((l) => l.level) ?? [];
  const lv = useQueries({
    queries: nums.map((n) => ({ queryKey: ['level', n], queryFn: () => api.level(n), staleTime: Infinity })),
  });
  const ready = !cat.isPending && !cat.isError && items.isSuccess && lv.every((q) => q.isSuccess);
  const qs = useMemo(() => (ready ? finalTest(lv.map((q) => mergeLevel(q.data!, items.data!))) : []), [ready, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const err = cat.error ?? items.error ?? lv.find((q) => q.isError)?.error;
  if (err) return <LoadError error={err} retry={() => { cat.refetch(); lv.forEach((q) => q.refetch()); }} />;
  if (!ready) return <Loading />;
  return (
    <QuizRunner key={round} title={`🏆 ${t('Bài test tổng HSK 3.0', 'Final HSK 3.0 exam')}`} questions={qs}
      backTo="/" onRetry={retry} attempt={{ mode: 'final-test' }} />
  );
}
