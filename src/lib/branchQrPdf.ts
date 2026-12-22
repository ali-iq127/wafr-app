import QRCode from 'qrcode';
import {Merchant, MerchantBranchRecord} from '../types/wafr';
import {normalizeIraqiGovernorate} from './supabaseDb';

export type QrViewerRole = 'admin' | 'owner' | 'staff' | null | undefined;

export const QR_POSTER_SLOGAN = 'امسح الرمز لجمع نقاطك ومكافآتك';
export const BASE_QR_URL_STORAGE_KEY = 'wafr_base_qr_url_v1';

export interface EffectiveBaseQrUrlInfo {
  url: string;
  source: 'custom' | 'env' | 'origin';
  risky: boolean;
  warning?: string;
}

export function analyzeBaseQrUrl(rawUrl: string): {risky: boolean; warning?: string} {
  const cleaned = rawUrl.trim();
  if (!cleaned) {
    return {
      risky: true,
      warning: 'لم يتم ضبط رابط أساسي عام للباركود بعد.',
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    return {
      risky: true,
      warning: 'صيغة الرابط غير صالحة. يجب أن يبدأ بـ https://',
    };
  }
  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.toLowerCase();

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      risky: true,
      warning: 'يجب أن يبدأ الرابط ببروتوكول https:// أو http:// لفتح الصفحة عبر GET.',
    };
  }
  if (/\/api(\/|$)/i.test(pathname)) {
    return {
      risky: true,
      warning: 'تحذير: الرابط يشير إلى مسار API يرفض طلبات GET المباشرة (خطأ 405). استخدم رابط الصفحة الرئيسية للتطبيق.',
    };
  }
  if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') {
    return {
      risky: true,
      warning: 'الرابط الحالي محلي (localhost) ولا يمكن فتحه من كاميرا الموبايل. احفظ رابط النشر العام قبل الطباعة.',
    };
  }
  if (host.startsWith('ais-dev-')) {
    return {
      risky: true,
      warning: 'الرابط الحالي هو رابط معاينة داخلية (iframe) قد يرفض مسح كاميرا الموبايل بخطأ 405. استخدم رابط النشر العام (أو رابط المشاركة) في إعداد «الرابط الأساسي للباركود».',
    };
  }
  return {risky: false};
}

export function normalizeBaseQrUrl(
  raw: string
): {ok: true; url: string} | {ok: false; message: string} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {ok: false, message: 'يرجى إدخال رابط أساسي صالح يبدأ بـ https://'};
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return {ok: false, message: 'صيغة الرابط غير صحيحة. مثال: https://wafr.iq'};
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {ok: false, message: 'يجب أن يبدأ الرابط بـ https:// أو http://'};
  }
  if (/\/api(\/|$)/i.test(parsed.pathname)) {
    return {
      ok: false,
      message: 'لا يمكن استخدام مسار API كرابط للباركود لأنه يرفض GET (خطأ 405). أدخل رابط الصفحة الرئيسية للتطبيق فقط.',
    };
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return {ok: true, url: `${parsed.origin}${cleanPath}`};
}

export function getSavedBaseQrUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(BASE_QR_URL_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function saveBaseQrUrl(
  raw: string
): {ok: true; url: string; warning?: string} | {ok: false; message: string} {
  const normalized = normalizeBaseQrUrl(raw);
  if (!normalized.ok) return normalized;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BASE_QR_URL_STORAGE_KEY, normalized.url);
    } catch {
      return {ok: false, message: 'تعذر حفظ الرابط في المتصفح حالياً.'};
    }
  }
  const check = analyzeBaseQrUrl(normalized.url);
  return {ok: true, url: normalized.url, warning: check.risky ? check.warning : undefined};
}

