import {useState} from 'react';
import {AlertTriangle} from 'lucide-react';
import {useWafr} from '../context/WafrContext';

export function QrMismatchConfirmModal() {
  const {pendingQrConfirm, confirmPendingQrMismatch, cancelPendingQrMismatch} = useWafr();
  const [submitting, setSubmitting] = useState(false);

  if (!pendingQrConfirm) return null;

  const handleContinue = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await confirmPendingQrMismatch();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#071022]/65 backdrop-blur-xs flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-label="تنبيه فرع رمز QR"
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-5 animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </span>
          <div className="space-y-1 min-w-0">
            <h3 className="text-base font-bold text-[#071022]">تنبيه مسح رمز QR</h3>
            <p className="text-xs text-slate-500">{pendingQrConfirm.merchant.name}</p>
          </div>
        </div>

        <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-4 space-y-1.5">
          <p className="text-sm font-bold text-[#071022] leading-relaxed">
            هذا QR خاص بالفرع الأول ({pendingQrConfirm.originalBranchName})، هل تريد الاستمرار؟
          </p>
          {typeof pendingQrConfirm.distanceMeters === 'number' && (
            <p className="text-xs text-amber-800 tabular-nums">
              الموقع الحالي يبعد نحو {pendingQrConfirm.distanceMeters.toLocaleString('en-US')} م عن
              الفرع المسجّل.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={cancelPendingQrMismatch}
            className="h-10 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleContinue()}
            className="h-10 px-6 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {submitting ? 'جارٍ المتابعة...' : 'استمرار'}
          </button>
        </div>
      </div>
    </div>
  );
}
