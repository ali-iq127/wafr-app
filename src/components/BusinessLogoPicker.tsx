import React, {useRef, useState} from 'react';
import {AlertTriangle, ImagePlus, Loader2, Trash2, Upload} from 'lucide-react';
import {uploadBusinessLogo} from '../lib/businessLogo';
import {BusinessLogo} from './BusinessLogo';

interface BusinessLogoPickerProps {
  value?: string | null;
  businessName?: string;
  cafeIdHint?: string;
  label?: string;
  onChange: (nextUrl: string | null) => void;
}

export function BusinessLogoPicker({
  value,
  businessName = 'النشاط التجاري',
  cafeIdHint,
  label = 'شعار أو صورة النشاط التجاري (اختياري)',
  onChange,
}: BusinessLogoPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setError(null);
    setWarning(null);
    try {
      const res = await uploadBusinessLogo(file, cafeIdHint);
      if (!res.ok || !res.url) {
        setError(res.error || 'تعذر معالجة الصورة المحددة.');
        return;
      }
      onChange(res.url);
      if (res.warning) {
        setWarning(res.warning);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = () => {
    setError(null);
    setWarning(null);
    onChange(null);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#071022] inline-flex items-center gap-1.5">
          <ImagePlus className="w-3.5 h-3.5 text-[#1D63ED]" />
          <span>{label}</span>
        </span>
      </div>

      <div className="flex items-center gap-3.5">
        <BusinessLogo
          src={value}
          alt={businessName}
          sizeClass="w-16 h-16"
          roundedClass="rounded-2xl"
          iconClass="w-6 h-6"
        />

        <div className="flex-1 min-w-0 space-y-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white hover:bg-[#EEF4FF] border border-slate-200 hover:border-[#1D63ED]/40 text-xs font-semibold text-[#071022] transition-colors cursor-pointer disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D63ED]" />
                  <span>جارٍ الرفع...</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5 text-[#1D63ED]" />
                  <span>{value ? 'تغيير الشعار' : 'رفع شعار / صورة'}</span>
                </>
              )}
            </button>

            {value && !uploading && (
              <button
                type="button"
                onClick={handleRemove}
                className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-xs font-semibold text-rose-600 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            PNG أو JPG أو WebP — يُضغط الشعار تلقائياً لسرعة التحميل.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700 flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {warning && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800 flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
          <span className="leading-relaxed">{warning}</span>
        </div>
      )}
    </div>
  );
}
