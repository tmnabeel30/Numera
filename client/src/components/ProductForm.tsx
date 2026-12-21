import { CATEGORIES } from '../lib/catalog';
import { useEffect, useRef, useState, FormEvent, ChangeEvent } from 'react';
import { Product, ProductInput, Category } from '../types';
import { api } from '../lib/api';
import { compressImage } from '../lib/image';
import { galleryOf, sizesOf } from '../lib/product';

const MAX_PHOTOS = 5;

/** Quick-pick size suggestions per garment type. */
const SIZE_SUGGESTIONS: Record<Category, string[]> = {
  suit: ['Unstitched', 'S', 'M', 'L', 'XL', 'XXL'],
  abaya: ['52', '54', '56', '58', '60', 'Free size'],
  lehenga: ['Semi-stitched', 'Unstitched', 'S', 'M', 'L', 'XL', 'Custom fit'],
  gharara: ['Unstitched', 'S', 'M', 'L', 'XL', 'XXL'],
  sharara: ['Unstitched', 'S', 'M', 'L', 'XL', 'XXL'],
  patiala: ['Unstitched', 'S', 'M', 'L', 'XL', 'XXL'],
  palazzo: ['Unstitched', 'S', 'M', 'L', 'XL', 'XXL'],
  churidar: ['Unstitched', 'S', 'M', 'L', 'XL', 'XXL'],
  kameez: ['S', 'M', 'L', 'XL', 'XXL'],
  frock: ['S', 'M', 'L', 'XL', 'XXL', 'Free size'],
  top: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
};

interface Photo {
  preview: string;
  url?: string; // already uploaded
  blob?: Blob; // picked now, uploads on save
}

