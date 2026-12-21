import { supabase, PRODUCT_BUCKET } from '../supabase';
import { fullPathFor } from './storageService';

/**
 * On 2026-12-22 the shop's oversized photos got web-sized copies before originals were
 * kept for the zoom view. Their originals are still in storage under their old names;
 * this copies each one to where the zoom looks for it ("<web copy>.full.jpg").
 * Idempotent: a copy that is already there is skipped. Safe to delete once it has run.
 */
const PAIRS: [webPath: string, originalPath: string][] = [
  ['1797880297479-k2hsah.jpg', '1797501306273-tzz4si.jpg'], // Gulnaar Pista Green Silk Abaya
  ['1797880302589-8lndnl.jpg', '1797501305378-r3ul3o.jpg'], // Gulnaar Pista Green Silk Abaya
  ['1797880291380-lq93so.jpg', '1797478678342-srothg.jpg'], // Mehrunisa Maroon Chiffon Abaya
  ['1797880277891-acxd0r.jpg', '1797537883800-hdc8fy.jpg'], // Mehtab Champagne Banarsi Gharara Suit
  ['1797880284785-33112c.jpg', '1797537884497-lq2c8u.jpg'], // Mehtab Champagne Banarsi Gharara Suit
  ['1797880328085-hw8jy1.jpg', '1797537632308-9v7913.jpg'], // Gulnaz Blush Pink Zari Palazzo Suit
  ['1797880333191-bv6zun.jpg', '1797537631994-w47ape.jpg'], // Gulnaz Blush Pink Zari Palazzo Suit
  ['1797880309392-fvo76k.jpg', '1797535199926-r8bdxy.jpg'], // Gulnaaz Rani Pink Banarsi Zari Gharara
  ['1797880315884-echsep.jpg', '1797535195531-xlvx7u.jpg'], // Gulnaaz Rani Pink Banarsi Zari Gharara
  ['1797880322081-4l5sv2.jpg', '1797535194732-r0chkx.jpg'], // Gulnaaz Rani Pink Banarsi Zari Gharara
];

export async function restoreLegacyOriginals(): Promise<void> {
  const bucket = supabase.storage.from(PRODUCT_BUCKET);
  let restored = 0;
  for (const [web, original] of PAIRS) {
    const { error } = await bucket.copy(original, fullPathFor(web));
    if (!error) restored++;
    else if (!/exist/i.test(error.message)) {
      // eslint-disable-next-line no-console
      console.warn(`Could not restore the original of ${web}:`, error.message);
    }
  }
  if (restored) {
    // eslint-disable-next-line no-console
    console.log(`Restored ${restored} full-quality original(s) for the zoom view.`);
  }
}
