import {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, Copy, X} from 'lucide-react';
import {ActiveVoucher} from '../types/wafr';
import {QrMatrix} from './QrMatrix';
import {SafeImage} from './SafeImage';

interface VoucherQrModalProps {
  voucher: ActiveVoucher | null;
  fallbackImageUrl?: string;
  onClose: () => void;
  onCopy?: (code: string) => void;
}

export function VoucherQrModal({
  voucher,
  fallbackImageUrl,
  onClose,
  onCopy,
}: VoucherQrModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!voucher) return;

    // Close any open navigation drawer / nested overlay when the QR modal opens
    window.dispatchEvent(new Event('wafr:qr-modal-open'));

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [voucher, onClose]);

  useEffect(() => {
    setCopied(false);
  }, [voucher?.id]);

  if (!voucher || typeof document === 'undefined') return null;

  const isExpired = voucher.lifecycleStatus === 'expired';
  const isReady =
    voucher.status === 'جاهز للاستخدام' &&
    voucher.lifecycleStatus !== 'redeemed' &&
    !isExpired;

  const handleCopyCode = async () => {
    if (onCopy) {
      onCopy(voucher.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      return;
    }
    try {
      await navigator.clipboard.writeText(voucher.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted webviews
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`رمز QR لقسيمة ${voucher.title}`}
      className="fixed inset-0 z-[100] bg-[#040914]/75 backdrop-blur-xs flex items-center justify-center px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+4.25rem)] sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white rounded-3xl shadow-2xl px-5 py-4 sm:p-6 text-center space-y-3 sm:space-y-4 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between text-right gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl overflow-hidden border border-slate-200 bg-[#071022] shrink-0">
              <SafeImage
                src={voucher.imageUrl || fallbackImageUrl}
                alt={voucher.title}
                fallbackIcon="gift"
                compact
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1D63ED] truncate">
                {voucher.merchantName}
              </p>
              <h3 className="text-base font-bold text-[#071022] mt-0.5 truncate">
                {voucher.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Indicator */}
        <div className="flex items-center justify-center gap-2 text-xs">
          <span
            className={`inline-flex items-center px-3 py-1 rounded-full font-bold ${
              isReady
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-slate-100 text-slate-500 border border-slate-200'
            }`}
          >
            {isReady ? 'فعّالة · جاهز للاستخدام' : isExpired ? 'منتهية الصلاحية' : 'مستخدمة'}
          </span>
          {voucher.pointsUsed > 0 && (
            <span className="text-slate-500 tabular-nums">
              {voucher.pointsUsed.toLocaleString('en-US')} نقطة
            </span>
          )}
        </div>

        {/* QR Code Frame */}
        <div className="p-3 bg-white border-2 border-[#071022]/10 rounded-2xl inline-flex items-center justify-center shadow-xs mx-auto">
          <QrMatrix value={voucher.qrPayload || voucher.code} size={184} />
        </div>

        {/* Voucher Code & Expiry */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center gap-2 font-mono text-base font-bold tracking-wider text-[#071022] bg-[#F4F7FB] hover:bg-slate-200 px-4 py-2 rounded-xl cursor-pointer transition-colors"
            dir="ltr"
          >
            <span>{voucher.code}</span>
            {copied ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4 text-slate-500" />
            )}
          </button>
          <p className="text-xs text-slate-500 tabular-nums leading-relaxed">
            قدّم هذا الرمز لكاشير <strong className="text-[#071022]">{voucher.merchantName}</strong>
            {voucher.expiresAt ? ` · ينتهي في ${voucher.expiresAt}` : ''}
          </p>
        </div>

        {/* Quick Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="w-full h-11 rounded-xl bg-[#071022] hover:bg-[#0F2144] text-white text-sm font-semibold cursor-pointer transition-colors"
        >
          إغلاق
        </button>
      </div>
    </div>,
    document.body
  );
}
