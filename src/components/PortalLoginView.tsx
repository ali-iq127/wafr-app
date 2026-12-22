import React, {useState} from 'react';
import {AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck} from 'lucide-react';
import {BrandMark} from './BrandMark';
import {useWafr} from '../context/WafrContext';
import {normalizePasswordDigits} from '../lib/supabaseDb';

interface PortalLoginViewProps {
  onBack?: () => void;
}

export function PortalLoginView({onBack}: PortalLoginViewProps) {
  const {signInWithPassword, setRoute, authError, clearAuthError} = useWafr();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayError = localError || authError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setLocalError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (!password) {
      setLocalError('يرجى إدخال كلمة المرور.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await signInWithPassword(cleanedEmail, password);
      if (!res.ok) {
        setLocalError(res.message || 'تعذر تسجيل الدخول. يرجى التحقق من البيانات والمحاولة مرة أخرى.');
      }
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
                  سجّل دخولك بحسابك المعتمد للوصول إلى لوحة المدير العام أو لوحة النشاط التجاري
                  وبوابة الكاشير الخاصة بك.
                </p>
              </div>
            </div>

            <div className="pt-6 border-t border-white/10 space-y-2 text-xs text-slate-400">
              <p>يتم توجيه كل مستخدم تلقائياً حسب صلاحية حسابه المعتمدة.</p>
              <p>في حال فقدان بيانات الدخول، يرجى التواصل مع إدارة المنصة.</p>
            </div>
          </div>

          {/* Login form */}
          <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
            <div className="mb-7">
              <h2 className="text-xl font-bold text-[#071022]">تسجيل الدخول</h2>
              <p className="text-xs text-slate-500 mt-1.5">
                أدخل بريدك الإلكتروني وكلمة المرور للمتابعة
              </p>
            </div>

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
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  البريد الإلكتروني
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (localError) setLocalError(null);
                      if (authError) clearAuthError();
                    }}
                    placeholder="name@example.com"
                    className="w-full h-12 pr-10 pl-4 rounded-xl border border-slate-200 focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15 text-sm text-left bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  كلمة المرور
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
                    placeholder="أدخل كلمة المرور"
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
          </div>
        </div>
      </main>
    </div>
  );
}
