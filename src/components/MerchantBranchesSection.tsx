import React, {useEffect, useState} from 'react';
import {
  Building2,
  Check,
  Copy,
  FileDown,
  Lock,
  Plus,
  QrCode,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {Merchant, MerchantBranchRecord} from '../types/wafr';
import {copyTextSafe} from '../data/demoData';
import {
  normalizeIraqiGovernorate,
  readCafeBranchesLocal,
  saveCafeBranchesLocal,
} from '../lib/supabaseDb';
import {QrViewerRole, buildBranchQrUrl} from '../lib/branchQrPdf';
import {BranchQrPdfModal} from './BranchQrPdfModal';

interface MerchantBranchesSectionProps {
  merchant: Merchant;
  viewerRole?: QrViewerRole;
  viewerCafeId?: string | null;
  onNotify: (title: string, detail?: string, tone?: 'success' | 'info' | 'warning') => void;
}

function buildBranchQrLink(merchantId: string, branchId: string, branchName?: string): string {
  return buildBranchQrUrl(merchantId, branchId, branchName);
}

function ensureDefaultBranch(merchant: Merchant, stored: MerchantBranchRecord[]): MerchantBranchRecord[] {
  if (stored.length > 0) return stored;
  const gov = normalizeIraqiGovernorate(merchant.city) || '—';
  const defaultId = `br-main-${merchant.shortCode.toLowerCase()}`;
  return [
    {
      id: defaultId,
      merchantId: merchant.id,
      name: gov !== '—' ? `الفرع الرئيسي — ${gov}` : 'الفرع الرئيسي',
      city: gov,
      cashierName: 'حساب الكاشير الرئيسي',
      qrPayload: buildBranchQrLink(
        merchant.id,
        defaultId,
        gov !== '—' ? `الفرع الرئيسي — ${gov}` : 'الفرع الرئيسي'
      ),
      status: 'نشط',
      createdAt: merchant.joinedAt || new Date().toISOString().slice(0, 10),
    },
  ];
}

export function MerchantBranchesSection({
  merchant,
  viewerRole,
  viewerCafeId,
  onNotify,
}: MerchantBranchesSectionProps) {
  const approvedLimit = Math.max(1, Math.floor(merchant.branches || 1));
  const [branches, setBranches] = useState<MerchantBranchRecord[]>(() =>
    ensureDefaultBranch(merchant, readCafeBranchesLocal(merchant.id))
  );
  const [formOpen, setFormOpen] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [cashierName, setCashierName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrModalBranchId, setQrModalBranchId] = useState<string | null | undefined>(undefined);

  const canDownloadQr =
    viewerRole === 'admin' || (viewerRole === 'owner' && viewerCafeId === merchant.id);
  const activeApprovedBranchIds = new Set(
    branches
      .filter((b) => b.status === 'نشط')
      .slice(0, viewerRole === 'admin' ? branches.length : approvedLimit)
      .map((b) => b.id)
  );

  useEffect(() => {
    setBranches(ensureDefaultBranch(merchant, readCafeBranchesLocal(merchant.id)));
    setFormOpen(false);
  }, [merchant.id, merchant.city, merchant.shortCode, merchant.joinedAt]);

  const persistBranches = (next: MerchantBranchRecord[]) => {
    setBranches(next);
    saveCafeBranchesLocal(merchant.id, next);
  };

  const activeCashiersCount = branches.filter((b) => b.status === 'نشط').length;
  const isAtBranchLimit = branches.length >= approvedLimit;
  const isOverLimit = branches.length > approvedLimit;

  const handleOpenAdd = () => {
    if (isAtBranchLimit) {
      onNotify(
        'تم الوصول للحد الأقصى للفروع المفعّلة',
        `عدد الفروع المسموح به حالياً هو ${approvedLimit}. لإضافة فرع أو رمز QR إضافي تواصل مع إدارة وفر.`,
        'warning'
      );
      return;
    }
    setFormOpen(true);
  };

  const handleAddBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (branches.length >= approvedLimit) {
      onNotify(
        'لا يمكن إضافة فرع فوق الحد المفعّل',
        'تواصل مع إدارة وفر لزيادة عدد الفروع المسموح بها من لوحة المدير العام.',
        'warning'
      );
      setFormOpen(false);
      return;
    }
    const cleanedName = branchName.trim();
    const cleanedCashier = cashierName.trim();
    if (!cleanedName || !cleanedCashier) return;

    const newId = `br-${Date.now()}`;
    const gov = normalizeIraqiGovernorate(merchant.city) || '—';
    const record: MerchantBranchRecord = {
      id: newId,
      merchantId: merchant.id,
      name: cleanedName,
      city: gov,
      cashierName: cleanedCashier,
      qrPayload: buildBranchQrLink(merchant.id, newId, cleanedName),
      status: 'نشط',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    persistBranches([...branches, record]);
    setBranchName('');
    setCashierName('');
    setFormOpen(false);
    onNotify('تمت إضافة الفرع ورمز QR بنجاح', `${cleanedName} · ${cleanedCashier}`, 'success');
  };

  const handleToggleBranchStatus = (branch: MerchantBranchRecord) => {
    if (branch.status === 'موقوف' && activeCashiersCount >= approvedLimit) {
      onNotify(
        'لا يمكن تفعيل كاشير إضافي فوق الحد المدفوع',
        `الحد المسموح به من المدير العام هو ${approvedLimit} ${approvedLimit === 1 ? 'فرع' : 'فروع'}.`,
        'warning'
      );
      return;
    }
    const next = branches.map((b) =>
      b.id === branch.id
        ? {...b, status: b.status === 'نشط' ? ('موقوف' as const) : ('نشط' as const)}
        : b
    );
    persistBranches(next);
  };

  const handleRemoveBranch = (branchId: string) => {
    if (branches.length <= 1) {
      onNotify('يجب الإبقاء على فرع رئيسي واحد على الأقل', undefined, 'warning');
      return;
    }
    persistBranches(branches.filter((b) => b.id !== branchId));
    onNotify('تم حذف الفرع بنجاح', undefined, 'info');
  };

  const handleCopyQr = (branch: MerchantBranchRecord) => {
    void copyTextSafe(branch.qrPayload).then((ok) => {
      if (ok) {
        setCopiedId(branch.id);
        onNotify('تم نسخ رابط رمز QR للفرع', branch.name, 'success');
        window.setTimeout(() => setCopiedId(null), 2000);
      }
    });
  };

  return (
    <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#071022] flex items-center gap-2">
            <Building2 className="w-4.5 h-4.5 text-[#1D63ED]" />
            <span>الفروع وحسابات الكاشير ورموز QR</span>
          </h3>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            الفروع المفعّلة: <strong className="text-[#071022]">{branches.length}</strong> /{' '}
            <strong className="text-[#071022]">{approvedLimit}</strong> · حسابات الكاشير النشطة:{' '}
            <strong className="text-[#071022]">{activeCashiersCount}</strong> /{' '}
            <strong className="text-[#071022]">{approvedLimit}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canDownloadQr && activeApprovedBranchIds.size > 1 && (
            <button
              type="button"
              onClick={() => setQrModalBranchId(null)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#071022] hover:bg-[#122952] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5 text-[#7EA9FB]" />
              <span>تحميل الكل PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenAdd}
            disabled={isAtBranchLimit}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              isAtBranchLimit
                ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                : 'bg-[#1D63ED] hover:bg-[#2E73F7] text-white cursor-pointer'
            }`}
          >
            {isAtBranchLimit ? <Lock className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>إضافة فرع / رمز QR</span>
          </button>
        </div>
      </div>

      {/* Limit Enforcement Alert */}
      {(isAtBranchLimit || isOverLimit) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-800 leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            {isOverLimit
              ? `تنبيه: لديك ${branches.length} فروع مسجّلة بينما الحد المفعّل من الإدارة هو ${approvedLimit}. يُمنع إضافة أو تفعيل أي فرع أو رمز QR إضافي حتى تتم الترقية.`
              : `وصلت للحد الأقصى المسموح به (${approvedLimit} ${approvedLimit === 1 ? 'فرع' : 'فروع'}). لإضافة فرع أو رمز QR أو حساب كاشير إضافي، يرجى التواصل مع إدارة وفر لتفعيله من لوحة المدير العام.`}
          </span>
        </div>
      )}

      {/* Add Branch Inline Form */}
      {formOpen && !isAtBranchLimit && (
        <form
          onSubmit={handleAddBranch}
          className="rounded-xl border border-[#1D63ED]/25 bg-[#F4F7FB] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#071022]">تسجيل فرع ورمز QR جديد</p>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="اسم الفرع (مثال: فرع المنصور)"
              className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs"
            />
            <input
              type="text"
              required
              value={cashierName}
              onChange={(e) => setCashierName(e.target.value)}
              placeholder="اسم حساب الكاشير (مثال: كاشير المنصور)"
              className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[#071022] hover:bg-[#122952] text-white text-xs font-semibold cursor-pointer"
            >
              حفظ وتوليد QR
            </button>
          </div>
        </form>
      )}

      {/* Branches Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[430px]">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500 font-medium">
              <th className="py-2 text-right font-medium">الفرع / الكاشير</th>
              <th className="py-2 text-right font-medium">الحالة</th>
              <th className="py-2 text-left font-medium">رمز QR والإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {branches.map((br) => (
              <tr key={br.id} className="hover:bg-[#F8FAFC] transition-colors">
                <td className="py-3">
                  <p className="font-semibold text-[#071022] text-xs sm:text-sm">{br.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {br.cashierName} · {br.city || '—'}
                  </p>
                </td>
                <td className="py-3">
                  <button
                    type="button"
                    onClick={() => handleToggleBranchStatus(br)}
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border cursor-pointer transition-colors ${
                      br.status === 'نشط'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                    }`}
                  >
                    {br.status}
                  </button>
                </td>
                <td className="py-3 text-left">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    {canDownloadQr && activeApprovedBranchIds.has(br.id) && (
                      <button
                        type="button"
                        onClick={() => setQrModalBranchId(br.id)}
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#EEF4FF] hover:bg-[#1D63ED] border border-[#BFD6FE] hover:border-[#1D63ED] text-[#1D63ED] hover:text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>باركود / PDF</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyQr(br)}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-[#EEF4FF] hover:border-[#1D63ED]/40 text-[#071022] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === br.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      <span>{copiedId === br.id ? 'تم النسخ' : 'نسخ الرابط'}</span>
                    </button>
                    {branches.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveBranch(br.id)}
                        title="حذف الفرع"
                        className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {qrModalBranchId !== undefined && (
        <BranchQrPdfModal
          merchant={merchant}
          branches={branches}
          initialBranchId={qrModalBranchId}
          viewerRole={viewerRole}
          viewerCafeId={viewerCafeId}
          onNotify={onNotify}
          onClose={() => setQrModalBranchId(undefined)}
        />
      )}
    </section>
  );
}
