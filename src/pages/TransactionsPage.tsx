import {useMemo, useState} from 'react';
import {ArrowRight, Download, Search, X} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {CustomerAuthView} from '../components/CustomerAuthView';
import {LoyaltyTransaction, TransactionType} from '../types/wafr';

const TYPE_FILTERS: ('الكل' | TransactionType)[] = [
  'الكل',
  'كسب نقاط',
  'ختم جديد',
  'استبدال مكافأة',
  'مكافأة ترحيبية',
  'تعديل يدوي',
];

export function TransactionsPage() {
  const {
    authUserProfile,
    customerAuthProfile,
    selectedCustomerCafeId,
    setSelectedCustomerCafeId,
    getCustomerAllIds,
    transactions,
    merchants,
    setRoute,
    notify,
  } = useWafr();

  const isStaffOrOwner =
    authUserProfile?.role === 'owner' || authUserProfile?.role === 'staff';
  const isAdmin = authUserProfile?.role === 'admin';
  const isCustomerView = !authUserProfile && Boolean(customerAuthProfile);

  const scopedCafeId = isStaffOrOwner ? authUserProfile?.cafeId || null : null;
  const scopedMerchants = scopedCafeId
    ? merchants.filter((m) => m.id === scopedCafeId)
    : merchants;

  const [typeFilter, setTypeFilter] = useState<'الكل' | TransactionType>('الكل');
  const [merchantFilter, setMerchantFilter] = useState<string>(
    isCustomerView && selectedCustomerCafeId ? selectedCustomerCafeId : 'الكل'
  );
  const [search, setSearch] = useState('');
  const [selectedTx, setSelectedTx] = useState<LoyaltyTransaction | null>(null);

  const customerIds = useMemo(() => getCustomerAllIds(), [getCustomerAllIds]);

  const scopedTransactions = useMemo(() => {
    if (scopedCafeId) {
      return transactions.filter((tx) => !tx.merchantId || tx.merchantId === scopedCafeId);
    }
    if (isAdmin) {
      return transactions;
    }
    if (isCustomerView) {
      return transactions.filter((tx) => customerIds.has(tx.customerId));
    }
    return [];
  }, [customerIds, isAdmin, isCustomerView, scopedCafeId, transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedTransactions.filter((tx) => {
      const okType = typeFilter === 'الكل' || tx.type === typeFilter;
      const okMerchant = scopedCafeId
        ? true
        : merchantFilter === 'الكل' || tx.merchantId === merchantFilter;
      const okSearch =
        !q ||
        tx.reference.toLowerCase().includes(q) ||
        tx.customerName.toLowerCase().includes(q) ||
        tx.merchantName.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q);
      return okType && okMerchant && okSearch;
    });
  }, [merchantFilter, scopedCafeId, scopedTransactions, search, typeFilter]);

  if (!authUserProfile && !customerAuthProfile) {
    return <CustomerAuthView />;
  }

  const earnedTotal = filtered
    .filter((t) => t.pointsDelta > 0)
    .reduce((acc, t) => acc + t.pointsDelta, 0);
  const redeemedTotal = Math.abs(
    filtered.filter((t) => t.pointsDelta < 0).reduce((acc, t) => acc + t.pointsDelta, 0)
  );

  const handleExportCsv = () => {
    const header = ['المرجع', 'التاريخ', 'الوقت', 'الزبون', 'النشاط التجاري', 'الفرع', 'النوع', 'المبلغ د.ع', 'النقاط', 'الملاحظة'];
    const rows = filtered.map((t) => [
      t.reference,
      t.date,
      t.time,
      t.customerName,
      t.merchantName,
      t.branch,
      t.type,
      t.amountIqd ?? '',
      t.pointsDelta,
      t.note,
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'wafr-transactions.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    notify('تم تصدير سجل العمليات', `${filtered.length} عملية بصيغة CSV`, 'success');
  };

  return (
    <div className="space-y-6">
      {isCustomerView && (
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
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#071022]">
            {isCustomerView ? 'سجل عملياتي' : 'سجل العمليات والمعاملات'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {isCustomerView
              ? 'عرض تفصيلي لعملياتك فقط مع عزل كل نشاط تجاري بشكل مستقل'
              : 'عرض تفصيلي لجميع عمليات الكسب والأختام والاستبدال عبر الفروع'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          <span>تصدير CSV</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <p className="text-[11px] sm:text-xs text-slate-500">عدد العمليات</p>
          <p className="text-xl sm:text-2xl font-bold text-[#071022] tabular-nums mt-1.5">
            {filtered.length}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <p className="text-[11px] sm:text-xs text-slate-500">إجمالي المكتسب</p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums mt-1.5" dir="ltr">
            +{earnedTotal.toLocaleString('en-US')}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <p className="text-[11px] sm:text-xs text-slate-500">إجمالي المستبدل</p>
          <p className="text-xl sm:text-2xl font-bold text-[#1D63ED] tabular-nums mt-1.5" dir="ltr">
            -{redeemedTotal.toLocaleString('en-US')}
          </p>
        </div>
      </div>

      {/* Filter Bar & Table */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {TYPE_FILTERS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  typeFilter === t
                    ? 'bg-[#1D63ED] text-white'
                    : 'bg-[#F4F7FB] text-slate-600 hover:text-[#071022]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            {!scopedCafeId && (
              <select
                value={merchantFilter}
                onChange={(e) => setMerchantFilter(e.target.value)}
                aria-label="تصفية حسب النشاط التجاري"
                className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-[#071022]"
              >
                <option value="الكل">جميع الأنشطة التجارية</option>
                {scopedMerchants.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالمرجع أو الاسم..."
                className="w-full sm:w-56 h-10 pr-9 pl-3 rounded-lg border border-slate-200 bg-[#F8FAFC] focus:bg-white text-xs"
              />
            </div>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 text-right font-medium">المرجع والتاريخ</th>
                <th className="py-2.5 text-right font-medium">العميل</th>
                <th className="py-2.5 text-right font-medium">المتجر والفرع</th>
                <th className="py-2.5 text-right font-medium">النوع</th>
                <th className="py-2.5 text-right font-medium">المبلغ</th>
                <th className="py-2.5 text-left font-medium">النقاط</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                    لا توجد معاملات تطابق خيارات التصفية.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const positive = tx.pointsDelta >= 0;
                  return (
                    <tr
                      key={tx.id}
                      onClick={() => setSelectedTx(tx)}
                      className="hover:bg-[#F4F7FB] transition-colors cursor-pointer"
                    >
                      <td className="py-3.5">
                        <p className="font-mono text-xs font-semibold text-[#071022] tabular-nums" dir="ltr">
                          {tx.reference}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                          {tx.date} · {tx.time}
                        </p>
                      </td>
                      <td className="py-3.5 font-medium text-[#071022]">{tx.customerName}</td>
                      <td className="py-3.5">
                        <p className="font-medium text-[#071022]">{tx.merchantName}</p>
                        <p className="text-xs text-slate-500">{tx.branch}</p>
                      </td>
                      <td className="py-3.5 text-xs text-slate-700">{tx.type}</td>
                      <td className="py-3.5 text-xs text-slate-600 tabular-nums">
                        {tx.amountIqd ? `${tx.amountIqd.toLocaleString('en-US')} د.ع` : '—'}
                      </td>
                      <td
                        className={`py-3.5 text-left font-bold tabular-nums ${
                          positive ? 'text-emerald-700' : 'text-[#071022]'
                        }`}
                        dir="ltr"
                      >
                        {positive ? `+${tx.pointsDelta}` : tx.pointsDelta}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Touch Rows */}
        <div className="md:hidden divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">لا توجد معاملات مطابقة.</p>
          ) : (
            filtered.map((tx) => {
              const positive = tx.pointsDelta >= 0;
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelectedTx(tx)}
                  className="w-full py-3.5 flex items-center justify-between gap-3 text-right cursor-pointer min-h-[60px]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#071022] truncate">
                      {tx.merchantName} · {tx.type}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {tx.customerName} · {tx.date}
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
                    <p className="text-[10px] font-mono text-slate-400">{tx.reference}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Receipt Detail Modal */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 bg-[#040914]/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedTx(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl p-6 animate-modal-enter shadow-xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-[#1D63ED]" dir="ltr">
                  {selectedTx.reference}
                </p>
                <h3 className="text-lg font-bold text-[#071022] mt-0.5">إيصال العملية</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#071022] text-white p-4 text-center">
              <p className="text-xs text-blue-200">{selectedTx.type}</p>
              <p className="text-3xl font-bold tabular-nums mt-1" dir="ltr">
                {selectedTx.pointsDelta >= 0
                  ? `+${selectedTx.pointsDelta}`
                  : selectedTx.pointsDelta}{' '}
                <span className="text-sm font-normal text-blue-100">نقطة</span>
              </p>
            </div>

            <dl className="divide-y divide-slate-100 text-sm">
              {[
                {label: 'العميل', value: selectedTx.customerName},
                {label: 'المتجر', value: selectedTx.merchantName},
                {label: 'الفرع', value: selectedTx.branch},
                {label: 'الموظف المنفّذ', value: selectedTx.employeeName},
                {label: 'التاريخ والوقت', value: `${selectedTx.date} · ${selectedTx.time}`},
                ...(selectedTx.amountIqd
                  ? [{label: 'قيمة الطلب', value: `${selectedTx.amountIqd.toLocaleString('en-US')} د.ع`}]
                  : []),
                {label: 'ملاحظات', value: selectedTx.note},
              ].map((row) => (
                <div key={row.label} className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-xs text-slate-500">{row.label}</dt>
                  <dd className="text-xs font-semibold text-[#071022] text-left">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