export function clearSavedBaseQrUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(BASE_QR_URL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getEffectiveBaseQrUrl(override?: string): EffectiveBaseQrUrlInfo {
  const manual = override?.trim();
  if (manual) {
    const normalized = normalizeBaseQrUrl(manual);
    const url = normalized.ok ? normalized.url : manual.replace(/\/+$/, '');
    const check = analyzeBaseQrUrl(url);
    return {url, source: 'custom', ...check};
  }

  const saved = getSavedBaseQrUrl();
  if (saved) {
    const normalized = normalizeBaseQrUrl(saved);
    const url = normalized.ok ? normalized.url : saved.replace(/\/+$/, '');
    const check = analyzeBaseQrUrl(url);
    return {url, source: 'custom', ...check};
  }

  const envUrl =
    (typeof import.meta !== 'undefined' &&
      (import.meta as {env?: Record<string, string | undefined>}).env?.VITE_PUBLIC_APP_URL?.trim()) ||
    '';
  if (envUrl) {
    const normalized = normalizeBaseQrUrl(envUrl);
    const url = normalized.ok ? normalized.url : envUrl.replace(/\/+$/, '');
    const check = analyzeBaseQrUrl(url);
    return {url, source: 'env', ...check};
  }

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : 'https://wafr.iq';
  const check = analyzeBaseQrUrl(origin);
  return {url: origin, source: 'origin', ...check};
}

/**
 * Generates a direct GET page URL for mobile QR scanning:
 * <BASE_QR_URL>/?cafe=<cafe_id>&branch=<branch_id>&branchName=<encoded_branch_name>
 */
export function buildBranchQrUrl(
  cafeId: string,
  branchId: string,
  branchName?: string,
  baseUrlOverride?: string
): string {
  const {url: baseUrl} = getEffectiveBaseQrUrl(baseUrlOverride);
  const safeBase = baseUrl.replace(/\/+$/, '');
  const parts: string[] = [
    `cafe=${encodeURIComponent(cafeId.trim())}`,
    `branch=${encodeURIComponent(branchId.trim())}`,
  ];
  const trimmedName = branchName?.trim();
  if (trimmedName) {
    parts.push(`branchName=${encodeURIComponent(trimmedName)}`);
  }
  return `${safeBase}/?${parts.join('&')}`;
}

export function resolveBranchQrPayload(
  merchant: Merchant,
  branch: MerchantBranchRecord,
  baseUrlOverride?: string
): string {
  return buildBranchQrUrl(merchant.id, branch.id, branch.name, baseUrlOverride);
}

export function ensureAuthorizedBranchesForDownload(params: {
  role: QrViewerRole;
  userCafeId?: string | null;
  merchant: Merchant;
  branches: MerchantBranchRecord[];
}):
  | {ok: true; allowedBranches: MerchantBranchRecord[]; isLimitedView: boolean}
  | {ok: false; message: string} {
  const {role, userCafeId, merchant, branches} = params;

  if (role === 'admin') {
    if (branches.length === 0) {
      return {
        ok: false,
        message: 'لا توجد فروع مسجّلة لهذا النشاط التجاري حالياً.',
      };
    }
    return {ok: true, allowedBranches: branches, isLimitedView: false};
  }

  if (role === 'owner' && userCafeId && userCafeId === merchant.id) {
    const approvedLimit = Math.max(1, Math.floor(merchant.branches || 1));
    const activeBranches = branches.filter((b) => b.status === 'نشط');
    const cappedBranches = activeBranches.slice(0, approvedLimit);
    if (cappedBranches.length === 0) {
      return {
        ok: false,
        message: 'لا توجد فروع مفعّلة متاحة لتحميل رمز QR ضمن حد اشتراكك الحالي.',
      };
    }
    return {
      ok: true,
      allowedBranches: cappedBranches,
      isLimitedView: cappedBranches.length < branches.length,
    };
  }

  return {
    ok: false,
    message: 'تحميل رموز QR بصيغة PDF متاح للمدير العام وصاحب النشاط التجاري فقط.',
  };
}

export async function generateQrDataUrl(value: string, width = 960): Promise<string> {
  return QRCode.toDataURL(value, {
    width,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#071022',
      light: '#FFFFFF',
    },
  });
}

function sanitizeFileSlug(input: string, fallback: string): string {
  const cleaned = input
    .trim()
    .replace(/[^\w\u0600-\u06FF-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i + 1).join(' ');
        if (rest) {
          current = `${current} ${rest}`;
        }
        break;
      }
    }
  }
  lines.push(current);

  if (lines.length > 0 && ctx.measureText(lines[lines.length - 1]).width > maxWidth) {
    let last = lines[lines.length - 1];
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lines.length - 1] = `${last}…`;
  }
  return lines.slice(0, maxLines);
}

/**
 * Renders an A4 portrait printable QR poster using native Canvas 2D RTL Arabic text shaping
 * and a real high-resolution QR code (immune to disconnected Arabic letters and CSS color issues).
 */
