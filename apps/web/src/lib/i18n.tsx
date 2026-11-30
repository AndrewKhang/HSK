import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { text, type Label, type Lang } from '@meow/core';

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** t('Tiếng Việt', 'English') hoặc t({vi, en}) hoặc t('中文') */
  t: (a: Label, en?: string) => string;
};

const LangContext = createContext<Ctx | null>(null);
const KEY = 'meow-lang';

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'vi'; } catch { return 'vi'; }
  });
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(KEY, l); } catch { /* bỏ qua */ }
    document.documentElement.lang = l;
  }, []);
  const t = useCallback(
    (a: Label, en?: string) => (en !== undefined && typeof a === 'string' ? (lang === 'en' ? en : a) : text(a, lang)),
    [lang],
  );
  return <LangContext.Provider value={{ lang, setLang, t }}>{children}</LangContext.Provider>;
}

export function useLang() {
  const c = useContext(LangContext);
  if (!c) throw new Error('useLang phải nằm trong <LangProvider>');
  return c;
}
