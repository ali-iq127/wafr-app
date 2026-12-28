import React, {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  CheckSquare,
  Clock,
  Coins,
  Plus,
  Search,
  Send,
  Square,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import {
  IFRAME_NOTIFICATIONS_NOTICE,
  isRunningInIframe,
  useWafr,
} from '../context/WafrContext';
import {normalizeArabicDigits} from '../lib/supabaseDb';
import {
  SendCustomerNotificationsResult,
  sendMerchantCustomerNotifications,
} from '../lib/customerNotifications';
import {CustomerProfile, Merchant} from '../types/wafr';

interface MerchantCustomersSectionProps {
  merchant: Merchant;
}

type AbsenceFilter = 'all' | '7' | '14' | '30';
type SortMode = 'absence_desc' | 'points_desc' | 'vouchers_desc';

function normalizeSearchText(raw: string): string {
  return normalizeArabicDigits(raw || '')
    .replace(/[\u064B-\u065F\u0670ـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function parseTransactionDateMs(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const cleaned = normalizeArabicDigits(String(dateStr)).trim();
  if (!cleaned) return null;
  const isoMatch = cleaned.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const d = new Date(year, month, day);
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  }
  const slashMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]) - 1;
    const year = Number(slashMatch[3]);
    const d = new Date(year, month, day);
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  }
  const parsed = Date.parse(cleaned);
  if (Number.isNaN(parsed)) return null;
  const d = new Date(parsed);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function formatDaysAgo(days: number | null): {
  label: string;
  toneClass: string;
} {
  if (days === null) {
    return {
      label: 'غير محدد',
      toneClass: 'bg-slate-100 text-slate-600 border-slate-200',
    };
  }
  if (days <= 0) {
    return {
      label: 'اليوم',
      toneClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (days === 1) {
    return {
      label: 'أمس (يوم واحد)',
      toneClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (days >= 30) {
    return {
      label: `منذ ${days} يوم`,
      toneClass: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (days >= 14) {
    return {
      label: `منذ ${days} يوم`,
      toneClass: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (days >= 7) {
    return {
      label: `منذ ${days} يوم`,
      toneClass: 'bg-amber-50/70 text-amber-800 border-amber-200/80',
    };
  }
  return {
    label: `منذ ${days} أيام`,
    toneClass: 'bg-sky-50 text-sky-700 border-sky-200',
  };
}

interface EnrichedCustomerRow {
  customer: CustomerProfile;
  points: number;
  activeVouchersCount: number;
  totalVouchersCount: number;
  lastVisitDate: string | null;
  daysSinceLastVisit: number | null;
}

export function MerchantCustomersSection({merchant}: MerchantCustomersSectionProps) {
  const {
    authUserProfile,
    customers,
    vouchers,
    transactions,
    pushPermission,
    sendBrowserNotification,
    grantBonusPoints,
    notify,
  } = useWafr();

  const [search, setSearch] = useState('');
  const [absenceFilter, setAbsenceFilter] = useState<AbsenceFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('absence_desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<
    (SendCustomerNotificationsResult & {browserNotifSent: boolean}) | null
  >(null);

  const [grantTarget, setGrantTarget] = useState<EnrichedCustomerRow | null>(null);
  const [grantPointsInput, setGrantPointsInput] = useState('');
  const [grantNoteInput, setGrantNoteInput] = useState('');
  const [grantError, setGrantError] = useState<string | null>(null);
  const [grantSubmitting, setGrantSubmitting] = useState(false);

  const templates = useMemo(
    () => [
      {
        label: 'اشتقنا لك + نقاط إضافية',
        title: `اشتقنا لك في ${merchant.name}`,
        body: 'اشتقنا لك! عد اليوم واحصل على نقاط إضافية مع طلبك القادم.',
      },
      {
        label: 'تذكير بالقسائم النشطة',
        title: `قسائمك بانتظارك في ${merchant.name}`,
        body: 'لديك مكافآت جاهزة للاستخدام الآن! تفضل بزيارتنا واستفد منها قبل انتهاء الصلاحية.',
      },
      {
        label: 'عرض خاص اليوم',
        title: `عرض خاص اليوم من ${merchant.name}`,
        body: 'عرض محدود لزبائننا المميزين اليوم — زرنا واكسب نقاطاً مضاعفة على فاتورتك.',
      },
    ],
    [merchant.name]
  );

  // Strictly isolated records for this cafe_id
  const cafeCustomers = useMemo(
    () => customers.filter((c) => !c.cafeId || c.cafeId === merchant.id),
    [customers, merchant.id]
  );

  const cafeVouchers = useMemo(
    () => vouchers.filter((v) => v.merchantId === merchant.id),
    [vouchers, merchant.id]
  );

  const cafeTransactions = useMemo(
    () => transactions.filter((t) => t.merchantId === merchant.id),
    [transactions, merchant.id]
  );

  const enrichedRows = useMemo<EnrichedCustomerRow[]>(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    return cafeCustomers.map((customer) => {
      const customerIdLower = (customer.id || '').trim().toLowerCase();
      const customerPhoneDigits = normalizeArabicDigits(customer.phone || '').replace(/\D+/g, '');
      const customerEmailLower = (customer.email || '').trim().toLowerCase();

      const customerVouchers = cafeVouchers.filter((v) => {
        if (v.customerId && v.customerId.trim().toLowerCase() === customerIdLower) return true;
        if (
          customerPhoneDigits &&
          v.customerPhone &&
          normalizeArabicDigits(v.customerPhone).replace(/\D+/g, '') === customerPhoneDigits
        ) {
          return true;
        }
        if (
          customerEmailLower &&
          v.customerEmail &&
          v.customerEmail.trim().toLowerCase() === customerEmailLower
        ) {
          return true;
        }
        return false;
      });

      const activeVouchersCount = customerVouchers.filter(
        (v) =>
          v.status === 'جاهز للاستخدام' &&
          v.lifecycleStatus !== 'redeemed' &&
          v.lifecycleStatus !== 'expired'
      ).length;

      const customerTx = cafeTransactions.filter((t) => {
        if (t.customerId && t.customerId.trim().toLowerCase() === customerIdLower) return true;
        if (!t.customerId && t.customerName && t.customerName.trim() === customer.name.trim()) {
          return true;
        }
        return false;
      });

      let latestMs: number | null = null;
      let latestDateStr: string | null = null;
      customerTx.forEach((tx) => {
        const ms = parseTransactionDateMs(tx.date);
        if (ms !== null && (latestMs === null || ms > latestMs)) {
          latestMs = ms;
          latestDateStr = tx.date;
        }
      });

      const daysSinceLastVisit =
        latestMs !== null ? Math.max(0, Math.floor((todayStart - latestMs) / 86400000)) : null;

      return {
        customer,
        points: Math.max(0, Math.round(Number(customer.points) || 0)),
        activeVouchersCount,
        totalVouchersCount: customerVouchers.length,
        lastVisitDate: latestDateStr,
        daysSinceLastVisit,
      };
    });
  }, [cafeCustomers, cafeTransactions, cafeVouchers]);

  const filteredRows = useMemo(() => {
    const qRaw = search.trim();
    const qNorm = normalizeSearchText(qRaw);
    const qCompact = qNorm.replace(/\s+/g, '');
    const qDigits = normalizeArabicDigits(qRaw).replace(/\D+/g, '');

    const list = enrichedRows.filter((row) => {
      if (absenceFilter !== 'all') {
        const threshold = Number(absenceFilter);
        if (row.daysSinceLastVisit === null || row.daysSinceLastVisit < threshold) {
          return false;
        }
      }

      if (!qRaw) return true;
      const nameNorm = normalizeSearchText(row.customer.name || '');
      const codeNorm = normalizeSearchText(row.customer.memberCode || '');
      const codeCompact = codeNorm.replace(/\s+/g, '');
      const phoneDigits = normalizeArabicDigits(row.customer.phone || '').replace(/\D+/g, '');

      return (
        (Boolean(qNorm) && nameNorm.includes(qNorm)) ||
        (Boolean(qCompact) && (codeNorm.includes(qNorm) || codeCompact.includes(qCompact))) ||
        (Boolean(qDigits) && phoneDigits.includes(qDigits))
      );
    });

    return list.sort((a, b) => {
      if (sortMode === 'points_desc') {
        return b.points - a.points;
      }
      if (sortMode === 'vouchers_desc') {
        return b.activeVouchersCount - a.activeVouchersCount || b.points - a.points;
      }
      // absence_desc (most absent first; null dates at the bottom)
      if (a.daysSinceLastVisit === null && b.daysSinceLastVisit === null) return b.points - a.points;
      if (a.daysSinceLastVisit === null) return 1;
      if (b.daysSinceLastVisit === null) return -1;
      return b.daysSinceLastVisit - a.daysSinceLastVisit || b.points - a.points;
    });
  }, [absenceFilter, enrichedRows, search, sortMode]);

  const absent7Count = enrichedRows.filter(
    (r) => r.daysSinceLastVisit !== null && r.daysSinceLastVisit >= 7
  ).length;
  const absent14Count = enrichedRows.filter(
    (r) => r.daysSinceLastVisit !== null && r.daysSinceLastVisit >= 14
  ).length;
  const absent30Count = enrichedRows.filter(
    (r) => r.daysSinceLastVisit !== null && r.daysSinceLastVisit >= 30
  ).length;

  const selectedCustomers = useMemo(
    () =>
      enrichedRows
        .filter((r) => selectedIds.has(r.customer.id))
        .map((r) => r.customer),
    [enrichedRows, selectedIds]
  );

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    const allFilteredSelected =
      filteredRows.length > 0 && filteredRows.every((r) => selectedIds.has(r.customer.id));
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredRows.forEach((r) => next.delete(r.customer.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredRows.forEach((r) => next.add(r.customer.id));
        return next;
      });
    }
  };

  const handleSelectAbsent = (minDays = 7) => {
    const next = new Set<string>();
    enrichedRows.forEach((r) => {
      if (r.daysSinceLastVisit !== null && r.daysSinceLastVisit >= minDays) {
        next.add(r.customer.id);
      }
    });
    setSelectedIds(next);
    if (next.size === 0) {
      notify('لا يوجد زبائن غائبين حالياً', `لا يوجد زبون غائب منذ ${minDays} أيام أو أكثر.`, 'info');
    }
  };

  const openSendModal = () => {
    if (selectedCustomers.length === 0) {
      notify('حدد زبوناً واحداً على الأقل', 'اختر زبائن من الجدول قبل فتح نافذة الإشعار.', 'info');
      return;
    }
    if (!notifTitle.trim() && !notifBody.trim()) {
      setNotifTitle(templates[0].title);
      setNotifBody(templates[0].body);
    }
    setSendModalOpen(true);
  };

  const handleSendNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || selectedCustomers.length === 0) return;
    if (!notifTitle.trim() || !notifBody.trim()) {
      notify('يرجى إدخال عنوان الإشعار ونص الرسالة.', undefined, 'warning');
      return;
    }

    setSending(true);
    try {
      const res = await sendMerchantCustomerNotifications({
        cafeId: merchant.id,
        cafeName: merchant.name,
        recipients: selectedCustomers.map((c) => ({id: c.id, name: c.name})),
        title: notifTitle,
        body: notifBody,
        senderName: authUserProfile?.fullName || merchant.name,
      });

      let browserNotifSent = false;
      if (res.ok && pushPermission === 'granted') {
        browserNotifSent = sendBrowserNotification({
          key: `merchant-broadcast-${merchant.id}-${res.batchId}`,
          title: notifTitle.trim(),
          body: `${merchant.name} · ${notifBody.trim()}`,
          icon: merchant.logoUrl,
        });
      }

      setLastResult({...res, browserNotifSent});
      if (res.ok) {
        notify(
          `تم إرسال الإشعار إلى ${res.total} زبون`,
          browserNotifSent
            ? 'تم الحفظ في صندوق إشعارات الزبائن وإرسال إشعار متصفح فوري.'
            : 'تم الحفظ في صندوق إشعارات الزبائن داخل الحساب.',
          'success'
        );
        setSendModalOpen(false);
        setSelectedIds(new Set());
      } else {
        notify('تعذر إرسال الإشعار', res.warning, 'warning');
      }
    } finally {
      setSending(false);
    }
  };

  const openGrantModal = (row: EnrichedCustomerRow, e: React.MouseEvent) => {
    e.stopPropagation();
    setGrantTarget(row);
    setGrantPointsInput('');
    setGrantNoteInput('');
    setGrantError(null);
  };

  const closeGrantModal = () => {
    if (grantSubmitting) return;
    setGrantTarget(null);
    setGrantPointsInput('');
    setGrantNoteInput('');
    setGrantError(null);
  };

  const handleConfirmGrantPoints = (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantTarget || grantSubmitting) return;

    const cleanedPoints = normalizeArabicDigits(grantPointsInput).trim();
    const parsedPoints = Number(cleanedPoints);
    if (!cleanedPoints || !Number.isFinite(parsedPoints) || parsedPoints <= 0) {
      setGrantError('يرجى إدخال عدد نقاط صحيح أكبر من 0.');
      return;
    }

    setGrantError(null);
    setGrantSubmitting(true);
    try {
      const res = grantBonusPoints({
        customerId: grantTarget.customer.id,
        merchantId: merchant.id,
        points: Math.round(parsedPoints),
        branch: merchant.name,
        employeeName: authUserProfile?.fullName || merchant.name,
        note: grantNoteInput.trim() || undefined,
      });

      if (!res) {
        setGrantError('تعذر منح النقاط حالياً. تحقق من بيانات الزبون وحاول مرة أخرى.');
        return;
      }

      setGrantTarget(null);
      setGrantPointsInput('');
      setGrantNoteInput('');
      setGrantError(null);
    } finally {
      setGrantSubmitting(false);
    }
  };

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => selectedIds.has(r.customer.id));

  return (
    <div className="space-y-5">
      {/* Header & Summary KPIs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[#071022] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#1D63ED]" />
              <span>زبائن {merchant.name} وإشعارات التواصل</span>
            </h3>
            <p className="text-xs text-slate-500">
              قائمة معزولة بالكامل لزبائن هذا النشاط مع احتساب مدة الغياب من آخر عملية في السجل.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#F4F7FB] border border-slate-200 text-xs font-semibold text-[#071022] tabular-nums">
              <span>المحددون:</span>
              <span className="text-[#1D63ED]">{selectedCustomers.length}</span>
            </span>
            <button
              type="button"
              onClick={openSendModal}
              disabled={selectedCustomers.length === 0}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>إرسال إشعار للزبائن ({selectedCustomers.length})</span>
            </button>
          </div>
        </div>

        {/* Mini Absence Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#F4F7FB] px-3.5 py-3">
            <p className="text-[11px] text-slate-500">إجمالي الزبائن</p>
            <p className="text-lg font-bold text-[#071022] tabular-nums mt-0.5">
              {enrichedRows.length}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50/75 border border-amber-200/70 px-3.5 py-3">
            <p className="text-[11px] text-amber-800">غائب +7 أيام</p>
            <p className="text-lg font-bold text-amber-900 tabular-nums mt-0.5">{absent7Count}</p>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3">
            <p className="text-[11px] text-amber-800">غائب +14 يوم</p>
            <p className="text-lg font-bold text-amber-900 tabular-nums mt-0.5">{absent14Count}</p>
          </div>
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-3">
            <p className="text-[11px] text-rose-700">غائب +30 يوم</p>
            <p className="text-lg font-bold text-rose-800 tabular-nums mt-0.5">{absent30Count}</p>
          </div>
        </div>

        {/* Last Delivery Summary Banner */}
        {lastResult && (
          <div
            className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
              lastResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {lastResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <p className="font-bold">
                  ملخص الإرسال: تم توجيه الإشعار إلى {lastResult.total} زبون (
                  {lastResult.storage === 'supabase'
                    ? `محفوظ في Supabase: ${lastResult.supabaseCount}`
                    : `محفوظ محلياً داخل الصندوق: ${lastResult.localCount}`}
                  {lastResult.browserNotifSent ? ' · تم إرسال إشعار متصفح فوري' : ''})
                </p>
                {lastResult.warning && (
                  <p className="text-[11px] text-amber-800">{lastResult.warning}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLastResult(null)}
              className="text-slate-500 hover:text-[#071022] self-start sm:self-center cursor-pointer"
              aria-label="إغلاق الملخص"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filters, Search, Sort & Selection Actions */}
        <div className="flex flex-col gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث بالاسم أو رقم الهاتف أو الكود..."
                className="w-full h-10 pr-10 pl-8 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white text-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="مسح البحث"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="ترتيب الزبائن"
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-[#071022] cursor-pointer"
            >
              <option value="absence_desc">ترتيب: الأكثر غياباً</option>
              <option value="points_desc">ترتيب: الأعلى نقاطاً</option>
              <option value="vouchers_desc">ترتيب: الأكثر قسائم نشطة</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Quick Absence Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {id: 'all', label: `الكل (${enrichedRows.length})`},
                  {id: '7', label: `غائب +7 أيام (${absent7Count})`},
                  {id: '14', label: `غائب +14 يوم (${absent14Count})`},
                  {id: '30', label: `غائب +30 يوم (${absent30Count})`},
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAbsenceFilter(tab.id)}
                  className={`h-8 px-3 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    absenceFilter === tab.id
                      ? 'bg-[#071022] text-white'
                      : 'bg-[#F4F7FB] text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Bulk Selection Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#071022] cursor-pointer whitespace-nowrap"
              >
                {allFilteredSelected ? 'إلغاء تحديد الظاهرين' : 'تحديد الكل'}
              </button>
              <button
                type="button"
                onClick={() => handleSelectAbsent(7)}
                className="h-8 px-3 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-[11px] font-semibold text-amber-800 cursor-pointer whitespace-nowrap"
              >
                تحديد الغائبين
              </button>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="h-8 px-2.5 rounded-lg text-[11px] font-medium text-slate-500 hover:text-rose-600 cursor-pointer whitespace-nowrap"
                >
                  مسح التحديد
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Customers Table */}
        {filteredRows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center text-xs text-slate-500">
            لا يوجد زبائن مطابقين للفلتر أو البحث الحالي داخل {merchant.name}.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
            <table className="w-full text-sm min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pl-2 w-10 text-right">
                    <button
                      type="button"
                      onClick={handleSelectAllFiltered}
                      aria-label="تحديد جميع الزبائن المعروضين"
                      className="text-slate-500 hover:text-[#1D63ED] cursor-pointer"
                    >
                      {allFilteredSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#1D63ED]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-2.5 px-2 text-right font-medium">الزبون</th>
                  <th className="py-2.5 px-2 text-right font-medium">النقاط الحالية</th>
                  <th className="py-2.5 px-2 text-right font-medium">القسائم (النشطة / الإجمالية)</th>
                  <th className="py-2.5 px-2 text-right font-medium">آخر زيارة / الغياب</th>
                  <th className="py-2.5 px-2 text-right font-medium whitespace-nowrap">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => {
                  const checked = selectedIds.has(row.customer.id);
                  const absence = formatDaysAgo(row.daysSinceLastVisit);
                  return (
                    <tr
                      key={row.customer.id}
                      onClick={() => toggleSelectOne(row.customer.id)}
                      className={`transition-colors cursor-pointer ${
                        checked ? 'bg-[#EEF4FF]/60' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="py-3 pl-2">
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[#1D63ED]" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300" />
                        )}
                      </td>
                      <td className="py-3 px-2">
                        <p className="font-bold text-[#071022] text-sm">{row.customer.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2">
                          <span dir="ltr">{row.customer.phone || '—'}</span>
                          {row.customer.memberCode && (
                            <span
                              dir="ltr"
                              className="font-mono text-[11px] text-[#1D63ED]/80 bg-[#EEF4FF] px-1.5 py-0.5 rounded"
                            >
                              {row.customer.memberCode}
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="py-3 px-2">
                        <span className="inline-flex items-center gap-1 font-bold text-[#071022] tabular-nums">
                          <Coins className="w-3.5 h-3.5 text-[#1D63ED]" />
                          <span>{row.points.toLocaleString('en-US')}</span>
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                          <Ticket className="w-3.5 h-3.5 text-[#1D63ED]" />
                          <span className="text-emerald-700">{row.activeVouchersCount} نشطة</span>
                          <span className="text-slate-300">/</span>
                          <span className="text-slate-600">{row.totalVouchersCount} إجمالي</span>
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold tabular-nums ${absence.toneClass}`}
                          >
                            <Clock className="w-3 h-3" />
                            <span>{absence.label}</span>
                          </span>
                          {row.lastVisitDate && (
                            <span className="text-[11px] text-slate-400 tabular-nums" dir="ltr">
                              {row.lastVisitDate}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => openGrantModal(row, e)}
                          className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#EEF4FF] hover:bg-[#1D63ED] text-[#1D63ED] hover:text-white border border-[#1D63ED]/25 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>منح نقاط</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Send Notification Modal */}
      {sendModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#040914]/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !sending && setSendModalOpen(false)}
          >
            <div
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 space-y-5 animate-modal-enter"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-[#071022] flex items-center gap-2">
                    <Bell className="w-5 h-5 text-[#1D63ED]" />
                    <span>إرسال إشعار للزبائن</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    المستلمون المحددون: <strong className="text-[#071022]">{selectedCustomers.length}</strong>{' '}
                    زبون في {merchant.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !sending && setSendModalOpen(false)}
                  className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Selected Recipients Chips */}
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2.5 rounded-xl bg-[#F4F7FB] border border-slate-200">
                {selectedCustomers.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-[#071022]"
                  >
                    {c.name}
                  </span>
                ))}
              </div>

              {/* Quick Templates */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">قوالب رسائل جاهزة:</p>
                <div className="flex flex-wrap gap-1.5">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setNotifTitle(tpl.title);
                        setNotifBody(tpl.body);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#1D63ED]/25 bg-[#EEF4FF] hover:bg-[#DDE9FF] text-[11px] font-semibold text-[#1D63ED] transition-colors cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={(e) => void handleSendNotifications(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    عنوان الإشعار
                  </label>
                  <input
                    type="text"
                    required
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    placeholder={`مثال: اشتقنا لك في ${merchant.name}`}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    نص الرسالة
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={notifBody}
                    onChange={(e) => setNotifBody(e.target.value)}
                    placeholder="اشتقنا لك! عد اليوم واحصل على نقاط إضافية."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm resize-none"
                  />
                </div>

                {isRunningInIframe() && pushPermission !== 'granted' ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] text-amber-900 leading-relaxed">
                    {IFRAME_NOTIFICATIONS_NOTICE}
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-[11px] text-slate-600 flex items-center justify-between gap-2">
                    <span>حالة إشعارات المتصفح على هذا الجهاز:</span>
                    <span
                      className={`font-bold ${
                        pushPermission === 'granted'
                          ? 'text-emerald-700'
                          : pushPermission === 'denied'
                            ? 'text-rose-600'
                            : 'text-slate-600'
                      }`}
                    >
                      {pushPermission === 'granted'
                        ? 'مفعّلة (سيُرسل إشعار فوري)'
                        : pushPermission === 'denied'
                          ? 'محظورة (سيُحفظ داخل صندوق الزبون)'
                          : 'غير مفعّلة (سيُحفظ داخل صندوق الزبون)'}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sending ? 'جارٍ الإرسال...' : `إرسال إلى ${selectedCustomers.length} زبون`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setSendModalOpen(false)}
                    className="h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#071022] cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Grant Bonus Points Modal */}
      {grantTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#040914]/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={closeGrantModal}
          >
            <div
              dir="rtl"
              role="dialog"
              aria-modal="true"
              aria-labelledby="grant-points-modal-title"
              className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 space-y-5 animate-modal-enter"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3
                    id="grant-points-modal-title"
                    className="text-lg font-bold text-[#071022] flex items-center gap-2"
                  >
                    <Coins className="w-5 h-5 text-[#1D63ED]" />
                    <span>منح نقاط للزبون</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    تُضاف النقاط فوراً وتُسجّل عملية اليوم في سجل {merchant.name}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeGrantModal}
                  className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Selected Customer Summary */}
              <div className="rounded-xl bg-[#F4F7FB] border border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#071022] truncate">
                    {grantTarget.customer.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    {grantTarget.customer.memberCode && (
                      <span
                        dir="ltr"
                        className="font-mono text-[#1D63ED] bg-[#EEF4FF] px-1.5 py-0.5 rounded"
                      >
                        {grantTarget.customer.memberCode}
                      </span>
                    )}
                    {grantTarget.customer.phone && (
                      <span dir="ltr" className="tabular-nums">
                        {grantTarget.customer.phone}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-left shrink-0">
                  <p className="text-[11px] text-slate-500">الرصيد الحالي</p>
                  <p className="text-base font-bold text-[#071022] tabular-nums flex items-center justify-end gap-1">
                    <Coins className="w-3.5 h-3.5 text-[#1D63ED]" />
                    <span>{grantTarget.points.toLocaleString('en-US')}</span>
                  </p>
                </div>
              </div>

              <form onSubmit={handleConfirmGrantPoints} className="space-y-4">
                {grantError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{grantError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="grant-points-amount"
                    className="block text-xs font-semibold text-slate-600 mb-1.5"
                  >
                    عدد النقاط المراد منحها
                  </label>
                  <input
                    id="grant-points-amount"
                    type="number"
                    min={1}
                    step={1}
                    required
                    autoFocus
                    dir="ltr"
                    value={grantPointsInput}
                    onChange={(e) => {
                      setGrantPointsInput(e.target.value);
                      if (grantError) setGrantError(null);
                    }}
                    placeholder="مثال: 50"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-left tabular-nums focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="grant-points-note"
                    className="block text-xs font-semibold text-slate-600 mb-1.5"
                  >
                    ملاحظة / سبب المنح (اختياري)
                  </label>
                  <textarea
                    id="grant-points-note"
                    rows={2}
                    value={grantNoteInput}
                    onChange={(e) => setGrantNoteInput(e.target.value)}
                    placeholder="مثال: هدية ولاء أو تعويض عن طلب سابق"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm resize-none focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={grantSubmitting}
                    className="inline-flex items-center gap-1.5 h-11 px-5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{grantSubmitting ? 'جارٍ المنح...' : 'تأكيد ومنح النقاط'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={grantSubmitting}
                    onClick={closeGrantModal}
                    className="h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#071022] cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
