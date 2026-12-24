import { useEffect, useState } from 'react';

const WIDTHS = [384, 640, 1080];

/** Vercel resizes shop photos for small slots, so a phone doesn't download full-size files. */
function resized(url: string, width: number): string {
  return `/_vercel/image?url=${encodeURIComponent(url)}&w=${width}&q=75`;
}

const canResize = (url: string) => import.meta.env.PROD && /^https:\/\/[a-z0-9]+\.supabase\.co\//.test(url);

/** A shop photo at the size it is shown. Falls back to the stored file if resizing is unavailable. */
export default function Photo({
  src,
  alt,
  sizes,
  eager,
}: {
  src: string;
  alt: string;
  sizes: string;
  eager?: boolean;
}) {
  const [plain, setPlain] = useState(false);
  useEffect(() => setPlain(false), [src]);
  const small = canResize(src) && !plain;
  return (
    <img
      src={small ? resized(src, 640) : src}
      srcSet={small ? WIDTHS.map((w) => `${resized(src, w)} ${w}w`).join(', ') : undefined}
      sizes={small ? sizes : undefined}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => small && setPlain(true)}
    />
  );
}
