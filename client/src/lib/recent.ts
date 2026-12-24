const KEY = 'numera-recent';
const MAX = 12;

export function recentIds(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Remember a piece the visitor opened, newest first. */
export function rememberViewed(id: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, MAX)));
  } catch {
    /* a convenience only */
  }
}
