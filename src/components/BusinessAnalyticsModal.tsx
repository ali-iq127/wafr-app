import React, {useMemo, useState} from 'react';
import {
  BarChart3,
  Check,
  Copy,
  MessageCircle,
  Repeat2,
  Ticket,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  ActiveVoucher,
  CustomerProfile,
  LoyaltyTransaction,
  Merchant,
} from '../types/wafr';
import {copyTextSafe, formatIraqWhatsApp, getPlanById} from '../data/demoData';

const VIP_MONTHLY_COST_IQD = 75000;

interface BusinessAnalyticsModalProps {
  merchant: Merchant;
  customers: CustomerProfile[];
  transactions: LoyaltyTransaction[];
  vouchers: ActiveVoucher[];
  onClose: () => void;
}

interface CustomerRowStat {
  key: string;
  name: string;
  phone: string;
  visits: number;
  spendIqd: number;
  isReturning: boolean;
}

function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0%';
  return value >= 10 || Number.isInteger(value)
    ? `${Math.round(value)}%`
    : `${value.toFixed(1)}%`;
}

function formatIqd(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} د.ع`;
}

export function BusinessAnalyticsModal({
  merchant,
  customers,
  transactions,
  vouchers,
  onClose,
}: BusinessAnalyticsModalProps) {
  const [copied, setCopied] = useState(false);

  const analytics = useMemo(() => {
    const customersById = new Map(customers.map((c) => [c.id, c]));

    const bizTransactions = transactions.filter((tx) => tx.merchantId === merchant.id);
    const bizVouchers = vouchers.filter(
      (v) => v.merchantId === merchant.id || (!v.merchantId && v.merchantName === merchant.name)
    );

    const customerStatsMap = new Map<
      string,
      {name: string; phone: string; visits: number; spendIqd: number; paidTxCount: number}
    >();

    // Seed with customers explicitly belonging to this business
    customers.forEach((c) => {
      if (c.cafeId === merchant.id) {
        customerStatsMap.set(c.id, {
          name: c.name,
          phone: c.phone || 'غير مسجّل',
          visits: 0,
          spendIqd: 0,
          paidTxCount: 0,
        });
      }
    });

    // Aggregate actual transactions belonging to this business
    const txCustomerKeys = new Set<string>();
    bizTransactions.forEach((tx) => {
      const key = tx.customerId || `name:${tx.customerName}`;
      txCustomerKeys.add(key);
      const profile = tx.customerId ? customersById.get(tx.customerId) : undefined;
      const current = customerStatsMap.get(key) ?? {
        name: profile?.name || tx.customerName || 'زبون',
        phone: profile?.phone || 'غير مسجّل',
        visits: 0,
        spendIqd: 0,
        paidTxCount: 0,
      };
      const amount = typeof tx.amountIqd === 'number' && tx.amountIqd > 0 ? tx.amountIqd : 0;
      current.visits += 1;
      current.spendIqd += amount;
      if (amount > 0) {
        current.paidTxCount += 1;
      }
      customerStatsMap.set(key, current);
    });

    // Fallback to recorded visit count only for linked customers with zero transactions loaded
    customers.forEach((c) => {
      if (c.cafeId === merchant.id && !txCustomerKeys.has(c.id) && c.totalVisits > 0) {
        const entry = customerStatsMap.get(c.id);
        if (entry) {
          entry.visits = c.totalVisits;
        }
      }
    });

    const rows: CustomerRowStat[] = Array.from(customerStatsMap.entries())
      .map(([key, item]) => ({
        key,
        name: item.name,
        phone: item.phone,
        visits: item.visits,
        spendIqd: item.spendIqd,
        isReturning: item.visits > 1,
      }))
      .sort((a, b) => {
        if (b.visits !== a.visits) return b.visits - a.visits;
        return b.spendIqd - a.spendIqd;
      });

    const totalCustomers = rows.length;
    const returningKeys = new Set(rows.filter((r) => r.isReturning).map((r) => r.key));
    const returningCustomersCount = returningKeys.size;
    const returningCustomersPercent =
      totalCustomers > 0 ? (returningCustomersCount / totalCustomers) * 100 : 0;

    let totalRevenueIqd = 0;
    let returningRevenueIqd = 0;
    let returningPaidTxCount = 0;

    bizTransactions.forEach((tx) => {
      const amount = typeof tx.amountIqd === 'number' && tx.amountIqd > 0 ? tx.amountIqd : 0;
      totalRevenueIqd += amount;
      const key = tx.customerId || `name:${tx.customerName}`;
      if (returningKeys.has(key) && amount > 0) {
        returningRevenueIqd += amount;
        returningPaidTxCount += 1;
      }
    });

    const returningRevenuePercent =
      totalRevenueIqd > 0 ? (returningRevenueIqd / totalRevenueIqd) * 100 : 0;
    const avgReturningTxValueIqd =
      returningPaidTxCount > 0 ? Math.round(returningRevenueIqd / returningPaidTxCount) : 0;

    const issuedVouchersCount = bizVouchers.length;
    const redeemedVouchersCount = bizVouchers.filter((v) => v.status === 'تم الاستخدام').length;
    const voucherUsagePercent =
      issuedVouchersCount > 0 ? (redeemedVouchersCount / issuedVouchersCount) * 100 : 0;

    const roiMultiple = returningRevenueIqd / VIP_MONTHLY_COST_IQD;
    const netReturnIqd = returningRevenueIqd - VIP_MONTHLY_COST_IQD;
    const roiPercent = (netReturnIqd / VIP_MONTHLY_COST_IQD) * 100;

    return {
      totalCustomers,
      returningCustomersCount,
      returningCustomersPercent,
      totalRevenueIqd,
      returningRevenueIqd,
      returningRevenuePercent,
      avgReturningTxValueIqd,
      issuedVouchersCount,
      redeemedVouchersCount,
      voucherUsagePercent,
      roiMultiple,
      netReturnIqd,
      roiPercent,
      topReturningRows: rows.filter((r) => r.visits > 0).slice(0, 10),
    };
  }, [customers, merchant.id, merchant.name, transactions, vouchers]);

  const plan = getPlanById(merchant.planId);
  const waPhone = formatIraqWhatsApp(merchant.ownerPhone);
  const roiCovered = analytics.returningRevenueIqd >= VIP_MONTHLY_COST_IQD;

  const ownerDisplayName =
    merchant.ownerName?.trim() ||
    (merchant.contactName && merchant.contactName.trim() !== 'إدارة النشاط التجاري'
      ? merchant.contactName.trim()
      : '');
  const greetingLine = ownerDisplayName ? `مرحباً ${ownerDisplayName}،` : 'مرحباً،';

  const waSummaryMessage = [
    greetingLine,
    `إليكم ملخص نتائج نشاطكم التجاري (${merchant.name}) في منصة WAFR | وفر:`,
    `• إجمالي الزبائن: ${analytics.totalCustomers}`,
    `• الزبائن الراجعون: ${analytics.returningCustomersCount} (${formatPercent(analytics.returningCustomersPercent)})`,
    `• إجمالي المبيعات المسجّلة: ${formatIqd(analytics.totalRevenueIqd)}`,
    `• المبيعات من الزبائن الراجعين: ${formatIqd(analytics.returningRevenueIqd)} (${formatPercent(analytics.returningRevenuePercent)})`,
    `• متوسط قيمة العملية للزبون الراجع: ${formatIqd(analytics.avgReturningTxValueIqd)}`,
    `• القسائم المصروفة: ${analytics.redeemedVouchersCount} من أصل ${analytics.issuedVouchersCount} (${formatPercent(analytics.voucherUsagePercent)})`,
    `• العائد مقارنةً باشتراك باقة VIP (75,000 د.ع شهرياً): ${analytics.roiMultiple.toFixed(1)}×`,
    `شكراً لثقتكم بمنصة WAFR | وفر.`,
  ].join('\n');

  const waHref = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waSummaryMessage)}`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#040914]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#071022] text-white px-5 sm:px-7 py-5 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs text-[#7EA9FB] font-medium">
              <BarChart3 className="w-4 h-4" />
              <span>تحليل نتائج النشاط التجاري بالتفصيل</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold">{merchant.name}</h3>
            <p className="text-xs text-slate-300">
              {merchant.city} · {merchant.contactName} · {plan.name}
            </p>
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
        <div className="p-5 sm:p-7 space-y-6 overflow-y-auto flex-1">
          {/* Primary KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Total & Returning Customers */}
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>إجمالي الزبائن</span>
                <Users className="w-4 h-4 text-[#1D63ED]" />
              </div>
              <p className="text-2xl font-bold text-[#071022] tabular-nums">
                {analytics.totalCustomers.toLocaleString('en-US')}
              </p>
              <p className="text-xs text-slate-600 tabular-nums">
                الزبائن الراجعون:{' '}
                <strong className="text-[#071022]">
                  {analytics.returningCustomersCount.toLocaleString('en-US')}
                </strong>{' '}
                <span className="text-emerald-700 font-semibold">
                  ({formatPercent(analytics.returningCustomersPercent)})
                </span>
              </p>
            </div>

            {/* Total & Returning Revenue */}
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>إجمالي المبيعات والإيرادات</span>
                <Wallet className="w-4 h-4 text-[#1D63ED]" />
              </div>
              <p className="text-2xl font-bold text-[#071022] tabular-nums">
                {formatIqd(analytics.totalRevenueIqd)}
              </p>
              <p className="text-xs text-slate-600 tabular-nums">
                من الراجعين فقط:{' '}
                <strong className="text-[#071022]">
                  {formatIqd(analytics.returningRevenueIqd)}
                </strong>{' '}
                <span className="text-emerald-700 font-semibold">
                  ({formatPercent(analytics.returningRevenuePercent)})
                </span>
              </p>
            </div>

            {/* Avg Transaction Value for Returning Customers */}
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>متوسط العملية للزبون الراجع</span>
                <Repeat2 className="w-4 h-4 text-[#1D63ED]" />
              </div>
              <p className="text-2xl font-bold text-[#071022] tabular-nums">
                {formatIqd(analytics.avgReturningTxValueIqd)}
              </p>
              <p className="text-xs text-slate-600">
                للقيمة المتوسطة لكل زيارة مسجّلة
              </p>
            </div>

            {/* Vouchers Redeemed */}
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>القسائم المصروفة</span>
                <Ticket className="w-4 h-4 text-[#1D63ED]" />
              </div>
              <p className="text-2xl font-bold text-[#071022] tabular-nums">
                {analytics.redeemedVouchersCount.toLocaleString('en-US')}{' '}
                <span className="text-sm font-medium text-slate-500">
                  / {analytics.issuedVouchersCount.toLocaleString('en-US')}
                </span>
              </p>
              <p className="text-xs text-slate-600 tabular-nums">
                نسبة الاستخدام:{' '}
                <strong className="text-emerald-700">
                  {formatPercent(analytics.voucherUsagePercent)}
                </strong>
              </p>
            </div>

            {/* VIP Subscription ROI */}
            <div
              className={`rounded-2xl border p-4 space-y-2 sm:col-span-2 ${
                roiCovered
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : 'border-amber-200 bg-amber-50/70'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-slate-700">
                <span className="font-semibold">
                  العائد على اشتراك باقة VIP (75,000 د.ع شهرياً)
                </span>
                <TrendingUp
                  className={`w-4 h-4 ${roiCovered ? 'text-emerald-700' : 'text-amber-700'}`}
                />
              </div>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <p
                  className={`text-2xl font-bold tabular-nums ${
                    roiCovered ? 'text-emerald-800' : 'text-amber-800'
                  }`}
                >
                  {analytics.roiMultiple.toFixed(1)}×
                </p>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    roiCovered ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {analytics.netReturnIqd >= 0 ? '+' : ''}
                  {Math.round(analytics.roiPercent)}% مقارنةً بقيمة الاشتراك
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
                {roiCovered
                  ? `الزبائن الراجعون حققوا ${formatIqd(analytics.returningRevenueIqd)}، ما يغطي قيمة باقة VIP بفائض ${formatIqd(analytics.netReturnIqd)}.`
                  : `الزبائن الراجعون حققوا ${formatIqd(analytics.returningRevenueIqd)} حتى الآن؛ المتبقي لتغطية قيمة باقة VIP هو ${formatIqd(Math.abs(analytics.netReturnIqd))}.`}
              </p>
            </div>
          </div>

          {/* Most Returning Customers Table */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-base font-bold text-[#071022]">أكثر الزبائن عودةً</h4>
              <span className="text-xs text-slate-500 tabular-nums">
                أعلى {analytics.topReturningRows.length} زبائن نشاطاً
              </span>
            </div>

            {analytics.topReturningRows.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] py-8 px-4 text-center text-xs text-slate-500">
                لا توجد زيارات أو عمليات مسجّلة لهذا النشاط التجاري حتى الآن.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm min-w-[460px]">
                  <thead className="bg-[#F8FAFC]">
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2.5 px-4 text-right font-medium">الزبون</th>
                      <th className="py-2.5 px-4 text-right font-medium">رقم الهاتف</th>
                      <th className="py-2.5 px-4 text-center font-medium">عدد الزيارات</th>
                      <th className="py-2.5 px-4 text-left font-medium">إجمالي الإنفاق</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {analytics.topReturningRows.map((row) => (
                      <tr key={row.key} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 px-4 font-semibold text-[#071022]">{row.name}</td>
                        <td
                          dir="ltr"
                          className="py-3 px-4 text-xs text-slate-600 tabular-nums text-right"
                        >
                          {row.phone}
                        </td>
                        <td className="py-3 px-4 text-center text-xs font-bold tabular-nums">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full ${
                              row.isReturning
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {row.visits}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-left text-xs font-bold text-[#071022] tabular-nums">
                          {formatIqd(row.spendIqd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Footer with WhatsApp Share */}
        <div className="px-5 sm:px-7 py-4 bg-[#F8FAFC] border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className={`text-xs ${waHref ? 'text-slate-500' : 'text-amber-700 font-medium'}`}>
            {waHref
              ? 'جاهز لإرسال ملخص النتائج مباشرة لصاحب النشاط عبر واتساب.'
              : 'رقم هاتف النشاط غير مسجّل'}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>مشاركة النتائج عبر واتساب</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-slate-200 text-slate-400 text-xs font-semibold whitespace-nowrap cursor-not-allowed"
              >
                <MessageCircle className="w-4 h-4" />
                <span>مشاركة النتائج عبر واتساب</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void copyTextSafe(waSummaryMessage).then((ok) => {
                  if (ok) {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2000);
                  }
                });
              }}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#071022] cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>{copied ? 'تم النسخ' : 'نسخ الرسالة'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#071022] cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
