import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  AlertCircle,
  Camera,
  CreditCard,
  Gift,
  LayoutDashboard,
  Lock,
  Phone,
  Plus,
  Smartphone,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {
  MERCHANT_DAILY_SERIES,
  POINT_VALUE_IQD,
  SUBSCRIPTION_PLANS,
  VOUCHER_TARGET_POINTS,
  VOUCHER_VALUE_IQD,
  calculateMonthlySubscriptionPrice,
  calculatePointsFromBill,
  calculateSpendForPointsIqd,
  formatMonthlyBillingLabel,
  getPlanById,
  getPresetImageForRewardTitle,
} from '../data/demoData';
import {DualBarChart} from '../components/Charts';
import {normalizeArabicDigits, normalizePositiveInt} from '../lib/supabaseDb';
import {MerchantClaimCodesSection} from '../components/MerchantClaimCodesSection';
import {MerchantBirthdaySection} from '../components/MerchantBirthdaySection';
import {MerchantRewardsCatalogSection} from '../components/MerchantRewardsCatalogSection';
import {MerchantBranchesSection} from '../components/MerchantBranchesSection';
import {MerchantCustomersSection} from '../components/MerchantCustomersSection';
import {MerchantStaffRolesSection} from '../components/MerchantStaffRolesSection';
import {QrMismatchAlertsPanel} from '../components/QrMismatchAlertsPanel';
import {RewardImagePicker} from '../components/RewardImagePicker';
import {SafeImage} from '../components/SafeImage';
import {AddCustomerModal} from '../components/AddCustomerModal';
import {BusinessLogo} from '../components/BusinessLogo';
import {BusinessLogoPicker} from '../components/BusinessLogoPicker';
import {OWNER_READONLY_MESSAGE} from '../lib/supabaseDb';
import {CustomerProfile, MerchantCampaign, RewardItem, SubscriptionPlanId} from '../types/wafr';

