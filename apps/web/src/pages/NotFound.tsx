import { Link } from 'react-router-dom';
import { useLang } from '../lib/i18n';
import { Cat } from '../components/Cat';

export function NotFound() {
  const { t } = useLang();
  return (
    <div className="card res">
      <div style={{ width: 120, margin: '0 auto' }}><Cat mood="sad" /></div>
      <h2>{t('Meow không tìm thấy trang này', 'Meow could not find this page')}</h2>
      <p><Link className="btn" to="/">{t('Về trang chủ', 'Go home')}</Link></p>
    </div>
  );
}
