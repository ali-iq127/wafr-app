import React, {useEffect, useState} from 'react';
import {
  Building2,
  CalendarClock,
  Check,
  Copy,
  LocateFixed,
  MapPin,
  MessageCircle,
  Pencil,
  Percent,
  Phone,
  Plus,
  QrCode,
  Save,
  ShieldCheck,
  Store,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {Merchant, MerchantBranchRecord} from '../types/wafr';
import {
  IRAQI_GOVERNORATES,
  VIP_BASE_PRICE_IQD,
  VIP_EXTRA_BRANCH_PRICE_IQD,
  calculateMonthlySubscriptionPrice,
  copyTextSafe,
  formatIraqWhatsApp,
  formatMonthlyBillingLabel,
  getPlanById,
} from '../data/demoData';
import {CafeGpsSettings, normalizeIraqiGovernorate} from '../lib/supabaseDb';
import {BusinessLogo} from './BusinessLogo';
import {BusinessLogoPicker} from './BusinessLogoPicker';

interface BusinessDetailsModalProps {
  merchant: Merchant;
  branchesList?: MerchantBranchRecord[];
  remainingLabel: string;
  remainingToneClass: string;
  onSaveDetails: (
    merchantId: string,
    input: {
      name: string;
      ownerName: string;
      ownerPhone: string;
      city: string;
      branches: number;
      logoUrl?: string | null;
      branchList?: Array<{id?: string; name: string; cashierName?: string; status?: 'نشط' | 'موقوف'}>;
    }
  ) => Promise<{ok: boolean; message?: string}>;
  onSaveGpsSettings?: (
    merchantId: string,
    settings: CafeGpsSettings
  ) => Promise<{ok: boolean}>;
  canDownloadQr?: boolean;
  onOpenQrModal?: (branchId?: string) => void;
  onClose: () => void;
}

function formatBranchesLabel(branches: number): string {
  if (branches === 1) return 'فرع واحد';
  if (branches === 2) return 'فرعان';
  if (branches >= 3 && branches <= 10) return `${branches} فروع`;
  return `${branches} فرعاً`;
}

function buildInitialBranchDrafts(
  merchant: Merchant,
  branchesList?: MerchantBranchRecord[]
): Array<{id?: string; name: string; cashierName?: string; status?: 'نشط' | 'موقوف'}> {
  if (branchesList && branchesList.length > 0) {
    return branchesList.map((b) => ({
      id: b.id,
      name: b.name,
      cashierName: b.cashierName,
      status: b.status,
    }));
  }
  const count = Math.max(1, Math.floor(merchant.branches || 1));
  return Array.from({length: count}, (_, idx) => ({
    name: idx === 0 ? 'الفرع الرئيسي' : `الفرع ${idx + 1}`,
    status: 'نشط' as const,
  }));
}

export function BusinessDetailsModal({
  merchant,
  branchesList,
  remainingLabel,
  remainingToneClass,
  onSaveDetails,
  onSaveGpsSettings,
  canDownloadQr = false,
  onOpenQrModal,
  onClose,
}: BusinessDetailsModalProps) {
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [gpsEnabled, setGpsEnabled] = useState(Boolean(merchant.gpsLockEnabled));
  const [gpsLat, setGpsLat] = useState(
    typeof merchant.branchLatitude === 'number' ? String(merchant.branchLatitude) : ''
  );
  const [gpsLng, setGpsLng] = useState(
    typeof merchant.branchLongitude === 'number' ? String(merchant.branchLongitude) : ''
  );
  const [gpsRadius, setGpsRadius] = useState(String(merchant.branchRadiusMeters || 250));
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  const initialOwnerName =
    merchant.ownerName?.trim() ||
    (merchant.contactName && merchant.contactName.trim() !== 'إدارة النشاط التجاري'
      ? merchant.contactName.trim()
      : '');

  const [nameDraft, setNameDraft] = useState(merchant.name);
  const [ownerNameDraft, setOwnerNameDraft] = useState(initialOwnerName);
  const [ownerPhoneDraft, setOwnerPhoneDraft] = useState(merchant.ownerPhone?.trim() || '');
  const [cityDraft, setCityDraft] = useState(normalizeIraqiGovernorate(merchant.city));
  const [logoDraft, setLogoDraft] = useState<string | null>(merchant.logoUrl || null);
  const [branchDrafts, setBranchDrafts] = useState(() =>
    buildInitialBranchDrafts(merchant, branchesList)
  );

  useEffect(() => {
    setNameDraft(merchant.name);
    setOwnerNameDraft(initialOwnerName);
    setOwnerPhoneDraft(merchant.ownerPhone?.trim() || '');
    setCityDraft(normalizeIraqiGovernorate(merchant.city));
    setLogoDraft(merchant.logoUrl || null);
    setBranchDrafts(buildInitialBranchDrafts(merchant, branchesList));
    setGpsEnabled(Boolean(merchant.gpsLockEnabled));
    setGpsLat(
      typeof merchant.branchLatitude === 'number' ? String(merchant.branchLatitude) : ''
    );
    setGpsLng(
      typeof merchant.branchLongitude === 'number' ? String(merchant.branchLongitude) : ''
    );
    setGpsRadius(String(merchant.branchRadiusMeters || 250));
    setGpsMessage(null);
    setFormError(null);
  }, [
    branchesList,
    initialOwnerName,
    merchant,
  ]);

  const effectiveBranches =
    branchesList && branchesList.length > 0 ? branchesList : buildInitialBranchDrafts(merchant);
  const effectiveBranchCount = Math.max(1, effectiveBranches.length);
  const plan = getPlanById(merchant.planId);
  const calculatedMonthlyPrice = calculateMonthlySubscriptionPrice(
    merchant.planId,
    effectiveBranchCount
  );
  const calculatedBillingLabel = formatMonthlyBillingLabel(merchant.planId, effectiveBranchCount);
  const draftMonthlyPrice = calculateMonthlySubscriptionPrice(merchant.planId, branchDrafts.length);
  const ownerDisplayName = initialOwnerName || 'غير محدد';

  const rawPhone = merchant.ownerPhone?.trim() || '';
  const waPhone = formatIraqWhatsApp(rawPhone);
  const waHref = waPhone ? `https://wa.me/${waPhone}` : '';

  const statusBadgeClass =
    merchant.status === 'نشط'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : merchant.status === 'قيد المراجعة'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-rose-50 text-rose-700 border-rose-200';

  const handleCopyPhone = () => {
    if (!rawPhone) return;
    void copyTextSafe(rawPhone).then((ok) => {
      if (ok) {
        setCopiedPhone(true);
        window.setTimeout(() => setCopiedPhone(false), 2000);
      }
    });
  };

  const handleCancelEdit = () => {
    setNameDraft(merchant.name);
    setOwnerNameDraft(initialOwnerName);
    setOwnerPhoneDraft(merchant.ownerPhone?.trim() || '');
    setCityDraft(normalizeIraqiGovernorate(merchant.city));
    setLogoDraft(merchant.logoUrl || null);
    setBranchDrafts(buildInitialBranchDrafts(merchant, branchesList));
    setFormError(null);
    setIsEditing(false);
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanedName = nameDraft.trim();
    const cleanedOwnerName = ownerNameDraft.trim();
    const normalizedPhone = ownerPhoneDraft
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[\s\-()]+/g, '')
      .trim();
    const cleanedBranches = branchDrafts.map((b, idx) => ({
      ...b,
      name: b.name.trim() || (idx === 0 ? 'الفرع الرئيسي' : `الفرع ${idx + 1}`),
    }));
    const parsedBranches = Math.max(1, cleanedBranches.length);

    if (!cleanedName) {
      setFormError('يرجى إدخال اسم النشاط التجاري.');
      return;
    }
    if (!/^07[578][0-9]{8}$/.test(normalizedPhone)) {
      setFormError(
        'يرجى إدخال رقم هاتف عراقي صحيح مكون من 11 رقماً (077xxxxxxxx أو 078xxxxxxxx أو 075xxxxxxxx).'
      );
      return;
    }

    if (!normalizeIraqiGovernorate(cityDraft)) {
      setFormError('يرجى اختيار المحافظة.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await onSaveDetails(merchant.id, {
        name: cleanedName,
        ownerName: cleanedOwnerName,
        ownerPhone: normalizedPhone,
        city: normalizeIraqiGovernorate(cityDraft),
        branches: parsedBranches,
        logoUrl: logoDraft,
        branchList: cleanedBranches,
      });
      if (!res.ok) {
        setFormError(res.message || 'تعذر حفظ التعديلات حالياً.');
        return;
      }
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#040914]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#071022] text-white px-5 sm:px-6 py-5 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3.5 min-w-0">
            <BusinessLogo
              src={isEditing ? logoDraft : merchant.logoUrl}
              alt={merchant.name}
              sizeClass="w-12 h-12"
              roundedClass="rounded-2xl"
              iconClass="w-5 h-5"
              tone="dark"
            />
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-2 text-xs text-[#7EA9FB] font-medium">
                <Store className="w-4 h-4" />
                <span>{isEditing ? 'تعديل بيانات النشاط التجاري' : 'تفاصيل النشاط التجاري'}</span>
              </div>
              <h3 className="text-xl font-bold truncate">{merchant.name}</h3>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadgeClass}`}
              >
                {merchant.status}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {isEditing ? (
          <form onSubmit={handleSubmitEdit} className="flex flex-col flex-1 min-h-0">
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 leading-relaxed">
                  {formError}
                </div>
              )}

              <BusinessLogoPicker
                value={logoDraft}
                businessName={nameDraft || merchant.name}
                cafeIdHint={merchant.id}
                onChange={setLogoDraft}
              />

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  اسم النشاط التجاري
                </label>
                <input
                  type="text"
                  required
                  value={nameDraft}
                  onChange={(e) => {
                    setNameDraft(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-[#071022]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  اسم صاحب النشاط التجاري
                </label>
                <input
                  type="text"
                  value={ownerNameDraft}
                  onChange={(e) => setOwnerNameDraft(e.target.value)}
                  placeholder="مثال: حسام العاني"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-[#071022]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  رقم هاتف صاحب النشاط التجاري
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  required
                  value={ownerPhoneDraft}
                  onChange={(e) => {
                    setOwnerPhoneDraft(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="07701234567"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-left tabular-nums text-[#071022]"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  11 رقماً بصيغة عراقية: <span dir="ltr" className="font-mono">077xxxxxxxx</span> /{' '}
                  <span dir="ltr" className="font-mono">078xxxxxxxx</span> /{' '}
                  <span dir="ltr" className="font-mono">075xxxxxxxx</span>
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    المحافظة
                  </label>
                  <select
                    value={cityDraft}
                    onChange={(e) => setCityDraft(e.target.value)}
                    required
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 bg-white text-sm text-[#071022]"
                  >
                    <option value="">اختر المحافظة</option>
                    {IRAQI_GOVERNORATES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Editable Named Branches List */}
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#071022]">
                        الفروع المسموح بها ({branchDrafts.length})
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {merchant.planId === 'vip'
                          ? `الإجمالي الشهري لباقة VIP: ${draftMonthlyPrice.toLocaleString('en-US')} د.ع`
                          : 'الباقة المجانية التجريبية (0 د.ع)'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setBranchDrafts((prev) => [
                          ...prev,
                          {name: `الفرع ${prev.length + 1}`, status: 'نشط'},
                        ])
                      }
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة فرع</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {branchDrafts.map((br, idx) => (
                      <div key={br.id || `draft-br-${idx}`} className="flex items-center gap-2">
                        <span className="w-6 text-center text-[11px] font-bold text-slate-500 tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          required
                          value={br.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setBranchDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? {...item, name: val} : item))
                            );
                          }}
                          placeholder={`اسم الفرع ${idx + 1}`}
                          className="flex-1 h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-[#071022]"
                        />
                        <button
                          type="button"
                          disabled={branchDrafts.length <= 1}
                          onClick={() =>
                            setBranchDrafts((prev) =>
                              prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)
                            )
                          }
                          title="حذف الفرع"
                          className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleCancelEdit}
                className="h-10 px-5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-[#071022] cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Business Name */}
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Store className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>اسم النشاط التجاري</span>
                  </div>
                  <p className="text-sm font-bold text-[#071022]">{merchant.name}</p>
                </div>

                {/* Owner Name */}
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <User className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>اسم صاحب النشاط التجاري</span>
                  </div>
                  <p className="text-sm font-bold text-[#071022]">{ownerDisplayName}</p>
                </div>

                {/* Owner Phone + Copy & WhatsApp */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Phone className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>رقم هاتف صاحب النشاط التجاري</span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <p
                      dir="ltr"
                      className="text-sm font-bold text-[#071022] tabular-nums text-right"
                    >
                      {rawPhone || 'غير مسجّل'}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!rawPhone}
                        onClick={handleCopyPhone}
                        className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-[#071022] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedPhone ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>{copiedPhone ? 'تم النسخ' : 'نسخ الرقم'}</span>
                      </button>

                      {waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>تواصل عبر واتساب</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-slate-200 text-slate-400 text-xs font-semibold whitespace-nowrap cursor-not-allowed"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>تواصل عبر واتساب</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {!waHref && (
                    <p className="text-[11px] font-medium text-amber-700">
                      رقم هاتف النشاط غير مسجّل
                    </p>
                  )}
                </div>

                {/* Governorate */}
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>المحافظة</span>
                  </div>
                  <p className="text-sm font-bold text-[#071022]">
                    {normalizeIraqiGovernorate(merchant.city) || '—'}
                  </p>
                </div>

                {/* Branches */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <Building2 className="w-3.5 h-3.5 text-[#1D63ED]" />
                        <span>الفروع المسجّلة</span>
                      </div>
                      <p className="text-sm font-bold text-[#071022] tabular-nums">
                        {formatBranchesLabel(effectiveBranchCount)}
                      </p>
                    </div>
                    {canDownloadQr && onOpenQrModal && effectiveBranches.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onOpenQrModal(undefined)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#071022] hover:bg-[#122952] text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#7EA9FB]" />
                        <span>باركود / PDF لجميع الفروع</span>
                      </button>
                    )}
                  </div>
                  <ul className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 bg-white overflow-hidden">
                    {effectiveBranches.map((br, idx) => (
                      <li
                        key={br.id || `view-br-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-700"
                      >
                        <span className="font-semibold text-[#071022] truncate">
                          {idx + 1}. {br.name}
                        </span>
                        {canDownloadQr && onOpenQrModal && (
                          <button
                            type="button"
                            onClick={() => onOpenQrModal(br.id)}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#EEF4FF] hover:bg-[#1D63ED] text-[#1D63ED] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            <QrCode className="w-3 h-3" />
                            <span>باركود / PDF</span>
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Plan */}
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>نوع الباقة</span>
                  </div>
                  <p className="text-sm font-bold text-[#071022]">{plan.name}</p>
                  <p className="text-xs font-bold text-[#1D63ED] tabular-nums">
                    {calculatedBillingLabel}
                  </p>
                  {merchant.planId === 'vip' && effectiveBranchCount > 1 && (
                    <p className="text-[10px] text-slate-500 tabular-nums">
                      {VIP_BASE_PRICE_IQD.toLocaleString('en-US')} + ({effectiveBranchCount - 1} ×{' '}
                      {VIP_EXTRA_BRANCH_PRICE_IQD.toLocaleString('en-US')}) ={' '}
                      {calculatedMonthlyPrice.toLocaleString('en-US')} د.ع
                    </p>
                  )}
                </div>

                {/* Reward Percentage */}
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Percent className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>نسبة المكافأة المثبتة</span>
                  </div>
                  <p className="text-sm font-bold text-[#071022] tabular-nums">
                    {merchant.rewardRatePercent}%
                  </p>
                </div>

                {/* Subscription Status, Remaining Time & Expiry Date */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <CalendarClock className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>حالة الاشتراك والمدة المتبقية</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-0.5">
                    <div>
                      <p className="text-[11px] text-slate-500">الحالة</p>
                      <p className="text-xs font-bold text-[#071022] mt-0.5">{merchant.status}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">المدة المتبقية</p>
                      <p className={`text-xs font-bold mt-0.5 tabular-nums ${remainingToneClass}`}>
                        {remainingLabel}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">تاريخ الانتهاء</p>
                      <p dir="ltr" className="text-xs font-bold text-[#071022] mt-0.5 tabular-nums text-right">
                        {merchant.subscriptionEndsAt || 'غير محدد'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Optional GPS Geofence Protection (Super Admin Only) */}
                {onSaveGpsSettings && (
                  <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-slate-700 font-bold">
                        <LocateFixed className="w-3.5 h-3.5 text-[#1D63ED]" />
                        <span>التحقق من النطاق الجغرافي (GPS)</span>
                      </div>
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={gpsEnabled}
                          onChange={(e) => {
                            setGpsEnabled(e.target.checked);
                            setGpsMessage(null);
                          }}
                          className="w-4 h-4 accent-[#1D63ED] rounded"
                        />
                        <span className="text-[11px] font-semibold text-[#071022]">
                          {gpsEnabled ? 'مفعّل' : 'غير مفعّل'}
                        </span>
                      </label>
                    </div>

                    {gpsEnabled && (
                      <div className="space-y-2.5 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-1">
                              خط العرض (Lat)
                            </label>
                            <input
                              type="number"
                              step="any"
                              dir="ltr"
                              value={gpsLat}
                              onChange={(e) => setGpsLat(e.target.value)}
                              placeholder="33.3152"
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs tabular-nums text-left"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-1">
                              خط الطول (Lng)
                            </label>
                            <input
                              type="number"
                              step="any"
                              dir="ltr"
                              value={gpsLng}
                              onChange={(e) => setGpsLng(e.target.value)}
                              placeholder="44.3661"
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs tabular-nums text-left"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-1">
                              النطاق (متر)
                            </label>
                            <input
                              type="number"
                              min="50"
                              max="5000"
                              step="50"
                              dir="ltr"
                              value={gpsRadius}
                              onChange={(e) => setGpsRadius(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs tabular-nums text-left"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={gpsBusy}
                            onClick={() => {
                              if (!navigator.geolocation) {
                                setGpsMessage('المتصفح الحالي لا يدعم تحديد الموقع.');
                                return;
                              }
                              setGpsBusy(true);
                              setGpsMessage(null);
                              navigator.geolocation.getCurrentPosition(
                                (pos) => {
                                  setGpsLat(pos.coords.latitude.toFixed(6));
                                  setGpsLng(pos.coords.longitude.toFixed(6));
                                  setGpsBusy(false);
                                  setGpsMessage('تم التقاط الإحداثيات الحالية — اضغط حفظ الإعدادات.');
                                },
                                () => {
                                  setGpsBusy(false);
                                  setGpsMessage('تعذر الحصول على الموقع. يرجى السماح بصلاحية GPS.');
                                },
                                {enableHighAccuracy: true, timeout: 10000}
                              );
                            }}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-[#EEF4FF] text-[#071022] text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                          >
                            <LocateFixed className="w-3.5 h-3.5 text-[#1D63ED]" />
                            <span>{gpsBusy ? 'جارٍ الالتقاط...' : 'التقاط موقعي الحالي (GPS)'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">
                        {gpsMessage ||
                          'عند التفعيل، يُنبّه الموظف وتُمنع العمليات من خارج موقع الفرع المسجل.'}
                      </span>
                      <button
                        type="button"
                        disabled={gpsBusy}
                        onClick={() => {
                          const parsedLat = gpsLat.trim() ? Number(gpsLat) : undefined;
                          const parsedLng = gpsLng.trim() ? Number(gpsLng) : undefined;
                          if (
                            gpsEnabled &&
                            (parsedLat === undefined ||
                              parsedLng === undefined ||
                              !Number.isFinite(parsedLat) ||
                              !Number.isFinite(parsedLng))
                          ) {
                            setGpsMessage('يرجى تحديد خط العرض وخط الطول أو التقاط موقعك أولاً.');
                            return;
                          }
                          setGpsBusy(true);
                          void onSaveGpsSettings(merchant.id, {
                            enabled: gpsEnabled,
                            latitude: parsedLat,
                            longitude: parsedLng,
                            radiusMeters: Math.max(50, Math.floor(Number(gpsRadius) || 250)),
                          }).then(() => {
                            setGpsBusy(false);
                            setGpsMessage('تم حفظ إعدادات النطاق الجغرافي.');
                          });
                        }}
                        className="inline-flex items-center gap-1 h-8 px-3.5 rounded-lg bg-[#071022] hover:bg-[#122952] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <Save className="w-3 h-3" />
                        <span>حفظ GPS</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>تعديل البيانات</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#071022] cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
