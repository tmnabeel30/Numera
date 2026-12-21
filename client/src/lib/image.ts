/**
 * Resize + JPEG-compress a photo in the browser before upload, so customers get
 * fast-loading images and storage stays small. Returns a ready-to-upload Blob.
 */
export function compressImage(file: File, maxSize = 1200, quality = 0.82): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let w = img.width;
      let h = img.height;
      if (Math.max(w, h) > maxSize) {
        const scale = maxSize / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas not supported'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('compress failed'))),
        'image/jpeg',
        quality,
      );
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

/**
 * The full-quality original kept beside a web-sized shop photo ("abc.jpg" -> "abc.full.jpg"),
 * used only by the full-screen zoom. Not every photo has one; callers fall back to `url`.
 */
export function fullSizeUrl(url: string): string {
  if (!url.includes('/product-images/') || /\.full(\.[a-z0-9]+)?(\?|$)/i.test(url)) return url;
  return url.replace(/(\.[a-z0-9]+)?(\?.*)?$/i, (_m, ext = '', query = '') => `.full${ext}${query}`);
}