export async function renderBranchPosterCanvas(
  merchant: Merchant,
  branch: MerchantBranchRecord
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system Arabic font
    }
  }

  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }

  const fontFamily = '"IBM Plex Sans Arabic", "Cairo", "Tajawal", "Segoe UI", Tahoma, Arial, sans-serif';
  const qrUrl = resolveBranchQrPayload(merchant, branch);
  const gov = normalizeIraqiGovernorate(branch.city || merchant.city) || '';

  // Base white page
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Subtle soft canvas frame inside page margins
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 36);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#DCE6F5';
  ctx.stroke();

  // Inner refined border
  drawRoundedRect(ctx, 64, 64, W - 128, H - 128, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E5ECF6';
  ctx.stroke();

  // Top hero navy header band
  ctx.save();
  drawRoundedRect(ctx, 64, 64, W - 128, 270, 28);
  ctx.clip();
  ctx.fillStyle = '#071022';
  ctx.fillRect(64, 64, W - 128, 270);
  // Subtle decorative glow circles
  ctx.fillStyle = 'rgba(29, 99, 237, 0.24)';
  ctx.beginPath();
  ctx.arc(210, 120, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(91, 146, 250, 0.14)';
  ctx.beginPath();
  ctx.arc(W - 190, 290, 190, 0, Math.PI * 2);
  ctx.fill();
  // Bottom royal-blue accent strip
  const accentGrad = ctx.createLinearGradient(64, 0, W - 64, 0);
  accentGrad.addColorStop(0, '#1D63ED');
  accentGrad.addColorStop(0.5, '#5B92FA');
  accentGrad.addColorStop(1, '#1D63ED');
  ctx.fillStyle = accentGrad;
  ctx.fillRect(64, 322, W - 128, 12);
  ctx.restore();

  // Brand emblem + wordmark centered in header
  const badgeSize = 68;
  const wordmarkText = 'وفر | WAFR';
  ctx.font = `800 50px ${fontFamily}`;
  ctx.direction = 'rtl';
  const wordmarkWidth = ctx.measureText(wordmarkText).width;
  const headerGap = 22;
  const totalHeaderW = badgeSize + headerGap + wordmarkWidth;
  const groupLeftX = (W - totalHeaderW) / 2;
  const badgeX = groupLeftX;
  const badgeY = 122;
  drawRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 18);
  ctx.fillStyle = '#1D63ED';
  ctx.fill();
  // Crisp geometric W mark inside badge
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(badgeX + 16, badgeY + 23);
  ctx.lineTo(badgeX + 25, badgeY + 46);
  ctx.lineTo(badgeX + 34, badgeY + 30);
  ctx.lineTo(badgeX + 43, badgeY + 46);
  ctx.lineTo(badgeX + 52, badgeY + 23);
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(wordmarkText, badgeX + badgeSize + headerGap, badgeY + badgeSize / 2 + 2);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#A8C5FB';
  ctx.font = `500 24px ${fontFamily}`;
  ctx.fillText('منصة الولاء والمكافآت الرقمية', W / 2, 248);

  // Business name section
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#64748B';
  ctx.font = `600 23px ${fontFamily}`;
  ctx.fillText('بطاقة الولاء الرقمية الخاصة بـ', W / 2, 414);

  ctx.fillStyle = '#071022';
  ctx.font = `800 56px ${fontFamily}`;
  const businessLines = wrapTextLines(ctx, merchant.name, W - 240, 2);
  let yCursor = 488;
  businessLines.forEach((line) => {
    ctx.fillText(line, W / 2, yCursor);
    yCursor += 68;
  });

  // Branch & Governorate pill
  const branchLocationText = gov ? `${branch.name}  ·  ${gov}` : branch.name;
  ctx.font = `700 30px ${fontFamily}`;
  const pillTextWidth = Math.min(ctx.measureText(branchLocationText).width, W - 280);
  const pillW = Math.max(300, pillTextWidth + 92);
  const pillH = 66;
  const pillX = (W - pillW) / 2;
  const pillY = yCursor - 24;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 33);
  ctx.fillStyle = '#EEF4FF';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#BFD6FE';
  ctx.stroke();

  ctx.fillStyle = '#1D63ED';
  ctx.textBaseline = 'middle';
  const clampedBranchLabel = wrapTextLines(ctx, branchLocationText, pillW - 56, 1)[0];
  ctx.fillText(clampedBranchLabel, W / 2, pillY + pillH / 2 + 2);

  // High-resolution scannable QR card frame
  const qrFrameSize = 680;
  const qrFrameX = (W - qrFrameSize) / 2;
  const qrFrameY = pillY + pillH + 54;

  // Soft shadow behind QR card
  ctx.save();
  ctx.shadowColor = 'rgba(7, 16, 34, 0.10)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 36);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#071022';
  ctx.stroke();

  // Subtle corner accent ticks
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, qrUrl, {
    width: 604,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#071022',
      light: '#FFFFFF',
    },
  });
  const qrDrawSize = 604;
  const qrDrawX = qrFrameX + (qrFrameSize - qrDrawSize) / 2;
  const qrDrawY = qrFrameY + (qrFrameSize - qrDrawSize) / 2;
  ctx.drawImage(qrCanvas, qrDrawX, qrDrawY, qrDrawSize, qrDrawSize);

  // Small blue emblem badge under QR or inside corner? Keep pure white quiet zone around QR for 100% scan reliability!
  const sloganY = qrFrameY + qrFrameSize + 78;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#071022';
  ctx.font = `800 42px ${fontFamily}`;
  ctx.fillText(QR_POSTER_SLOGAN, W / 2, sloganY);

  ctx.fillStyle = '#475569';
  ctx.font = `500 25px ${fontFamily}`;
  ctx.fillText('افتح كاميرا الهاتف ووجّهها نحو الرمز لتفعيل بطاقتك فوراً', W / 2, sloganY + 50);

  // Three simple horizontal step cards
  const stepsY = sloganY + 92;
  const steps = [
    {num: '1', label: 'امسح الرمز'},
    {num: '2', label: 'فعّل محفظتك'},
    {num: '3', label: 'اجمع واستبدل'},
  ];
  const stepGap = 24;
  const stepW = 280;
  const stepH = 88;
  const totalStepsW = steps.length * stepW + (steps.length - 1) * stepGap;
  const stepsStartX = (W - totalStepsW) / 2;

  steps.forEach((st, idx) => {
    // RTL visual order: 1 on right, 2 center, 3 left
    const x = stepsStartX + (steps.length - 1 - idx) * (stepW + stepGap);
    drawRoundedRect(ctx, x, stepsY, stepW, stepH, 20);
    ctx.fillStyle = '#F4F7FB';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    // Number circle on right side of step pill
    const cx = x + stepW - 44;
    const cy = stepsY + stepH / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#1D63ED';
    ctx.fill();

    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 24px ${fontFamily}`;
    ctx.fillText(st.num, cx, cy + 1);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#071022';
    ctx.font = `700 25px ${fontFamily}`;
    ctx.fillText(st.label, cx - 38, cy + 1);
  });

  // Footer rule & subtle reference metadata
  const footerLineY = H - 150;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(130, footerLineY);
  ctx.lineTo(W - 130, footerLineY);
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#64748B';
  ctx.font = `600 20px ${fontFamily}`;
  ctx.fillText(`الفرع: ${branch.name}`, W - 130, H - 108);

  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 18px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(`ID: ${merchant.shortCode || merchant.id.slice(0, 6)} · ${branch.id.slice(0, 14)}`, 130, H - 108);

  return canvas;
}

export async function downloadBranchQrPdf(params: {
  merchant: Merchant;
  branches: MerchantBranchRecord[];
  role: QrViewerRole;
  userCafeId?: string | null;
  mode?: 'single' | 'all';
}): Promise<{ok: true; count: number; filename: string} | {ok: false; message: string}> {
  const auth = ensureAuthorizedBranchesForDownload({
    role: params.role,
    userCafeId: params.userCafeId,
    merchant: params.merchant,
    branches: params.branches,
  });
  if (!auth.ok) {
    return auth;
  }

  try {
    const {jsPDF} = await import('jspdf');
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    for (let i = 0; i < auth.allowedBranches.length; i++) {
      const br = auth.allowedBranches[i];
      const canvas = await renderBranchPosterCanvas(params.merchant, br);
      const imgData = canvas.toDataURL('image/png');
      if (i > 0) {
        pdf.addPage('a4', 'portrait');
      }
      pdf.addImage(imgData, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    }

    const bizSlug = sanitizeFileSlug(params.merchant.name, 'wafr');
    const filename =
      auth.allowedBranches.length === 1
        ? `WAFR-QR-${bizSlug}-${sanitizeFileSlug(auth.allowedBranches[0].name, 'branch')}.pdf`
        : `WAFR-QR-${bizSlug}-ALL-${auth.allowedBranches.length}-branches.pdf`;

    pdf.save(filename);
    return {ok: true, count: auth.allowedBranches.length, filename};
  } catch (err) {
    console.error('[WAFR QR PDF] Failed to generate PDF:', err);
    return {
      ok: false,
      message: 'تعذر توليد ملف PDF حالياً. يمكنك استخدام زر الطباعة المباشرة كبديل.',
    };
  }
}
