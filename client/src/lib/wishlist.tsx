import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';

const KEY = 'numera-wishlist';

interface WishlistValue {
  ids: string[];
  has: (id: string) => boolean;
  /** Returns true when the piece is now saved. */
  toggle: (id: string) => boolean;
}

const Ctx = createContext<WishlistValue | null>(null);

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Saved pieces, kept on this device (no login needed). */
export function WishlistProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<string[]>(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(ids));
    } catch {
      /* storage blocked: the list still works until the tab closes */
    }
  }, [ids]);

  const toggle = useCallback(
    (id: string) => {
      const adding = !ids.includes(id);
      setIds((prev) => (adding ? [id, ...prev.filter((x) => x !== id)] : prev.filter((x) => x !== id)));
      return adding;
    },
    [ids],
  );

  const value = useMemo(() => ({ ids, has: (id: string) => ids.includes(id), toggle }), [ids, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWishlist(): WishlistValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWishlist must be used inside <WishlistProvider>');
  return v;
}
