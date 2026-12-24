import { useEffect } from 'react';

function setTag(selector: string, attr: 'content' | 'href', value: string) {
  const el = document.head.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

/**
 * Per-page <title>, description, canonical and social tags. Google renders the
 * SPA, so each category/product page gets its own search snippet.
 */
export function usePageMeta(title: string, description: string, image?: string, noindex = false) {
  useEffect(() => {
    const prevTitle = document.title;
    const descEl = document.head.querySelector('meta[name="description"]');
    const prevDesc = descEl?.getAttribute('content') ?? '';
    const url = window.location.origin + window.location.pathname;

    document.title = title;
    setTag('meta[name="description"]', 'content', description);
    setTag('meta[property="og:title"]', 'content', title);
    setTag('meta[property="og:description"]', 'content', description);
    setTag('meta[property="og:url"]', 'content', url);
    setTag('link[rel="canonical"]', 'href', url);
    // Pages with nothing to find (not found, wishlist, searches) stay out of Google.
    const robots = noindex ? document.head.appendChild(document.createElement('meta')) : null;
    robots?.setAttribute('name', 'robots');
    robots?.setAttribute('content', 'noindex');
    if (image) setTag('meta[property="og:image"]', 'content', image);

    return () => {
      robots?.remove();
      document.title = prevTitle;
      setTag('meta[name="description"]', 'content', prevDesc);
    };
  }, [title, description, image, noindex]);
}
