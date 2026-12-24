import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Database,
  FileDown,
  Link2,
  Lock,
  MessageCircle,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {
  ADMIN_MONTHLY_SERIES,
  IRAQI_GOVERNORATES,
  POINT_VALUE_IQD,
  REWARD_RATE_PRESETS,
  SUBSCRIPTION_PLANS,
  VIP_BASE_PRICE_IQD,
  VIP_EXTRA_BRANCH_PRICE_IQD,
  VOUCHER_TARGET_POINTS,
  VOUCHER_VALUE_IQD,
  calculateMonthlySubscriptionPrice,
  calculatePointsFromBill,
  calculateSpendForPointsIqd,
  copyTextSafe,
  formatIraqWhatsApp,
  formatMonthlyBillingLabel,
  getPlanById,
  getSubscriptionDaysRemaining,
} from '../data/demoData';
import {AreaTrendChart} from '../components/Charts';
import {BranchQrPdfModal} from '../components/BranchQrPdfModal';
import {BusinessAnalyticsModal} from '../components/BusinessAnalyticsModal';
import {BusinessDetailsModal} from '../components/BusinessDetailsModal';
import {BusinessLogo} from '../components/BusinessLogo';
import {BusinessLogoPicker} from '../components/BusinessLogoPicker';
import {QrMismatchAlertsPanel} from '../components/QrMismatchAlertsPanel';
import {
  clearSavedBaseQrUrl,
  downloadBranchQrPdf,
  getEffectiveBaseQrUrl,
  getSavedBaseQrUrl,
  saveBaseQrUrl,
} from '../lib/branchQrPdf';
import {normalizeIraqiGovernorate, readCafeBranchesLocal} from '../lib/supabaseDb';
import {Merchant, MerchantBranchRecord, MerchantStatus, SubscriptionPlanId} from '../types/wafr';

type ChartMetric = 'revenueIqd' | 'transactions' | 'merchants';

const IRAQI_CITIES = IRAQI_GOVERNORATES;

const getRemainingDaysDisplay = (
  subscriptionEndsAt?: string | null,
  status?: MerchantStatus
): {label: string; toneClass: string; daysRemaining: number} => {
  if (status === 'منتهي الاشتراك') {
    return {label: 'منتهي', toneClass: 'text-rose-700', daysRemaining: -1};
  }
  const daysRemaining = getSubscriptionDaysRemaining(subscriptionEndsAt);
  if (daysRemaining === 999) {
    return {label: 'غير محددة', toneClass: 'text-slate-500', daysRemaining};
  }
  if (daysRemaining > 2) {
    return {
      label: `باقي ${daysRemaining} يوم`,
      toneClass: 'text-emerald-700',
      daysRemaining,
    };
  }
  if (daysRemaining === 2) {
    return {label: 'باقي يومين', toneClass: 'text-amber-600', daysRemaining};
  }
  if (daysRemaining === 1) {
    return {label: 'باقي يوم واحد', toneClass: 'text-amber-600', daysRemaining};
  }
  if (daysRemaining === 0) {
    return {label: 'ينتهي اليوم', toneClass: 'text-amber-600', daysRemaining};
  }
  return {
    label: `منتهي منذ ${Math.abs(daysRemaining)} يوم`,
    toneClass: 'text-rose-700',
    daysRemaining,
  };
};

