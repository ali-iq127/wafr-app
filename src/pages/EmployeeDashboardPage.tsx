import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  Lock,
  LogOut,
  Plus,
  ScanLine,
  Search,
  Settings2,
  TicketCheck,
  X,
} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {POINT_VALUE_IQD, calculatePointsFromBill} from '../data/demoData';
import {
  OWNER_READONLY_MESSAGE,
  normalizeArabicDigits,
  verifyBranchGeofence,
} from '../lib/supabaseDb';
import {
  CAFE_STAFF_UPDATED_EVENT,
  STAFF_PERMISSION_META,
  STAFF_ROLE_LABELS,
  buildStaffSessionFromMember,
  clearActiveStaffSession,
  fetchCafeStaffDb,
  readActiveStaffSession,
  readLastActiveStaffSession,
  saveActiveStaffSession,
} from '../lib/cafeStaff';
import {EmployeeLoginGate} from '../components/EmployeeLoginGate';
import {BusinessLogo} from '../components/BusinessLogo';
import {SafeImage} from '../components/SafeImage';
import {ActiveStaffSession, ActiveVoucher} from '../types/wafr';

const REWARD_STOP_WORDS = new Set([
  'مجاني',
  'مجانيه',
  'مجانا',
  'قطعه',
  'كوب',
  'علي',
  'في',
  'من',
  'او',
  'مع',
  'عرض',
  'هديه',
  'خاص',
  'خاصه',
  'مكافاه',
  'قسيمه',
]);

