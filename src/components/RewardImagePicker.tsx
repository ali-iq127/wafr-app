import React, {useRef, useState} from 'react';
import {AlertCircle, Check, Eye, Link2, RotateCcw, Upload} from 'lucide-react';
import {REWARD_IMAGE_PRESETS, RewardImagePreset} from '../data/demoData';
import {SafeImage} from './SafeImage';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

interface RewardImagePickerProps {
  imageUrl: string;
  isCustom: boolean;
  previewTitle: string;
  onChange: (nextUrl: string, isCustom: boolean) => void;
  onPresetClick?: (preset: RewardImagePreset) => void;
  defaultImageUrl?: string;
}

export function RewardImagePicker({
  imageUrl,
  isCustom,
  previewTitle,
  onChange,
  onPresetClick,
  defaultImageUrl = '',
}: RewardImagePickerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState(
    imageUrl && !imageUrl.startsWith('data:') && !REWARD_IMAGE_PRESETS.some((p) => p.imageUrl === imageUrl)
      ? imageUrl
      : ''
  );
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!file.type.startsWith('image/')) {
      setError('يرجى اختيار ملف صورة صالح (PNG, JPG, WebP).');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setError(
        `حجم الصورة (${sizeMb} MB) أكبر من الحد المسموح (2 MB). يرجى اختيار صورة أصغر لضمان سرعة الحفظ في المتصفح.`
      );
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUrlInput('');
        onChange(reader.result, true);
      }
    };
    reader.onerror = () => {
      setError('تعذرت قراءة الملف. يرجى المحاولة مرة أخرى.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePreviewUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('يرجى إدخال رابط صورة أولاً قبل الضغط على معاينة.');
      return;
    }
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('data:image/') && !trimmed.startsWith('/')) {
      setError('يرجى إدخال رابط صحيح يبدأ بـ https:// أو http://');
      return;
    }
    setError(null);
    onChange(trimmed, true);
  };

  const handleClearOrReset = () => {
    setError(null);
    setUrlInput('');
    onChange(defaultImageUrl, false);
  };

  return (
    <div className="space-y-4">
      {/* Actions Row: Upload + Reset + URL Input */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          aria-label="رفع صورة المكافأة من الجهاز"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Upload className="w-4 h-4 text-[#7EA9FB]" />
          <span>رفع صورة من الجهاز</span>
        </button>

        <button
          type="button"
          onClick={handleClearOrReset}
          className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>إزالة الصورة / الرجوع للافتراضي</span>
        </button>

        <span className="text-[11px] text-slate-400">
          الحد الأقصى للرفع: 2 MB (تُحفظ محلياً)
        </span>
      </div>

      {/* Optional Image URL with Preview */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Link2 className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            dir="ltr"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder="https://example.com/reward.jpg (اختياري)"
            aria-label="رابط صورة المكافأة"
            className="w-full h-10 pr-9 pl-3 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:border-[#1D63ED] text-xs text-left outline-none"
          />
        </div>
        <button
          type="button"
          onClick={handlePreviewUrl}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl border border-[#1D63ED]/30 bg-[#1D63ED]/5 hover:bg-[#1D63ED]/10 text-[#1D63ED] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>معاينة</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-rose-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Preset Image Library */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-500">مكتبة الصور الجاهزة والسريعة:</p>
          {isCustom && imageUrl && (
            <span className="text-[11px] font-medium text-[#1D63ED]">
              صورة مخصصة نشطة
            </span>
          )}
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {REWARD_IMAGE_PRESETS.map((preset) => {
            const active = imageUrl === preset.imageUrl;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setError(null);
                  setUrlInput('');
                  if (onPresetClick) {
                    onPresetClick(preset);
                  } else {
                    onChange(preset.imageUrl, false);
                  }
                }}
                className={`group rounded-xl overflow-hidden border transition-all cursor-pointer text-center ${
                  active
                    ? 'border-[#1D63ED] ring-2 ring-[#1D63ED]/20'
                    : 'border-slate-200 hover:border-[#1D63ED]/60'
                }`}
              >
                <div className="aspect-[4/3] relative overflow-hidden bg-[#071022]">
                  <SafeImage
                    src={preset.imageUrl}
                    alt={preset.label}
                    fallbackIcon="gift"
                    compact
                    className="w-full h-full object-cover"
                  />
                  {active && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#1D63ED] text-white flex items-center justify-center shadow-sm">
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                  )}
                </div>
                <span
                  className={`block py-1.5 px-1 text-[11px] font-semibold truncate ${
                    active ? 'bg-[#071022] text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Accessibility Hint for Empty Preview */}
      {!imageUrl && (
        <p className="text-[11px] text-slate-500">
          لا توجد صورة مختارة حالياً لـ «{previewTitle}» — ستظهر البطاقة البديلة الأنيقة تلقائياً.
        </p>
      )}
    </div>
  );
}