export function MerchantDashboardPage() {
  const {
    authUserProfile,
    merchants,
    customers,
    transactions,
    vouchers,
    qrAlerts,
    campaigns,
    merchantRules,
    updateMerchantRules,
    updateMerchantLogo,
    addMerchantReward,
    addCampaign,
    renewMerchantSubscription,
    setRoute,
    notify,
  } = useWafr();

  const isAdmin = authUserProfile?.role === 'admin';
  const isOwner = authUserProfile?.role === 'owner';
  const scopedCafeId = !isAdmin ? authUserProfile?.cafeId || null : null;
  const visibleMerchants = scopedCafeId
    ? merchants.filter((m) => m.id === scopedCafeId)
    : merchants;
  const visibleCustomers = scopedCafeId
    ? customers.filter((c) => !c.cafeId || c.cafeId === scopedCafeId)
    : customers;

  const [selectedMerchantId, setSelectedMerchantId] = useState(
    scopedCafeId || visibleMerchants[0]?.id || merchants[0]?.id || ''
  );
  const [previewExpired, setPreviewExpired] = useState(false);
  const [renewPlanId, setRenewPlanId] = useState<SubscriptionPlanId>('vip');
  const [merchantTab, setMerchantTab] = useState<'overview' | 'customers' | 'staff'>('overview');

  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [logoDraft, setLogoDraft] = useState<string | null>(null);
  const [logoSaving, setLogoSaving] = useState(false);
  const [addCustomerModalOpen, setAddCustomerModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile | null>(null);
  const [cmpTitle, setCmpTitle] = useState('');
  const [cmpType, setCmpType] = useState<MerchantCampaign['type']>('مضاعفة نقاط');
  const [cmpMultiplier, setCmpMultiplier] = useState('2× نقاط');
  const [cmpAudience, setCmpAudience] = useState('جميع الزبائن النشطين');
  const [cmpEndDate, setCmpEndDate] = useState('2027-02-28');

  const activeMerchant = scopedCafeId
    ? visibleMerchants[0]
    : visibleMerchants.find((m) => m.id === selectedMerchantId) ?? visibleMerchants[0];
  const activePlan = activeMerchant ? getPlanById(activeMerchant.planId) : SUBSCRIPTION_PLANS[0];
  const isExpiredView = previewExpired || activeMerchant?.status === 'منتهي الاشتراك';

  // New Reward modal state
  const [newRewardModalOpen, setNewRewardModalOpen] = useState(false);
  const newRewardBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!newRewardModalOpen) return;
    if (newRewardBodyRef.current) {
      newRewardBodyRef.current.scrollTop = 0;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewRewardModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [newRewardModalOpen]);
  const [newRewardTitle, setNewRewardTitle] = useState('');
  const [newRewardCategory, setNewRewardCategory] = useState<RewardItem['category']>('مشروبات');
  const [newRewardPoints, setNewRewardPoints] = useState('500');
  const [newRewardValueIqd, setNewRewardValueIqd] = useState('');
  const [newRewardDesc, setNewRewardDesc] = useState('');
  const [newRewardImage, setNewRewardImage] = useState(getPresetImageForRewardTitle('قهوة مجانية ☕') || '');
  const [newRewardImageCustom, setNewRewardImageCustom] = useState(false);
  const [newRewardSubmitting, setNewRewardSubmitting] = useState(false);
  const [newRewardError, setNewRewardError] = useState<string | null>(null);

  if (!activeMerchant) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <h2 className="text-lg font-bold text-[#071022]">
          {isAdmin ? 'لا توجد أنشطة تجارية مسجّلة بعد' : 'لم يتم العثور على النشاط التجاري المرتبط بحسابك'}
        </h2>
        <p className="text-sm text-slate-500">
          {isAdmin
            ? 'انتقل إلى لوحة المدير العام لإنشاء نشاط تجاري جديد والبدء بالإدارة.'
            : 'يرجى التواصل مع إدارة المنصة للتحقق من ربط حسابك بالنشاط التجاري.'}
        </p>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setRoute('admin')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold cursor-pointer"
          >
            الانتقال إلى لوحة المدير العام
          </button>
        )}
      </div>
    );
  }

  const handleCreateNewReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newRewardSubmitting) return;
    setNewRewardError(null);
    if (!newRewardTitle.trim()) {
      setNewRewardError('يرجى إدخال اسم المكافأة.');
      return;
    }
    const parsedPoints = normalizePositiveInt(newRewardPoints, 0);
    if (parsedPoints < 1) {
      setNewRewardError('يرجى إدخال عدد نقاط صحيح وموجب (أكبر من صفر).');
      return;
    }
    const parsedValue = newRewardValueIqd.trim() ? normalizePositiveInt(newRewardValueIqd, 0) : 0;

    setNewRewardSubmitting(true);
    try {
      const result = await addMerchantReward({
        merchantId: activeMerchant.id,
        title: newRewardTitle.trim(),
        description: newRewardDesc.trim(),
        category: newRewardCategory,
        pointsCost: parsedPoints,
        valueIqd: parsedValue > 0 ? parsedValue : parsedPoints * POINT_VALUE_IQD,
        isActive: true,
        imageUrl: newRewardImage,
      });
      if (!result.ok) {
        setNewRewardError(result.error || 'تعذر حفظ المكافأة حالياً. يرجى المحاولة مرة أخرى.');
        return;
      }
      setNewRewardTitle('');
      setNewRewardDesc('');
      setNewRewardPoints('500');
      setNewRewardValueIqd('');
      setNewRewardImage(getPresetImageForRewardTitle('قهوة مجانية ☕') || '');
      setNewRewardImageCustom(false);
      setNewRewardError(null);
      setNewRewardModalOpen(false);
    } finally {
      setNewRewardSubmitting(false);
    }
  };

  const totalIssued = MERCHANT_DAILY_SERIES.reduce((acc, d) => acc + d.issued, 0);
  const totalRedeemed = MERCHANT_DAILY_SERIES.reduce((acc, d) => acc + d.redeemed, 0);

  const merchantTransactions = transactions.filter((t) => t.merchantId === activeMerchant.id);
  const merchantRedeemedVouchersCount = vouchers.filter(
    (v) => v.merchantId === activeMerchant.id && v.status === 'تم الاستخدام'
  ).length;
  const merchantQrAlerts = qrAlerts.filter((a) => a.merchantId === activeMerchant.id);
  const topCustomer =
    [...visibleCustomers].sort((a, b) => (b.totalVisits || 0) - (a.totalVisits || 0))[0] || null;
  const totalMerchantPointsGranted = merchantTransactions
    .filter((t) => t.pointsDelta > 0)
    .reduce((sum, t) => sum + t.pointsDelta, 0);
  const estimatedProfitGrowthIqd = merchantTransactions
    .filter((t) => typeof t.amountIqd === 'number' && t.amountIqd > 0)
    .reduce((sum, t) => sum + (t.amountIqd || 0), 0);

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmpTitle.trim()) return;
    addCampaign({
      title: cmpTitle.trim(),
      type: cmpType,
      multiplier: cmpMultiplier.trim() || '2× نقاط',
      audience: cmpAudience,
      status: 'نشط',
      endDate: cmpEndDate,
    });
    setCmpTitle('');
    setCampaignModalOpen(false);
  };

  const handleRenew = (method: string) => {
    renewMerchantSubscription(activeMerchant.id, renewPlanId, method);
    setPreviewExpired(false);
  };

  return (
    <div className="space-y-6">
      {/* Page Heading & Cafe Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative shrink-0">
            <BusinessLogo
              src={activeMerchant.logoUrl}
              alt={activeMerchant.name}
              sizeClass="w-14 h-14"
              roundedClass="rounded-2xl"
              iconClass="w-6 h-6"
            />
            {(isAdmin || isOwner) && (
              <button
                type="button"
                onClick={() => {
                  setLogoDraft(activeMerchant.logoUrl || null);
                  setLogoModalOpen(true);
                }}
                title="تعديل شعار النشاط"
                aria-label="تعديل شعار النشاط"
                className="w-6 h-6 rounded-full bg-[#1D63ED] hover:bg-[#2E73F7] text-white border-2 border-white shadow-sm flex items-center justify-center absolute -bottom-1 -left-1 cursor-pointer"
              >
                <Camera className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold text-[#071022] truncate">
              {activeMerchant.name} — لوحة النشاط التجاري
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {activeMerchant.city} · {activeMerchant.branches}{' '}
              {activeMerchant.branches === 1 ? 'فرع' : 'فروع'} · {activePlan.name} (
              {formatMonthlyBillingLabel(activeMerchant.planId, activeMerchant.branches)})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && visibleMerchants.length > 1 && (
            <select
              value={activeMerchant.id}
              onChange={(e) => {
                const next = visibleMerchants.find((m) => m.id === e.target.value);
                setSelectedMerchantId(e.target.value);
                if (next) setRenewPlanId(next.planId);
                setPreviewExpired(false);
              }}
              aria-label="اختيار النشاط التجاري"
              className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#071022] cursor-pointer"
            >
              {visibleMerchants.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.city})
                </option>
              ))}
            </select>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setPreviewExpired((v) => !v)}
              className="px-3.5 h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#071022] transition-colors cursor-pointer whitespace-nowrap"
            >
              {isExpiredView ? 'العودة للوحة النشطة' : 'معاينة انتهاء الاشتراك'}
            </button>
          )}

          {!isExpiredView && (
            <>
              <button
                type="button"
                onClick={() => setAddCustomerModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg bg-[#071022] hover:bg-[#122952] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                <span>إضافة زبون جديد</span>
              </button>
              {(isAdmin || isOwner) && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoDraft(activeMerchant.logoUrl || null);
                    setLogoModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#071022] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Camera className="w-4 h-4 text-[#1D63ED]" />
                  <span>شعار النشاط</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setCampaignModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 h-10 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>إطلاق حملة جديدة</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Expired Subscription Renewal Screen */}
      {isExpiredView ? (
        <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="bg-[#071022] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl sm:text-2xl font-bold">انتهى اشتراك {activeMerchant.name}</h3>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed max-w-2xl">
                  يرجى تجديد الاشتراك الشهري عبر زين كاش أو كي كارد أو التواصل مع الإدارة
                </p>
                <p className="text-xs text-slate-400 mt-2 tabular-nums">
                  آخر تاريخ صلاحية: {activeMerchant.subscriptionEndsAt} · الباقة الحالية:{' '}
                  {activePlan.name} ({activePlan.billingLabel})
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div>
              <h4 className="text-base font-bold text-[#071022] mb-4">
                1. اختر باقة التجديد الشهرية (دينار عراقي)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 max-w-2xl gap-4">
                {SUBSCRIPTION_PLANS.map((plan) => {
                  const selected = renewPlanId === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setRenewPlanId(plan.id)}
                      className={`text-right rounded-xl p-5 border transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#1D63ED] bg-[#1D63ED]/5'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#071022]">{plan.name}</span>
                        <span className="text-xs text-slate-500">{plan.maxBranches}</span>
                      </div>
                      <p className="text-2xl font-bold text-[#1D63ED] tabular-nums mt-3">
                        {formatMonthlyBillingLabel(plan.id, activeMerchant.branches)}
                      </p>
                      <p className="text-xs text-slate-600 mt-2">{plan.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <h4 className="text-base font-bold text-[#071022] mb-4">
                2. اختر طريقة الدفع المحلية لتفعيل الاشتراك فوراً (تجريبي)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => handleRenew('زين كاش (ZainCash)')}
                  className="flex items-center justify-center gap-2.5 h-12 rounded-xl bg-[#071022] hover:bg-[#0F2144] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-[#7EA9FB]" />
                  <span>تجديد عبر زين كاش</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRenew('كي كارد (QiCard)')}
                  className="flex items-center justify-center gap-2.5 h-12 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>تجديد عبر كي كارد</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    notify(
                      'تم إرسال إشعار للإدارة',
                      'فريق وفر يتواصل وياك على رقمك لتأكيد التجديد',
                      'info'
                    )
                  }
                  className="flex items-center justify-center gap-2.5 h-12 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#071022] text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Phone className="w-4 h-4 text-[#1D63ED]" />
                  <span>التواصل مع الإدارة</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Merchant Dashboard Tabs */}
          <div
            role="tablist"
            aria-label="أقسام لوحة التاجر"
            className="flex items-center gap-2 border-b border-slate-200 pb-px overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={merchantTab === 'overview'}
              onClick={() => setMerchantTab('overview')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                merchantTab === 'overview'
                  ? 'border-[#1D63ED] text-[#1D63ED]'
                  : 'border-transparent text-slate-500 hover:text-[#071022]'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>نظرة عامة والإدارة</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={merchantTab === 'customers'}
              onClick={() => setMerchantTab('customers')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                merchantTab === 'customers'
                  ? 'border-[#1D63ED] text-[#1D63ED]'
                  : 'border-transparent text-slate-500 hover:text-[#071022]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>الزبائن والإشعارات ({visibleCustomers.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={merchantTab === 'staff'}
              onClick={() => setMerchantTab('staff')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                merchantTab === 'staff'
                  ? 'border-[#1D63ED] text-[#1D63ED]'
                  : 'border-transparent text-slate-500 hover:text-[#071022]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>الموظفين والأدوار والصلاحيات</span>
            </button>
          </div>

          {merchantTab === 'staff' ? (
            <MerchantStaffRolesSection merchant={activeMerchant} />
          ) : merchantTab === 'customers' ? (
            <MerchantCustomersSection merchant={activeMerchant} />
          ) : (
            <>
              {/* Rule 1: Owner Read-Only Analytics Banner & Summary */}
          {isOwner && (
            <section className="space-y-4">
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 flex items-center gap-3 text-xs sm:text-sm font-semibold text-amber-900">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="leading-relaxed">
                  وضع صاحب النشاط: قراءة وتحليل فقط — {OWNER_READONLY_MESSAGE}
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-[11px] text-slate-500">الزبون الأكثر زيارة</p>
                  <p className="text-sm sm:text-base font-bold text-[#071022] mt-1.5 truncate">
                    {topCustomer ? topCustomer.name : '—'}
                  </p>
                  <p className="text-[11px] text-[#1D63ED] tabular-nums mt-0.5">
                    {topCustomer ? `${topCustomer.totalVisits.toLocaleString('en-US')} زيارة` : 'لا توجد زيارات بعد'}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-[11px] text-slate-500">إجمالي النقاط الممنوحة</p>
                  <p className="text-lg font-bold text-[#071022] tabular-nums mt-1.5">
                    {totalMerchantPointsGranted.toLocaleString('en-US')}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                    من {merchantTransactions.length.toLocaleString('en-US')} عملية مسجّلة
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-[11px] text-slate-500">القسائم المصروفة</p>
                  <p className="text-lg font-bold text-emerald-700 tabular-nums mt-1.5">
                    {merchantRedeemedVouchersCount.toLocaleString('en-US')}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">عبر حاسبة الكاشير</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-[11px] text-slate-500">نمو المبيعات والأرباح</p>
                  <p className="text-lg font-bold text-[#1D63ED] tabular-nums mt-1.5">
                    {estimatedProfitGrowthIqd.toLocaleString('en-US')} د.ع
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">مجموع الفواتير المسجّلة</p>
                </div>
              </div>
            </section>
          )}

          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'نقاط ممنوحة (آخر 7 أيام)',
                value: totalIssued.toLocaleString('en-US'),
                delta: '+18.4% مقارنة بالأسبوع الماضي',
              },
              {
                label: 'نقاط مستبدلة (آخر 7 أيام)',
                value: totalRedeemed.toLocaleString('en-US'),
                delta: `معدل استبدال ${activeMerchant.redemptionRate}%`,
              },
              {
                label: 'الزبائن النشطون',
                value: activeMerchant.activeMembers.toLocaleString('en-US'),
                delta: '+620 زبون جديد هذا الشهر',
              },
              {
                label: 'الاشتراك الشهري الحالي',
                value: `${calculateMonthlySubscriptionPrice(activeMerchant.planId, activeMerchant.branches).toLocaleString('en-US')} د.ع`,
                delta: `${activePlan.name} · ينتهي ${activeMerchant.subscriptionEndsAt}`,
              },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white rounded-2xl border border-slate-200 p-5">
                <p className="text-xs text-slate-500">{kpi.label}</p>
                <p className="text-xl sm:text-2xl font-bold text-[#071022] tabular-nums mt-2">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-slate-500 mt-1.5">{kpi.delta}</p>
              </div>
            ))}
          </div>

          {/* Main Analytics Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#071022]">نشاط النقاط اليومي</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    مقارنة النقاط الممنوحة بالنقاط المستبدلة خلال الأيام السبعة الماضية
                  </p>
                </div>
                {!isOwner && (
                  <button
                    type="button"
                    onClick={() => setRoute('employee')}
                    className="text-xs font-semibold text-[#1D63ED] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    فتح نقطة البيع
                  </button>
                )}
              </div>
              <DualBarChart
                data={MERCHANT_DAILY_SERIES.map((d) => ({
                  label: d.label,
                  primary: d.issued,
                  secondary: d.redeemed,
                }))}
                primaryLabel="نقاط ممنوحة"
                secondaryLabel="نقاط مستبدلة"
                height={230}
              />
            </div>

            {/* Read-Only Locked Reward Rate Card (Controlled Exclusively by Super Admin) */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="rounded-xl bg-[#071022] text-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7EA9FB]">
                      <Lock className="w-3.5 h-3.5" />
                      <span>مقفولة · قراءة فقط</span>
                    </span>
                    <span className="text-[11px] text-slate-400">إدارة منصة وفر</span>
                  </div>

                  <p className="text-2xl font-bold tabular-nums">
                    نسبة المكافأة المثبتة: {activeMerchant.rewardRatePercent}%
                  </p>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    يتم تحديد وتثبيت هذه النسبة من قِبل إدارة منصة وفر ولا يمكن تعديلها من حساب
                    النشاط التجاري.
                  </p>
                </div>

                {/* Auto-calculated read-only formula summary */}
                <dl className="divide-y divide-slate-100 text-xs">
                  <div className="py-2.5 flex items-center justify-between">
                    <dt className="text-slate-500">فاتورة 10,000 د.ع تمنح</dt>
                    <dd className="font-bold text-[#071022] tabular-nums">
                      {calculatePointsFromBill(10000, activeMerchant.rewardRatePercent)} نقطة
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <dt className="text-slate-500">قيمة كل نقطة</dt>
                    <dd className="font-bold text-[#071022] tabular-nums">{POINT_VALUE_IQD} د.ع</dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <dt className="text-slate-500">الاستبدال عند {VOUCHER_TARGET_POINTS} نقطة</dt>
                    <dd className="font-bold text-[#1D63ED] tabular-nums">
                      قسيمة {VOUCHER_VALUE_IQD.toLocaleString('en-US')} د.ع
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <dt className="text-slate-500">مجموع الطلبات للقسيمة</dt>
                    <dd className="font-bold text-[#071022] tabular-nums">
                      {calculateSpendForPointsIqd(
                        VOUCHER_TARGET_POINTS,
                        activeMerchant.rewardRatePercent
                      ).toLocaleString('en-US')}{' '}
                      د.ع
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                {[
                  {
                    key: 'stampSystemEnabled' as const,
                    title: 'تفعيل بطاقات الأختام',
                    value: merchantRules.stampSystemEnabled,
                  },
                  {
                    key: 'autoTierUpgrade' as const,
                    title: 'ترقية تلقائية للمستوى',
                    value: merchantRules.autoTierUpgrade,
                  },
                ].map((toggle) => (
                  <div key={toggle.key} className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[#071022]">{toggle.title}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={toggle.value}
                      onClick={() => updateMerchantRules({[toggle.key]: !toggle.value})}
                      className={`w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
                        toggle.value ? 'bg-[#1D63ED] justify-start' : 'bg-slate-200 justify-end'
                      }`}
                    >
                      <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Merchant Reward Customization Section (Rate % Remains Locked) */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#071022] text-white flex items-center justify-center shrink-0">
                    <Gift className="w-4.5 h-4.5 text-[#7EA9FB]" />
                  </span>
                  <h3 className="text-lg font-bold text-[#071022]">إدارة المكافآت</h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  يمكنك تغيير نوع المكافأة المعروضة لزبائنك بما يناسب مشروعك، بينما تبقى نسبة الكاش
                  باك (%) مثبتة من قِبل الإدارة.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F4F7FB] border border-slate-200 text-xs font-semibold text-[#071022] tabular-nums">
                  <Lock className="w-3.5 h-3.5 text-[#1D63ED]" />
                  <span>نسبة الكاش باك المثبتة: {activeMerchant.rewardRatePercent}% (إدارة وفر)</span>
                </div>
              </div>
            </div>

            {/* Unified Rewards Management (Primary Reward + Multi-Reward Catalog) */}
            <MerchantRewardsCatalogSection merchant={activeMerchant} />
          </section>

          {/* One-Time Cashier Claim Codes Generator */}
          <MerchantClaimCodesSection merchant={activeMerchant} />

          {/* Birthday Reward Settings & Today's Birthdays Alert */}
          <MerchantBirthdaySection merchant={activeMerchant} />

          {/* Campaigns & Branch Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-[#071022]">الحملات والعروض</h3>
                <span className="text-xs text-slate-500 tabular-nums">{campaigns.length} حملات</span>
              </div>

              <div className="divide-y divide-slate-100">
                {campaigns.map((cmp) => (
                  <div
                    key={cmp.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#071022]">{cmp.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {cmp.type} · {cmp.multiplier} · {cmp.audience}
                      </p>
                    </div>
                    <div className="text-left shrink-0">
                      <p
                        className={`text-xs font-semibold ${
                          cmp.status === 'نشط' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {cmp.status}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {cmp.redemptions.toLocaleString('en-US')} استخدام
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <MerchantBranchesSection
              merchant={activeMerchant}
              viewerRole={authUserProfile?.role}
              viewerCafeId={authUserProfile?.cafeId}
              onNotify={notify}
            />
          </div>

          {/* Rule 4: Results & Analysis — Read-Only Cross-Branch QR Alerts */}
          <QrMismatchAlertsPanel
            alerts={merchantQrAlerts}
            title="النتائج والتحليل — سجل تنبيهات الفروع (QR)"
            subtitle="توثيق تلقائي لحالات مسح رمز QR من فرع مختلف أو خارج النطاق الجغرافي بعد ضغط الزبون على «استمرار»."
            emptyMessage="لا توجد تنبيهات مسح QR خارج الفرع لهذا النشاط التجاري."
          />

          {/* Top Loyal Customers Table */}
          <section className="bg-white rounded-2xl border border-slate-200 p-6 overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-[#071022]">أبرز الزبائن الدائمين</h3>
                <span className="text-xs text-slate-500">اضغط على أي زبون لعرض التفاصيل</span>
              </div>
              <button
                type="button"
                onClick={() => setAddCustomerModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>إضافة زبون جديد</span>
              </button>
            </div>

            <table className="w-full text-sm min-w-[600px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 text-right font-medium">الزبون</th>
                  <th className="py-2.5 text-right font-medium">المستوى</th>
                  <th className="py-2.5 text-right font-medium">الزيارات</th>
                  <th className="py-2.5 text-right font-medium">الرصيد الحالي</th>
                  <th className="py-2.5 text-left font-medium">الفرع المفضل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...visibleCustomers]
                  .sort((a, b) => b.points - a.points)
                  .map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCustomer(c)}
                      className="hover:bg-[#F4F7FB] transition-colors cursor-pointer"
                    >
                      <td className="py-3">
                        <p className="font-semibold text-[#071022]">{c.name}</p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums" dir="ltr">
                          {c.phone}
                        </p>
                      </td>
                      <td className="py-3 text-xs font-medium text-[#1D63ED]">{c.tier}</td>
                      <td className="py-3 tabular-nums text-slate-700">{c.totalVisits}</td>
                      <td className="py-3 tabular-nums font-semibold text-[#071022]">
                        {c.points.toLocaleString('en-US')} نقطة
                      </td>
                      <td className="py-3 text-left text-xs text-slate-600">{c.favoriteBranch}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>
            </>
          )}
        </>
      )}

      {/* New Reward Modal (Portal rendered with pinned header/footer and internal scroll) */}
      {newRewardModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`إضافة مكافأة جديدة لـ ${activeMerchant.name}`}
            className="fixed inset-0 z-[120] bg-[#040914]/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6"
            onClick={() => setNewRewardModalOpen(false)}
          >
            <div
              className="w-full sm:max-w-2xl max-h-[88dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-modal-enter"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 flex items-center justify-between gap-3 px-5 pt-4 pb-3.5 border-b border-slate-100 bg-white">
                <div>
                  <h3 className="text-lg font-bold text-[#071022]">
                    إضافة مكافأة جديدة لـ {activeMerchant.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    اختر اسماً وصورة للمكافأة لتظهر مباشرة في كتالوج الزبائن
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewRewardModalOpen(false)}
                  className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="إغلاق"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleCreateNewReward(e)}
                className="flex flex-col flex-1 min-h-0"
              >
                <div
                  ref={newRewardBodyRef}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-5"
                >
                  {newRewardError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                      {newRewardError}
                    </div>
                  )}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                <div className="sm:col-span-5 aspect-[4/3] rounded-xl overflow-hidden bg-[#071022]">
                  <SafeImage
                    src={newRewardImage}
                    alt={newRewardTitle || 'معاينة المكافأة'}
                    fallbackLabel={newRewardTitle || 'معاينة المكافأة الجديدة'}
                    fallbackIcon="gift"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-7 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      اسم المكافأة
                    </label>
                    <input
                      type="text"
                      required
                      value={newRewardTitle}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewRewardTitle(val);
                        if (!newRewardImageCustom) {
                          const match = getPresetImageForRewardTitle(val);
                          if (match) setNewRewardImage(match);
                        }
                      }}
                      placeholder="مثال: أركيلة فاخرة + شاي"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        الفئة
                      </label>
                      <select
                        value={newRewardCategory}
                        onChange={(e) =>
                          setNewRewardCategory(e.target.value as RewardItem['category'])
                        }
                        className="w-full h-10 px-2 rounded-lg border border-slate-200 text-xs bg-white"
                      >
                        <option value="مشروبات">مشروبات</option>
                        <option value="مأكولات">مأكولات</option>
                        <option value="خصومات">خصومات</option>
                        <option value="خدمات">خدمات</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        التكلفة (نقطة)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={newRewardPoints}
                        onChange={(e) => {
                          setNewRewardPoints(normalizeArabicDigits(e.target.value));
                          if (newRewardError) setNewRewardError(null);
                        }}
                        className="w-full h-10 px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        قيمة الخصم (د.ع) — اختياري
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={newRewardValueIqd}
                        onChange={(e) => setNewRewardValueIqd(normalizeArabicDigits(e.target.value))}
                        placeholder={String(
                          (normalizePositiveInt(newRewardPoints, 0) || 500) * POINT_VALUE_IQD
                        )}
                        className="w-full h-10 px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      وصف مختصر (اختياري)
                    </label>
                    <input
                      type="text"
                      value={newRewardDesc}
                      onChange={(e) => setNewRewardDesc(e.target.value)}
                      placeholder="صالح يومياً في جميع فروع النشاط التجاري"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <p className="text-xs font-bold text-[#071022] mb-2">صورة المكافأة</p>
                <RewardImagePicker
                  imageUrl={newRewardImage}
                  isCustom={newRewardImageCustom}
                  previewTitle={newRewardTitle || 'المكافأة الجديدة'}
                  onChange={(url, custom) => {
                    setNewRewardImage(url);
                    setNewRewardImageCustom(custom);
                  }}
                  onPresetClick={(preset) => {
                    setNewRewardImage(preset.imageUrl);
                    setNewRewardImageCustom(false);
                    if (!newRewardTitle.trim()) {
                      setNewRewardTitle(preset.rewardTitle);
                    }
                  }}
                  defaultImageUrl=""
                />
              </div>

                </div>

                <div className="shrink-0 px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 bg-white flex gap-2">
                  <button
                    type="submit"
                    disabled={newRewardSubmitting}
                    className="flex-1 h-11 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {newRewardSubmitting ? 'جارٍ الحفظ...' : 'حفظ وإضافة للكتالوج'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewRewardModalOpen(false)}
                    className="px-5 h-11 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* New Campaign Modal */}
      {campaignModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#040914]/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCampaignModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-6 animate-modal-enter shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-[#071022]">إطلاق حملة ولاء جديدة</h3>
              <button
                type="button"
                onClick={() => setCampaignModalOpen(false)}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCampaign} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">عنوان الحملة</label>
                <input
                  type="text"
                  required
                  value={cmpTitle}
                  onChange={(e) => setCmpTitle(e.target.value)}
                  placeholder="مثال: نقاط مضاعفة في جمعة المنصور"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">النوع</label>
                  <select
                    value={cmpType}
                    onChange={(e) => setCmpType(e.target.value as MerchantCampaign['type'])}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    <option value="مضاعفة نقاط">مضاعفة نقاط</option>
                    <option value="ختم إضافي">ختم إضافي</option>
                    <option value="قسيمة موسمية">قسيمة موسمية</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">الميزة</label>
                  <input
                    type="text"
                    value={cmpMultiplier}
                    onChange={(e) => setCmpMultiplier(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">الفئة المستهدفة</label>
                <select
                  value={cmpAudience}
                  onChange={(e) => setCmpAudience(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  <option>جميع الزبائن النشطين</option>
                  <option>أعضاء المستوى الذهبي والبلاتيني</option>
                  <option>الزبائن الجدد</option>
                  <option>الزبائن الغائبين منذ 30 يوماً</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">تاريخ الانتهاء</label>
                <input
                  type="date"
                  value={cmpEndDate}
                  onChange={(e) => setCmpEndDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-200 text-sm tabular-nums"
                />
              </div>
              <div className="pt-2 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 h-11 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-sm font-semibold cursor-pointer"
                >
                  نشر الحملة
                </button>
                <button
                  type="button"
                  onClick={() => setCampaignModalOpen(false)}
                  className="px-5 h-11 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Detail Modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 bg-[#040914]/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedCustomer(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-6 animate-modal-enter shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-[#071022]">{selectedCustomer.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  المستوى {selectedCustomer.tier} · {selectedCustomer.memberCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 mb-5">
              <div className="p-3.5 rounded-xl bg-[#F4F7FB]">
                <p className="text-[11px] text-slate-500">الرصيد الحالي</p>
                <p className="text-xl font-bold tabular-nums text-[#071022] mt-1">
                  {selectedCustomer.points.toLocaleString('en-US')}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F4F7FB]">
                <p className="text-[11px] text-slate-500">إجمالي الزيارات</p>
                <p className="text-xl font-bold tabular-nums text-[#071022] mt-1">
                  {selectedCustomer.totalVisits}
                </p>
              </div>
            </div>
            <p className="text-xs font-semibold text-slate-600 mb-2">آخر العمليات</p>
            <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
              {transactions
                .filter((t) => t.customerId === selectedCustomer.id)
                .slice(0, 4)
                .map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-700">
                      {t.type} — {t.date}
                    </span>
                    <span className="font-semibold tabular-nums" dir="ltr">
                      {t.pointsDelta >= 0 ? `+${t.pointsDelta}` : t.pointsDelta}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      <AddCustomerModal
        open={addCustomerModalOpen}
        onClose={() => setAddCustomerModalOpen(false)}
        cafeId={activeMerchant.id}
        cafeName={activeMerchant.name}
      />
      {logoModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#040914]/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setLogoModalOpen(false)}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-5 animate-modal-enter"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#071022]">شعار النشاط التجاري</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{activeMerchant.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setLogoModalOpen(false)}
                  className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <BusinessLogoPicker
                value={logoDraft}
                businessName={activeMerchant.name}
                cafeIdHint={activeMerchant.id}
                onChange={setLogoDraft}
              />

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={logoSaving}
                  onClick={async () => {
                    setLogoSaving(true);
                    try {
                      const res = await updateMerchantLogo(activeMerchant.id, logoDraft);
                      if (res.ok) setLogoModalOpen(false);
                    } finally {
                      setLogoSaving(false);
                    }
                  }}
                  className="h-10 px-5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {logoSaving ? 'جارٍ الحفظ...' : 'حفظ الشعار'}
                </button>
                <button
                  type="button"
                  disabled={logoSaving}
                  onClick={() => setLogoModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#071022] cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
