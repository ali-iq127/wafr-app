import {useState} from 'react';
import {Check, Copy, Download, Lock, Printer, TicketPlus, X} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {BrandMark} from './BrandMark';
import {POINT_VALUE_IQD, copyTextSafe} from '../data/demoData';
import {OWNER_READONLY_MESSAGE} from '../lib/supabaseDb';
import {ClaimCode, ClaimCodeRewardType, Merchant} from '../types/wafr';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface MerchantClaimCodesSectionProps {
  merchant: Merchant;
}

const VALUE_OPTIONS: {
  id: string;
  label: string;
  rewardType: ClaimCodeRewardType;
  value: number;
}[] = [
  {id: 'stamp-1', label: '+1 ختم', rewardType: 'stamp', value: 1},
  {id: 'stamp-2', label: '+2 ختم', rewardType: 'stamp', value: 2},
  {id: 'pts-100', label: '+100 نقطة', rewardType: 'points', value: 100},
  {id: 'pts-250', label: '+250 نقطة', rewardType: 'points', value: 250},
];

const BATCH_COUNTS = [5, 10, 20];

export function MerchantClaimCodesSection({merchant}: MerchantClaimCodesSectionProps) {
  const {authUserProfile, claimCodes, generateClaimCodes, notify} = useWafr();
  const isOwner = authUserProfile?.role === 'owner';

  const [batchCount, setBatchCount] = useState(5);
  const [selectedValueId, setSelectedValueId] = useState('stamp-1');
  const [statusFilter, setStatusFilter] = useState<'الكل' | 'متاح' | 'مستخدم'>('الكل');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);

  const merchantCodes = claimCodes.filter((c) => c.merchantId === merchant.id);
  const availableCodes = merchantCodes.filter((c) => c.status === 'متاح');
  const usedCodes = merchantCodes.filter((c) => c.status === 'مستخدم');
  const filteredCodes =
    statusFilter === 'الكل'
      ? merchantCodes
      : merchantCodes.filter((c) => c.status === statusFilter);

  const handleGenerate = () => {
    if (isOwner) {
      notify(OWNER_READONLY_MESSAGE, undefined, 'warning');
      return;
    }
    const opt = VALUE_OPTIONS.find((o) => o.id === selectedValueId) ?? VALUE_OPTIONS[0];
    generateClaimCodes({
      merchantId: merchant.id,
      count: batchCount,
      rewardType: opt.rewardType,
      value: opt.value,
    });
  };

  const handleCopy = async (id: string, code: string) => {
    const ok = await copyTextSafe(code);
    if (ok) {
      setCopiedId(id);
      notify('تم نسخ الكود', code, 'info');
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1800);
    } else {
      notify('تعذر نسخ الكود تلقائياً', undefined, 'warning');
    }
  };

  const formatRewardValue = (rewardType: ClaimCodeRewardType, value: number) =>
    rewardType === 'stamp'
      ? `${value === 1 ? '1 ختم' : `${value} أختام`}`
      : `${value.toLocaleString('en-US')} نقطة (${(value * POINT_VALUE_IQD).toLocaleString('en-US')} د.ع)`;

  const buildPrintableHtml = (codes: ClaimCode[]) => {
    const safeName = escapeHtml(merchant.name);
    const safeCity = escapeHtml(merchant.city || '');
    const todayLabel = new Date().toLocaleDateString('ar-IQ');
    const cardsHtml = codes
      .map((item) => {
        const safeCode = escapeHtml(item.code);
        const safeValue = escapeHtml(formatRewardValue(item.rewardType, item.value));
        return `
          <article class="card">
            <div class="brand">WAFR | وفر</div>
            <div class="merchant">${safeName}</div>
            <div class="code" dir="ltr">${safeCode}</div>
            <div class="value">${safeValue}</div>
            <div class="hint">أدخل الكود في محفظة WAFR | وفر<br/>صالح للاستخدام لمرة واحدة فقط</div>
          </article>
        `;
      })
      .join('');

    return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>أكواد الكاشير — ${safeName}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 16px;
      font-family: 'Tajawal', 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif;
      direction: rtl;
      background: #ffffff;
      color: #071022;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
      padding: 10px 14px;
      border-radius: 10px;
      background: #F4F7FB;
      border: 1px solid #e2e8f0;
    }
    .toolbar button {
      background: #1D63ED;
      color: #ffffff;
      border: 0;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .sheet-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 12px;
      padding-bottom: 12px;
      margin-bottom: 16px;
      border-bottom: 2px solid #071022;
    }
    .sheet-header h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 800;
      color: #071022;
    }
    .sheet-header p {
      margin: 4px 0 0;
      font-size: 12px;
      color: #475569;
    }
    .meta {
      text-align: left;
      font-size: 11px;
      color: #475569;
      white-space: nowrap;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .card {
      border: 1.5px dashed #94a3b8;
      border-radius: 10px;
      padding: 14px 10px;
      background: #F8FAFC;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .brand {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.04em;
      color: #1D63ED;
    }
    .merchant {
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 18px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #071022;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 6px 10px;
      width: 100%;
    }
    .value {
      font-size: 12px;
      font-weight: 700;
      color: #1D63ED;
    }
    .hint {
      font-size: 10px;
      line-height: 1.45;
      color: #64748b;
    }
    @media print {
      body {
        padding: 0;
      }
      .no-print {
        display: none !important;
      }
      .grid {
        gap: 8px;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <span style="font-size:12px;color:#334155;">قائمة جاهزة للطباعة على ورق A4</span>
    <button type="button" onclick="window.print()">طباعة القائمة الآن</button>
  </div>
  <header class="sheet-header">
    <div>
      <h1>WAFR | وفر — أكواد الكاشير الجاهزة</h1>
      <p>${safeName}${safeCity ? ` · ${safeCity}` : ''} · ${codes.length} كود متاح للاستخدام لمرة واحدة</p>
    </div>
    <div class="meta">التاريخ: ${escapeHtml(todayLabel)}</div>
  </header>
  <main class="grid">${cardsHtml}</main>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        try {
          window.focus();
          window.print();
        } catch (e) {}
      }, 250);
    });
  </script>