export default function ProductForm({
  editing,
  duplicating,
  onSaved,
  onCancelEdit,
}: {
  editing: Product | null;
  /** Prefill from this product but save as a NEW item. */
  duplicating: Product | null;
  onSaved: () => void;
  onCancelEdit: () => void;
}) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [category, setCategory] = useState<Category>('suit');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [sizes, setSizes] = useState<string[]>([]);
  const [customSize, setCustomSize] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function reset() {
    setName('');
    setPrice('');
    setOriginalPrice('');
    setCategory('suit');
    setDescription('');
    setPhotos([]);
    setSizes([]);
    setCustomSize('');
    if (fileRef.current) fileRef.current.value = '';
  }

  const source = editing ?? duplicating;

  useEffect(() => {
    if (source) {
      setName(duplicating ? `${source.name} (copy)` : source.name);
      setPrice(String(source.price));
      setOriginalPrice(source.original_price ? String(source.original_price) : '');
      setCategory(source.category);
      setDescription(source.description || '');
      setPhotos(galleryOf(source).map((url) => ({ url, preview: url })));
      setSizes(sizesOf(source));
      setCustomSize('');
      setError('');
      setOk('');
    } else {
      reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, duplicating]);

  async function onPickPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setError('');
    try {
      const room = MAX_PHOTOS - photos.length;
      const picked = files.slice(0, room);
      const blobs = await Promise.all(picked.map((f) => compressImage(f)));
      setPhotos((prev) => [
        ...prev,
        ...blobs.map((blob) => ({ blob, preview: URL.createObjectURL(blob) })),
      ]);
      if (files.length > room) setError(`Only ${MAX_PHOTOS} photos per item — extra ones were skipped.`);
    } catch {
      setError('A photo could not be read. Try another one.');
    }
    if (fileRef.current) fileRef.current.value = '';
  }

  function removePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  function makeCover(index: number) {
    setPhotos((prev) => [prev[index], ...prev.filter((_, i) => i !== index)]);
  }

  function toggleSize(s: string) {
    setSizes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  }

  function addCustomSize() {
    const s = customSize.trim();
    if (!s) return;
    if (!sizes.includes(s)) setSizes((prev) => [...prev, s]);
    setCustomSize('');
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    const priceNum = Number(price);
    if (!name.trim() || !priceNum || priceNum < 1) {
      setError('Please fill the item name and a valid price.');
      return;
    }
    const originalNum = originalPrice.trim() === '' ? null : Number(originalPrice);
    if (originalNum !== null && (!Number.isFinite(originalNum) || originalNum <= priceNum)) {
      setError('The old price should be higher than the selling price (it shows as a sale).');
      return;
    }
    setBusy(true);
    try {
      // Upload any newly picked photos, keeping the order shown in the form.
      const image_urls: string[] = [];
      for (const photo of photos) {
        image_urls.push(photo.url ?? (await api.uploadImage(photo.blob!)));
      }

      const input: ProductInput = {
        name: name.trim(),
        price: priceNum,
        original_price: originalNum,
        category,
        description: description.trim(),
        image_urls,
        sizes,
      };

      if (editing) {
        await api.updateProduct(editing.id, input);
        setOk("Item updated ✓ It's live on the website.");
      } else {
        await api.createProduct(input);
        setOk("Item added ✓ It's live on the website.");
      }
      reset();
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Check your internet and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>{editing ? 'Edit item' : duplicating ? 'List a similar item' : 'Add a new item'}</h2>
      {duplicating && (
        <p className="hint">
          Prefilled from “{duplicating.name}” — change what's different and save. Photos are shared
          until you replace them.
        </p>
      )}
      <form onSubmit={onSubmit}>
        <label className="photo-label">
          Photos <small>(up to {MAX_PHOTOS} — front, back, fabric close-up. First one is the cover.)</small>
          <div className="photo-grid">
            {photos.map((photo, i) => (
              <div key={photo.preview} className="photo-tile">
                <img src={photo.preview} alt="" />
                {i === 0 ? (
                  <span className="photo-cover-tag">Cover</span>
                ) : (
                  <button
                    type="button"
                    className="photo-make-cover"
                    onClick={() => makeCover(i)}
                  >
                    Make cover
                  </button>
                )}
                <button
                  type="button"
                  className="photo-remove"
                  aria-label="Remove photo"
                  onClick={() => removePhoto(i)}
                >
                  ✕
                </button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <button
                type="button"
                className="photo-tile photo-add"
                onClick={() => fileRef.current?.click()}
              >
                <span>＋</span>
                <small>{photos.length === 0 ? 'Add photos' : 'Add more'}</small>
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={onPickPhotos}
          />
        </label>

        <label>
          Item name
          <input
            type="text"
            maxLength={80}
            required
            placeholder="e.g. Chiffon Festive Suit — Emerald"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <div className="row-2">
          <label>
            Price (₹)
            <input
              type="number"
              min={1}
              required
              inputMode="numeric"
              placeholder="2499"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <label>
            Old price (₹) <small>optional — shows SALE</small>
            <input
              type="number"
              min={1}
              inputMode="numeric"
              placeholder="2999"
              value={originalPrice}
              onChange={(e) => setOriginalPrice(e.target.value)}
            />
          </label>
        </div>

        <label>
          Type
          <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </select>
        </label>

        <div className="sizes-field">
          <span className="sizes-label">
            Sizes <small>(tap the ones you have — customers pick one when ordering)</small>
          </span>
          <div className="filters">
            {[...SIZE_SUGGESTIONS[category], ...sizes.filter((s) => !SIZE_SUGGESTIONS[category].includes(s))].map(
              (s) => (
                <button
                  type="button"
                  key={s}
                  className={`chip${sizes.includes(s) ? ' is-active' : ''}`}
                  onClick={() => toggleSize(s)}
                >
                  {s}
                </button>
              ),
            )}
          </div>
          <div className="size-custom">
            <input
              type="text"
              maxLength={30}
              placeholder="Other size… (e.g. 62, Kids 32)"
              value={customSize}
              onChange={(e) => setCustomSize(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomSize();
                }
              }}
            />
            <button type="button" className="chip-btn" onClick={addCustomSize}>
              Add
            </button>
          </div>
        </div>

        <label>
          Details <small>(fabric, what's included — optional)</small>
          <textarea
            rows={3}
            placeholder="e.g. 3-piece unstitched, dupatta included. Pure lawn."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <button type="submit" className="btn-main" disabled={busy}>
          {busy ? 'Saving…' : editing ? 'Save changes' : 'Save item'}
        </button>
        <button type="button" className="btn-quiet" onClick={onCancelEdit}>
          {editing ? 'Cancel editing' : 'Cancel'}
        </button>
        {error && <p className="form-error">{error}</p>}
        {ok && <p className="form-ok">{ok}</p>}
      </form>
    </section>
  );
}
