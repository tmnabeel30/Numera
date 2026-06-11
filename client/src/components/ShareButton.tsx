import { Product } from '../types';
import { config } from '../config';
import { useToast } from './Toast';

/** Clipboard with a legacy fallback for non-HTTPS contexts (e.g. LAN testing). */
async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const input = document.createElement('textarea');
  input.value = text;
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  const ok = document.execCommand('copy');
  input.remove();
  if (!ok) throw new Error('copy failed');
}

export default function ShareButton({ product }: { product: Product }) {
  const toast = useToast();
  // The server's /s/:id page carries the OG tags, then redirects to the storefront.
  const url = `${config.apiUrl.replace(/\/api$/, '')}/s/${product.id}`;

  async function share() {
    const text = `${product.name} — ₹${Number(product.price).toLocaleString('en-IN')}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, text, url });
        return;
      } catch (err) {
        // Dismissing the share sheet is not an error; anything else falls
        // through to the copy-link path below.
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }
    try {
      await copyText(url);
      toast('Link copied — paste it anywhere');
    } catch {
      toast('Could not copy the link — long-press the address bar to share');
    }
  }

  return (
    <button className="share-btn" onClick={share} aria-label={`Share ${product.name}`}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.6 10.6 6.8-4.2M8.6 13.4l6.8 4.2" />
      </svg>
      Share
    </button>
  );
}
