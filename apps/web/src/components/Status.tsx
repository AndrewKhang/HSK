import { useLang } from '../lib/i18n';
import { ApiError } from '../lib/api';
import { Cat } from './Cat';
import { NotFound } from '../pages/NotFound';
import { errorText } from '../lib/errors';

export function Loading() {
  const { t } = useLang();
  return (
    <div className="card res" aria-busy="true">
      <div style={{ width: 90, margin: '0 auto' }}><Cat mood="wink" /></div>
      <p className="note">{t('Meow đang tải…', 'Meow is loading…')}</p>
    </div>
  );
}

export function LoadError({ error, retry }: { error: unknown; retry?: () => void }) {
  const { t, lang } = useLang();
  if (error instanceof ApiError && error.status === 404) return <NotFound />;
  return (
    <div className="card res">
      <div style={{ width: 90, margin: '0 auto' }}><Cat mood="sad" /></div>
      <p>{errorText(error, lang)}</p>
      {retry && <button className="btn" onClick={retry}>↻ {t('Thử lại', 'Retry')}</button>}
    </div>
  );
}