export function AdminDashboardPage() {
  const {
    authUserProfile,
    merchants,
    branchesByMerchant,
    customers,
    transactions,
    vouchers,
    qrAlerts,
    supabaseConnection,
    cafesEmpty,
    isSyncingSupabase,
    refreshFromSupabase,
    createDemoCafeInSupabase,
    updateMerchantStatus,
    deleteMerchant,
    updateMerchantDetails,
    updateMerchantGpsSettings,
    updateMerchantRewardRate,
    renewMerchantSubscription,
    addMerchant,
    notify,
  } = useWafr();

  const isSuperAdmin = authUserProfile?.role === 'admin';

  const [chartMetric, setChartMetric] = useState<ChartMetric>('revenueIqd');
  const [statusFilter, setStatusFilter] = useState<'الكل' | MerchantStatus>('الكل');
  const [search, setSearch] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [detailsMerchantId, setDetailsMerchantId] = useState<string | null>(null);
  const [analyticsMerchant, setAnalyticsMerchant] = useState<Merchant | null>(null);
  const [merchantToDelete, setMerchantToDelete] = useState<Merchant | null>(null);
  const [isDeletingMerchant, setIsDeletingMerchant] = useState(false);
  const [merchantToRenew, setMerchantToRenew] = useState<Merchant | null>(null);
  const [selectedRenewPlanId, setSelectedRenewPlanId] = useState<SubscriptionPlanId>('vip');
  const [isRenewingMerchant, setIsRenewingMerchant] = useState(false);
  const [copiedAlertId, setCopiedAlertId] = useState<string | null>(null);
  const [qrModalState, setQrModalState] = useState<{
    merchantId: string;
    branchId?: string | null;
    fallbackMerchant?: Merchant;
    fallbackBranches?: MerchantBranchRecord[];
  } | null>(null);
  const [creationSuccess, setCreationSuccess] = useState<{
    merchant: Merchant;
    branches: MerchantBranchRecord[];
    isSyncing: boolean;
  } | null>(null);
  const [downloadingSuccessPdf, setDownloadingSuccessPdf] = useState(false);

  const [savedBaseQrUrl, setSavedBaseQrUrl] = useState<string>(() => getSavedBaseQrUrl());
  const [baseQrUrlDraft, setBaseQrUrlDraft] = useState<string>(
    () => getSavedBaseQrUrl() || getEffectiveBaseQrUrl().url
  );
  const [baseQrError, setBaseQrError] = useState<string | null>(null);
  const [copiedBaseQr, setCopiedBaseQr] = useState(false);
  const effectiveBaseQr = useMemo(
    () => getEffectiveBaseQrUrl(savedBaseQrUrl || undefined),
    [savedBaseQrUrl]
  );

  const handleSaveBaseQrUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setBaseQrError(null);
    const res = saveBaseQrUrl(baseQrUrlDraft);
    if (!res.ok) {
      setBaseQrError(res.message);
      return;
    }
    setSavedBaseQrUrl(res.url);
    setBaseQrUrlDraft(res.url);
    notify(
      'تم حفظ الرابط الأساسي للباركود',
      res.warning || res.url,
      res.warning ? 'warning' : 'success'
    );
  };

  const handleResetBaseQrUrl = () => {
    clearSavedBaseQrUrl();
    setSavedBaseQrUrl('');
    const next = getEffectiveBaseQrUrl();
    setBaseQrUrlDraft(next.url);
    setBaseQrError(null);
    notify('تمت إعادة ضبط الرابط الأساسي للوضع التلقائي', next.url, 'info');
  };

  const detailsMerchant = detailsMerchantId
    ? merchants.find((m) => m.id === detailsMerchantId) ?? null
    : null;

  // Per-cafe draft reward rate inputs & active preview target
  const [draftRates, setDraftRates] = useState<Record<string, string>>({});
  const [previewMerchantId, setPreviewMerchantId] = useState<string>(merchants[0]?.id || 'mer-1');

  const [newName, setNewName] = useState('');
  const [newCity, setNewCity] = useState('بغداد');
  const [newBranches, setNewBranches] = useState('1');
  const [newBranchNames, setNewBranchNames] = useState<string[]>(['الفرع الرئيسي']);
  const [newContact, setNewContact] = useState('');
  const [newOwnerPhone, setNewOwnerPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [newRatePercent, setNewRatePercent] = useState('10');
  const [newPlanId, setNewPlanId] = useState<SubscriptionPlanId>('free_trial');
  const [newLogoUrl, setNewLogoUrl] = useState<string | null>(null);

  const getBranchRecordsForMerchant = (merchantId: string) =>
    branchesByMerchant[merchantId] || readCafeBranchesLocal(merchantId);

  const getEffectiveBranchCount = (m: Merchant) => {
    const stored = getBranchRecordsForMerchant(m.id);
    if (stored.length > 0 && stored.length > (m.branches || 0)) return stored.length;
    return Math.max(1, Math.floor(m.branches || stored.length || 1));
  };

  const syncNewBranchCount = (rawValue: string) => {
    setNewBranches(rawValue);
    const parsed = Math.min(25, Math.max(1, Math.floor(Number(rawValue) || 1)));
    setNewBranchNames((prev) => {
      if (prev.length === parsed) return prev;
      if (prev.length > parsed) return prev.slice(0, parsed);
      const next = [...prev];
      while (next.length < parsed) {
        next.push(next.length === 0 ? 'الفرع الرئيسي' : `الفرع ${next.length + 1}`);
      }
      return next;
    });
  };

  const customerCountsByCafe = useMemo(() => {
    const counts = new Map<string, number>();
    customers.forEach((c) => {
      if (!c.cafeId) return;
      counts.set(c.cafeId, (counts.get(c.cafeId) || 0) + 1);
    });
    return counts;
  }, [customers]);

  const activeMerchants = merchants.filter((m) => m.status === 'نشط');
  const pendingCount = merchants.filter((m) => m.status === 'قيد المراجعة').length;
  const expiredCount = merchants.filter((m) => m.status === 'منتهي الاشتراك').length;
  const monthlyRecurringRevenueIqd = activeMerchants.reduce(
    (acc, m) => acc + calculateMonthlySubscriptionPrice(m.planId, getEffectiveBranchCount(m)),
    0
  );

  const expiringAlerts = merchants
    .map((merchant) => ({
      merchant,
      daysRemaining: getSubscriptionDaysRemaining(merchant.subscriptionEndsAt),
    }))
    .filter((item) => item.daysRemaining <= 2)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const filteredMerchants = merchants.filter((m) => {
    const matchStatus = statusFilter === 'الكل' || m.status === statusFilter;
    const q = search.trim();
    const matchQuery = !q || m.name.includes(q) || m.city.includes(q) || m.category.includes(q);
    return matchStatus && matchQuery;
  });

  const getDraftRate = (merchantId: string, fallback: number): number => {
    const raw = draftRates[merchantId];
    if (raw === undefined || raw === '') return fallback;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : fallback;
  };

  const previewMerchant = merchants.find((m) => m.id === previewMerchantId) ?? merchants[0];
  const previewRate = previewMerchant
    ? getDraftRate(previewMerchant.id, previewMerchant.rewardRatePercent)
    : 10;
  const sampleBillIqd = 10000;
  const samplePts = calculatePointsFromBill(sampleBillIqd, previewRate);
  const sampleRewardIqd = samplePts * POINT_VALUE_IQD;
  const spendNeededForVoucher = calculateSpendForPointsIqd(VOUCHER_TARGET_POINTS, previewRate);

  const handleLockRate = (merchantId: string, fallback: number) => {
    const rate = getDraftRate(merchantId, fallback);
    updateMerchantRewardRate(merchantId, rate);
    setDraftRates((prev) => {
      const next = {...prev};
      delete next[merchantId];
      return next;
    });
  };

  const handleAddMerchant = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const normalizedPhone = newOwnerPhone
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[\s\-()]+/g, '')
      .trim();

    if (!newName.trim() || !newContact.trim()) {
      setFormError('يرجى إدخال اسم النشاط التجاري واسم صاحب النشاط التجاري.');
      return;
    }
    if (!/^07[578][0-9]{8}$/.test(normalizedPhone)) {
      setFormError(
        'يرجى إدخال رقم هاتف عراقي صحيح مكون من 11 رقماً (077xxxxxxxx أو 078xxxxxxxx أو 075xxxxxxxx).'
      );
      return;
    }

    const cleanedBranchNames = newBranchNames.map((n, idx) =>
      n.trim() || (idx === 0 ? 'الفرع الرئيسي' : `الفرع ${idx + 1}`)
    );
    const res = addMerchant({
      name: newName,
      ownerPhone: normalizedPhone,
      city: newCity,
      branches: cleanedBranchNames.length,
      branchNames: cleanedBranchNames,
      contactName: newContact,
      rewardRatePercent: Number(newRatePercent) || 10,
      planId: newPlanId,
      logoUrl: newLogoUrl,
      onPersisted: (persistedMerchant, persistedBranches) => {
        setCreationSuccess((curr) =>
          curr && curr.merchant.name === persistedMerchant.name
            ? {merchant: persistedMerchant, branches: persistedBranches, isSyncing: false}
            : curr
        );
        setQrModalState((curr) =>
          curr && curr.fallbackMerchant?.name === persistedMerchant.name
            ? {
                ...curr,
                merchantId: persistedMerchant.id,
                fallbackMerchant: persistedMerchant,
                fallbackBranches: persistedBranches,
              }
            : curr
        );
      },
    });
    if (!res.ok) {
      setFormError(res.message || 'يرجى التحقق من البيانات المدخلة.');
      return;
    }
    setNewName('');
    setNewContact('');
    setNewOwnerPhone('');
    setNewCity('بغداد');
    setNewBranches('1');
    setNewBranchNames(['الفرع الرئيسي']);
    setNewRatePercent('10');
    setNewPlanId('free_trial');
    setNewLogoUrl(null);
    setFormError(null);
    setAddModalOpen(false);
    if (res.createdMerchant && res.createdBranches) {
      setCreationSuccess({
        merchant: res.createdMerchant,
        branches: res.createdBranches,
        isSyncing: Boolean(res.persistingRemotely),
      });
    }
  };

  const chartSeries = ADMIN_MONTHLY_SERIES.map((d) => d[chartMetric]);
  const chartUnit =
    chartMetric === 'revenueIqd'
      ? 'د.ع'
      : chartMetric === 'transactions'
        ? 'عملية'
        : 'نشاط تجاري';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#071022]">
            لوحة المدير العام — الاشتراكات ونسب المكافآت
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            تحكم حصري في نسب المكافآت (%) المثبتة لكل نشاط تجاري، الباقات الشهرية، والإيرادات بالدينار العراقي
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة نشاط تجاري جديد</span>
        </button>
      </div>

      {/* Empty Businesses Banner (shown when connected and list is empty) */}
      {supabaseConnection.status === 'connected' && cafesEmpty && (
        <section className="rounded-2xl border border-[#1D63ED]/30 bg-[#EEF4FF] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#071022]">
              لا توجد أنشطة تجارية مسجّلة حالياً
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              الاتصال بقاعدة البيانات شغّال بنجاح، لكن ماكو أي نشاط تجاري مسجّل بعد. اضغط الزر لإنشاء نشاط تجاري تجريبي فوراً والبدء باختبار كل الميزات.
            </p>
          </div>
          <button
            type="button"
            disabled={isSyncingSupabase}
            onClick={() => void createDemoCafeInSupabase()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isSyncingSupabase ? 'جارٍ الإنشاء...' : 'إنشاء نشاط تجاري تجريبي'}</span>
          </button>
        </section>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'الإيرادات الشهرية الحالية (د.ع)',
            value: `${monthlyRecurringRevenueIqd.toLocaleString('en-US')} د.ع`,
            sub: `من ${activeMerchants.length} أنشطة تجارية نشطة حالياً`,
          },
          {
            label: 'الأنشطة التجارية النشطة',
            value: activeMerchants.length.toString(),
            sub: `${pendingCount} بانتظار الموافقة · ${expiredCount} منتهي`,
          },
          {
            label: 'حسابات الزبائن المسجّلة',
            value: customers.length.toString(),
            sub: 'مرتبطة بكل نشاط تجاري',
          },
          {
            label: 'العمليات المسجّلة',
            value: transactions.length.toString(),
            sub:
              supabaseConnection.status === 'connected'
                ? 'متزامنة مباشرة'
                : 'وضع المعاينة المؤقت في الذاكرة',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">{kpi.label}</p>
            <p className="text-xl sm:text-2xl font-bold text-[#071022] tabular-nums mt-2">
              {kpi.value}
            </p>
            <p className="text-[11px] text-slate-500 mt-1.5">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Super Admin: Base QR URL Configuration */}
      {isSuperAdmin && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                  effectiveBaseQr.risky
                    ? 'bg-amber-50 border-amber-200 text-amber-600'
                    : 'bg-[#EEF4FF] border-[#BFD6FE] text-[#1D63ED]'
                }`}
              >
                <Link2 className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#071022]">
                  الرابط الأساسي للباركود (Base QR URL)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  يُستخدم لتوليد روابط GET مباشرة داخل كل باركود QR بصيغة{' '}
                  <span dir="ltr" className="font-mono text-[#071022]">
                    /?cafe=...&amp;branch=...&amp;branchName=...
                  </span>{' '}
                  لتجنب خطأ 405 عند المسح من كاميرا الموبايل.
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center self-start sm:self-center px-3 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${
                effectiveBaseQr.risky
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              {effectiveBaseQr.risky ? 'رابط معاينة — يحتاج رابط نشر عام' : 'جاهز للمسح من الموبايل'}
            </span>
          </div>

          {effectiveBaseQr.risky && effectiveBaseQr.warning && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{effectiveBaseQr.warning}</span>
            </div>
          )}

          <form onSubmit={handleSaveBaseQrUrl} className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              dir="ltr"
              value={baseQrUrlDraft}
              onChange={(e) => {
                setBaseQrUrlDraft(e.target.value);
                if (baseQrError) setBaseQrError(null);
              }}
              placeholder="https://wafr.iq"
              aria-label="الرابط الأساسي للباركود"
              className="flex-1 h-10 px-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC] focus:bg-white text-xs font-mono text-left text-[#071022]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>حفظ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void copyTextSafe(effectiveBaseQr.url).then((ok) => {
                    if (ok) {
                      setCopiedBaseQr(true);
                      notify('تم نسخ الرابط الأساسي', effectiveBaseQr.url, 'success');
                      window.setTimeout(() => setCopiedBaseQr(false), 1800);
                    }
                  });
                }}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#071022] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {copiedBaseQr ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{copiedBaseQr ? 'تم النسخ' : 'نسخ'}</span>
              </button>
              {savedBaseQrUrl && (
                <button
                  type="button"
                  onClick={handleResetBaseQrUrl}
                  title="إعادة ضبط الرابط التلقائي"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </form>

          {baseQrError && (
            <p className="text-xs font-semibold text-rose-700">{baseQrError}</p>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">
            مثال الرابط الفعلي:{' '}
            <span
              dir="ltr"
              className="inline-block max-w-full align-bottom truncate font-mono text-slate-700"
              title={`${effectiveBaseQr.url}/?cafe=CAFE_ID&branch=BRANCH_ID&branchName=...`}
            >
              {effectiveBaseQr.url}/?cafe=CAFE_ID&amp;branch=BRANCH_ID&amp;branchName=الفرع%20الرئيسي
            </span>
          </p>
        </section>
      )}

      {/* Expiring Subscription Alerts (WhatsApp Only) */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#071022]">
                تنبيهات قرب انتهاء الاشتراك
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                الأنشطة التجارية التي ينتهي اشتراكها خلال يومين أو المنتهية صلاحيتها · التواصل عبر واتساب مباشرة
              </p>
            </div>
          </div>
          <span className="inline-flex items-center self-start sm:self-center px-3 py-1 rounded-full bg-white border border-amber-200 text-xs font-bold text-amber-800 tabular-nums">
            {expiringAlerts.length} تنبيه
          </span>
        </div>

        {expiringAlerts.length === 0 ? (
          <div className="rounded-xl bg-white border border-amber-100 px-4 py-5 text-center text-xs text-slate-600">
            لا توجد أنشطة تجارية يقترب اشتراكها من الانتهاء خلال اليومين القادمين حالياً.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {expiringAlerts.map(({merchant, daysRemaining}) => {
              const plan = getPlanById(merchant.planId);
              const waPhone = formatIraqWhatsApp(merchant.ownerPhone);
              const {label: daysLabel, toneClass: daysToneClass} = getRemainingDaysDisplay(
                merchant.subscriptionEndsAt,
                merchant.status
              );
              const urgencyText =
                daysRemaining < 0
                  ? `انتهى اشتراك (${merchant.name}) في منصة WAFR | وفر`
                  : daysRemaining === 0
                    ? `ينتهي اليوم اشتراك (${merchant.name}) في منصة WAFR | وفر`
                    : `يتبقى ${daysRemaining === 1 ? 'يوم واحد' : `${daysRemaining} أيام`} على انتهاء اشتراك (${merchant.name}) في منصة WAFR | وفر`;
              const vipPriceForMerchant = calculateMonthlySubscriptionPrice(
                'vip',
                getEffectiveBranchCount(merchant)
              );
              const waMessage = `مرحباً ${merchant.contactName || 'عزيزنا التاجر'}،\nنذكّركم بأن ${urgencyText} (${plan.name}).\nلتجديد الاشتراك لمدة 30 يوماً (باقة VIP — ${vipPriceForMerchant.toLocaleString('en-US')} د.ع / شهرياً) وضمان استمرار خدمة العملاء والمكافآت دون توقف، يرجى التواصل معنا عبر هذه الرسالة.\nشكراً لاختياركم WAFR | وفر.`;
              const waHref = waPhone
                ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waMessage)}`
                : '';

              return (
                <div
                  key={merchant.id}
                  className="rounded-xl bg-white border border-amber-200/80 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1 text-xs">
                    <div>
                      <p className="text-slate-500">اسم النشاط التجاري</p>
                      <p className="font-bold text-[#071022] mt-0.5">{merchant.name}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">رقم هاتف صاحب النشاط</p>
                      <p dir="ltr" className="font-semibold text-[#071022] mt-0.5 tabular-nums text-right">
                        {merchant.ownerPhone || 'غير مسجّل'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">نوع الباقة</p>
                      <p className="font-semibold text-[#071022] mt-0.5">{plan.name}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">الأيام المتبقية</p>
                      <p className={`font-bold mt-0.5 tabular-nums ${daysToneClass}`}>
                        {daysLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>إشعار عبر واتساب</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-100 text-slate-400 text-xs font-semibold whitespace-nowrap cursor-not-allowed"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>إشعار عبر واتساب</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void copyTextSafe(waMessage).then((ok) => {
                            if (ok) {
                              setCopiedAlertId(merchant.id);
                              notify('تم نسخ الرسالة بنجاح', 'يمكنك لصقها وإرسالها عبر واتساب مباشرة.', 'success');
                              window.setTimeout(() => {
                                setCopiedAlertId((prev) => (prev === merchant.id ? null : prev));
                              }, 2000);
                            } else {
                              notify('تعذر نسخ الرسالة تلقائياً', undefined, 'warning');
                            }
                          });
                        }}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#071022] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedAlertId === merchant.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>{copiedAlertId === merchant.id ? 'تم النسخ' : 'نسخ الرسالة'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          renewMerchantSubscription(merchant.id, 'vip', 'تجديد مباشر (VIP)')
                        }
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>تجديد 30 يوماً (VIP)</span>
                      </button>
                    </div>
                    {!waHref && (
                      <p className="text-[11px] font-medium text-amber-700">
                        رقم هاتف النشاط غير مسجّل
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Equation Preview Panel (Super Admin Exclusive) */}
      <section className="rounded-2xl bg-[#071022] text-white p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7EA9FB]">
              <Lock className="w-3.5 h-3.5" />
              <span>صلاحية المدير العام الحصرية · معاينة المعادلة الثابتة</span>
            </div>
            <h3 className="text-lg font-bold">
              {previewMerchant ? previewMerchant.name : 'معادلة المكافآت الافتراضية'} — معاينة نسبة المكافأة: {previewRate}%
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed tabular-nums">
              المعادلة المعتمدة: كل 100 د.ع = 1 نقطة (عند 10%) · كل نقطة ={' '}
              {POINT_VALUE_IQD} د.ع · الاستبدال عند {VOUCHER_TARGET_POINTS} نقطة = قسيمة{' '}
              {VOUCHER_VALUE_IQD.toLocaleString('en-US')} د.ع
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-xl bg-white/[0.07] border border-white/10 px-4 py-3 text-center">
              <p className="text-[11px] text-blue-200">فاتورة 10,000 د.ع</p>
              <p className="text-lg font-bold tabular-nums mt-1">{samplePts} نقطة</p>
            </div>
            <div className="rounded-xl bg-white/[0.07] border border-white/10 px-4 py-3 text-center">
              <p className="text-[11px] text-blue-200">قيمة المكافأة</p>
              <p className="text-lg font-bold tabular-nums mt-1">
                {sampleRewardIqd.toLocaleString('en-US')} د.ع
              </p>
            </div>
            <div className="rounded-xl bg-[#1D63ED]/25 border border-[#5B92FA]/40 px-4 py-3 text-center">
              <p className="text-[11px] text-blue-100">لقسيمة 5,000 د.ع</p>
              <p className="text-lg font-bold tabular-nums mt-1">
                {spendNeededForVoucher.toLocaleString('en-US')} د.ع
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Merchants Directory with Exclusive Reward Rate Control */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F4F7FB]">
            {(['الكل', 'نشط', 'قيد المراجعة', 'منتهي الاشتراك'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white text-[#071022] shadow-xs'
                    : 'text-slate-600 hover:text-[#071022]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم النشاط التجاري أو المحافظة..."
              className="w-full h-10 pr-9 pl-3 rounded-lg border border-slate-200 bg-[#F8FAFC] focus:bg-white text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-sm min-w-[1040px]">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pl-3 text-right font-medium">النشاط التجاري</th>
                <th className="py-2.5 px-3 text-right font-medium">المحافظة والباقة</th>
                <th className="py-2.5 px-3 text-right font-medium">نسبة المكافأة (%) — تثبيت حصري</th>
                <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">الحالة</th>
                <th className="py-2.5 px-3 text-right font-medium whitespace-nowrap">المدة المتبقية</th>
                <th className="py-2.5 pr-3 text-left font-medium whitespace-nowrap">إجراء الاشتراك</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMerchants.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    ما لكَينا أنشطة تجارية مطابقة للبحث الحالي.
                  </td>
                </tr>
              ) : (
                filteredMerchants.map((m) => {
                  const plan = getPlanById(m.planId);
                  const remaining = getRemainingDaysDisplay(m.subscriptionEndsAt, m.status);
                  const actualCustomersCount =
                    supabaseConnection.status === 'connected'
                      ? customerCountsByCafe.get(m.id) ?? 0
                      : m.activeMembers;
                  const displayCity = normalizeIraqiGovernorate(m.city) || '—';
                  const draftVal = draftRates[m.id] ?? String(m.rewardRatePercent);
                  const numericDraft = getDraftRate(m.id, m.rewardRatePercent);
                  const isDirty = numericDraft !== m.rewardRatePercent;

                  return (
                    <tr
                      key={m.id}
                      onClick={() => setPreviewMerchantId(m.id)}
                      className={`transition-colors ${
                        previewMerchantId === m.id ? 'bg-[#F4F7FB]/80' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="py-3.5 pl-3 align-top">
                        <div className="flex items-start gap-3">
                          <BusinessLogo
                            src={m.logoUrl}
                            alt={m.name}
                            sizeClass="w-10 h-10"
                            roundedClass="rounded-xl"
                            iconClass="w-4.5 h-4.5"
                          />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDetailsMerchantId(m.id);
                              }}
                              title="عرض تفاصيل النشاط التجاري"
                              className="font-semibold text-[#071022] hover:text-[#1D63ED] hover:underline underline-offset-4 text-right transition-colors cursor-pointer"
                            >
                              {m.name}
                            </button>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {m.ownerName?.trim() || m.contactName || 'إدارة النشاط التجاري'} ·{' '}
                              {actualCustomersCount.toLocaleString('en-US')} زبون
                            </p>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAnalyticsMerchant(m);
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EEF4FF] hover:bg-[#1D63ED] text-[#1D63ED] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <BarChart3 className="w-3.5 h-3.5" />
                            <span>تحليل النتائج</span>
                          </button>
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setQrModalState({merchantId: m.id, branchId: null});
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#071022] hover:bg-[#1D63ED] text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <QrCode className="w-3.5 h-3.5 text-[#7EA9FB]" />
                              <span>باركود / PDF</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-top text-xs">
                        {(() => {
                          const branchRecords = getBranchRecordsForMerchant(m.id);
                          const branchCount = getEffectiveBranchCount(m);
                          const actualPriceIqd = calculateMonthlySubscriptionPrice(
                            m.planId,
                            branchCount
                          );
                          const branchNamesPreview =
                            branchRecords.length > 0
                              ? branchRecords.map((b) => b.name).join(' · ')
                              : '';
                          return (
                            <>
                              <p className="text-slate-700 font-medium tabular-nums">
                                {displayCity} · {branchCount}{' '}
                                {branchCount === 1 ? 'فرع' : 'فروع'}
                              </p>
                              {branchNamesPreview && (
                                <p className="text-[11px] text-slate-500 mt-0.5 max-w-[240px] truncate" title={branchNamesPreview}>
                                  {branchNamesPreview}
                                </p>
                              )}
                              <p className="text-slate-600 font-semibold tabular-nums mt-0.5">
                                {plan.name} ({actualPriceIqd.toLocaleString('en-US')} د.ع)
                              </p>
                            </>
                          );
                        })()}
                      </td>

                      {/* Super Admin Exclusive Reward Rate Control */}
                      <td className="py-3.5 px-3 align-top" onClick={(e) => e.stopPropagation()}>
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {REWARD_RATE_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => {
                                  setPreviewMerchantId(m.id);
                                  setDraftRates((prev) => ({...prev, [m.id]: String(preset)}));
                                }}
                                className={`px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                                  numericDraft === preset
                                    ? 'bg-[#071022] text-white'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {preset}%
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="relative w-24">
                              <input
                                type="number"
                                min="1"
                                max="50"
                                step="0.5"
                                value={draftVal}
                                onFocus={() => setPreviewMerchantId(m.id)}
                                onChange={(e) => {
                                  setPreviewMerchantId(m.id);
                                  setDraftRates((prev) => ({...prev, [m.id]: e.target.value}));
                                }}
                                aria-label={`نسبة المكافأة لـ ${m.name}`}
                                className="w-full h-9 pr-2.5 pl-6 rounded-lg border border-slate-200 bg-white text-xs font-bold tabular-nums text-[#071022]"
                              />
                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                                %
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleLockRate(m.id, m.rewardRatePercent)}
                              className={`h-9 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                isDirty
                                  ? 'bg-[#1D63ED] hover:bg-[#2E73F7] text-white'
                                  : 'bg-slate-100 hover:bg-[#071022] hover:text-white text-slate-700'
                              }`}
                            >
                              تثبيت النسبة
                            </button>

                            <span className="text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                              المثبتة حالياً: <strong>{m.rewardRatePercent}%</strong>
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-top text-xs font-semibold whitespace-nowrap">
                        <span
                          className={
                            m.status === 'نشط'
                              ? 'text-emerald-700'
                              : m.status === 'قيد المراجعة'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 align-top text-xs font-semibold whitespace-nowrap tabular-nums">
                        <span className={remaining.toneClass}>{remaining.label}</span>
                      </td>
                      <td className="py-3.5 pr-3 align-top text-left whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-3">
                          {m.status === 'منتهي الاشتراك' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRenewPlanId(m.planId);
                                setMerchantToRenew(m);
                              }}
                              className="text-xs font-semibold text-[#1D63ED] hover:underline cursor-pointer whitespace-nowrap"
                            >
                              تجديد الاشتراك
                            </button>
                          ) : m.status === 'قيد المراجعة' ? (
                            <button
                              type="button"
                              onClick={() => updateMerchantStatus(m.id, 'نشط')}
                              className="text-xs font-semibold text-[#1D63ED] hover:underline cursor-pointer whitespace-nowrap"
                            >
                              اعتماد النشاط التجاري
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => updateMerchantStatus(m.id, 'منتهي الاشتراك')}
                              className="text-xs font-medium text-slate-500 hover:text-rose-600 cursor-pointer whitespace-nowrap"
                            >
                              إنهاء الاشتراك
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setMerchantToDelete(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 border border-rose-200 hover:border-rose-600 text-rose-700 hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف النشاط</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Iraqi Subscription Plans Summary */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const planMerchants = activeMerchants.filter((m) => m.planId === plan.id);
          const subscribers = planMerchants.length;
          const revenue = planMerchants.reduce(
            (sum, m) => sum + calculateMonthlySubscriptionPrice(plan.id, getEffectiveBranchCount(m)),
            0
          );
          return (
            <div key={plan.id} className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#071022]">{plan.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{plan.maxBranches}</p>
                </div>
                <span className="text-xs font-semibold text-[#1D63ED] tabular-nums">
                  {subscribers} مشترك
                </span>
              </div>
              <p className="text-xl font-bold text-[#071022] tabular-nums mt-4">
                {plan.billingLabel}
              </p>
              <p className="text-xs text-slate-500 tabular-nums mt-1">
                الإيراد الشهري للباقة: {revenue.toLocaleString('en-US')} د.ع
              </p>
            </div>
          );
        })}
      </section>

      {/* Trend Chart + Recent Cafe Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-bold text-[#071022]">مؤشرات نمو المنصة في العراق</h3>
              <p className="text-xs text-slate-500 mt-0.5">النصف الثاني من عام 2026</p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F4F7FB]">
              {[
                {id: 'revenueIqd' as const, label: 'الإيرادات (د.ع)'},
                {id: 'transactions' as const, label: 'المعاملات'},
                {id: 'merchants' as const, label: 'الأنشطة التجارية'},
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartMetric(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    chartMetric === tab.id
                      ? 'bg-white text-[#071022] shadow-xs'
                      : 'text-slate-600 hover:text-[#071022]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <AreaTrendChart
            labels={ADMIN_MONTHLY_SERIES.map((d) => d.label)}
            values={chartSeries}
            unit={chartUnit}
            height={210}
          />
        </div>

        <div className="lg:col-span-4 bg-[#071022] text-white rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold">آخر حركة الأنشطة التجارية</h3>
            <p className="text-xs text-slate-400 mt-1">بغداد · أربيل · البصرة · النجف</p>

            <div className="mt-5 divide-y divide-white/10">
              {transactions.slice(0, 5).map((tx) => (
                <div
                  key={tx.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{tx.merchantName}</p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {tx.customerName} · {tx.type}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-blue-300 tabular-nums shrink-0">
                    {tx.time}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Rule 4: Super Admin Monitoring / QR Mismatch Alerts Log */}
      <QrMismatchAlertsPanel
        alerts={qrAlerts}
        showMerchantName
        title="سجل التنبيهات / المراقبة"
        subtitle="رصد حالات مسح رمز QR الخاص بفرع مختلف أو خارج النطاق الجغرافي بعد تأكيد الزبون «استمرار»."
        emptyMessage="لا توجد تنبيهات مراقبة مسجّلة حالياً."
      />

      {/* Supabase Connection Status Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                supabaseConnection.status === 'connected'
                  ? 'bg-emerald-50 text-emerald-600'
                  : supabaseConnection.status === 'error'
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-blue-50 text-[#1D63ED]'
              }`}
            >
              {supabaseConnection.status === 'connected' ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : supabaseConnection.status === 'error' ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <Database className="w-5 h-5" />
              )}
            </div>

            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-[#071022]">
                {supabaseConnection.status === 'connected'
                  ? 'المزامنة نشطة'
                  : supabaseConnection.status === 'error'
                    ? 'تعذرت المزامنة حالياً'
                    : 'جارٍ التحقق من الاتصال...'}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {supabaseConnection.message}
                {'lastCheckedAt' in supabaseConnection && supabaseConnection.lastCheckedAt
                  ? ` · آخر تحديث: ${supabaseConnection.lastCheckedAt}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {supabaseConnection.status === 'connected' && cafesEmpty && (
              <button
                type="button"
                disabled={isSyncingSupabase}
                onClick={() => void createDemoCafeInSupabase()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إنشاء نشاط تجاري تجريبي</span>
              </button>
            )}
            <button
              type="button"
              disabled={isSyncingSupabase}
              onClick={() => void refreshFromSupabase()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#071022] text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSupabase ? 'animate-spin' : ''}`} />
              <span>تحديث البيانات</span>
            </button>
          </div>
        </div>
      </section>

      {/* Add Cafe Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#040914]/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl p-6 animate-modal-enter shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-[#071022]">إضافة نشاط تجاري جديد</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddMerchant} className="space-y-4">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 leading-relaxed">
                  {formError}
                </div>
              )}
              <BusinessLogoPicker
                value={newLogoUrl}
                businessName={newName || 'نشاط تجاري جديد'}
                onChange={setNewLogoUrl}
              />
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  اسم النشاط التجاري
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثال: متجر بغداد"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">المحافظة</label>
                <select
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  {IRAQI_CITIES.map((city) => (
                    <option key={city}>{city}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">باقة الاشتراك الشهرية</label>
                <select
                  value={newPlanId}
                  onChange={(e) => setNewPlanId(e.target.value as SubscriptionPlanId)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  {SUBSCRIPTION_PLANS.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} — {plan.billingLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">عدد الفروع</label>
                  <input
                    type="number"
                    min="1"
                    max="25"
                    value={newBranches}
                    onChange={(e) => syncNewBranchCount(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    نسبة المكافأة (%)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    step="0.5"
                    value={newRatePercent}
                    onChange={(e) => setNewRatePercent(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Dynamic Branch Name Inputs */}
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#071022]">
                    أسماء الفروع ({newBranchNames.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const nextCount = newBranchNames.length + 1;
                      setNewBranches(String(nextCount));
                      setNewBranchNames((prev) => [...prev, `الفرع ${nextCount}`]);
                    }}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>إضافة فرع</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {newBranchNames.map((bName, idx) => (
                    <div key={`new-br-${idx}`} className="flex items-center gap-2">
                      <span className="w-5 text-center text-[11px] font-bold text-slate-500 tabular-nums shrink-0">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        required
                        value={bName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewBranchNames((prev) =>
                            prev.map((item, i) => (i === idx ? val : item))
                          );
                        }}
                        placeholder={idx === 0 ? 'مثال: الفرع الرئيسي' : `اسم الفرع ${idx + 1}`}
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-[#071022]"
                      />
                      {newBranchNames.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = newBranchNames.filter((_, i) => i !== idx);
                            setNewBranchNames(next);
                            setNewBranches(String(next.length));
                          }}
                          title="إزالة الفرع"
                          className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {newPlanId === 'vip' && (
                  <p className="text-[11px] font-semibold text-[#1D63ED] tabular-nums pt-0.5">
                    السعر الشهري المحسوب: {formatMonthlyBillingLabel('vip', newBranchNames.length)}
                    {newBranchNames.length > 1 && (
                      <span className="text-slate-500 font-normal">
                        {' '}
                        ({VIP_BASE_PRICE_IQD.toLocaleString('en-US')} + ({newBranchNames.length - 1}{' '}
                        × {VIP_EXTRA_BRANCH_PRICE_IQD.toLocaleString('en-US')}))
                      </span>
                    )}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  اسم صاحب النشاط التجاري
                </label>
                <input
                  type="text"
                  required
                  value={newContact}
                  onChange={(e) => setNewContact(e.target.value)}
                  placeholder="مثال: حسام العاني"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm"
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
                  value={newOwnerPhone}
                  onChange={(e) => {
                    setNewOwnerPhone(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="07701234567"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm text-left tabular-nums"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  11 رقماً بصيغة عراقية: <span dir="ltr" className="font-mono">077xxxxxxxx</span> /{' '}
                  <span dir="ltr" className="font-mono">078xxxxxxxx</span> /{' '}
                  <span dir="ltr" className="font-mono">075xxxxxxxx</span>
                </p>
              </div>
              <div className="pt-2 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-sm font-semibold cursor-pointer"
                >
                  حفظ وتثبيت النسبة
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setAddModalOpen(false);
                  }}
                  className="px-5 h-11 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Business Details Modal */}
      {detailsMerchant && (() => {
        const remaining = getRemainingDaysDisplay(
          detailsMerchant.subscriptionEndsAt,
          detailsMerchant.status
        );
        return (
          <BusinessDetailsModal
            merchant={detailsMerchant}
            branchesList={getBranchRecordsForMerchant(detailsMerchant.id)}
            remainingLabel={remaining.label}
            remainingToneClass={remaining.toneClass}
            onSaveDetails={updateMerchantDetails}
            onSaveGpsSettings={updateMerchantGpsSettings}
            canDownloadQr={isSuperAdmin}
            onOpenQrModal={(branchId) =>
              setQrModalState({merchantId: detailsMerchant.id, branchId: branchId ?? null})
            }
            onClose={() => setDetailsMerchantId(null)}
          />
        );
      })()}

      {/* Business Analytics Modal */}
      {analyticsMerchant && (
        <BusinessAnalyticsModal
          merchant={analyticsMerchant}
          customers={customers}
          transactions={transactions}
          vouchers={vouchers}
          onClose={() => setAnalyticsMerchant(null)}
        />
      )}

      {/* Renew Subscription Plan Picker Modal */}
      {merchantToRenew && (
        <div
          className="fixed inset-0 z-50 bg-[#071022]/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!isRenewingMerchant) setMerchantToRenew(null);
          }}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h3 className="text-base font-bold text-[#071022]">
                  تجديد الاشتراك — اختيار الباقة
                </h3>
                <p className="text-sm font-semibold text-[#1D63ED] truncate">
                  {merchantToRenew.name}
                </p>
              </div>
              <button
                type="button"
                disabled={isRenewingMerchant}
                onClick={() => setMerchantToRenew(null)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {SUBSCRIPTION_PLANS.map((plan) => {
                const isSelected = selectedRenewPlanId === plan.id;
                const renewBranchesCount = getEffectiveBranchCount(merchantToRenew);
                const durationLabel = plan.id === 'free_trial' ? '14 يوماً' : '30 يوماً';
                const computedPrice = calculateMonthlySubscriptionPrice(plan.id, renewBranchesCount);
                const priceSummary =
                  computedPrice === 0
                    ? `${durationLabel} · 0 د.ع`
                    : `${durationLabel} · ${renewBranchesCount} ${renewBranchesCount === 1 ? 'فرع' : 'فروع'} · ${computedPrice.toLocaleString('en-US')} د.ع / شهرياً`;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    disabled={isRenewingMerchant}
                    onClick={() => setSelectedRenewPlanId(plan.id)}
                    className={`w-full text-right rounded-xl border p-4 transition-all cursor-pointer flex items-start justify-between gap-3 ${
                      isSelected
                        ? 'border-[#1D63ED] bg-[#EEF4FF]/70 ring-2 ring-[#1D63ED]/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-bold text-[#071022]">
                        {plan.id === 'free_trial' ? 'الباقة المجانية التجريبية' : plan.name}
                      </p>
                      <p className="text-xs font-medium text-[#1D63ED] tabular-nums">
                        {priceSummary}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {plan.description}
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                        isSelected
                          ? 'border-[#1D63ED] bg-[#1D63ED] text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isRenewingMerchant}
                onClick={() => setMerchantToRenew(null)}
                className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isRenewingMerchant}
                onClick={() => {
                  const target = merchantToRenew;
                  const paymentMethod =
                    selectedRenewPlanId === 'free_trial'
                      ? 'تجديد إداري (مجانية)'
                      : 'زين كاش';
                  setIsRenewingMerchant(true);
                  void renewMerchantSubscription(
                    target.id,
                    selectedRenewPlanId,
                    paymentMethod
                  ).then((ok) => {
                    setIsRenewingMerchant(false);
                    if (ok) {
                      setMerchantToRenew(null);
                    }
                  });
                }}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isRenewingMerchant ? 'جارٍ التجديد...' : 'تأكيد التجديد'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Business Confirmation Modal */}
      {merchantToDelete && (
        <div
          className="fixed inset-0 z-50 bg-[#071022]/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!isDeletingMerchant) setMerchantToDelete(null);
          }}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div className="min-w-0 space-y-1">
                <h3 className="text-base font-bold text-[#071022]">
                  تأكيد حذف النشاط التجاري
                </h3>
                <p className="text-sm font-semibold text-rose-700 truncate">
                  {merchantToDelete.name}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed bg-rose-50/70 border border-rose-100 rounded-xl p-3.5">
              سيتم حذف هذا النشاط التجاري وجميع البيانات المرتبطة به نهائياً ولا يمكن التراجع
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isDeletingMerchant}
                onClick={() => setMerchantToDelete(null)}
                className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeletingMerchant}
                onClick={() => {
                  const target = merchantToDelete;
                  setIsDeletingMerchant(true);
                  void deleteMerchant(target.id).then((res) => {
                    setIsDeletingMerchant(false);
                    if (res.ok) {
                      setMerchantToDelete(null);
                      if (detailsMerchantId === target.id) setDetailsMerchantId(null);
                      if (analyticsMerchant?.id === target.id) setAnalyticsMerchant(null);
                    }
                  });
                }}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeletingMerchant ? 'جارٍ الحذف...' : 'تأكيد الحذف'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Business Created Success Modal with Immediate QR / PDF Access */}
      {creationSuccess && (
        <div
          className="fixed inset-0 z-50 bg-[#071022]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCreationSuccess(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-5 animate-modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#071022]">
                    تم إنشاء النشاط التجاري بنجاح
                  </h3>
                  <p className="text-sm font-semibold text-[#1D63ED] truncate mt-0.5">
                    {creationSuccess.merchant.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreationSuccess(null)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#F4F7FB] border border-slate-200/80 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#071022]">
                  رموز QR المولّدة تلقائياً ({creationSuccess.branches.length}{' '}
                  {creationSuccess.branches.length === 1 ? 'فرع' : 'فروع'})
                </span>
                <span className="text-[11px] font-medium text-emerald-700">
                  {creationSuccess.isSyncing ? 'جارٍ تثبيت المعرّف...' : 'جاهزة للطباعة'}
                </span>
              </div>
              <ul className="space-y-1.5">
                {creationSuccess.branches.map((br, idx) => (
                  <li
                    key={br.id}
                    className="flex items-center justify-between gap-2 bg-white rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#071022] truncate">
                      {idx + 1}. {br.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQrModalState({
                          merchantId: creationSuccess.merchant.id,
                          branchId: br.id,
                          fallbackMerchant: creationSuccess.merchant,
                          fallbackBranches: creationSuccess.branches,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[#1D63ED] hover:underline font-semibold text-[11px] shrink-0 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>معاينة</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() =>
                  setQrModalState({
                    merchantId: creationSuccess.merchant.id,
                    branchId: creationSuccess.branches[0]?.id ?? null,
                    fallbackMerchant: creationSuccess.merchant,
                    fallbackBranches: creationSuccess.branches,
                  })
                }
                className="flex-1 inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>باركود / PDF</span>
              </button>

              {creationSuccess.branches.length > 1 && (
                <button
                  type="button"
                  disabled={downloadingSuccessPdf}
                  onClick={() => {
                    setDownloadingSuccessPdf(true);
                    void downloadBranchQrPdf({
                      merchant: creationSuccess.merchant,
                      branches: creationSuccess.branches,
                      role: authUserProfile?.role,
                      userCafeId: authUserProfile?.cafeId,
                      mode: 'all',
                    }).then((res) => {
                      setDownloadingSuccessPdf(false);
                      if (res.ok) {
                        notify(
                          'تم تحميل جميع الفروع في ملف PDF واحد',
                          `${res.count} صفحات جاهزة للطباعة`,
                          'success'
                        );
                      } else {
                        notify('تعذر تحميل PDF', res.message, 'warning');
                      }
                    });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-[#071022] hover:bg-[#122952] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4 text-[#7EA9FB]" />
                  <span>{downloadingSuccessPdf ? 'جارٍ التجهيز...' : 'تحميل الكل PDF'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCreationSuccess(null)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#071022] cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Printable Branch QR / PDF Modal */}
      {qrModalState && (() => {
        const liveMerchant =
          merchants.find((m) => m.id === qrModalState.merchantId) ?? qrModalState.fallbackMerchant;
        if (!liveMerchant) return null;
        const storedBranches = getBranchRecordsForMerchant(liveMerchant.id);
        const liveBranches =
          storedBranches.length > 0
            ? storedBranches
            : qrModalState.fallbackBranches && qrModalState.fallbackBranches.length > 0
              ? qrModalState.fallbackBranches
              : Array.from(
                  {length: Math.max(1, Math.floor(liveMerchant.branches || 1))},
                  (_, idx) => {
                    const branchName = idx === 0 ? 'الفرع الرئيسي' : `الفرع ${idx + 1}`;
                    return {
                      id: `br-${liveMerchant.shortCode.toLowerCase()}-${idx + 1}`,
                      merchantId: liveMerchant.id,
                      name: branchName,
                      city: normalizeIraqiGovernorate(liveMerchant.city) || '',
                      cashierName:
                        idx === 0 ? 'حساب الكاشير الرئيسي' : `حساب كاشير فرع ${idx + 1}`,
                      qrPayload: '',
                      status: 'نشط' as const,
                      createdAt: liveMerchant.joinedAt || new Date().toISOString().slice(0, 10),
                    };
                  }
                );
        return (
          <BranchQrPdfModal
            merchant={liveMerchant}
            branches={liveBranches}
            initialBranchId={qrModalState.branchId}
            baseQrUrl={savedBaseQrUrl || undefined}
            viewerRole={authUserProfile?.role}
            viewerCafeId={authUserProfile?.cafeId}
            onNotify={notify}
            onClose={() => setQrModalState(null)}
          />
        );
      })()}
    </div>
  );
}