function normalizeArabicText(raw: string): string {
  return normalizeArabicDigits(raw || '')
    .replace(/\p{Extended_Pictographic}|\p{Emoji_Presentation}/gu, ' ')
    .replace(/[\uFE0E\uFE0F\u200D]/g, ' ')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/ـ/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function titlesMatchFlexibly(a: string, b: string): boolean {
  const na = normalizeArabicText(a);
  const nb = normalizeArabicText(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 3 && nb.length >= 3 && (na.includes(nb) || nb.includes(na))) {
    return true;
  }
  const tokensA = na.split(' ').filter((t) => t.length >= 2 && !REWARD_STOP_WORDS.has(t));
  const tokensB = nb.split(' ').filter((t) => t.length >= 2 && !REWARD_STOP_WORDS.has(t));
  if (tokensA.length === 0 || tokensB.length === 0) return false;
  const setB = new Set(tokensB);
  const common = tokensA.filter((t) => setB.has(t));
  if (common.length === 0) return false;
  const minLen = Math.min(tokensA.length, tokensB.length);
  return common.length >= minLen || common.length >= 2;
}

function extractExplicitIqd(text: string): number {
  const normalized = normalizeArabicDigits(text || '').replace(/[,٬،]/g, '');
  const match = normalized.match(/(\d{3,7})\s*(?:د\.?\s*ع|دينار|iqd)/i);
  if (!match) return 0;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

export function EmployeeDashboardPage() {
  const {
    authUserProfile,
    customers,
    merchants,
    stampCards,
    vouchers,
    rewards,
    transactions,
    grantPurchasePoints,
    addStampToCard,
    verifyVoucherCode,
    setRoute,
    notify,
  } = useWafr();

  const isAdmin = authUserProfile?.role === 'admin';
  const isOwner = authUserProfile?.role === 'owner';
  const scopedCafeId = !isAdmin ? authUserProfile?.cafeId || null : null;

  const [staffSession, setStaffSession] = useState<ActiveStaffSession | null>(() => {
    if (scopedCafeId) return readActiveStaffSession(scopedCafeId);
    return readLastActiveStaffSession();
  });
  const [loginNotice, setLoginNotice] = useState<string | null>(null);

  const activeCafeId = staffSession?.cafeId || scopedCafeId || null;

  const scopedMerchants = activeCafeId
    ? merchants.filter((m) => m.id === activeCafeId)
    : scopedCafeId
      ? merchants.filter((m) => m.id === scopedCafeId)
      : merchants;
  const scopedCustomers = activeCafeId
    ? customers.filter((c) => !c.cafeId || c.cafeId === activeCafeId)
    : [];
  const scopedVouchers = activeCafeId
    ? vouchers.filter((v) => !v.merchantId || v.merchantId === activeCafeId)
    : [];
  const scopedTransactions = activeCafeId
    ? transactions.filter((t) => !t.merchantId || t.merchantId === activeCafeId)
    : [];

  const [lookup, setLookup] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [amountIqd, setAmountIqd] = useState('10000');
  const [includeStamp, setIncludeStamp] = useState(true);
  const [note, setNote] = useState('');
  const [voucherInput, setVoucherInput] = useState('');
  const [voucherResult, setVoucherResult] = useState<{
    ok: boolean;
    message: string;
    voucher?: ActiveVoucher;
  } | null>(null);
  const [verifyingVoucher, setVerifyingVoucher] = useState(false);
  const [lastGrant, setLastGrant] = useState<{points: number; ref: string; name: string} | null>(null);
  const [geofenceAlert, setGeofenceAlert] = useState<string | null>(null);
  const [geofenceOkMsg, setGeofenceOkMsg] = useState<string | null>(null);
  const [checkingGps, setCheckingGps] = useState(false);

  const selectedCustomer =
    scopedCustomers.find((c) => c.id === selectedCustomerId) ?? scopedCustomers[0];
  const selectedMerchant = activeCafeId
    ? merchants.find((m) => m.id === activeCafeId) ?? scopedMerchants[0]
    : undefined;
  const merchantStampCard =
    stampCards.find((s) => s.merchantId === selectedMerchant?.id) ?? stampCards[0];

  const loadStaffForActiveSession = useCallback(async () => {
    const targetCafeId = staffSession?.cafeId;
    if (!targetCafeId) return;
    if (staffSession.staffId.startsWith('auth:')) return;

    const res = await fetchCafeStaffDb(targetCafeId);
    const cafeInfo = merchants.find((m) => m.id === targetCafeId);

    setStaffSession((current) => {
      if (!current || current.cafeId.trim().toLowerCase() !== targetCafeId.trim().toLowerCase()) {
        return current;
      }
      if (current.staffId.startsWith('auth:')) {
        return current;
      }
      const latest = res.staff.find(
        (m) =>
          m.id === current.staffId &&
          m.cafeId.trim().toLowerCase() === targetCafeId.trim().toLowerCase()
      );
      if (!latest) {
        if (res.source !== 'supabase' || res.errorCode) {
          return current;
        }
        clearActiveStaffSession(targetCafeId);
        setLoginNotice(
          `تم إنهاء جلسة «${current.fullName}» لأن حساب الموظف لم يعد مسجّلاً في هذا النشاط التجاري.`
        );
        return null;
      }
      if (!latest.isActive) {
        clearActiveStaffSession(targetCafeId);
        setLoginNotice(
          `تم تسجيل خروج «${latest.fullName}» تلقائياً لأن حسابه تم تعطيله من لوحة التاجر.`
        );
        return null;
      }
      const refreshed = buildStaffSessionFromMember(
        latest,
        current.authMethod,
        cafeInfo?.name || current.cafeName
      );
      const changed =
        refreshed.fullName !== current.fullName ||
        refreshed.role !== current.role ||
        refreshed.cafeName !== current.cafeName ||
        JSON.stringify(refreshed.permissions) !== JSON.stringify(current.permissions);
      if (changed) {
        const nextSession = {
          ...refreshed,
          loggedInAt: current.loggedInAt,
        };
        saveActiveStaffSession(nextSession);
        return nextSession;
      }
      return current;
    });
  }, [staffSession?.cafeId, staffSession?.staffId, merchants]);

  useEffect(() => {
    void loadStaffForActiveSession();
  }, [loadStaffForActiveSession]);

  useEffect(() => {
    const onStaffUpdated = (evt: Event) => {
      const custom = evt as CustomEvent<{cafeId?: string}>;
      if (!custom.detail?.cafeId || custom.detail.cafeId === staffSession?.cafeId) {
        void loadStaffForActiveSession();
      }
    };
    window.addEventListener(CAFE_STAFF_UPDATED_EVENT, onStaffUpdated);
    return () => window.removeEventListener(CAFE_STAFF_UPDATED_EVENT, onStaffUpdated);
  }, [loadStaffForActiveSession, staffSession?.cafeId]);

  const isOwnerSession = isOwner || staffSession?.role === 'owner';
  const canAwardPoints = Boolean(
    staffSession && !isOwnerSession && staffSession.permissions.can_award_points
  );
  const canRedeemVouchers = Boolean(
    staffSession && !isOwnerSession && staffSession.permissions.can_redeem_vouchers
  );
  const canViewLogs = Boolean(
    staffSession && (isAdmin || isOwnerSession || staffSession.permissions.can_view_logs)
  );
  const canAccessMerchantPanel = Boolean(
    staffSession &&
      (staffSession.permissions.can_manage_rewards || staffSession.permissions.can_manage_staff)
  );

  const enabledPermissionChips = useMemo(() => {
    if (!staffSession) return [];
    return STAFF_PERMISSION_META.filter((p) => staffSession.permissions[p.key]);
  }, [staffSession]);

  const numericAmount = Math.max(0, Number(amountIqd) || 0);
  const previewPoints = calculatePointsFromBill(
    numericAmount,
    selectedMerchant?.rewardRatePercent ?? 10
  );
  const previewValueIqd = previewPoints * POINT_VALUE_IQD;

  const handleEmployeeLoginSuccess = (session: ActiveStaffSession) => {
    setStaffSession(session);
    setLoginNotice(null);
    setSelectedCustomerId('');
    setLookup('');
    setVoucherInput('');
    setVoucherResult(null);
    setLastGrant(null);
    const cafeLabel =
      session.cafeName ||
      merchants.find((m) => m.id === session.cafeId)?.name ||
      'النشاط التجاري';
    notify(
      `مرحباً ${session.fullName}`,
      `تم تسجيل الدخول بدور «${STAFF_ROLE_LABELS[session.role]}» في ${cafeLabel}`,
      'success'
    );
  };

  const handleSwitchOrLogoutStaff = () => {
    clearActiveStaffSession(staffSession?.cafeId || selectedMerchant?.id);
    setStaffSession(null);
    setSelectedCustomerId('');
    setLookup('');
    setNote('');
    setVoucherInput('');
    setVoucherResult(null);
    setLastGrant(null);
    setGeofenceAlert(null);
    setGeofenceOkMsg(null);
    setLoginNotice(null);
  };

  if (!staffSession) {
    return (
      <EmployeeLoginGate
        merchants={merchants}
        scopedCafeId={scopedCafeId}
        authUserProfile={authUserProfile}
        statusBanner={loginNotice}
        onLoginSuccess={handleEmployeeLoginSuccess}
        onGoToMerchantDashboard={
          isAdmin || isOwner ? () => setRoute('merchant') : undefined
        }
      />
    );
  }

  if (!selectedMerchant) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <h2 className="text-lg font-bold text-[#071022]">تعذر تحميل بيانات النشاط التجاري</h2>
        <p className="text-sm text-slate-500">
          لم يتم العثور على النشاط المرتبط بهذه الجلسة. يمكنك تسجيل الخروج وإعادة المحاولة.
        </p>
        <button
          type="button"
          onClick={handleSwitchOrLogoutStaff}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#071022] text-white text-xs font-semibold cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>تسجيل خروج الموظف</span>
        </button>
      </div>
    );
  }

  const filteredCustomers = scopedCustomers.filter((c) => {
    const qRaw = lookup.trim();
    if (!qRaw) return true;

    const qNorm = normalizeArabicText(qRaw);
    const qCompact = qNorm.replace(/\s+/g, '');
    const qDigits = normalizeArabicDigits(qRaw).replace(/\D+/g, '');

    const nameNorm = normalizeArabicText(c.name || '');
    const nameCompact = nameNorm.replace(/\s+/g, '');
    const codeNorm = normalizeArabicText(c.memberCode || '');
    const codeCompact = codeNorm.replace(/\s+/g, '');
    const idNorm = normalizeArabicText(c.id || '');
    const phoneDigits = normalizeArabicDigits(c.phone || '').replace(/\D+/g, '');

    const matchesName =
      Boolean(qNorm) && (nameNorm.includes(qNorm) || nameCompact.includes(qCompact));
    const matchesCode =
      Boolean(qCompact) &&
      (codeNorm.includes(qNorm) || codeCompact.includes(qCompact) || idNorm.includes(qCompact));
    const matchesPhone = Boolean(qDigits) && phoneDigits.includes(qDigits);

    return matchesName || matchesCode || matchesPhone;
  });

  const handleSimulateScan = () => {
    if (scopedCustomers.length === 0) return;
    const nextIdx =
      (scopedCustomers.findIndex((c) => c.id === selectedCustomerId) + 1) % scopedCustomers.length;
    setSelectedCustomerId(scopedCustomers[nextIdx].id);
    setLookup(scopedCustomers[nextIdx].memberCode);
  };

  const ensureWithinBranchGps = async (): Promise<boolean> => {
    if (!selectedMerchant.gpsLockEnabled) return true;
    setCheckingGps(true);
    setGeofenceAlert(null);
    setGeofenceOkMsg(null);
    try {
      const check = await verifyBranchGeofence(selectedMerchant);
      if (check.ok) {
        if (typeof check.distanceMeters === 'number') {
          setGeofenceOkMsg(
            `موقعك مطابق للفرع (${check.distanceMeters.toLocaleString('en-US')} م من مركز الفرع).`
          );
        }
        return true;
      }
      setGeofenceAlert(
        check.message || 'تنبيه: تعذر التحقق من وجودك داخل النطاق الجغرافي للفرع المسجل.'
      );
      return isAdmin;
    } finally {
      setCheckingGps(false);
    }
  };

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAwardPoints || numericAmount <= 0 || !selectedCustomer) return;
    const allowed = await ensureWithinBranchGps();
    if (!allowed) return;
    const res = grantPurchasePoints({
      customerId: selectedCustomer.id,
      merchantId: selectedMerchant.id,
      amountIqd: numericAmount,
      branch: `فرع ${selectedMerchant.city}`,
      employeeName: staffSession.fullName,
      note,
      includeStamp,
    });
    if (res) {
      setLastGrant({points: res.pointsEarned, ref: res.reference, name: selectedCustomer.name});
      setNote('');
    }
  };

  const handleQuickStamp = async () => {
    if (!canAwardPoints) return;
    const allowed = await ensureWithinBranchGps();
    if (!allowed) return;
    addStampToCard(merchantStampCard.id, staffSession.fullName);
  };

  const handleVerifyVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRedeemVouchers || verifyingVoucher) return;
    setVerifyingVoucher(true);
    setVoucherResult(null);
    try {
      const allowed = await ensureWithinBranchGps();
      if (!allowed) return;
      const res = await verifyVoucherCode(voucherInput);
      setVoucherResult({ok: res.ok, message: res.message, voucher: res.voucher});
      if (res.ok) setVoucherInput('');
    } finally {
      setVerifyingVoucher(false);
    }
  };

  const resolveVoucherValue = (
    voucher: ActiveVoucher
  ): {
    points: number;
    valueIqd: number;
    source: 'voucher' | 'reward' | 'stamp' | 'transaction' | 'title' | 'none';
  } => {
    const targetCafeId = (voucher.merchantId || activeCafeId || '').trim().toLowerCase();
    const matchesTargetCafe = (candidate?: string | null) => {
      if (!targetCafeId) return false;
      return (candidate || '').trim().toLowerCase() === targetCafeId;
    };

    // 1. Unified equation for points-based vouchers (always points * POINT_VALUE_IQD)
    const directPoints = Math.max(0, Math.round(Number(voucher.pointsUsed) || 0));
    if (directPoints > 0) {
      return {
        points: directPoints,
        valueIqd: directPoints * POINT_VALUE_IQD,
        source: 'voucher',
      };
    }

    const cafeRewards = targetCafeId
      ? rewards.filter((r) => matchesTargetCafe(r.merchantId) || matchesTargetCafe(r.businessId))
      : [];
    const cafeStampCards = targetCafeId
      ? stampCards.filter((s) => matchesTargetCafe(s.merchantId))
      : [];

    const normalizedVoucherTitle = normalizeArabicText(voucher.title || '');

    // 2. Match reward strictly within the same cafe_id: reward_id first, then exact normalized title, then flexible title (emoji/space stripped)
    const matchedReward =
      (voucher.rewardId
        ? cafeRewards.find((r) => r.id === voucher.rewardId)
        : undefined) ??
      (normalizedVoucherTitle
        ? cafeRewards.find((r) => normalizeArabicText(r.title || '') === normalizedVoucherTitle)
        : undefined) ??
      cafeRewards.find((r) => titlesMatchFlexibly(r.title || '', voucher.title || ''));

    if (matchedReward) {
      const rewardPoints = Math.max(0, Math.round(Number(matchedReward.pointsCost) || 0));
      const rewardValueIqd = Math.max(0, Math.round(Number(matchedReward.valueIqd) || 0));
      if (rewardPoints > 0) {
        return {
          points: rewardPoints,
          valueIqd: rewardPoints * POINT_VALUE_IQD,
          source: 'reward',
        };
      }
      if (rewardValueIqd > 0) {
        return {
          points: 0,
          valueIqd: rewardValueIqd,
          source: 'reward',
        };
      }
      const embeddedInReward =
        extractExplicitIqd(matchedReward.voucherLabel || '') ||
        extractExplicitIqd(matchedReward.title || '');
      if (embeddedInReward > 0) {
        return {points: 0, valueIqd: embeddedInReward, source: 'reward'};
      }
    }

    // 3. Match stamp card reward for stamp/free vouchers (e.g., كيك + لاتيه مجاناً)
    const matchedStampCard = cafeStampCards.find(
      (card) =>
        titlesMatchFlexibly(card.rewardLabel || '', voucher.title || '') ||
        titlesMatchFlexibly(card.title || '', voucher.title || '')
    );
    if (matchedStampCard) {
      const embeddedInStamp = extractExplicitIqd(
        `${matchedStampCard.rewardLabel || ''} ${matchedStampCard.title || ''}`
      );
      if (embeddedInStamp > 0) {
        return {points: 0, valueIqd: embeddedInStamp, source: 'stamp'};
      }
      const stampCatalogReward = cafeRewards.find(
        (r) =>
          titlesMatchFlexibly(r.title || '', matchedStampCard.rewardLabel || '') ||
          titlesMatchFlexibly(r.title || '', matchedStampCard.title || '')
      );
      if (stampCatalogReward) {
        const sPoints = Math.max(0, Math.round(Number(stampCatalogReward.pointsCost) || 0));
        const sValue = Math.max(0, Math.round(Number(stampCatalogReward.valueIqd) || 0));
        if (sPoints > 0) {
          return {points: sPoints, valueIqd: sPoints * POINT_VALUE_IQD, source: 'stamp'};
        }
        if (sValue > 0) {
          return {points: 0, valueIqd: sValue, source: 'stamp'};
        }
      }
    }

    // 4. Fallback to redemption transaction history strictly inside the same cafe_id
    const codeLower = (voucher.code || '').trim().toLowerCase();
    const cafeRedemptions = targetCafeId
      ? transactions.filter(
          (tx) => matchesTargetCafe(tx.merchantId) && Number(tx.pointsDelta) < 0
        )
      : scopedTransactions.filter((tx) => Number(tx.pointsDelta) < 0);

    const matchedTx =
      (codeLower
        ? cafeRedemptions.find(
            (tx) =>
              (tx.note || '').toLowerCase().includes(codeLower) ||
              (tx.reference || '').toLowerCase().includes(codeLower)
          )
        : undefined) ??
      (normalizedVoucherTitle.length >= 3
        ? cafeRedemptions.find((tx) => {
            const noteNorm = normalizeArabicText(tx.note || '');
            return (
              noteNorm.includes(normalizedVoucherTitle) ||
              titlesMatchFlexibly(tx.note || '', voucher.title || '')
            );
          })
        : undefined);

    if (matchedTx) {
      const txPoints = Math.abs(Math.round(Number(matchedTx.pointsDelta) || 0));
      if (txPoints > 0) {
        return {
          points: txPoints,
          valueIqd: txPoints * POINT_VALUE_IQD,
          source: 'transaction',
        };
      }
    }

    // 5. Explicit IQD discount mentioned in voucher title (e.g., خصم 5,000 د.ع)
    const embeddedInTitle = extractExplicitIqd(voucher.title || '');
    if (embeddedInTitle > 0) {
      return {points: 0, valueIqd: embeddedInTitle, source: 'title'};
    }

    return {points: 0, valueIqd: 0, source: 'none'};
  };

  const readyVouchers = scopedVouchers.filter((v) => v.status === 'جاهز للاستخدام');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <BusinessLogo
            src={selectedMerchant.logoUrl}
            alt={selectedMerchant.name}
            sizeClass="w-14 h-14"
            roundedClass="rounded-2xl"
            iconClass="w-6 h-6"
          />
          <div className="space-y-2 min-w-0">
            <h2 className="text-2xl font-bold text-[#071022]">بوابة الموظف والكاشير</h2>
            <p className="text-sm text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span>
                الموظف: <strong className="text-[#071022]">{staffSession.fullName}</strong>
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#EEF4FF] text-[#1D63ED] text-[11px] font-semibold">
                {STAFF_ROLE_LABELS[staffSession.role]}
              </span>
              <span>· {selectedMerchant.name} · المكافأة الحالية:</span>
              <strong className="text-[#071022]">{selectedMerchant.rewardTitle}</strong>
            </p>

          {/* Active Session Loaded Permissions */}
          <div className="flex flex-wrap items-center gap-1.5">
            {enabledPermissionChips.length > 0 ? (
              enabledPermissionChips.map((p) => (
                <span
                  key={p.key}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 text-[11px] font-medium text-emerald-800"
                >
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>{p.shortLabel}</span>
                </span>
              ))
            ) : (
              <span className="text-[11px] font-medium text-amber-700">
                لا توجد صلاحيات تنفيذية مفعّلة في هذه الجلسة
              </span>
            )}
          </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canAwardPoints && (
            <button
              type="button"
              onClick={handleSimulateScan}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <ScanLine className="w-4 h-4" />
              <span>محاكاة مسح رمز الزبون</span>
            </button>
          )}

          {canAccessMerchantPanel && (
            <button
              type="button"
              onClick={() => setRoute('merchant')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#071022] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings2 className="w-4 h-4 text-[#1D63ED]" />
              <span>لوحة التاجر</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSwitchOrLogoutStaff}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>تبديل الموظف / تسجيل خروج</span>
          </button>
        </div>
      </div>

      {/* Rule 1: Owner read-only analytics guidance banner */}
      {isOwnerSession && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 flex items-center gap-3 text-xs font-semibold text-amber-900">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{OWNER_READONLY_MESSAGE}</span>
        </div>
      )}

      {/* Optional GPS Geofence Status & Alert */}
      {selectedMerchant.gpsLockEnabled && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            geofenceAlert
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : geofenceOkMsg
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-[#1D63ED]/25 bg-[#EEF4FF]/70 text-[#071022]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {geofenceAlert ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <LocateFixed className="w-4 h-4 text-[#1D63ED] shrink-0 mt-0.5" />
            )}
            <p className="leading-relaxed font-medium">
              {geofenceAlert ||
                geofenceOkMsg ||
                `التحقق من النطاق الجغرافي (GPS) مفعّل لهذا الفرع (الحد المسموح: ${Math.max(
                  50,
                  Math.floor(selectedMerchant.branchRadiusMeters || 250)
                ).toLocaleString('en-US')} م).`}
            </p>
          </div>
          <button
            type="button"
            disabled={checkingGps}
            onClick={() => void ensureWithinBranchGps()}
            className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[#071022] font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {checkingGps ? 'جارٍ التحقق...' : 'التحقق من الموقع الآن'}
          </button>
        </div>
      )}

      {/* Main Two-Column POS Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column: Grant Points & Stamp Puncher */}
        <div className="lg:col-span-7 space-y-6">
          {/* Customer Finder */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-base font-bold text-[#071022]">1. اختيار الزبون</h3>
              <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-[#F4F7FB] text-xs font-semibold text-[#071022]">
                <Lock className="w-3.5 h-3.5 text-[#1D63ED]" />
                <span>
                  {selectedMerchant.name} (نسبة مثبتة {selectedMerchant.rewardRatePercent}%)
                </span>
              </span>
            </div>

            <div className="relative mb-3">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={lookup}
                onChange={(e) => setLookup(e.target.value)}
                placeholder="ابحث بالاسم أو رقم الهاتف أو الكود..."
                className="w-full h-11 pr-10 pl-9 rounded-lg border border-slate-200 bg-[#F8FAFC] focus:bg-white text-sm"
              />
              {lookup && (
                <button
                  type="button"
                  onClick={() => setLookup('')}
                  aria-label="مسح البحث"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md hover:bg-slate-200/70 text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {filteredCustomers.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                {filteredCustomers.map((c) => {
                  const active = c.id === selectedCustomerId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCustomerId(c.id)}
                      className={`p-3 rounded-xl border text-right transition-colors cursor-pointer ${
                        active
                          ? 'border-[#1D63ED] bg-[#1D63ED]/5'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#071022] truncate">
                          {c.name}
                        </span>
                        <span className="text-[11px] font-medium text-[#1D63ED] shrink-0">
                          {c.tier}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5 truncate">
                        {c.points.toLocaleString('en-US')} نقطة · {c.phone}
                      </p>
                      {c.memberCode && (
                        <p
                          className="text-[10px] font-mono text-slate-400 mt-0.5 tabular-nums text-right"
                          dir="ltr"
                        >
                          {c.memberCode}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-500">
                لا يوجد زبون مطابق لـ «{lookup.trim()}» داخل {selectedMerchant.name}.
              </div>
            )}
          </div>

          {/* Grant Purchase Points Form */}
          <form
            onSubmit={handleGrant}
            className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#071022]">2. تسجيل الحساب ومنح النقاط</h3>
              {!canAwardPoints && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                  <Lock className="w-3 h-3" />
                  <span>غير مصرح</span>
                </span>
              )}
            </div>

            {!canAwardPoints && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                {isOwnerSession
                  ? OWNER_READONLY_MESSAGE
                  : 'حسابك لا يملك صلاحية منح النقاط والأختام (can_award_points).'}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pos-amount" className="block text-xs font-medium text-slate-600 mb-1.5">
                  قيمة الطلب (د.ع)
                </label>
                <input
                  id="pos-amount"
                  type="number"
                  min="500"
                  step="500"
                  disabled={!canAwardPoints}
                  value={amountIqd}
                  onChange={(e) => setAmountIqd(e.target.value)}
                  className="w-full h-12 px-4 rounded-xl border border-slate-200 text-lg font-bold tabular-nums text-[#071022] disabled:bg-slate-50 disabled:text-slate-400"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[5000, 10000, 15000, 25000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={!canAwardPoints}
                      onClick={() => setAmountIqd(String(preset))}
                      className="px-2.5 py-1 rounded-md bg-[#F4F7FB] hover:bg-slate-200 disabled:opacity-50 text-xs font-medium text-slate-700 tabular-nums cursor-pointer disabled:cursor-not-allowed"
                    >
                      {preset.toLocaleString('en-US')} د.ع
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#071022] text-white p-4 flex flex-col justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-blue-200">
                  <Lock className="w-3 h-3" />
                  <span>نسبة المكافأة المثبتة: {selectedMerchant.rewardRatePercent}%</span>
                </span>
                <p className="text-3xl font-bold tabular-nums mt-1">
                  +{previewPoints.toLocaleString('en-US')}
                  <span className="text-sm font-normal text-blue-100 mr-1.5">نقطة</span>
                </p>
                <p className="text-[11px] text-slate-300 mt-1 tabular-nums">
                  تعادل {previewValueIqd.toLocaleString('en-US')} د.ع (كل نقطة = {POINT_VALUE_IQD} د.ع)
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="pos-note" className="block text-xs font-medium text-slate-600 mb-1.5">
                ملاحظة اختيارية
              </label>
              <input
                id="pos-note"
                type="text"
                disabled={!canAwardPoints}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="مثال: سبانش لاتيه + قطعة كيك"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm disabled:bg-slate-50"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  disabled={!canAwardPoints}
                  checked={includeStamp}
                  onChange={(e) => setIncludeStamp(e.target.checked)}
                  className="w-4 h-4 accent-[#1D63ED] rounded"
                />
                <span>إضافة ختم رقمي أيضاً ({merchantStampCard.merchantName})</span>
              </label>

              <button
                type="submit"
                disabled={!canAwardPoints || checkingGps}
                className="h-12 px-7 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                تأكيد ومنح النقاط
              </button>
            </div>

            {lastGrant && (
              <div className="rounded-xl bg-[#F4F7FB] border border-slate-200 p-3.5 flex items-center gap-3 text-xs text-[#071022]">
                <CheckCircle2 className="w-4 h-4 text-[#1D63ED] shrink-0" />
                <span>
                  آخر عملية ناجحة: تمت إضافة{' '}
                  <strong className="tabular-nums">{lastGrant.points}</strong> نقطة لحساب{' '}
                  <strong>{lastGrant.name}</strong> (مرجع: {lastGrant.ref}).
                </span>
              </div>
            )}
          </form>
        </div>

        {/* Left Column: Stamp Punch + Voucher Verification + Shift Log */}
        <div className="lg:col-span-5 space-y-6">
          {/* Quick Stamp Card Action */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-bold text-[#071022]">ختم سريع</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {merchantStampCard.merchantName} · {merchantStampCard.title}
                </p>
              </div>
              <span className="text-sm font-bold text-[#1D63ED] tabular-nums">
                {merchantStampCard.currentStamps}/{merchantStampCard.totalStamps}
              </span>
            </div>

            <button
              type="button"
              disabled={!canAwardPoints || checkingGps}
              onClick={() => void handleQuickStamp()}
              className="w-full h-12 rounded-xl bg-[#071022] hover:bg-[#0F2144] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                {!canAwardPoints
                  ? 'صلاحية منح الأختام غير مفعّلة'
                  : checkingGps
                    ? 'جارٍ التحقق من الموقع...'
                    : 'إضافة +1 ختم الآن'}
              </span>
            </button>
          </div>

          {/* Redeem Voucher Verification */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#071022] inline-flex items-center gap-2">
                  <TicketCheck className="w-4 h-4 text-[#1D63ED]" />
                  <span>التحقق من قسيمة مكافأة</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  أدخل رمز القسيمة حتى تتصرف للزبون وتتحدّث حالتها فوراً
                </p>
              </div>
              {!canRedeemVouchers && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 shrink-0">
                  <Lock className="w-3 h-3" />
                  <span>غير مصرح</span>
                </span>
              )}
            </div>

            {!canRedeemVouchers ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-3 text-xs font-medium text-amber-900">
                {isOwnerSession
                  ? OWNER_READONLY_MESSAGE
                  : 'حسابك لا يملك صلاحية التحقق وصرف القسائم (can_redeem_vouchers).'}
              </div>
            ) : (
              <>
                <form onSubmit={(e) => void handleVerifyVoucher(e)} className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value)}
                    placeholder="WFR-7724-MNS"
                    className="flex-1 min-w-0 h-11 px-3 rounded-lg border border-slate-200 text-sm font-mono uppercase text-right"
                  />
                  <button
                    type="submit"
                    disabled={verifyingVoucher}
                    className="px-4 h-11 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {verifyingVoucher ? 'جارٍ الصرف...' : 'تحقق وصرف'}
                  </button>
                </form>

            {readyVouchers.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-500">قسائم نشطة جاهزة للتحقق والصرف:</p>
                <div className="space-y-1.5">
                  {readyVouchers.slice(0, 4).map((v) => {
                    const vValue = resolveVoucherValue(v);
                    const hasValue = vValue.valueIqd > 0 || vValue.points > 0;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setVoucherInput(v.code)}
                        className="w-full px-2.5 py-2.5 rounded-xl bg-[#F4F7FB] hover:bg-[#E8EFFA] flex flex-col gap-2 text-right transition-colors cursor-pointer"
                      >
                        <div className="w-full flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-[#071022] shrink-0">
                              <SafeImage
                                src={v.imageUrl}
                                alt={v.title}
                                fallbackIcon="gift"
                                compact
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#071022] truncate">{v.title}</p>
                              <p className="text-[11px] text-slate-500 truncate">{v.merchantName}</p>
                            </div>
                          </div>
                          <span
                            className="font-mono text-[11px] font-semibold text-[#1D63ED] shrink-0 tabular-nums"
                            dir="ltr"
                          >
                            {v.code}
                          </span>
                        </div>
                        <div className="w-full flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                          {hasValue ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 tabular-nums">
                              <span>
                                خصم: {vValue.valueIqd.toLocaleString('en-US')} د.ع
                              </span>
                              {vValue.points > 0 && (
                                <>
                                  <span className="text-emerald-400">·</span>
                                  <span>{vValue.points.toLocaleString('en-US')} نقطة</span>
                                </>
                              )}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800">
                              مكافأة مجانية — حدد السعر من لوحة التاجر
                            </span>
                          )}
                          <span className="text-[10px] font-medium text-slate-500 shrink-0">
                            انقر لاختيار الرمز
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {voucherResult && (() => {
              const redeemedValue =
                voucherResult.ok && voucherResult.voucher
                  ? resolveVoucherValue(voucherResult.voucher)
                  : null;
              const hasRedeemedValue = Boolean(
                redeemedValue && (redeemedValue.valueIqd > 0 || redeemedValue.points > 0)
              );
              return (
                <div
                  className={`rounded-xl px-3.5 py-3 text-xs font-semibold flex items-start gap-2.5 ${
                    voucherResult.ok
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {voucherResult.voucher && (
                    <div className="w-10 h-10 rounded-lg overflow-hidden border border-emerald-200 bg-[#071022] shrink-0">
                      <SafeImage
                        src={voucherResult.voucher.imageUrl}
                        alt={voucherResult.voucher.title}
                        fallbackIcon="gift"
                        compact
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="leading-snug">{voucherResult.message}</p>
                    {voucherResult.ok && voucherResult.voucher && (
                      <div className="flex flex-wrap items-center gap-2">
                        {hasRedeemedValue && redeemedValue ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-xs font-extrabold text-emerald-900 tabular-nums">
                            <span>
                              خصم: {redeemedValue.valueIqd.toLocaleString('en-US')} د.ع
                            </span>
                            {redeemedValue.points > 0 && (
                              <>
                                <span className="text-emerald-400">·</span>
                                <span>{redeemedValue.points.toLocaleString('en-US')} نقطة</span>
                              </>
                            )}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800">
                            مكافأة مجانية — حدد السعر من لوحة التاجر
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
              </>
            )}
          </div>

          {/* Shift Recent Actions */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-bold text-[#071022]">آخر عمليات الشفت</h3>
              {!canViewLogs && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                  <Lock className="w-3 h-3" />
                  <span>غير مصرح</span>
                </span>
              )}
            </div>
            {!canViewLogs ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-3 text-xs font-medium text-amber-900">
                حسابك لا يملك صلاحية عرض سجل العمليات (can_view_logs).
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {scopedTransactions.slice(0, 4).map((tx) => (
                  <div
                    key={tx.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#071022] truncate">{tx.customerName}</p>
                      <p className="text-slate-500 truncate">
                        {tx.type} · {tx.time}
                      </p>
                    </div>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        tx.pointsDelta >= 0 ? 'text-emerald-700' : 'text-[#071022]'
                      }`}
                      dir="ltr"
                    >
                      {tx.pointsDelta >= 0 ? `+${tx.pointsDelta}` : tx.pointsDelta}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
