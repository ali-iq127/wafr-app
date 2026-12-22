import React, {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Cake,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Gift,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Store,
  Ticket,
  X,
} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {
  ARABIC_MONTHS,
  POINT_VALUE_IQD,
  VOUCHER_TARGET_POINTS,
  calculatePointsValueIqd,
  calculateSpendForPointsIqd,
  formatBirthDateLabel,
  formatBirthdayMessage,
  getPresetImageForRewardTitle,
  getTodayMonthDay,
  isCustomerBirthdayToday,
} from '../data/demoData';
import {BrandMark} from '../components/BrandMark';
import {QrMatrix} from '../components/QrMatrix';
import {SafeImage} from '../components/SafeImage';
import {CustomerAuthView} from '../components/CustomerAuthView';
import {CustomerBusinessesHub} from '../components/CustomerBusinessesHub';
import {getUnifiedCafeRewards} from '../lib/supabaseDb';
import {ActiveVoucher} from '../types/wafr';

export function CustomerWalletPage() {
  const {
    authLoading,
    customerAuthProfile,
    customerSignOut,
    selectedCustomerCafeId,
    setSelectedCustomerCafeId,
    isJoiningFromQr,
    getCustomerRecordForCafe,
    ensureCustomerRecordForCafe,
    getCustomerVouchersForCafe,
    getCustomerTransactionsForCafe,
    merchants,
    stampCards,
    rewards,
    rewardsRefreshing,
    lastRewardsSyncError,
    refreshRewards,
    claimCodes,
    addStampToCard,
    redeemClaimCode,
    redeemReward,
    redeemMerchantPointsVoucher,
    updateCustomerBirthDate,
    claimBirthdayGift,
    birthdayFocusRequest,
    clearBirthdayFocusRequest,
    setRoute,
    notify,
  } = useWafr();

  const birthdayCardRef = useRef<HTMLElement>(null);
  const [birthdayHighlighted, setBirthdayHighlighted] = useState(false);

  const [showCardQr, setShowCardQr] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [issuedVoucherModal, setIssuedVoucherModal] = useState<ActiveVoucher | null>(null);
  const [claimInput, setClaimInput] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [joiningCafe, setJoiningCafe] = useState(false);
  const [claimFeedback, setClaimFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const activeMerchants = merchants.filter((m) => m.status === 'نشط');
  const normalizedSelectedId = selectedCustomerCafeId?.trim().toLowerCase() || '';
  const selectedCafe = normalizedSelectedId
    ? activeMerchants.find((m) => m.id.trim().toLowerCase() === normalizedSelectedId) ??
      merchants.find((m) => m.id.trim().toLowerCase() === normalizedSelectedId) ??
      null
    : null;
  const selectedCafeId = selectedCafe?.id ?? null;

  const cafeCustomer = selectedCafe ? getCustomerRecordForCafe(selectedCafe.id) : null;
  const cafePoints = cafeCustomer?.points ?? 0;
  const cafeVisits = cafeCustomer?.totalVisits ?? 0;
  const cafeMemberCode =
    cafeCustomer?.memberCode ||
    `WFR-${(selectedCafe?.shortCode || 'USR').slice(0, 3)}-${(customerAuthProfile?.phone || customerAuthProfile?.id || '0000').slice(-4).toUpperCase()}`;

  const [birthDayDraft, setBirthDayDraft] = useState<number>(cafeCustomer?.birthDay || 1);
  const [birthMonthDraft, setBirthMonthDraft] = useState<number>(cafeCustomer?.birthMonth || 1);

  useEffect(() => {
    setShowCardQr(false);
    setClaimInput('');
    setClaimFeedback(null);
    if (selectedCafeId) {
      void refreshRewards(selectedCafeId, {forceRemote: true});
    }
  }, [refreshRewards, selectedCafeId]);

  useEffect(() => {
    setBirthDayDraft(cafeCustomer?.birthDay || 1);
    setBirthMonthDraft(cafeCustomer?.birthMonth || 1);
  }, [cafeCustomer?.id, cafeCustomer?.birthDay, cafeCustomer?.birthMonth]);

  useEffect(() => {
    if (!birthdayFocusRequest) return;
    setSelectedCustomerCafeId(birthdayFocusRequest.merchantId);
    setBirthdayHighlighted(true);
    const scrollTimer = window.setTimeout(() => {
      birthdayCardRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
    }, 120);
    const clearTimer = window.setTimeout(() => {
      setBirthdayHighlighted(false);
      clearBirthdayFocusRequest();
    }, 2800);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [birthdayFocusRequest, clearBirthdayFocusRequest, setSelectedCustomerCafeId]);

  const cafeRewardsResultPre = selectedCafe
    ? getUnifiedCafeRewards(rewards, selectedCafe, VOUCHER_TARGET_POINTS)
    : null;
  const walletDebugSignature = cafeRewardsResultPre
    ? `${selectedCafe?.id}|${cafeRewardsResultPre.rawCount}|${cafeRewardsResultPre.mergedEntries
        .map(({reward, source}) => `${source}:${reward.id}`)
        .join(',')}`
    : '';

  useEffect(() => {
    if (!selectedCafe || !cafeRewardsResultPre) return;
    console.info('[WAFR Rewards Debug][CustomerWalletPage]', {
      cafeId: selectedCafe.id,
      cafeName: selectedCafe.name,
      rawCount: cafeRewardsResultPre.rawCount,
      businessCount: cafeRewardsResultPre.matchedBusinessRewards.length,
      activeCount: cafeRewardsResultPre.activeRewards.length,
      catalogCount: cafeRewardsResultPre.catalogCount,
      primaryCount: cafeRewardsResultPre.primaryCount,
      mergedCount: cafeRewardsResultPre.mergedCount,
      items: cafeRewardsResultPre.mergedEntries.map(({reward, source}) => ({
        id: reward.id,
        title: reward.title,
        source,
        branchId: reward.branchId ?? null,
        category: reward.category,
        isActive: reward.isActive,
      })),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletDebugSignature]);

  if (authLoading) {
    return (
      <div className="min-h-[360px] flex flex-col items-center justify-center gap-3 text-[#071022]">
        <Loader2 className="w-7 h-7 animate-spin text-[#1D63ED]" />
        <p className="text-sm font-medium text-slate-600">جارٍ التحقق من حسابك...</p>
      </div>
    );
  }

  // Step 1: Customer must sign in or create a unified account
  if (!customerAuthProfile) {
    return <CustomerAuthView />;
  }

  // Step 1.5: Linking/creating membership card after scanning a cashier QR link
  if (isJoiningFromQr) {
    return (
      <div className="min-h-[360px] flex flex-col items-center justify-center gap-3 text-[#071022]">
        <Loader2 className="w-7 h-7 animate-spin text-[#1D63ED]" />
        <p className="text-sm font-medium text-slate-600">جارٍ تفعيل بطاقة عضويتك...</p>
      </div>
    );
  }

  // Step 2: Main hub screen — "بطاقاتي والأنشطة التجارية"
  if (!selectedCafe) {
    return (
      <CustomerBusinessesHub
        onSelectBusiness={(merchant) => setSelectedCustomerCafeId(merchant.id)}
      />
    );
  }

  // Step 3: Isolated single-business wallet view (strictly scoped by selectedCafe.id)
  const cafeVouchers = getCustomerVouchersForCafe(selectedCafe.id);
  const readyVouchers = cafeVouchers.filter((v) => v.status === 'جاهز للاستخدام');
  const customerTransactions = getCustomerTransactionsForCafe(selectedCafe.id).slice(0, 8);
  const cafeStampCards = stampCards.filter((card) => card.merchantId === selectedCafe.id);
  const cafeRewardsResult =
    cafeRewardsResultPre ?? getUnifiedCafeRewards(rewards, selectedCafe, VOUCHER_TARGET_POINTS);
  const {
    rawCount,
    matchedBusinessRewards,
    activeRewards,
    mergedEntries,
    mergedRewards: cafeActiveRewards,
    sourceById,
    catalogCount,
    primaryCount,
    mergedCount,
    primaryGoalReward,
  } = cafeRewardsResult;
  const businessCount = matchedBusinessRewards.length;
  const activeCount = activeRewards.length;
  const cafePointRewards = cafeActiveRewards.filter((r) => (r.rewardMode || 'points') === 'points');
  const cafeVoucherRewards = cafeActiveRewards.filter((r) => r.rewardMode === 'voucher');

  const sampleAvailableCodes = claimCodes
    .filter((c) => c.merchantId === selectedCafe.id && c.status === 'متاح')
    .slice(0, 2);

  const handleRedeemClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimInput.trim()) return;
    setClaimSubmitting(true);
    try {
      const res = await redeemClaimCode(claimInput, selectedCafe.id);
      setClaimFeedback({ok: res.ok, message: res.message});
      if (res.ok) setClaimInput('');
    } finally {
      setClaimSubmitting(false);
    }
  };

  const handleJoinCafe = async () => {
    setJoiningCafe(true);
    try {
      const created = await ensureCustomerRecordForCafe(selectedCafe.id);
      if (created) {
        notify(`تم تفعيل بطاقتك في ${selectedCafe.name}`, 'يمكنك الآن جمع النقاط واستبدال المكافآت', 'success');
      }
    } finally {
      setJoiningCafe(false);
    }
  };

  const {year: currentYear} = getTodayMonthDay();
  const isBirthdayToday = cafeCustomer ? isCustomerBirthdayToday(cafeCustomer) : false;
  const bdaySettings = selectedCafe.birthdaySettings ?? {
    enabled: false,
    rewardType: 'voucher' as const,
    giftLabel: 'قهوة مجانية ☕',
    pointsBonus: 200,
    messageTemplate: '',
  };
  const birthdayAlreadyClaimed =
    cafeCustomer?.birthdayClaimedYears?.[selectedCafe.id] === currentYear;
  const birthdayGiftLabel =
    bdaySettings.rewardType === 'points'
      ? `+${bdaySettings.pointsBonus.toLocaleString('en-US')} نقطة إضافية`
      : bdaySettings.giftLabel;
  const birthdayGiftImage =
    getPresetImageForRewardTitle(birthdayGiftLabel) || selectedCafe.rewardImageUrl;

  const handleClaimBirthday = async () => {
    if (!cafeCustomer) return;
    const res = await claimBirthdayGift(selectedCafe.id, cafeCustomer.id);
    if (res.ok && res.voucher) {
      setIssuedVoucherModal(res.voucher);
    }
  };

  const pointsValueIqd = calculatePointsValueIqd(cafePoints);
  const rewardTargetPoints =
    primaryGoalReward && primaryGoalReward.pointsCost > 0
      ? primaryGoalReward.pointsCost
      : VOUCHER_TARGET_POINTS;
  const rewardGoalTitle = primaryGoalReward?.title || selectedCafe.rewardTitle;
  const rewardGoalImage = primaryGoalReward?.imageUrl || selectedCafe.rewardImageUrl;
  const pointsRemainingForNextVoucher = Math.max(0, rewardTargetPoints - cafePoints);
  const readyVoucherCountFromPoints = Math.floor(cafePoints / rewardTargetPoints);
  const isVoucherGoalReady = cafePoints >= rewardTargetPoints;
  const voucherProgressPct = Math.min(
    100,
    Math.max(0, Math.round((cafePoints / rewardTargetPoints) * 100))
  );
  const spendRemainingForVoucher = calculateSpendForPointsIqd(
    pointsRemainingForNextVoucher,
    selectedCafe.rewardRatePercent ?? 10
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(cafeMemberCode);
      setCopiedCode(true);
      notify('تم نسخ رقم البطاقة', cafeMemberCode, 'info');
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      notify('رقم البطاقة', cafeMemberCode, 'info');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Back Navigation & Isolated Business Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setSelectedCustomerCafeId(null)}
          className="inline-flex items-center gap-2 self-start h-10 px-4 rounded-xl bg-white hover:bg-[#EEF4FF] border border-slate-200 hover:border-[#1D63ED]/40 text-[#071022] hover:text-[#1D63ED] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة لقائمة الأنشطة التجارية</span>
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#EEF4FF] text-[#1D63ED] text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>محفظة مستقلة خاصة بـ {selectedCafe.name} فقط</span>
          </span>
          <button
            type="button"
            onClick={() => void customerSignOut()}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-600 hover:text-rose-700 text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {/* Business Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-14 h-14 rounded-2xl overflow-hidden border border-slate-200 bg-[#071022] shrink-0">
            <SafeImage
              src={selectedCafe.rewardImageUrl}
              alt={selectedCafe.name}
              fallbackIcon="gift"
              compact
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-[#071022] truncate">
              {selectedCafe.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {selectedCafe.city?.trim() || '—'} · {selectedCafe.category} · حسابك:{' '}
              <strong className="text-[#071022]">{customerAuthProfile.fullName}</strong>
            </p>
          </div>
        </div>

        {!cafeCustomer && (
          <button
            type="button"
            disabled={joiningCafe}
            onClick={() => void handleJoinCafe()}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {joiningCafe ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>جارٍ التفعيل...</span>
              </>
            ) : (
              <>
                <Store className="w-3.5 h-3.5" />
                <span>تفعيل بطاقتي في هذا النشاط</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Celebratory Birthday Greeting & Gift Card (Only for this business) */}
      {cafeCustomer && isBirthdayToday && bdaySettings.enabled && (
        <section
          ref={birthdayCardRef}
          className={`rounded-2xl bg-gradient-to-l from-[#071022] via-[#0F244A] to-[#1D4ED8] text-white p-5 sm:p-6 border shadow-lg transition-all ${
            birthdayHighlighted
              ? 'border-amber-300 ring-4 ring-amber-300/40'
              : 'border-amber-300/40'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-amber-300/60 bg-[#071022] shrink-0">
                <SafeImage
                  src={birthdayGiftImage}
                  alt={birthdayGiftLabel}
                  fallbackIcon="gift"
                  compact
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Cake className="w-4 h-4" />
                  <span>تهنئة خاصة من {selectedCafe.name}</span>
                </p>
                <h3 className="text-lg sm:text-xl font-bold leading-snug">
                  كل عام وأنت بخير يا {cafeCustomer.name}! 🎉
                </h3>
                <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-2xl">
                  {formatBirthdayMessage(
                    bdaySettings.messageTemplate,
                    cafeCustomer.name,
                    selectedCafe.name
                  )}
                </p>
                <p className="text-xs font-semibold text-amber-200 pt-0.5">
                  هديتك جاهزة: {birthdayGiftLabel} (مرة واحدة في السنة)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {birthdayAlreadyClaimed ? (
                <div className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-emerald-500/20 border border-emerald-300/40 text-emerald-100 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  <span>تم استلام هدية عيد الميلاد لهذا العام</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleClaimBirthday()}
                  className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#071022] text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                >
                  <Gift className="w-4 h-4" />
                  <span>استلام هدية عيد الميلاد</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Main Wallet Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Digital Loyalty Pass Card — Strictly for selectedCafe */}
        <div className="lg:col-span-7 rounded-2xl bg-gradient-to-br from-[#060E1F] via-[#0D1F44] to-[#1D4ED8] text-white p-6 sm:p-8 flex flex-col justify-between relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <BrandMark tone="light" />
            <div className="flex items-center gap-2">
              <span className="h-8 px-3 rounded-lg bg-white/10 border border-white/15 inline-flex items-center text-xs font-semibold text-white">
                {selectedCafe.name}
              </span>
              <span className="text-xs font-medium text-white/80 whitespace-nowrap">
                المستوى {cafeCustomer?.tier || 'فضي'}
              </span>
            </div>
          </div>

          {!showCardQr ? (
            <div className="my-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
              <div>
                <p className="text-xs text-blue-200 mb-1.5 tabular-nums">
                  رصيدك في {selectedCafe.name} فقط · نسبة المكافأة:{' '}
                  <strong>{selectedCafe.rewardRatePercent}%</strong>
                </p>
                <p className="text-4xl sm:text-5xl font-bold tabular-nums tracking-tight">
                  {cafePoints.toLocaleString('en-US')}
                  <span className="text-base font-normal text-blue-100 mr-2">نقطة</span>
                </p>
                <p className="mt-2 text-xs text-blue-100/90 tabular-nums">
                  القيمة المقابلة لرصيدك هنا:{' '}
                  <strong>{pointsValueIqd.toLocaleString('en-US')} د.ع</strong> (كل نقطة ={' '}
                  {POINT_VALUE_IQD} د.ع)
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowCardQr(true)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-[#071022] hover:bg-blue-50 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <QrCode className="w-4 h-4 text-[#1D63ED]" />
                <span>إظهار رمز المسح</span>
              </button>
            </div>
          ) : (
            <div className="my-6 flex flex-col sm:flex-row items-center gap-6 bg-white/10 rounded-xl p-4 backdrop-blur-xs">
              <div className="bg-white p-2 rounded-xl shrink-0">
                <QrMatrix value={`${selectedCafe.shortCode}|${cafeMemberCode}`} size={132} />
              </div>
              <div className="flex-1 text-center sm:text-right space-y-2">
                <p className="text-sm font-semibold">قدّم هذا الرمز لكاشير {selectedCafe.name}</p>
                <p className="font-mono text-base tracking-wider text-blue-100 tabular-nums" dir="ltr">
                  {cafeMemberCode}
                </p>
                <button
                  type="button"
                  onClick={() => setShowCardQr(false)}
                  className="text-xs font-medium text-white underline underline-offset-4 cursor-pointer"
                >
                  العودة إلى عرض البطاقة
                </button>
              </div>
            </div>
          )}

          {/* Member code & 500-point Voucher Progress Bar */}
          <div className="space-y-4 pt-5 border-t border-white/15">
            <div className="flex items-start gap-3.5">
              <div className="w-14 h-14 rounded-xl overflow-hidden border border-white/20 bg-white/10 shrink-0">
                <SafeImage
                  src={rewardGoalImage}
                  alt={rewardGoalTitle}
                  fallbackIcon="gift"
                  compact
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-blue-100 font-medium tabular-nums truncate">
                    الهدف القادم: <strong className="text-white">{rewardGoalTitle}</strong>{' '}
                    عند {rewardTargetPoints.toLocaleString('en-US')} نقطة
                  </span>
                  <span className="tabular-nums font-semibold shrink-0 text-white" dir="ltr">
                    {cafePoints.toLocaleString('en-US')} /{' '}
                    {rewardTargetPoints.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isVoucherGoalReady ? 'bg-emerald-400' : 'bg-[#60A5FA]'
                    }`}
                    style={{width: `${voucherProgressPct}%`}}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  {isVoucherGoalReady ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-[11px] font-bold">
                        جاهزة للاستبدال
                      </span>
                      <p className="text-[11px] text-emerald-100/95 tabular-nums">
                        المتبقي 0 نقطة · يمكنك إصدار {readyVoucherCountFromPoints} قسيمة داخل{' '}
                        {selectedCafe.name}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-blue-100/80 tabular-nums">
                      متبقٍ {pointsRemainingForNextVoucher.toLocaleString('en-US')} نقطة (طلبات
                      بقيمة {spendRemainingForVoucher.toLocaleString('en-US')} د.ع في{' '}
                      {selectedCafe.name})
                    </p>
                  )}

                  {isVoucherGoalReady && (
                    <button
                      type="button"
                      onClick={() => {
                        const action =
                          primaryGoalReward && !primaryGoalReward.id.startsWith('primary-goal:')
                            ? redeemReward(primaryGoalReward.id, selectedCafe.id)
                            : redeemMerchantPointsVoucher(selectedCafe.id);
                        void action.then((v) => {
                          if (v) setIssuedVoucherModal(v);
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#071022] hover:bg-blue-50 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Gift className="w-3.5 h-3.5 text-[#1D63ED]" />
                      <span>إصدار قسيمة ({rewardTargetPoints.toLocaleString('en-US')} نقطة)</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-2 font-mono text-white/90 hover:text-white cursor-pointer tabular-nums"
                dir="ltr"
              >
                <span>{cafeMemberCode}</span>
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <span className="text-blue-100/80">
                {cafeCustomer ? `عضو منذ ${cafeCustomer.joinedAt}` : 'جاهز لبدء الجمع'}
              </span>
            </div>
          </div>
        </div>

        {/* Summary KPI Panel & Birthday */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
              <span className="text-xs text-slate-500">زياراتك هنا</span>
              <p className="text-3xl font-bold text-[#071022] tabular-nums mt-3">{cafeVisits}</p>
              <span className="text-xs text-slate-400 mt-1 truncate">{selectedCafe.name}</span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
              <span className="text-xs text-slate-500">قسائم جاهزة هنا</span>
              <p className="text-3xl font-bold text-[#1D63ED] tabular-nums mt-3">
                {readyVouchers.length}
              </p>
              <span className="text-xs text-slate-400 mt-1">
                {readyVouchers.length === 1 ? 'قسيمة صالحة' : 'قسائم صالحة'}
              </span>
            </div>
          </div>

          {/* Customer Birthday Field (Editable Once) */}
          {cafeCustomer && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#071022] inline-flex items-center gap-1.5">
                  <Cake className="w-4 h-4 text-[#1D63ED]" />
                  <span>تاريخ الميلاد لهدية {selectedCafe.name}</span>
                </p>
                {cafeCustomer.birthDateLocked && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Lock className="w-3 h-3" />
                    <span>مثبّت</span>
                  </span>
                )}
              </div>

              {cafeCustomer.birthDateLocked ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F4F7FB] px-3.5 py-2.5 text-xs">
                  <span className="text-slate-600">يوم وشهر الميلاد:</span>
                  <span className="font-bold text-[#071022]">
                    {formatBirthDateLabel(cafeCustomer.birthDay, cafeCustomer.birthMonth)}
                  </span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={birthDayDraft}
                      onChange={(e) => setBirthDayDraft(Number(e.target.value))}
                      aria-label="يوم الميلاد"
                      className="h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#071022]"
                    >
                      {Array.from({length: 31}, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          يوم {d}
                        </option>
                      ))}
                    </select>
                    <select
                      value={birthMonthDraft}
                      onChange={(e) => setBirthMonthDraft(Number(e.target.value))}
                      aria-label="شهر الميلاد"
                      className="h-9 px-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#071022]"
                    >
                      {ARABIC_MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateCustomerBirthDate(cafeCustomer.id, birthDayDraft, birthMonthDraft)
                    }
                    className="w-full h-9 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    حفظ تاريخ الميلاد (يُعدّل مرة واحدة)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Quick Actions scoped to this business */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs font-medium text-slate-500 mb-3">تنقّل سريع</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const section = document.getElementById('business-rewards-section');
                  section?.scrollIntoView({behavior: 'smooth', block: 'start'});
                }}
                className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-[#EEF4FF] hover:bg-[#DCE8FF] text-xs font-bold text-[#1D63ED] transition-colors cursor-pointer min-h-[44px]"
              >
                <Gift className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span className="truncate tabular-nums">
                  مكافآت النشاط ({cafeActiveRewards.length})
                </span>
              </button>
              {[
                {label: 'المكافآت و QR', icon: QrCode, target: 'rewards' as const},
                {label: 'بطاقات الأختام', icon: Award, target: 'stamps' as const},
                {label: 'سجل العمليات', icon: Clock, target: 'transactions' as const},
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setRoute(item.target)}
                    className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-[#F4F7FB] hover:bg-[#E8EFFA] text-xs font-semibold text-[#071022] transition-colors cursor-pointer min-h-[44px]"
                  >
                    <Icon className="w-4 h-4 text-[#1D63ED] shrink-0" strokeWidth={1.8} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setSelectedCustomerCafeId(null)}
                className="col-span-2 flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#F4F7FB] hover:bg-[#E8EFFA] text-xs font-semibold text-[#071022] transition-colors cursor-pointer min-h-[42px]"
              >
                <Store className="w-4 h-4 shrink-0 text-[#1D63ED]" strokeWidth={1.8} />
                <span className="truncate">كل الأنشطة التجارية</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Claim Code Activation Card — Strictly scoped to selectedCafe */}
      <section className="bg-white rounded-2xl border border-[#1D63ED]/25 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-3.5 max-w-lg">
            <span className="w-11 h-11 rounded-xl bg-[#071022] text-white flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5 text-[#7EA9FB]" strokeWidth={1.8} />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#071022]">
                أدخل كود التفعيل الخاص بـ {selectedCafe.name}
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                عندك كود من كاشير {selectedCafe.name}؟ اكتبه هنا حتى تنضاف النقاط أو الأختام لبطاقتك
                في هذا النشاط فقط.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleRedeemClaim(e)}
            className="flex flex-col sm:flex-row gap-2.5 lg:w-[440px] shrink-0"
          >
            <input
              type="text"
              dir="ltr"
              value={claimInput}
              onChange={(e) => {
                setClaimInput(e.target.value);
                if (claimFeedback) setClaimFeedback(null);
              }}
              placeholder="WFR-4821"
              aria-label="كود التفعيل"
              className="flex-1 h-12 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white font-mono text-sm font-semibold uppercase tracking-wider text-right"
            />
            <button
              type="submit"
              disabled={claimSubmitting}
              className="h-12 px-6 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {claimSubmitting ? 'جارٍ التفعيل...' : 'تفعيل الكود'}
            </button>
          </form>
        </div>

        {claimFeedback && (
          <div
            role="status"
            className={`mt-4 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm font-medium ${
              claimFeedback.ok
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {claimFeedback.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span>{claimFeedback.message}</span>
          </div>
        )}

        {sampleAvailableCodes.length > 0 && (
          <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>أكواد متاحة في هذا النشاط:</span>
            {sampleAvailableCodes.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setClaimInput(c.code);
                  setClaimFeedback(null);
                }}
                dir="ltr"
                className="px-2.5 py-1 rounded-md bg-[#F4F7FB] hover:bg-[#E8EFFA] text-[#071022] font-mono text-[11px] font-semibold cursor-pointer"
              >
                {c.code}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Customer Ready Vouchers for THIS business only */}
      {cafeVouchers.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#071022]">
              قسائمك في {selectedCafe.name}
            </h3>
            <span className="text-xs font-bold text-[#1D63ED] tabular-nums">
              {readyVouchers.length} جاهزة للاستخدام
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {cafeVouchers.map((voucher) => {
              const isReady = voucher.status === 'جاهز للاستخدام';
              return (
                <div
                  key={voucher.id}
                  className="rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-200 bg-[#071022] shrink-0">
                      <SafeImage
                        src={voucher.imageUrl || selectedCafe.rewardImageUrl}
                        alt={voucher.title}
                        fallbackIcon="gift"
                        compact
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`text-[11px] font-bold ${
                          isReady ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {voucher.status}
                      </p>
                      <h4 className="text-sm font-bold text-[#071022] truncate">{voucher.title}</h4>
                      <p className="font-mono text-[11px] text-slate-500 mt-0.5" dir="ltr">
                        {voucher.code}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIssuedVoucherModal(voucher)}
                    className={`h-10 px-3.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                      isReady
                        ? 'bg-[#071022] hover:bg-[#0F2144] text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    عرض QR
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Per-Business Custom Rewards Catalog (Strictly isolated, visible on all viewports) */}
      <section
        id="business-rewards-section"
        className="block w-full bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6 scroll-mt-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-[#071022]">مكافآت {selectedCafe.name}</h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              رصيدك المتاح في هذا النشاط فقط:{' '}
              <strong className="text-[#071022]">{cafePoints.toLocaleString('en-US')} نقطة</strong>{' '}
              · لا يمكن استخدام نقاط نشاط آخر هنا
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {cafeActiveRewards.length > 0 && (
              <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#EEF4FF] text-[#1D63ED] text-xs font-bold tabular-nums">
                {cafeActiveRewards.length} مكافأة مفعّلة
              </span>
            )}
            <button
              type="button"
              disabled={rewardsRefreshing}
              onClick={() =>
                void refreshRewards(selectedCafe.id, {
                  forceRemote: true,
                  bypassCache: true,
                  notifyOnSuccess: true,
                })
              }
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-[#EEF4FF] hover:border-[#1D63ED]/40 text-[#071022] hover:text-[#1D63ED] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rewardsRefreshing ? 'animate-spin' : ''}`} />
              <span>{rewardsRefreshing ? 'جارٍ المزامنة...' : 'إعادة مزامنة'}</span>
            </button>
          </div>
        </div>

        {lastRewardsSyncError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-1"
          >
            <p className="font-bold">تعذر تحديث كتالوج المكافآت من الخادم — تم الاحتفاظ بالقائمة الحالية</p>
            <p className="font-mono text-[11px] text-amber-800 break-all" dir="ltr">
              {lastRewardsSyncError}
            </p>
          </div>
        )}

        {cafeActiveRewards.length === 0 ? (
          <div className="rounded-xl bg-[#F8FAFC] border border-dashed border-slate-200 p-8 text-center space-y-2.5">
            <Gift className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-[#071022]">
              {rewardsRefreshing
                ? `جارٍ تحميل مكافآت ${selectedCafe.name}...`
                : `لا توجد مكافآت إضافية مفعّلة حالياً في ${selectedCafe.name}`}
            </p>
            <p className="text-xs text-slate-500">
              يمكنك جمع النقاط للوصول إلى قسيمة المكافأة الأساسية: {selectedCafe.rewardTitle} عند{' '}
              {VOUCHER_TARGET_POINTS} نقطة.
            </p>
            <button
              type="button"
              disabled={rewardsRefreshing}
              onClick={() =>
                void refreshRewards(selectedCafe.id, {
                  forceRemote: true,
                  bypassCache: true,
                  notifyOnSuccess: true,
                })
              }
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#1D63ED] text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rewardsRefreshing ? 'animate-spin' : ''}`} />
              <span>إعادة مزامنة الآن</span>
            </button>
          </div>
        ) : (
          <>
            {cafePointRewards.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#071022]">
                  <Coins className="w-4 h-4 text-[#1D63ED]" />
                  <span>مكافآت مقابل نقاط</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {cafePointRewards.map((reward) => {
                    const rewardPoints = Math.max(0, Number(reward.pointsCost) || 0);
                    const customerPointsNum = Number(cafePoints) || 0;
                    const canAfford = customerPointsNum >= rewardPoints;
                    const itemSource = sourceById[reward.id] || 'catalog';
                    return (
                      <article
                        key={reward.id}
                        className="rounded-2xl border border-slate-200 bg-[#F8FAFC] overflow-hidden flex flex-col justify-between"
                      >
                        <div>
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
                          <div className="p-4 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="font-bold text-[#071022] text-sm">{reward.title}</h4>
                              <span className="text-xs font-bold text-[#1D63ED] tabular-nums whitespace-nowrap">
                                {reward.pointsCost.toLocaleString('en-US')} نقطة
                              </span>
                            </div>
                            {reward.description && (
                              <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                                {reward.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="px-4 pb-4">
                          <button
                            type="button"
                            onClick={() => {
                              const action = reward.id.startsWith('primary-goal:')
                                ? redeemMerchantPointsVoucher(selectedCafe.id)
                                : redeemReward(reward.id, selectedCafe.id);
                              void action.then((v) => {
                                if (v) setIssuedVoucherModal(v);
                              });
                            }}
                            disabled={!canAfford}
                            className={`w-full h-10 rounded-xl text-xs font-semibold transition-colors ${
                              canAfford
                                ? 'bg-[#1D63ED] hover:bg-[#2E73F7] text-white cursor-pointer'
                                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {canAfford
                              ? 'استبدال المكافأة الآن'
                              : `تحتاج ${(reward.pointsCost - cafePoints).toLocaleString('en-US')} نقطة إضافية`}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {cafeVoucherRewards.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2 text-sm font-bold text-[#071022]">
                  <Ticket className="w-4 h-4 text-[#1D63ED]" />
                  <span>مكافآت مقابل قسيمة / أختام</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {cafeVoucherRewards.map((reward) => {
                    const requirementLabel =
                      reward.voucherLabel ||
                      (reward.stampsCost ? `${reward.stampsCost} أختام` : 'قسيمة مكافأة');
                    return (
                      <article
                        key={reward.id}
                        className="rounded-2xl border border-[#1D63ED]/20 bg-[#EEF4FF]/50 overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          <div className="aspect-[16/9] w-full bg-[#071022] overflow-hidden relative">
                            <SafeImage
                              src={reward.imageUrl || selectedCafe.rewardImageUrl}
                              alt={reward.title}
                              fallbackLabel={reward.title}
                              fallbackIcon="gift"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600/95 text-white backdrop-blur-xs">
                              جاهزة
                            </span>
                          </div>
                          <div className="p-4 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="font-bold text-[#071022] text-sm">{reward.title}</h4>
                              <span className="text-xs font-bold text-[#1D63ED] whitespace-nowrap">
                                {requirementLabel}
                              </span>
                            </div>
                            {reward.description && (
                              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                                {reward.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="px-4 pb-4">
                          <button
                            type="button"
                            onClick={() => {
                              void redeemReward(reward.id, selectedCafe.id).then((v) => {
                                if (v) setIssuedVoucherModal(v);
                              });
                            }}
                            className="w-full h-10 rounded-xl bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            استلام القسيمة الآن
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </>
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
      </section>

      {/* Stamp Cards for THIS business only */}
      {cafeStampCards.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-[#071022]">
              بطاقات الأختام في {selectedCafe.name}
            </h3>
            <button
              type="button"
              onClick={() => setRoute('stamps')}
              className="text-xs font-semibold text-[#1D63ED] inline-flex items-center gap-1 hover:underline cursor-pointer"
            >
              <span>عرض التفاصيل</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {cafeStampCards.map((card) => {
              const complete = card.currentStamps >= card.totalStamps;
              return (
                <div
                  key={card.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">{card.merchantName}</p>
                        <h4 className="font-bold text-[#071022] text-sm mt-0.5 truncate">
                          {card.title}
                        </h4>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-[#1D63ED] shrink-0">
                        {card.currentStamps}/{card.totalStamps}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 mt-4">
                      {Array.from({length: card.totalStamps}).map((_, idx) => (
                        <span
                          key={idx}
                          className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-bold ${
                            idx < card.currentStamps
                              ? 'bg-[#071022] border-[#071022] text-white'
                              : 'bg-[#F4F7FB] border-slate-200 text-slate-300'
                          }`}
                        >
                          {idx < card.currentStamps ? '✓' : idx + 1}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <span className="text-[11px] text-slate-500 truncate">{card.rewardLabel}</span>
                    {complete ? (
                      <button
                        type="button"
                        onClick={() => setRoute('stamps')}
                        className="text-xs font-semibold text-[#1D63ED] whitespace-nowrap cursor-pointer"
                      >
                        استلم المكافأة
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addStampToCard(card.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#071022] hover:text-[#1D63ED] whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>ختم</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Transactions — Strictly for selectedCafe and this customer */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-[#071022]">
            سجل عملياتك في {selectedCafe.name}
          </h3>
          <button
            type="button"
            onClick={() => setRoute('transactions')}
            className="text-xs font-semibold text-[#1D63ED] hover:underline cursor-pointer"
          >
            عرض السجل الكامل
          </button>
        </div>

        {customerTransactions.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            لا توجد عمليات مسجّلة لك في {selectedCafe.name} حتى الآن.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {customerTransactions.map((tx) => {
              const positive = tx.pointsDelta >= 0;
              return (
                <div
                  key={tx.id}
                  className="py-3.5 flex items-center justify-between gap-4 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#071022] truncate">{tx.type}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {tx.date} · {tx.time} {tx.note ? `· ${tx.note}` : ''}
                    </p>
                  </div>
                  <div className="text-left shrink-0 tabular-nums">
                    <p
                      className={`text-sm font-bold ${
                        positive ? 'text-emerald-700' : 'text-[#071022]'
                      }`}
                      dir="ltr"
                    >
                      {positive ? `+${tx.pointsDelta}` : tx.pointsDelta}
                    </p>
                    <p className="text-[11px] text-slate-400">نقطة</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Back Button for Easy Switching */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={() => setSelectedCustomerCafeId(null)}
          className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-bold transition-colors cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة لقائمة الأنشطة التجارية</span>
        </button>
      </div>

      {/* Issued Voucher Modal */}
      {issuedVoucherModal && (
        <div
          className="fixed inset-0 z-50 bg-[#040914]/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIssuedVoucherModal(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-3xl p-6 text-center space-y-5 animate-modal-enter shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between text-right gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-200 bg-[#071022] shrink-0">
                  <SafeImage
                    src={issuedVoucherModal.imageUrl || selectedCafe.rewardImageUrl}
                    alt={issuedVoucherModal.title}
                    fallbackIcon="gift"
                    compact
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1D63ED] truncate">
                    {issuedVoucherModal.merchantName}
                  </p>
                  <h3 className="text-base font-bold text-[#071022] mt-0.5 truncate">
                    {issuedVoucherModal.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIssuedVoucherModal(null)}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-[#F4F7FB] rounded-2xl inline-block">
              <QrMatrix value={issuedVoucherModal.qrPayload} size={184} />
            </div>

            <div className="space-y-1.5">
              <p
                className="font-mono text-sm font-bold text-[#071022] bg-[#F4F7FB] inline-block px-4 py-2 rounded-lg"
                dir="ltr"
              >
                {issuedVoucherModal.code}
              </p>
              <p className="text-xs text-slate-500">
                قدّم هذا الرمز لكاشير{' '}
                <strong className="text-[#071022]">{issuedVoucherModal.merchantName}</strong> لاستلام:{' '}
                <strong className="text-[#071022]">{issuedVoucherModal.title}</strong>
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIssuedVoucherModal(null)}
                className="w-full h-11 rounded-xl bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold cursor-pointer"
              >
                تم، إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
