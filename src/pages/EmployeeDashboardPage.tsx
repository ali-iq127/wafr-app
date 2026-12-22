import React, {useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  Lock,
  Plus,
  ScanLine,
  Search,
  TicketCheck,
} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {POINT_VALUE_IQD, calculatePointsFromBill} from '../data/demoData';
import {OWNER_READONLY_MESSAGE, verifyBranchGeofence} from '../lib/supabaseDb';
import {SafeImage} from '../components/SafeImage';
import {ActiveVoucher} from '../types/wafr';

export function EmployeeDashboardPage() {
  const {
    authUserProfile,
    customers,
    merchants,
    stampCards,
    vouchers,
    transactions,
    grantPurchasePoints,
    addStampToCard,
    verifyVoucherCode,
  } = useWafr();

  const isAdmin = authUserProfile?.role === 'admin';
  const isOwner = authUserProfile?.role === 'owner';
  const scopedCafeId = !isAdmin ? authUserProfile?.cafeId || null : null;

  const scopedMerchants = scopedCafeId
    ? merchants.filter((m) => m.id === scopedCafeId)
    : merchants;
  const activeMerchants = scopedMerchants.filter((m) => m.status === 'نشط');
  const scopedCustomers = scopedCafeId
    ? customers.filter((c) => !c.cafeId || c.cafeId === scopedCafeId)
    : customers;
  const scopedVouchers = scopedCafeId
    ? vouchers.filter((v) => !v.merchantId || v.merchantId === scopedCafeId)
    : vouchers;
  const scopedTransactions = scopedCafeId
    ? transactions.filter((t) => !t.merchantId || t.merchantId === scopedCafeId)
    : transactions;

  const [selectedMerchantId, setSelectedMerchantId] = useState(
    scopedCafeId || activeMerchants[0]?.id || ''
  );
  const [lookup, setLookup] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(scopedCustomers[0]?.id || '');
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
  const selectedMerchant = scopedCafeId
    ? scopedMerchants[0]
    : activeMerchants.find((m) => m.id === selectedMerchantId) ??
      activeMerchants[0] ??
      scopedMerchants[0];
  const merchantStampCard =
    stampCards.find((s) => s.merchantId === selectedMerchant?.id) ?? stampCards[0];

  const numericAmount = Math.max(0, Number(amountIqd) || 0);
  const previewPoints = calculatePointsFromBill(
    numericAmount,
    selectedMerchant?.rewardRatePercent ?? 10
  );
  const previewValueIqd = previewPoints * POINT_VALUE_IQD;

  if (!selectedMerchant) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <h2 className="text-lg font-bold text-[#071022]">لا توجد أنشطة تجارية متاحة لنقطة الكاشير</h2>
        <p className="text-sm text-slate-500">
          {isAdmin
            ? 'أنشئ نشاطاً تجارياً أولاً من لوحة المدير العام ليتم ربط عمليات النقاط والقسائم به.'
            : 'يرجى التواصل مع إدارة المنصة للتحقق من ربط حسابك بالنشاط التجاري.'}
        </p>
      </div>
    );
  }

  const filteredCustomers = scopedCustomers.filter((c) => {
    const q = lookup.trim();
    if (!q) return true;
    return (
      c.name.includes(q) ||
      c.phone.includes(q) ||
      c.memberCode.toLowerCase().includes(q.toLowerCase())
    );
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
    if (isOwner || numericAmount <= 0 || !selectedCustomer) return;
    const allowed = await ensureWithinBranchGps();
    if (!allowed) return;
    const res = grantPurchasePoints({
      customerId: selectedCustomer.id,
      merchantId: selectedMerchant.id,
      amountIqd: numericAmount,
      branch: `فرع ${selectedMerchant.city}`,
      employeeName: 'محمد طارق',
      note,
      includeStamp,
    });
    if (res) {
      setLastGrant({points: res.pointsEarned, ref: res.reference, name: selectedCustomer.name});
      setNote('');
    }
  };

  const handleQuickStamp = async () => {
    if (isOwner) return;
    const allowed = await ensureWithinBranchGps();
    if (!allowed) return;
    addStampToCard(merchantStampCard.id, 'محمد طارق');
  };

  const handleVerifyVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOwner || verifyingVoucher) return;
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

  const readyVouchers = scopedVouchers.filter((v) => v.status === 'جاهز للاستخدام');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#071022]">بوابة الموظف والكاشير</h2>
          <p className="text-sm text-slate-500 mt-1">
            الموظف: محمد طارق · {selectedMerchant.name} · المكافأة الحالية:{' '}
            <strong className="text-[#071022]">{selectedMerchant.rewardTitle}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleSimulateScan}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <ScanLine className="w-4 h-4" />
          <span>محاكاة مسح رمز الزبون</span>
        </button>
      </div>

      {/* Rule 1: Owner read-only analytics guidance banner */}
      {isOwner && (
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
              <select
                value={selectedMerchantId}
                onChange={(e) => setSelectedMerchantId(e.target.value)}
                aria-label="اختيار النشاط التجاري"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-[#071022]"
              >
                {activeMerchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (نسبة مثبتة {m.rewardRatePercent}%)
                  </option>
                ))}
              </select>
            </div>

            <div className="relative mb-3">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={lookup}
                onChange={(e) => setLookup(e.target.value)}
                placeholder="ابحث بالاسم أو رقم 077/078/075 أو رمز العضوية..."
                className="w-full h-11 pr-10 pl-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC] focus:bg-white text-sm"
              />
            </div>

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
                      <span className="text-sm font-semibold text-[#071022] truncate">{c.name}</span>
                      <span className="text-[11px] font-medium text-[#1D63ED]">{c.tier}</span>
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {c.points.toLocaleString('en-US')} نقطة · {c.phone}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grant Purchase Points Form */}
          <form
            onSubmit={handleGrant}
            className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5"
          >
            <h3 className="text-base font-bold text-[#071022]">2. تسجيل الحساب ومنح النقاط</h3>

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
                  value={amountIqd}
                  onChange={(e) => setAmountIqd(e.target.value)}
                  className="w-full h-12 px-4 rounded-xl border border-slate-200 text-lg font-bold tabular-nums text-[#071022]"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[5000, 10000, 15000, 25000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountIqd(String(preset))}
                      className="px-2.5 py-1 rounded-md bg-[#F4F7FB] hover:bg-slate-200 text-xs font-medium text-slate-700 tabular-nums cursor-pointer"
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
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="مثال: سبانش لاتيه + قطعة كيك"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeStamp}
                  onChange={(e) => setIncludeStamp(e.target.checked)}
                  className="w-4 h-4 accent-[#1D63ED] rounded"
                />
                <span>إضافة ختم رقمي أيضاً ({merchantStampCard.merchantName})</span>
              </label>

              <button
                type="submit"
                disabled={isOwner || checkingGps}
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
              disabled={isOwner || checkingGps}
              onClick={() => void handleQuickStamp()}
              className="w-full h-12 rounded-xl bg-[#071022] hover:bg-[#0F2144] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{checkingGps ? 'جارٍ التحقق من الموقع...' : 'إضافة +1 ختم الآن'}</span>
            </button>
          </div>

          {/* Redeem Voucher Verification */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#071022] inline-flex items-center gap-2">
                <TicketCheck className="w-4 h-4 text-[#1D63ED]" />
                <span>التحقق من قسيمة مكافأة</span>
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                أدخل رمز القسيمة حتى تتصرف للزبون وتتحدّث حالتها فوراً
              </p>
            </div>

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
                disabled={isOwner || verifyingVoucher}
                className="px-4 h-11 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {verifyingVoucher ? 'جارٍ الصرف...' : 'تحقق وصرف'}
              </button>
            </form>

            {readyVouchers.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-500">قسائم نشطة جاهزة للتحقق والصرف:</p>
                <div className="space-y-1.5">
                  {readyVouchers.slice(0, 4).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVoucherInput(v.code)}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#F4F7FB] hover:bg-[#E8EFFA] flex items-center justify-between gap-2.5 text-right transition-colors cursor-pointer"
                    >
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
                    </button>
                  ))}
                </div>
              </div>
            )}

            {voucherResult && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2.5 ${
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
                <span className="leading-snug">{voucherResult.message}</span>
              </div>
            )}
          </div>

          {/* Shift Recent Actions */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
            <h3 className="text-base font-bold text-[#071022] mb-3">آخر عمليات الشفت</h3>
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
          </div>
        </div>
      </div>
    </div>
  );
}
