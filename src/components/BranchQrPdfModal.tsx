import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileDown,
  Lock,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import {Merchant, MerchantBranchRecord} from '../types/wafr';
import {BrandMark} from './BrandMark';
import {copyTextSafe} from '../data/demoData';
import {normalizeIraqiGovernorate} from '../lib/supabaseDb';
import {
  QR_POSTER_SLOGAN,
  QrViewerRole,
  downloadBranchQrPdf,
  ensureAuthorizedBranchesForDownload,
  generateQrDataUrl,
  getEffectiveBaseQrUrl,
  resolveBranchQrPayload,
} from '../lib/branchQrPdf';

interface BranchQrPdfModalProps {
  merchant: Merchant;
  branches: MerchantBranchRecord[];
  initialBranchId?: string | null;
  baseQrUrl?: string;
  viewerRole: QrViewerRole;
  viewerCafeId?: string | null;
  onNotify: (title: string, detail?: string, tone?: 'success' | 'info' | 'warning') => void;
  onClose: () => void;
}

export function BranchQrPdfModal({
  merchant,
  branches,
  initialBranchId,
  baseQrUrl,
  viewerRole,
  viewerCafeId,
  onNotify,
  onClose,
}: BranchQrPdfModalProps) {
  const baseQrInfo = useMemo(() => getEffectiveBaseQrUrl(baseQrUrl), [baseQrUrl]);
  const auth = useMemo(
    () =>
      ensureAuthorizedBranchesForDownload({
        role: viewerRole,
        userCafeId: viewerCafeId,
        merchant,
        branches,
      }),
    [branches, merchant, viewerCafeId, viewerRole]
  );

  const authorizedBranches = auth.ok ? auth.allowedBranches : [];

  const [selectedBranchId, setSelectedBranchId] = useState<string>(() => {
    if (initialBranchId && authorizedBranches.some((b) => b.id === initialBranchId)) {
      return initialBranchId;
    }
    return authorizedBranches[0]?.id || '';
  });
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [generatingPdf, setGeneratingPdf] = useState<'single' | 'all' | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (authorizedBranches.length === 0) return;
    if (!authorizedBranches.some((b) => b.id === selectedBranchId)) {
      setSelectedBranchId(
        initialBranchId && authorizedBranches.some((b) => b.id === initialBranchId)
          ? initialBranchId
          : authorizedBranches[0].id
      );
    }
  }, [authorizedBranches, initialBranchId, selectedBranchId]);

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      const next: Record<string, string> = {};
      for (const br of authorizedBranches) {
        try {
          const url = resolveBranchQrPayload(merchant, br, baseQrInfo.url);
          next[br.id] = await generateQrDataUrl(url, 680);
        } catch (err) {
          console.error('[WAFR QR] Failed rendering QR image:', err);
        }
      }
      if (active) setQrMap(next);
    };
    if (authorizedBranches.length > 0) {
      void generateAll();
    }
    return () => {
      active = false;
    };
  }, [authorizedBranches, baseQrInfo.url, merchant]);

  const activeBranch =
    authorizedBranches.find((b) => b.id === selectedBranchId) ?? authorizedBranches[0];
  const activeQrUrl = activeBranch
    ? resolveBranchQrPayload(merchant, activeBranch, baseQrInfo.url)
    : '';
  const activeQrImg = activeBranch ? qrMap[activeBranch.id] : undefined;
  const activeGov = activeBranch
    ? normalizeIraqiGovernorate(activeBranch.city || merchant.city)
    : normalizeIraqiGovernorate(merchant.city);

  const handleDownloadSingle = async () => {
    if (!activeBranch) return;
    setGeneratingPdf('single');
    try {
      const res = await downloadBranchQrPdf({
        merchant,
        branches: [activeBranch],
        role: viewerRole,
        userCafeId: viewerCafeId,
        mode: 'single',
      });
      if (res.ok) {
        onNotify('تم تحميل ملف PDF جاهز للطباعة', `${merchant.name} — ${activeBranch.name}`, 'success');
      } else {
        onNotify('تعذر تحميل PDF', res.message, 'warning');
      }
    } finally {
      setGeneratingPdf(null);
    }
  };

  const handleDownloadAll = async () => {
    if (authorizedBranches.length === 0) return;
    setGeneratingPdf('all');
    try {
      const res = await downloadBranchQrPdf({
        merchant,
        branches: authorizedBranches,
        role: viewerRole,
        userCafeId: viewerCafeId,
        mode: 'all',
      });
      if (res.ok) {
        onNotify(
          'تم تحميل جميع الفروع في ملف PDF واحد',
          `${res.count} صفحات جاهزة للطباعة (${merchant.name})`,
          'success'
        );
      } else {
        onNotify('تعذر تحميل ملف PDF المجمّع', res.message, 'warning');
      }
    } finally {
      setGeneratingPdf(null);
    }
  };

  const handlePrintDirect = () => {
    if (!auth.ok || authorizedBranches.length === 0) return;
    try {
      window.print();
    } catch {
      onNotify('تعذر فتح نافذة الطباعة', 'يرجى استخدام زر «تحميل PDF».', 'warning');
    }
  };

  const handleCopyLink = (branch: MerchantBranchRecord) => {
    const url = resolveBranchQrPayload(merchant, branch, baseQrInfo.url);
    void copyTextSafe(url).then((ok) => {
      if (ok) {
        setCopiedId(branch.id);
        onNotify('تم نسخ رابط رمز QR للفرع', branch.name, 'success');
        window.setTimeout(() => setCopiedId(null), 2000);
      } else {
        onNotify('تعذر نسخ الرابط تلقائياً', undefined, 'warning');
      }
    });
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[70] bg-[#040914]/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto no-print"
        onClick={onClose}
      >
        <div
          className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-[#071022] text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#7EA9FB]">
                <QrCode className="w-3.5 h-3.5" />
                <span>باركود QR الجاهز للطباعة (PDF)</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold truncate mt-0.5">{merchant.name}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {!auth.ok ? (
            <div className="p-8 text-center space-y-3">
              <span className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </span>
              <p className="text-sm font-bold text-[#071022]">صلاحية مقيدة</p>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                {auth.message}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 h-10 px-6 rounded-lg bg-[#071022] text-white text-xs font-semibold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          ) : (
            <>
              <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
                {baseQrInfo.risky && baseQrInfo.warning && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-bold">تنبيه قبل الطباعة لتفادي خطأ 405</p>
                      <p className="text-[11px] text-amber-900">{baseQrInfo.warning}</p>
                    </div>
                  </div>
                )}

                {auth.isLimitedView && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 flex items-center gap-2 text-[11px] text-amber-900">
                    <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      تظهر لك الفروع المفعّلة ضمن حد اشتراكك فقط ({authorizedBranches.length} /{' '}
                      {Math.max(1, Math.floor(merchant.branches || 1))}).
                    </span>
                  </div>
                )}

                {/* Branch Selector Tabs */}
                {authorizedBranches.length > 1 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500">
                      اختر الفرع للمعاينة أو التحميل ({authorizedBranches.length} فروع)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {authorizedBranches.map((br) => {
                        const isSelected = br.id === activeBranch?.id;
                        return (
                          <button
                            key={br.id}
                            type="button"
                            onClick={() => setSelectedBranchId(br.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#1D63ED] text-white'
                                : 'bg-[#F4F7FB] text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {br.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Live Printable Card Preview */}
                {activeBranch && (
                  <div className="max-w-sm mx-auto rounded-2xl border-2 border-slate-200 bg-white overflow-hidden shadow-md">
                    <div className="bg-[#071022] px-5 py-4 text-center space-y-1 border-b-4 border-[#1D63ED]">
                      <div className="flex justify-center">
                        <BrandMark tone="light" />
                      </div>
                      <p className="text-[10px] text-[#A8C5FB] font-medium">
                        منصة الولاء والمكافآت الرقمية
                      </p>
                    </div>

                    <div className="p-5 text-center space-y-3.5">
                      <div>
                        <p className="text-[10px] font-semibold text-slate-400">
                          بطاقة الولاء الرقمية الخاصة بـ
                        </p>
                        <h4 className="text-lg font-extrabold text-[#071022] mt-0.5 leading-snug">
                          {merchant.name}
                        </h4>
                        <div className="inline-flex items-center gap-1 mt-1.5 px-3 py-1 rounded-full bg-[#EEF4FF] border border-[#BFD6FE] text-[#1D63ED] text-xs font-bold">
                          <MapPin className="w-3 h-3" />
                          <span>
                            {activeBranch.name}
                            {activeGov ? ` · ${activeGov}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="mx-auto w-56 h-56 rounded-2xl border-2 border-[#071022] bg-white p-2.5 flex items-center justify-center shadow-xs">
                        {activeQrImg ? (
                          <img
                            src={activeQrImg}
                            alt={`رمز QR لفرع ${activeBranch.name}`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="w-full h-full bg-slate-100 rounded-lg animate-pulse flex items-center justify-center text-[11px] text-slate-400">
                            جارٍ توليد الرمز...
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <p className="text-sm font-extrabold text-[#071022]">{QR_POSTER_SLOGAN}</p>
                        <p className="text-[11px] text-slate-500">
                          افتح كاميرا الهاتف ووجّهها نحو الرمز لتفعيل بطاقتك فوراً
                        </p>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span className="truncate font-mono" dir="ltr">
                          {merchant.shortCode || merchant.id.slice(0, 6)} · {activeBranch.id.slice(0, 12)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(activeBranch)}
                          className="inline-flex items-center gap-1 text-[#1D63ED] font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          {copiedId === activeBranch.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">تم النسخ</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>نسخ الرابط</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {activeBranch && activeQrUrl && (
                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#071022]">
                        الرابط المباشر المشفّر داخل QR (GET) — {activeBranch.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyLink(activeBranch)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white hover:bg-[#EEF4FF] border border-slate-200 hover:border-[#1D63ED]/40 text-[#1D63ED] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === activeBranch.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700">تم نسخ الرابط</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>نسخ الرابط الكامل</span>
                          </>
                        )}
                      </button>
                    </div>
                    <input
                      type="text"
                      readOnly
                      dir="ltr"
                      value={activeQrUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label="الرابط الكامل للباركود"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-[11px] font-mono text-slate-700 text-left"
                    />
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className="px-5 sm:px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={generatingPdf !== null || !activeBranch}
                    onClick={() => void handleDownloadSingle()}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>{generatingPdf === 'single' ? 'جارٍ التجهيز...' : 'تحميل PDF'}</span>
                  </button>

                  {authorizedBranches.length > 1 && (
                    <button
                      type="button"
                      disabled={generatingPdf !== null}
                      onClick={() => void handleDownloadAll()}
                      className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[#071022] hover:bg-[#122952] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FileDown className="w-4 h-4 text-[#7EA9FB]" />
                      <span>
                        {generatingPdf === 'all'
                          ? 'جارٍ التجهيز...'
                          : `تحميل الكل في ملف PDF واحد (${authorizedBranches.length})`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handlePrintDirect}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#071022] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4 text-[#1D63ED]" />
                    <span>طباعة مباشرة</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-[#071022] cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Print-only A4 layout (one crisp card per page) */}
      {auth.ok && authorizedBranches.length > 0 && (
        <div id="print-branch-qr-sheet" className="hidden print:block" dir="rtl">
          {authorizedBranches.map((br) => {
            const gov = normalizeIraqiGovernorate(br.city || merchant.city);
            const img = qrMap[br.id];
            return (
              <div
                key={br.id}
                className="print-qr-page flex flex-col items-center justify-center bg-white p-8"
              >
                <div className="w-full max-w-[175mm] rounded-3xl border-2 border-[#071022] overflow-hidden bg-white">
                  <div className="bg-[#071022] px-8 py-8 text-center border-b-8 border-[#1D63ED]">
                    <div className="flex justify-center">
                      <BrandMark tone="light" />
                    </div>
                    <p className="text-sm text-[#A8C5FB] mt-2">منصة الولاء والمكافآت الرقمية</p>
                  </div>
                  <div className="p-10 text-center space-y-6">
                    <div>
                      <p className="text-sm text-slate-500 font-semibold">
                        بطاقة الولاء الرقمية الخاصة بـ
                      </p>
                      <h2 className="text-4xl font-extrabold text-[#071022] mt-2">
                        {merchant.name}
                      </h2>
                      <div className="inline-flex items-center gap-2 mt-4 px-5 py-2 rounded-full bg-[#EEF4FF] border border-[#BFD6FE] text-[#1D63ED] text-lg font-bold">
                        <span>
                          {br.name}
                          {gov ? ` · ${gov}` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="mx-auto w-[96mm] h-[96mm] rounded-3xl border-4 border-[#071022] p-4 flex items-center justify-center bg-white">
                      {img && (
                        <img
                          src={img}
                          alt={`رمز QR لفرع ${br.name}`}
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="text-2xl font-extrabold text-[#071022]">{QR_POSTER_SLOGAN}</p>
                      <p className="text-sm text-slate-600">
                        افتح كاميرا الهاتف ووجّهها نحو الرمز لتفعيل بطاقتك فوراً
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
                      <span>الفرع: {br.name}</span>
                      <span dir="ltr" className="font-mono">
                        {merchant.shortCode || merchant.id.slice(0, 6)} · {br.id.slice(0, 14)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
