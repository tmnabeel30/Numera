import { useEffect, useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const saved = new Map<string, number>();

/** New page: start at the top (or at its #section). Back button: return to where you were. */
export default function ScrollManager() {
  const { key, pathname, hash } = useLocation();
  const type = useNavigationType();

  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  }, []);

  useEffect(() => {
    const onScroll = () => saved.set(key, window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [key]);

  useLayoutEffect(() => {
    if (type === 'POP' && saved.has(key)) {
      window.scrollTo({ top: saved.get(key), behavior: 'instant' });
      return;
    }
    if (hash) {
      // The page may still be loading: wait for its section, for up to two seconds.
      let tries = 0;
      const t = setInterval(() => {
        const el = document.getElementById(hash.slice(1));
        el?.scrollIntoView();
        if (el || ++tries > 20) clearInterval(t);
      }, 100);
      return () => clearInterval(t);
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    // Filters change only the query string, which must not move the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, hash]);

  return null;
}
