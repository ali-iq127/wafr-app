import React, {useState} from 'react';
import {AlertCircle, UserPlus, X} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {CustomerProfile} from '../types/wafr';

interface AddCustomerModalProps {
  open: boolean;
  onClose: () => void;
  cafeId: string;
  cafeName: string;
  onCreated?: (customer: CustomerProfile) => void;
}

export function AddCustomerModal({
  open,
  onClose,
  cafeId,
  cafeName,
  onCreated,
}: AddCustomerModalProps) {
  const {addCustomer} = useWafr();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleClose = () => {
    if (submitting) return;
    setErrorMsg(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await addCustomer({
        cafeId,
        fullName,
        phone,
        birthDate: birthDate || undefined,
      });
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      setFullName('');
      setPhone('');
      setBirthDate('');
      setErrorMsg(null);
      if (res.customer && onCreated) {
        onCreated(res.customer);
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#040914]/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl p-6 animate-modal-enter shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-[#EEF4FF] text-[#1D63ED] flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-lg font-bold text-[#071022]">إضافة زبون جديد</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                مرتبط بالنشاط التجاري: <strong className="text-[#071022]">{cafeName}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              الاسم الكامل <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="مثال: علي حسين الكعبي"
              className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm focus:border-[#1D63ED] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              رقم الهاتف العراقي <span className="text-rose-600">*</span>
            </label>
            <input
              type="tel"
              dir="ltr"
              required
              maxLength={11}
              value={phone}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/[^0-9]/g, '').slice(0, 11);
                setPhone(digitsOnly);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="07701234567"
              className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-left focus:border-[#1D63ED] focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              11 رقماً بصيغة عراقية مثل: <span className="font-mono" dir="ltr">077xxxxxxxx</span> أو{' '}
              <span className="font-mono" dir="ltr">078xxxxxxxx</span>
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              تاريخ الميلاد <span className="text-slate-400">(اختياري — لهدية عيد الميلاد)</span>
            </label>
            <input
              type="date"
              dir="ltr"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-left focus:border-[#1D63ED] focus:outline-none"
            />
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 h-11 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting ? 'جارٍ الحفظ...' : 'حفظ واختيار الزبون'}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="px-5 h-11 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
