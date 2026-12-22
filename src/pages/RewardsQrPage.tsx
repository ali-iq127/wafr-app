import {useEffect, useState} from 'react';
import {ArrowRight, Check, Copy, QrCode, RefreshCw, Store, Sun, X} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {QrMatrix} from '../components/QrMatrix';
import {SafeImage} from '../components/SafeImage';
import {CustomerAuthView} from '../components/CustomerAuthView';
import {VOUCHER_TARGET_POINTS} from '../data/demoData';
import {getUnifiedCafeRewards} from '../lib/supabaseDb';
import {ActiveVoucher, RewardCategory} from '../types/wafr';

const BASE_CATEGORIES: RewardCategory[] = [
  'الكل',
  'مشروبات',
  'مأكولات',
  'خصومات',
  'خدمات',
  'أخرى',
];

export function RewardsQrPage() {
  const {
    customerAuthProfile,
    selectedCustomerCafeId,
    setSelectedCustomerCafeId,
    getCustomerRecordForCafe,
    getCustomerVouchersForCafe,
    merchants,
    rewards,
    rewardsRefreshing,
    lastRewardsSyncError,
    refreshRewards,
    rewardsSubView: view,
    setRewardsSubView: setView,
    redeemReward,
    redeemMerchantPointsVoucher,
    setRoute,
    notify,
  } = useWafr();

  const [category, setCategory] = useState<RewardCategory>('الكل');
  const [activePass, setActivePass] = useState<ActiveVoucher | null>(null);
  const [boostBrightness, setBoostBrightness] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(180);

  const normalizedSelectedId = selectedCustomerCafeId?.trim().toLowerCase() || '';
  const selectedCafe = normalizedSelectedId
    ? merchants.find((m) => m.id.trim().toLowerCase() === normalizedSelectedId) ?? null
    : null;
  const selectedCafeId = selectedCafe?.id ?? null;

  useEffect(() => {
    if (!selectedCafeId) return;
    setCategory('الكل');
    void refreshRewards(selectedCafeId, {forceRemote: true});
  }, [refreshRewards, selectedCafeId]);

  useEffect(() => {
    if (view !== 'myqr' && !activePass) return;
    const id = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 180 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [activePass, view]);

  const cafeRewardsResult = selectedCafe
    ? getUnifiedCafeRewards(rewards, selectedCafe, VOUCHER_TARGET_POINTS)
    : null;
  const debugSignature = cafeRewardsResult
    ? `${selectedCafe?.id}|${category}|${cafeRewardsResult.rawCount}|${cafeRewardsResult.mergedEntries
        .map(({reward, source}) => `${source}:${reward.id}`)
        .join(',')}`
    : '';

  useEffect(() => {
    if (!selectedCafe || !cafeRewardsResult) return;
    console.info('[WAFR Rewards Debug][RewardsQrPage]', {
      cafeId: selectedCafe.id,
      cafeName: selectedCafe.name,
      rawCount: cafeRewardsResult.rawCount,
      businessCount: cafeRewardsResult.matchedBusinessRewards.length,
      activeCount: cafeRewardsResult.activeRewards.length,
      catalogCount: cafeRewardsResult.catalogCount,
      primaryCount: cafeRewardsResult.primaryCount,
      mergedCount: cafeRewardsResult.mergedCount,
      category,
      items: cafeRewardsResult.mergedEntries.map(({reward, source}) => ({
        id: reward.id,
        title: reward.title,
        source,
        branchId: reward.branchId ?? null,
        category: reward.category,
        isActive: reward.isActive,
      })),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debugSignature]);

  if (!customerAuthProfile) {
    return <CustomerAuthView />;
  }

  if (!selectedCafe) {
    const activeMerchants = merchants.filter((m) => m.status === 'نشط');
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 text-center space-y-5 max-w-lg mx-auto my-6">
        <span className="w-14 h-14 rounded-2xl bg-[#EEF4FF] text-[#1D63ED] flex items-center justify-center mx-auto">
          <Store className="w-7 h-7" />
        </span>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-[#071022]">اختر نشاطاً تجارياً أولاً</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            اختر النشاط التجاري لعرض مكافآته ورمز QR الخاص به مباشرةً.
          </p>
        </div>
        {activeMerchants.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-right">
            {activeMerchants.slice(0, 6).map((merchant) => (
              <button
                key={merchant.id}
                type="button"
                onClick={() => setSelectedCustomerCafeId(merchant.id)}
                className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl bg-[#F4F7FB] hover:bg-[#EEF4FF] border border-slate-200 hover:border-[#1D63ED]/40 text-xs font-bold text-[#071022] transition-colors cursor-pointer"
              >
                <span className="truncate">{merchant.name}</span>
                <span className="text-[#1D63ED] shrink-0">عرض</span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setRoute('customer')}
          className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-bold cursor-pointer transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة لقائمة الأنشطة التجارية</span>
        </button>
      </div>
    );
  }

  const cafeCustomer = getCustomerRecordForCafe(selectedCafe.id);
  const cafePoints = Number(cafeCustomer?.points ?? 0) || 0;
  const cafeMemberCode =
    cafeCustomer?.memberCode ||
    `WFR-${(selectedCafe.shortCode || 'USR').slice(0, 3)}-${(customerAuthProfile.phone || customerAuthProfile.id).slice(-4).toUpperCase()}`;
  const cafeVouchers = getCustomerVouchersForCafe(selectedCafe.id);
  const resolvedRewardsResult =
    cafeRewardsResult ?? getUnifiedCafeRewards(rewards, selectedCafe, VOUCHER_TARGET_POINTS);
  const {
    rawCount,
    matchedBusinessRewards,
    activeRewards,
    mergedEntries,
    mergedRewards: cafeRewards,
    sourceById,
    catalogCount,
    primaryCount,
    mergedCount,
    primaryGoalReward,
  } = resolvedRewardsResult;
  const businessCount = matchedBusinessRewards.length;
  const activeCount = activeRewards.length;

  const extraCategories = Array.from(
    new Set(
      cafeRewards
        .map((r) => String(r.category || '').trim())
        .filter((cat) => Boolean(cat) && !BASE_CATEGORIES.includes(cat))
    )
  );
  const availableCategories: RewardCategory[] = [...BASE_CATEGORIES, ...extraCategories];

  const formattedTimer = `${String(Math.floor(countdown / 60)).padStart(2, '0')}:${String(
    countdown % 60
  ).padStart(2, '0')}`;

  const normalizedCategory = String(category || 'الكل').trim().toLowerCase();
  const isAllCategory =
    !normalizedCategory || normalizedCategory === 'الكل' || normalizedCategory === 'all';

  const filteredRewards = isAllCategory
    ? cafeRewards
    : cafeRewards.filter((r) => {
        const rewardCategory = String(r.category || '').trim().toLowerCase();
        if (!rewardCategory) return normalizedCategory === 'أخرى';
        return rewardCategory === normalizedCategory;
      });

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(text);
      notify(`تم نسخ ${label}`, text, 'info');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      notify(label, text, 'info');
    }
  };

  const handleRedeem = async (rewardId: string) => {
    const voucher = rewardId.startsWith('primary-goal:')
      ? await redeemMerchantPointsVoucher(selectedCafe.id)
      : await redeemReward(rewardId, selectedCafe.id);
    if (voucher) {
      setCountdown(180);
      setActivePass(voucher);
    }
  };

  return (
    <div className="space-y-6 pb-24 md:pb-6">
      <button
        type="button"
        onClick={() => {
          setSelectedCustomerCafeId(null);
          setRoute('customer');
        }}
        className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white hover:bg-[#EEF4FF] border border-slate-200 hover:border-[#1D63ED]/40 text-[#071022] hover:text-[#1D63ED] text-xs font-bold transition-colors cursor-pointer"
      >
        <ArrowRight className="w-4 h-4" />
        <span>العودة لقائمة الأنشطة التجارية</span>
      </button>

      {/* Header & Main Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#071022]">
            مكافآت وقسائم {selectedCafe.name}
          </h2>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            رصيدك في هذا النشاط فقط:{' '}
            <strong className="text-[#071022]">{cafePoints.toLocaleString('en-US')}</strong> نقطة ·{' '}
            {cafeVouchers.filter((v) => v.status === 'جاهز للاستخدام').length} قسائم جاهزة
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            disabled={rewardsRefreshing}
            onClick={() => {
              setCategory('الكل');
              void refreshRewards(selectedCafe.id, {
                forceRemote: true,
                bypassCache: true,
                notifyOnSuccess: true,
              });
            }}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-xl bg-white hover:bg-[#EEF4FF] border border-slate-200 hover:border-[#1D63ED]/40 text-[#071022] hover:text-[#1D63ED] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rewardsRefreshing ? 'animate-spin' : ''}`} />
            <span>{rewardsRefreshing ? 'جارٍ المزامنة...' : 'إعادة مزامنة'}</span>
          </button>

          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200 w-full sm:w-fit">
            {[
              {id: 'catalog' as const, label: 'المكافآت'},
              {id: 'myqr' as const, label: 'بطاقة QR'},
              {id: 'vouchers' as const, label: 'قسائمي'},
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={`px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center ${
                  view === tab.id ? 'bg-[#071022] text-white' : 'text-slate-600 hover:text-[#071022]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Rewards Catalog */}
      {view === 'catalog' && (
        <div className="block w-full space-y-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  category === cat
                    ? 'bg-[#1D63ED] text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-[#071022]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {lastRewardsSyncError && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-1"
            >
              <p className="font-bold">تعذر تحديث المكافآت من الخادم — تم الاحتفاظ بالقائمة الحالية</p>
              <p className="font-mono text-[11px] text-amber-800 break-all" dir="ltr">
                {lastRewardsSyncError}
              </p>
            </div>
          )}

          {filteredRewards.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                {rewardsRefreshing
                  ? `جارٍ تحميل مكافآت ${selectedCafe.name}...`
                  : isAllCategory
                    ? `لا توجد مكافآت مفعّلة حالياً لدى ${selectedCafe.name}.`
                    : `لا توجد مكافآت مفعّلة حالياً في تصنيف "${category}" لدى ${selectedCafe.name}.`}
              </p>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                {!isAllCategory && (
                  <button
                    type="button"
                    onClick={() => setCategory('الكل')}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold cursor-pointer"
                  >
                    عرض الكل ({cafeRewards.length})
                  </button>
                )}
                <button
                  type="button"
                  disabled={rewardsRefreshing}
                  onClick={() => {
                    setCategory('الكل');
                    void refreshRewards(selectedCafe.id, {
                      forceRemote: true,
                      bypassCache: true,
                      notifyOnSuccess: true,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#1D63ED] text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${rewardsRefreshing ? 'animate-spin' : ''}`} />
                  <span>إعادة مزامنة الآن</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredRewards.map((reward) => {
                const isVoucherMode = reward.rewardMode === 'voucher';
                const rewardPoints = Math.max(0, Number(reward.pointsCost) || 0);
                const canAfford = isVoucherMode || cafePoints >= rewardPoints;
                const itemSource = sourceById[reward.id] || 'catalog';
                return (
                  <article
                    key={reward.id}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/9] w-full bg-[#071022] overflow-hidden relative">
                      <SafeImage
                        src={reward.imageUrl || selectedCafe.rewardImageUrl}
                        alt={reward.title}
                        fallbackLabel={reward.title}
                        fallbackIcon="gift"
                        className="w-full h-full object-cover"
                      />
                      <span
                        className={`absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg text-[11px] font-bold backdrop-blur-xs ${
                          canAfford
                            ? 'bg-emerald-600/95 text-white'
                            : 'bg-amber-600/95 text-white'
                        }`}
                      >
                        {canAfford ? 'جاهزة' : 'غير متاحة لعدم كفاية الرصيد'}
                      </span>
                      <span
                        className={`absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold backdrop-blur-xs ${
                          itemSource === 'primary'
                            ? 'bg-[#071022]/85 text-blue-200'
                            : 'bg-[#1D63ED]/90 text-white'
                        }`}
                      >
                        {itemSource === 'primary' ? 'المكافأة الرئيسية' : 'كتالوج المكافآت'}
                      </span>
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <p className="text-xs text-slate-500">
                          {selectedCafe.name} · {reward.category?.trim() || 'أخرى'}
                        </p>
                        <h3 className="text-base font-bold text-[#071022] mt-1">{reward.title}</h3>
                        <p className="text-xs text-slate-600 leading-relaxed mt-2">
                          {reward.description}
                        </p>
                      </div>

                      <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                        <div className="tabular-nums">
                          {isVoucherMode ? (
                            <p className="text-sm font-bold text-[#1D63ED]">
                              {reward.voucherLabel ||
                                (reward.stampsCost ? `${reward.stampsCost} أختام` : 'قسيمة مكافأة')}
                            </p>
                          ) : (
                            <>
                              <p className="text-lg font-bold text-[#071022]">
                                {reward.pointsCost.toLocaleString('en-US')}
                              </p>
                              <p className="text-[11px] text-slate-400">نقطة</p>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleRedeem(reward.id)}
                          disabled={!canAfford}
                          className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            canAfford
                              ? 'bg-[#1D63ED] hover:bg-[#2E73F7] text-white cursor-pointer'
                              : 'bg-slate-100 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {isVoucherMode
                            ? 'استلام القسيمة'
                            : canAfford
                              ? 'استبدال وإصدار QR'
                              : `تحتاج ${Math.max(0, rewardPoints - cafePoints).toLocaleString('en-US')} نقطة`}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Temporary dev diagnostic bar to inspect merged reward counts & sources */}
          <div
            className="rounded-xl border border-dashed border-slate-300 bg-slate-50/90 px-3.5 py-2 text-[11px] font-mono text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums"
            dir="ltr"
          >
            <span>rawCount: {rawCount}</span>
            <span>businessCount: {businessCount}</span>
            <span>activeCount: {activeCount}</span>
            <span>catalogCount: {catalogCount}</span>
            <span>primaryCount: {primaryCount}</span>
            <span>mergedCount: {mergedCount}</span>
            <span>primaryGoal: {primaryGoalReward ? 1 : 0}</span>
            <span>shownCount: {filteredRewards.length}</span>
            <span>category: {category}</span>
            {mergedEntries.length > 0 && (
              <span className="w-full text-slate-500 break-words">
                sources:{' '}
                {mergedEntries
                  .map(({reward, source}) => `[${source}] ${reward.title}`)
                  .join(' | ')}
              </span>
            )}
            {lastRewardsSyncError && (
              <span className="text-red-600 break-all w-full">syncError: {lastRewardsSyncError}</span>
            )}
          </div>
        </div>
      )}

      {/* Full Member QR Code Pass */}
      {view === 'myqr' && (
        <div
          className={`rounded-2xl p-6 sm:p-10 transition-colors ${
            boostBrightness
              ? 'bg-white border-2 border-[#071022] text-[#071022]'
              : 'bg-gradient-to-br from-[#060E1F] via-[#0D1F44] to-[#1D4ED8] text-white'
          }`}
        >
          <div className="max-w-md mx-auto text-center space-y-6">
            <div>
              <p
                className={`text-xs font-medium ${
                  boostBrightness ? 'text-slate-500' : 'text-blue-200'
                }`}
              >
                بطاقة العضوية الخاصة بـ {selectedCafe.name}
              </p>
              <h3 className="text-2xl font-bold mt-1">{customerAuthProfile.fullName}</h3>
              <p
                className={`text-xs mt-1 tabular-nums ${
                  boostBrightness ? 'text-slate-600' : 'text-blue-100'
                }`}
              >
                المستوى {cafeCustomer?.tier || 'فضي'} · {cafePoints.toLocaleString('en-US')} نقطة
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl inline-block shadow-lg border border-slate-200">
              <QrMatrix
                value={`${selectedCafe.shortCode}|${cafeMemberCode}|${formattedTimer}`}
                size={210}
              />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleCopy(cafeMemberCode, 'رقم البطاقة')}
                className={`inline-flex items-center gap-2 font-mono text-base font-semibold tracking-wider px-4 py-2 rounded-lg cursor-pointer ${
                  boostBrightness
                    ? 'bg-[#F4F7FB] text-[#071022]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
                dir="ltr"
              >
                <span>{cafeMemberCode}</span>
                {copiedKey === cafeMemberCode ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <p
                className={`text-xs tabular-nums ${
                  boostBrightness ? 'text-slate-500' : 'text-blue-200'
                }`}
              >
                يُحدّث رمز الأمان تلقائياً خلال {formattedTimer}
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setBoostBrightness((v) => !v)}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  boostBrightness
                    ? 'bg-[#071022] text-white'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>{boostBrightness ? 'إعادة الوضع الداكن' : 'رفع تباين الشاشة للمسح'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active & Used Vouchers */}
      {view === 'vouchers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {cafeVouchers.length === 0 ? (
            <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
              <p className="text-sm text-slate-600">
                لا توجد قسائم مصدرة لك في {selectedCafe.name} حتى الآن.
              </p>
              <button
                type="button"
                onClick={() => setView('catalog')}
                className="px-5 py-2.5 rounded-lg bg-[#1D63ED] text-white text-xs font-semibold cursor-pointer"
              >
                تصفّح كتالوج المكافآت
              </button>
            </div>
          ) : (
            cafeVouchers.map((voucher) => {
              const isReady = voucher.status === 'جاهز للاستخدام';
              return (
                <div
                  key={voucher.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex items-center justify-between gap-3.5"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-[#071022] shrink-0">
                      <SafeImage
                        src={voucher.imageUrl}
                        alt={voucher.title}
                        fallbackIcon="gift"
                        compact
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p
                        className={`text-xs font-semibold ${
                          isReady ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {voucher.status}
                      </p>
                      <h3 className="text-sm sm:text-base font-bold text-[#071022] truncate">
                        {voucher.title}
                      </h3>
                      <p className="text-xs text-slate-500 truncate">
                        {voucher.merchantName} · حتى {voucher.expiresAt}
                      </p>
                      <p className="font-mono text-xs text-slate-700 tabular-nums" dir="ltr">
                        {voucher.code}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setCountdown(180);
                      setActivePass(voucher);
                    }}
                    className={`inline-flex flex-col items-center justify-center gap-1 w-20 h-20 rounded-xl shrink-0 cursor-pointer transition-colors ${
                      isReady
                        ? 'bg-[#071022] hover:bg-[#0F2144] text-white'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    <QrCode className="w-6 h-6" />
                    <span className="text-[11px] font-medium">عرض QR</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Voucher QR Modal */}
      {activePass && (
        <div
          className="fixed inset-0 z-50 bg-[#040914]/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActivePass(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-6 text-center space-y-5 animate-modal-enter shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between text-right gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-200 bg-[#071022] shrink-0">
                  <SafeImage
                    src={activePass.imageUrl}
                    alt={activePass.title}
                    fallbackIcon="gift"
                    compact
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#1D63ED] truncate">
                    {activePass.merchantName}
                  </p>
                  <h3 className="text-base font-bold text-[#071022] mt-0.5 truncate">
                    {activePass.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePass(null)}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-[#F4F7FB] rounded-2xl inline-block">
              <QrMatrix value={activePass.qrPayload} size={196} />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleCopy(activePass.code, 'رمز القسيمة')}
                className="inline-flex items-center gap-2 font-mono text-sm font-bold text-[#071022] bg-[#F4F7FB] hover:bg-slate-200 px-4 py-2 rounded-lg cursor-pointer"
                dir="ltr"
              >
                <span>{activePass.code}</span>
                {copiedKey === activePass.code ? (
                  <Check className="w-4 h-4 text-[#1D63ED]" />
                ) : (
                  <Copy className="w-4 h-4 text-slate-500" />
                )}
              </button>
              <p className="text-xs text-slate-500 tabular-nums">
                الحالة: {activePass.status} · ينتهي في {activePass.expiresAt}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setActivePass(null)}
              className="w-full h-11 rounded-xl bg-[#071022] text-white text-sm font-semibold cursor-pointer"
            >
              إغلاق البطاقة
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
