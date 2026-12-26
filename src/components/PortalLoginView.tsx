import React, {useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  Store,
  UserRound,
} from 'lucide-react';
import {BrandMark} from './BrandMark';
import {useWafr} from '../context/WafrContext';
import {
  MatchedStaffCafeOption,
  STAFF_ROLE_LABELS,
  normalizeStaffLoginInputs,
} from '../lib/cafeStaff';
import {normalizePasswordDigits} from '../lib/supabaseDb';

interface PortalLoginViewProps {
  onBack?: () => void;
}

export function PortalLoginView({onBack}: PortalLoginViewProps) {
  const {
    signInWithPassword,
    completeStaffPortalLogin,
    setRoute,
    authError,
    clearAuthError,
  } = useWafr();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [staffMatches, setStaffMatches] = useState<MatchedStaffCafeOption[] | null>(null);

  const displayError = localError || authError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    const {cleanEmailOrContact, cleanPin, isEmail} = normalizeStaffLoginInputs(
      identifier,
      password
    );
    if (!cleanEmailOrContact) {
      setLocalError('يرجى إدخال البريد الإلكتروني أو رقم الهاتف.');
      return;
    }
    const passwordToSubmit = isEmail ? normalizePasswordDigits(password) : cleanPin;
    if (!passwordToSubmit.trim()) {
      setLocalError('يرجى إدخال كلمة المرور أو رمز PIN.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await signInWithPassword(cleanEmailOrContact, passwordToSubmit);
      if (res.staffMatches && res.staffMatches.length > 1) {
        setStaffMatches(res.staffMatches);
        setLocalError(null);
        return;
      }
      if (!res.ok) {
        setLocalError(
          res.message || 'تعذر تسجيل الدخول. يرجى التحقق من البيانات والمحاولة مرة أخرى.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectStaffCafe = async (option: MatchedStaffCafeOption) => {
    setSubmitting(true);
    setLocalError(null);
    try {
      await completeStaffPortalLogin(option);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#0A162E] flex flex-col">
      {/* Compact top bar */}
      <header className="h-16 px-4 sm:px-8 border-b border-slate-200 bg-white flex items-center justify-between">
        <BrandMark tone="dark" onClick={() => (onBack ? onBack() : setRoute('landing'))} />
        <button
          type="button"
          onClick={() => (onBack ? onBack() : setRoute('landing'))}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#071022] transition-colors cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </button>
      </header>

      {/* Main split auth layout */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-white border border-slate-200 shadow-lg">
          {/* Brand side panel */}
          <div className="lg:col-span-5 bg-[#071022] text-white p-8 sm:p-10 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-[#1D63ED]/20 border border-[#1D63ED]/40 flex items-center justify-center text-[#7EA9FB]">
                <ShieldCheck className="w-6 h-6" strokeWidth={1.8} />
              </div>
              <div className="space-y-2.5">
                <h1 className="text-2xl font-bold leading-snug">بوابة الإدارة والأعمال</h1>
                <p className="text-sm text-slate-300 leading-relaxed">
                  سجّل دخولك بحساب المدير العام أو التاجر أو الموظف/الكاشير للوصول مباشرة إلى
                  اللوحة الخاصة بنشاطك التجاري.
                </p>
              </div>
            </div>

            <div className="pt-6 border-t border-white/10 space-y-2 text-xs text-slate-400">
              <p>يتم توجيه كل مستخدم تلقائياً حسب صلاحية حسابه المعتمدة.</p>
              <p>في حال فقدان بيانات الدخول أو رمز PIN، يرجى التواصل مع إدارة النشاط أو المنصة.</p>
            </div>
          </div>

          {/* Login form */}
          <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
            <div className="mb-7">
              <h2 className="text-xl font-bold text-[#071022]">تسجيل الدخول</h2>
              <p className="text-xs text-slate-500 mt-1.5">
                أدخل البريد الإلكتروني أو رقم الهاتف مع كلمة المرور أو رمز PIN للمتابعة
              </p>
            </div>

            {staffMatches && staffMatches.length > 1 ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#1D63ED]/20 bg-[#EEF4FF]/70 px-4 py-3 flex items-start gap-2.5 text-xs font-medium text-[#071022]">
                  <CheckCircle2 className="w-4 h-4 text-[#1D63ED] shrink-0 mt-0.5" />
                  <span className="leading-relaxed">
                    تم التحقق من هويتك بنجاح. حسابك نشط في الأنشطة التالية فقط — اختر النشاط الذي
                    تريد فتح بوابة الموظف والكاشير له الآن:
                  </span>
                </div>

                <div className="space-y-2.5">
                  {staffMatches.map((opt) => (
                    <button
                      key={`${opt.cafeId}:${opt.member.id}`}
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSelectStaffCafe(opt)}
                      className="w-full p-4 rounded-2xl border border-slate-200 hover:border-[#1D63ED] hover:bg-[#EEF4FF]/40 disabled:opacity-60 flex items-center justify-between gap-3 text-right transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-[#071022] text-white flex items-center justify-center shrink-0">
                          <Store className="w-4 h-4 text-[#7EA9FB]" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#071022] truncate">{opt.cafeName}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {opt.member.fullName} · {STAFF_ROLE_LABELS[opt.member.role]}
                            {opt.cafeCity ? ` · ${opt.cafeCity}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#1D63ED] whitespace-nowrap shrink-0">
                        {submitting ? '...' : 'دخول'}
                      </span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setStaffMatches(null)}
                  className="w-full h-11 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>العودة لتغيير بيانات الدخول</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                {displayError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs font-medium text-rose-700 leading-relaxed"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{displayError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    البريد الإلكتروني أو رقم الهاتف
                  </label>
                  <div className="relative">
                    <UserRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      dir="ltr"
                      required
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (localError) setLocalError(null);
                        if (authError) clearAuthError();
                      }}
                      placeholder="name@example.com أو 07701234567"
                      className="w-full h-12 pr-10 pl-4 rounded-xl border border-slate-200 focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15 text-sm text-left bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    كلمة المرور أو رمز PIN
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      dir="ltr"
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(normalizePasswordDigits(e.target.value));
                        if (localError) setLocalError(null);
                        if (authError) clearAuthError();
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const input = e.currentTarget;
                        const pasted = normalizePasswordDigits(e.clipboardData.getData('text'));
                        const start = input.selectionStart ?? password.length;
                        const end = input.selectionEnd ?? password.length;
                        const next = password.slice(0, start) + pasted + password.slice(end);
                        setPassword(next);
                        if (localError) setLocalError(null);
                        if (authError) clearAuthError();
                      }}
                      placeholder="أدخل كلمة المرور أو رمز PIN"
                      className="w-full h-12 pr-10 pl-11 rounded-xl border border-slate-200 focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15 text-sm text-left bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="w-9 h-9 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جارٍ التحقق...</span>
                    </>
                  ) : (
                    <span>تسجيل الدخول</span>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
