/**
 * Pure rules for files attached to a treatment record (tooth photos, X-ray films, referral PDFs).
 * The type is decided from the file's first bytes, never from its name or the browser's claim, so a
 * renamed script can't be stored as a ".jpg" and later served as something else.
 */

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB: a phone photo or a scanned film
export const MAX_FILES_PER_UPLOAD = 6;
export const MAX_FILES_PER_VISIT = 20;

export interface DetectedType {
  mime: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  ext: 'jpg' | 'png' | 'webp' | 'pdf';
}

const startsWith = (b: Uint8Array, bytes: number[], at = 0) => bytes.every((x, i) => b[at + i] === x);

/** JPEG, PNG, WebP or PDF by signature; null for anything else. */
export function detectFileType(b: Uint8Array): DetectedType | null {
  if (startsWith(b, [0xff, 0xd8, 0xff])) return { mime: 'image/jpeg', ext: 'jpg' };
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: 'image/png', ext: 'png' };
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return { mime: 'image/webp', ext: 'webp' };
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}

/**
 * Browsers send multipart file names as UTF-8, but the upload parser reads them as Latin-1 —
 * "ฟันหน้า.jpg" arrives as mojibake. Re-decode, drop path parts and control characters, cap the length.
 */
export function cleanFileName(raw: string): string {
  let name = raw;
  try {
    const decoded = Buffer.from(raw, 'latin1').toString('utf8');
    if (!decoded.includes('�')) name = decoded;
  } catch {
    /* keep raw */
  }
  name = name.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  name = name.replace(/[\u0000-\u001f\u007f"]/g, '').trim();
  return (name || 'file').slice(0, 200);
}
