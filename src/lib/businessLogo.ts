import {supabase} from './supabase';

export const BUSINESS_LOGOS_BUCKET = 'business-logos';
const LOCAL_LOGOS_STORAGE_KEY = 'wafr_business_logos_v1';
const MAX_INPUT_BYTES = 8 * 1024 * 1024; // 8 MB before compression

function normalizeCafeKey(cafeId: string): string {
  return String(cafeId || '').trim().toLowerCase();
}

function readAllLocalLogos(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_LOGOS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

function writeAllLocalLogos(map: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_LOGOS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function readCafeLogoLocal(cafeId: string): string | null {
  const key = normalizeCafeKey(cafeId);
  if (!key) return null;
  const all = readAllLocalLogos();
  const val = all[key];
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

export function saveCafeLogoLocal(cafeId: string, logoUrl: string | null): void {
  const key = normalizeCafeKey(cafeId);
  if (!key) return;
  const all = readAllLocalLogos();
  if (logoUrl && logoUrl.trim()) {
    all[key] = logoUrl.trim();
  } else {
    delete all[key];
  }
  writeAllLocalLogos(all);
}

export function removeCafeLogoLocal(cafeId: string): void {
  saveCafeLogoLocal(cafeId, null);
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('ملف الصورة غير صالح.'));
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('تعذر فك ترميز الصورة المحددة.'));
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 512,
  quality = 0.82
): Promise<string> {
  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width || 1;
  const srcHeight = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر معالجة الصورة في المتصفح.');
  }

  ctx.clearRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // Use PNG for images that may have transparency when small, otherwise JPEG/WebP
  const preferPng = file.type === 'image/png' || file.type === 'image/svg+xml';
  if (preferPng) {
    const webpUrl = canvas.toDataURL('image/webp', quality);
    if (webpUrl.startsWith('data:image/webp')) return webpUrl;
    return canvas.toDataURL('image/png');
  }
  const webpUrl = canvas.toDataURL('image/webp', quality);
  if (webpUrl.startsWith('data:image/webp')) return webpUrl;
  return canvas.toDataURL('image/jpeg', quality);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64 = ''] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/webp';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], {type: mimeType});
}

export interface UploadBusinessLogoResult {
  ok: boolean;
  url?: string;
  storage?: 'supabase' | 'local';
  warning?: string;
  error?: string;
}

export async function uploadBusinessLogo(
  file: File,
  cafeIdHint?: string
): Promise<UploadBusinessLogoResult> {
  if (!file.type || !file.type.startsWith('image/')) {
    return {ok: false, error: 'يرجى اختيار ملف صورة صالح (PNG أو JPG أو WebP).'};
  }
  if (file.size > MAX_INPUT_BYTES) {
    return {ok: false, error: 'حجم الصورة كبير جداً. الحد الأقصى 8 ميجابايت.'};
  }

  let compressedDataUrl: string;
  try {
    compressedDataUrl = await compressImageToDataUrl(file, 512, 0.82);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'تعذر ضغط الصورة المحددة.';
    return {ok: false, error: message};
  }

  // Try uploading compressed logo to Supabase Storage bucket `business-logos`
  try {
    const blob = dataUrlToBlob(compressedDataUrl);
    const ext = blob.type.includes('png')
      ? 'png'
      : blob.type.includes('jpeg')
        ? 'jpg'
        : 'webp';
    const safePrefix = (cafeIdHint || 'new')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '')
      .slice(0, 32) || 'business';
    const filePath = `${safePrefix}/logo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const {error: uploadError} = await supabase.storage
      .from(BUSINESS_LOGOS_BUCKET)
      .upload(filePath, blob, {
        cacheControl: '3600',
        contentType: blob.type,
        upsert: true,
      });

    if (!uploadError) {
      const {data: publicData} = supabase.storage
        .from(BUSINESS_LOGOS_BUCKET)
        .getPublicUrl(filePath);
      if (publicData?.publicUrl) {
        return {
          ok: true,
          url: publicData.publicUrl,
          storage: 'supabase',
        };
      }
    }

    return {
      ok: true,
      url: compressedDataUrl,
      storage: 'local',
      warning:
        'تعذر الرفع إلى مخزن business-logos في Supabase حالياً؛ تم ضغط الشعار وحفظه محلياً بأمان.',
    };
  } catch {
    return {
      ok: true,
      url: compressedDataUrl,
      storage: 'local',
      warning:
        'لم يتوفر مخزن business-logos بعد؛ تم ضغط الشعار وحفظه محلياً بأمان.',
    };
  }
}