</body>
</html>`;
  };

  const downloadPrintableHtml = (html: string) => {
    const blob = new Blob([html], {type: 'text/html;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug =
      merchant.name.trim().replace(/[^\w\u0600-\u06FF-]+/g, '-').replace(/-+/g, '-') || 'wafr';
    link.href = url;
    link.download = `wafr-codes-${safeSlug}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handlePrintSheet = () => {
    if (availableCodes.length === 0) return;
    const html = buildPrintableHtml(availableCodes);

    try {
      const printWin = window.open('', '_blank');
      if (printWin) {
        printWin.document.open();
        printWin.document.write(html);
        printWin.document.close();
        notify('تم فتح نافذة الطباعة', 'إذا لم تبدأ الطباعة تلقائياً اضغط «طباعة القائمة الآن».', 'success');
        return;
      }
    } catch {
      // Fallback below when popup window is blocked or restricted
    }

    try {
      downloadPrintableHtml(html);
      notify(
        'تم تحميل ملف الطباعة',
        'منع المتصفح فتح نافذة جديدة، لذا تم تحميل ملف HTML جاهز للطباعة تلقائياً عند فتحه.',
        'info'
      );
    } catch {
      notify('تعذر فتح أو تحميل قائمة الطباعة', 'يمكنك استخدام زر «نسخ جميع الأكواد» كبديل سريع.', 'warning');
    }
  };

  const handleDownloadHtml = () => {
    if (availableCodes.length === 0) return;
    const html = buildPrintableHtml(availableCodes);
    try {
      downloadPrintableHtml(html);
      notify('تم تحميل ملف الطباعة بنجاح', 'افتح الملف في المتصفح لطباعة الأكواد تلقائياً.', 'success');
    } catch {
      notify('تعذر تحميل ملف الطباعة حالياً', undefined, 'warning');
    }
  };

  const handleCopyAllCodes = async () => {
    if (availableCodes.length === 0) return;
    const lines = [
      `WAFR | وفر — أكواد الكاشير الجاهزة (${merchant.name})`,
      `العدد: ${availableCodes.length} كود متاح · صالح لمرة واحدة`,
      '----------------------------------------',
      ...availableCodes.map(
        (item, idx) =>
          `${idx + 1}. ${item.code} — ${formatRewardValue(item.rewardType, item.value)}`
      ),
      '----------------------------------------',
      'تعليمات: أدخل الكود في محفظة WAFR | وفر لإضافة المكافأة فوراً.',
    ];
    const ok = await copyTextSafe(lines.join('\n'));
    if (ok) {
      setCopiedAll(true);
      notify('تم نسخ جميع الأكواد', `تم نسخ ${availableCodes.length} كود جاهز للمشاركة أو اللصق.`, 'success');
      window.setTimeout(() => setCopiedAll(false), 2000);
    } else {
      notify('تعذر نسخ الأكواد تلقائياً', undefined, 'warning');
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
      {/* Header & Print Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-[#071022]">توليد أكواد الكاشير</h3>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            أكواد تفعيل لمرة واحدة ({merchant.name}) · النسبة المثبتة:{' '}
            <strong className="text-[#071022]">{merchant.rewardRatePercent}%</strong> · كل نقطة ={' '}
            {POINT_VALUE_IQD} د.ع
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPrintOpen(true)}
          disabled={availableCodes.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-[#F4F7FB] disabled:opacity-50 text-xs font-semibold text-[#071022] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-4 h-4 text-[#1D63ED]" />
          <span>عرض قائمة طباعة للكاشير</span>
        </button>
      </div>

      {/* Generator Controls */}
      {isOwner ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-center gap-3 text-xs font-semibold text-amber-900">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{OWNER_READONLY_MESSAGE}</span>
        </div>
      ) : (
        <div className="rounded-xl bg-[#F4F7FB] border border-slate-200/80 p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-3 space-y-2">
            <p className="text-xs font-medium text-slate-600">عدد الأكواد</p>
            <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-lg border border-slate-200">
              {BATCH_COUNTS.map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setBatchCount(cnt)}
                  className={`py-2 rounded-md text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    batchCount === cnt
                      ? 'bg-[#071022] text-white'
                      : 'text-slate-600 hover:text-[#071022]'
                  }`}
                >
                  {cnt}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-2">
            <p className="text-xs font-medium text-slate-600">قيمة الكود</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-white p-1 rounded-lg border border-slate-200">
              {VALUE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedValueId(opt.id)}
                  className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedValueId === opt.id
                      ? 'bg-[#1D63ED] text-white'
                      : 'text-slate-600 hover:text-[#071022]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3">
            <button
              type="button"
              onClick={handleGenerate}
              className="w-full h-11 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <TicketPlus className="w-4 h-4 text-[#7EA9FB]" />
              <span>توليد الأكواد</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter & Summary Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F4F7FB] w-fit">
          {(['الكل', 'متاح', 'مستخدم'] as const).map((status) => (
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

        <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
          <span>
            المتاحة: <strong className="text-emerald-700">{availableCodes.length}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            المستخدمة: <strong className="text-slate-700">{usedCodes.length}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            الإجمالي: <strong className="text-[#071022]">{merchantCodes.length}</strong>
          </span>
        </div>
      </div>

      {/* Codes Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="py-2.5 text-right font-medium">الكود</th>
              <th className="py-2.5 text-right font-medium">القيمة</th>
              <th className="py-2.5 text-right font-medium">الحالة والتفاصيل</th>
              <th className="py-2.5 text-left font-medium">تاريخ الإنشاء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredCodes.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                  لا توجد أكواد مطابقة لهذا الفلتر حالياً.
                </td>
              </tr>
            ) : (
              filteredCodes.map((item) => {
                const isAvailable = item.status === 'متاح';
                const isCopied = copiedId === item.id;
                return (
                  <tr key={item.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3">
                      <div className="inline-flex items-center gap-2.5">
                        <span
                          dir="ltr"
                          className={`font-mono font-bold tracking-wider text-sm tabular-nums ${
                            isAvailable ? 'text-[#071022]' : 'text-slate-400 line-through'
                          }`}
                        >
                          {item.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, item.code)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F4F7FB] hover:bg-slate-200 text-[11px] font-medium text-[#071022] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-700" />
                              <span>تم النسخ</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-slate-500" />
                              <span>نسخ</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 font-semibold text-[#071022] tabular-nums">
                      {formatRewardValue(item.rewardType, item.value)}
                    </td>
                    <td className="py-3">
                      {isAvailable ? (
                        <span className="text-xs font-semibold text-emerald-700">متاح</span>
                      ) : (
                        <div className="text-xs text-slate-500">
                          <span className="font-semibold text-slate-600">مستخدم</span>
                          {item.usedByCustomerName && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{item.usedByCustomerName}</span>
                            </>
                          )}
                          {item.usedAt && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="tabular-nums font-mono text-[11px]" dir="ltr">
                                {item.usedAt}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 text-left text-xs text-slate-400 font-mono tabular-nums" dir="ltr">
                      {item.createdAt}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Printable Cashier Codes Sheet Modal */}
      {printOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#040914]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPrintOpen(false)}
        >
          <div
            id="print-claim-sheet"
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl p-6 sm:p-8 shadow-2xl animate-modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 mb-6">
              <div>
                <BrandMark tone="dark" />
                <h3 className="text-lg font-bold text-[#071022] mt-2">
                  قائمة أكواد الكاشير الجاهزة — {merchant.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {availableCodes.length} كود متاح للاستخدام لمرة واحدة · {merchant.city}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={handlePrintSheet}
                  disabled={availableCodes.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة القائمة</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  disabled={availableCodes.length === 0}
                  title="تحميل ملف HTML جاهز للطباعة على ورقة A4"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[#071022] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-[#1D63ED]" />
                  <span>تحميل للطباعة</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyAllCodes()}
                  disabled={availableCodes.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[#071022] text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {copiedAll ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4 text-slate-500" />
                  )}
                  <span>{copiedAll ? 'تم النسخ' : 'نسخ جميع الأكواد'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintOpen(false)}
                  className="w-10 h-10 rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {availableCodes.length === 0 ? (
              <p className="text-sm text-slate-500 py-10 text-center">
                لا توجد أكواد متاحة للطباعة حالياً.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {availableCodes.map((code) => (
                  <div
                    key={code.id}
                    className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center flex flex-col items-center justify-between gap-2"
                  >
                    <span className="text-[11px] font-medium text-slate-500 truncate max-w-full">
                      {merchant.name}
                    </span>
                    <span
                      dir="ltr"
                      className="font-mono text-lg font-extrabold tracking-wider text-[#071022] tabular-nums"
                    >
                      {code.code}
                    </span>
                    <span className="text-xs font-bold text-[#1D63ED]">
                      {formatRewardValue(code.rewardType, code.value)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      أدخل الكود في محفظة WAFR | وفر
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
