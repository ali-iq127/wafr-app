import React, {useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Phone,
  QrCode,
  ShieldCheck,
  Store,
  User,
  Wallet,
} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {
  isValidIraqPhone,
  normalizeIraqPhoneLocal,
  normalizePasswordDigits,
  sanitizeIraqPhoneInput,
} from '../lib/supabaseDb';

export function CustomerAuthView() {
  const {
    customerSignIn,
    customerSignUp,
    customerAuthError,
    clearCustomerAuthError,
    pendingQrCafeId,
    pendingQrBranchName,
    merchants,
  } = useWafr();

  const qrMerchant = pendingQrCafeId
    ? merchants.find((m) => m.id === pendingQrCafeId) ?? null
    : null;

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [identifier, setIdentifier] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);

  const displayError = localError || customerAuthError;

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next);
    setLocalError(null);
    setSuccessNote(null);
    clearCustomerAuthError();
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessNote(null);
    clearCustomerAuthError();

    const trimmed = identifier.trim();
    if (!trimmed) {
      setLocalError('يرجى إدخال رقم الهاتف العراقي أو البريد الإلكتروني.');
      return;
    }
    if (!trimmed.includes('@') && !isValidIraqPhone(trimmed)) {
      setLocalError('يرجى إدخال رقم هاتف عراقي صحيح مكون من 11 رقماً يبدأ بـ 07 أو بريد إلكتروني صحيح.');
      return;
    }
    if (!password) {
      setLocalError('يرجى إدخال كلمة المرور.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await customerSignIn(trimmed, password);
      if (!res.ok && res.message) {
        setLocalError(res.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessNote(null);
    clearCustomerAuthError();

    const cleanedName = fullName.trim();
    const cleanedPhone = normalizeIraqPhoneLocal(phone);

    if (!cleanedName) {
      setLocalError('يرجى إدخال اسمك الكامل.');
      return;
    }
    if (!isValidIraqPhone(cleanedPhone)) {
      setLocalError(
        'يرجى إدخال رقم هاتف عراقي صحيح مكون من 11 رقماً يبدأ بـ 07 (مثال: 07701234567).'
      );
      return;
    }
    if (!password) {
      setLocalError('يرجى إدخال كلمة المرور.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('تأكيد كلمة المرور غير مطابق.');
      return;
    }

    setSubmitting(true);
    try {
      const normalizedPass = normalizePasswordDigits(password);
      const res = await customerSignUp({
        fullName: cleanedName,
        phone: cleanedPhone,
        password: normalizedPass,
      });
      if (!res.ok) {
        if (res.message) setLocalError(res.message);
        return;
      }
      if (res.needsEmailConfirmation && res.message) {
        setSuccessNote(res.message);
        setIdentifier(cleanedPhone);
        setPassword('');
        setConfirmPassword('');
        setMode('signin');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[980px] mx-auto py-2 sm:py-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-white border border-slate-200 shadow-lg">
        {/* Brand Navy Panel */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#060E1F] via-[#0B1D42] to-[#1D4ED8] text-white p-7 sm:p-9 flex flex-col justify-between gap-8">
          <div className="space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-[#93C5FD]">
              <Wallet className="w-6 h-6" strokeWidth={1.8} />
            </div>

            <div className="space-y-2.5">
              <h2 className="text-2xl font-bold leading-snug">حسابك الموحّد في وفر</h2>
              <p className="text-sm text-blue-100/90 leading-relaxed">
                بطاقات ولائك، نقاطك، أختامك، وقسائمك في جميع الأنشطة التجارية الشريكة مجمّعة في
                حساب واحد سهل وآمن.
              </p>
            </div>

            <ul className="space-y-3 pt-2 text-xs text-blue-50">
              <li className="flex items-start gap-2.5">
                <Store className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" />
                <span>انتقل بين بطاقاتك في كل محل وكافيه بضغطة واحدة.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" />
                <span>رصيد نقاط ومكافآت وقسائم كل نشاط تجاري معزول ومستقل بالكامل.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" />
                <span>يُربط حسابك تلقائياً ببطاقاتك المسجّلة بنفس رقم هاتفك العراقي.</span>
              </li>
            </ul>
          </div>

          <div className="pt-5 border-t border-white/15 text-[11px] text-blue-200/80">
            سجّل دخولك برقم هاتفك العراقي أو بريدك الإلكتروني وكلمة المرور.
          </div>
        </div>

        {/* Auth Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
          {pendingQrCafeId && (
            <div className="mb-5 rounded-2xl border border-[#1D63ED]/25 bg-[#EEF4FF] p-4 flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#1D63ED] text-white flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#071022]">
                  {qrMerchant
                    ? `تفعيل بطاقة عضويتك في ${qrMerchant.name}${pendingQrBranchName ? ` — ${pendingQrBranchName}` : ''}`
                    : pendingQrBranchName
                      ? `تفعيل بطاقة عضويتك — ${pendingQrBranchName}`
                      : 'تفعيل بطاقة عضويتك عبر رمز المسح'}
                </p>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                  سجّل دخولك أو أنشئ حسابك الموحّد (الاسم + رقم الهاتف + كلمة المرور) لربط بطاقتك
                  في هذا النشاط التجاري تلقائياً.
                </p>
              </div>
            </div>
          )}

          {/* Tabs */}
          <div className="inline-flex items-center p-1 rounded-xl bg-[#F4F7FB] border border-slate-200 w-full sm:w-fit mb-6">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`flex-1 sm:flex-initial px-5 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'signin'
                  ? 'bg-[#071022] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#071022]'
              }`}
            >
              تسجيل الدخول
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`flex-1 sm:flex-initial px-5 py-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-[#071022] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#071022]'
              }`}
            >
              إنشاء حساب جديد
            </button>
          </div>

          <div className="mb-5">
            <h3 className="text-xl font-bold text-[#071022]">
              {mode === 'signin' ? 'أهلاً بعودتك إلى محفظتك' : 'أنشئ حسابك في وفر'}
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {mode === 'signin'
                ? 'أدخل رقم هاتفك العراقي أو بريدك الإلكتروني وكلمة المرور لعرض بطاقاتك.'
                : 'بكل زيارة لمكانك المفضل… وفر فلوسك واجمع مكافآتك.'}
            </p>
          </div>

          {successNote && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-start gap-2.5 text-xs font-medium text-emerald-800 leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{successNote}</span>
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs font-medium text-rose-700 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          )}

          {mode === 'signin' ? (
            <form onSubmit={handleSignIn} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="customer-identifier"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  رقم الهاتف العراقي أو البريد الإلكتروني
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="customer-identifier"
                    type="text"
                    autoComplete="username"
                    dir="ltr"
                    required
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (localError) setLocalError(null);
                      if (customerAuthError) clearCustomerAuthError();
                    }}
                    placeholder="07701234567 / name@example.com"
                    className="w-full h-12 pr-10 pl-4 rounded-xl border border-slate-200 focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15 text-sm text-left bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="customer-signin-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="customer-signin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    dir="ltr"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(normalizePasswordDigits(e.target.value));
                      if (localError) setLocalError(null);
                      if (customerAuthError) clearCustomerAuthError();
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
                      if (customerAuthError) clearCustomerAuthError();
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
                    <span>جارٍ تسجيل الدخول...</span>
                  </>
                ) : (
                  <span>دخول إلى محفظتي</span>
                )}
              </button>

              <p className="text-center text-xs text-slate-500 pt-1">
                ما عندك حساب؟{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-bold text-[#1D63ED] hover:underline cursor-pointer"
                >
                  إنشاء حساب جديد
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleSignUp} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="customer-full-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  الاسم الكامل
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="customer-full-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="مثال: علي حسين الكعبي"
                    className="w-full h-11 pr-10 pl-4 rounded-xl border border-slate-200 focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15 text-sm bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="customer-phone"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  رقم الهاتف
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="customer-phone"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={11}
                    dir="ltr"
                    required
                    value={phone}
                    onChange={(e) => {
                      const sanitized = sanitizeIraqPhoneInput(e.target.value);
                      setPhone(sanitized);
                      if (localError) setLocalError(null);
                    }}
                    onPaste={(e) => {
                      e.preventDefault();
                      const pasted = e.clipboardData.getData('text');
                      const sanitized = sanitizeIraqPhoneInput(pasted);
                      setPhone(sanitized);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="07701234567"
                    className="w-full h-11 pr-10 pl-4 rounded-xl border border-slate-200 focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15 text-sm text-left bg-white font-mono tracking-wide"
                  />
                </div>
                <p className="text-[11px] font-medium text-emerald-700 mt-1.5">
                  يجب أن يحوي رقم الهاتف على واتساب
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="customer-signup-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    كلمة المرور
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="customer-signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      dir="ltr"
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(normalizePasswordDigits(e.target.value));
                        if (localError) setLocalError(null);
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
                      }}
                      placeholder="أدخل كلمة المرور"
                      className="w-full h-11 pr-10 pl-10 rounded-xl border border-slate-200 focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15 text-sm text-left bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="customer-signup-confirm"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    تأكيد كلمة المرور
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="customer-signup-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      dir="ltr"
                      required
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(normalizePasswordDigits(e.target.value));
                        if (localError) setLocalError(null);
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const input = e.currentTarget;
                        const pasted = normalizePasswordDigits(e.clipboardData.getData('text'));
                        const start = input.selectionStart ?? confirmPassword.length;
                        const end = input.selectionEnd ?? confirmPassword.length;
                        const next =
                          confirmPassword.slice(0, start) + pasted + confirmPassword.slice(end);
                        setConfirmPassword(next);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="أعد كتابة كلمة المرور"
                      className="w-full h-11 pr-10 pl-4 rounded-xl border border-slate-200 focus:border-[#1D63ED] focus:outline-none focus:ring-2 focus:ring-[#1D63ED]/15 text-sm text-left bg-white"
                    />
                  </div>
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
                    <span>جارٍ إنشاء الحساب...</span>
                  </>
                ) : (
                  <span>إنشاء حساب</span>
                )}
              </button>

              <p className="text-center text-xs text-slate-500 pt-1">
                لديك حساب بالفعل؟{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="font-bold text-[#1D63ED] hover:underline cursor-pointer"
                >
                  تسجيل الدخول
                </button>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
