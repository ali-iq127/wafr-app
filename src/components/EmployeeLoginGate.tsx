import React, {useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  ShieldCheck,
  Store,
  UserCheck,
} from 'lucide-react';
import {normalizeArabicDigits} from '../lib/supabaseDb';
import {
  MatchedStaffCafeOption,
  STAFF_ROLE_LABELS,
  authenticateStaffAcrossBusinessesDb,
  buildStaffSessionFromMember,
  fetchCafeStaffDb,
  getDefaultPermissionsForRole,
  matchAuthProfileToStaff,
  saveActiveStaffSession,
} from '../lib/cafeStaff';
import {
  ActiveStaffSession,
  AuthUserProfile,
  CafeStaffMember,
  Merchant,
} from '../types/wafr';

interface EmployeeLoginGateProps {
  merchants: Merchant[];
  scopedCafeId?: string | null;
  authUserProfile?: AuthUserProfile | null;
  statusBanner?: string | null;
  onLoginSuccess: (session: ActiveStaffSession, member?: CafeStaffMember | null) => void;
  onGoToMerchantDashboard?: () => void;
}

export function EmployeeLoginGate({
  merchants,
  scopedCafeId,
  authUserProfile,
  statusBanner,
  onLoginSuccess,
  onGoToMerchantDashboard,
}: EmployeeLoginGateProps) {
  const [identifier, setIdentifier] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [matchedOptions, setMatchedOptions] = useState<MatchedStaffCafeOption[] | null>(null);

  const hasSupabaseAuthOption = Boolean(authUserProfile);

  const handleContactLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanIdentifier = identifier.trim();
    const cleanPin = normalizeArabicDigits(pinCode).replace(/\D/g, '');
    if (!cleanIdentifier) {
      setErrorMessage('يرجى إدخال رقم الهاتف أو البريد الإلكتروني المسجّل.');
      return;
    }
    if (!cleanPin) {
      setErrorMessage('رمز PIN إجباري للدخول. يرجى إدخال رمز PIN الخاص بك.');
      return;
    }
    if (cleanPin.length < 4) {
      setErrorMessage('رمز PIN يجب أن يتكون من 4 أرقام على الأقل.');
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);
    try {
      const res = await authenticateStaffAcrossBusinessesDb({
        identifier: cleanIdentifier,
        pinCode: cleanPin,
        knownCafes: merchants.map((m) => ({
          id: m.id,
          name: m.name,
          city: m.city,
        })),
        scopedCafeId: scopedCafeId || null,
      });

      if (res.reason === 'multiple_matches' && res.matches && res.matches.length > 1) {
        setMatchedOptions(res.matches);
        setErrorMessage(null);
        return;
      }

      if (!res.ok || !res.session) {
        setErrorMessage(
          res.message || 'تعذر تسجيل دخول الموظف. تحقق من البيانات وحاول مجدداً.'
        );
        return;
      }

      setIdentifier('');
      setPinCode('');
      setMatchedOptions(null);
      onLoginSuccess(res.session, res.member || null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectMatchedCafe = (option: MatchedStaffCafeOption) => {
    const session = buildStaffSessionFromMember(option.member, 'contact', option.cafeName);
    saveActiveStaffSession(session);
    setIdentifier('');
    setPinCode('');
    setMatchedOptions(null);
    onLoginSuccess(session, option.member);
  };

  const handleSupabaseAuthLogin = async () => {
    if (!authUserProfile || submitting) return;
    setErrorMessage(null);
    setSubmitting(true);

    try {
      // Check strictly inside the user's scoped business if available
      const targetCafeId = scopedCafeId || authUserProfile.cafeId || null;
      if (targetCafeId) {
        const fetched = await fetchCafeStaffDb(targetCafeId);
        const matched = matchAuthProfileToStaff(fetched.staff, targetCafeId, authUserProfile);
        if (matched) {
          if (!matched.isActive) {
            setErrorMessage(
              'حساب هذا الموظف معطّل حالياً. يرجى التواصل مع مدير النشاط لتفعيله.'
            );
            return;
          }
          const cafe = merchants.find((m) => m.id === targetCafeId);
          const session = buildStaffSessionFromMember(
            matched,
            'supabase_auth',
            cafe?.name
          );
          saveActiveStaffSession(session);
          onLoginSuccess(session, matched);
          return;
        }

        if (authUserProfile.role === 'owner') {
          const cafe = merchants.find((m) => m.id === targetCafeId);
          const ownerSession: ActiveStaffSession = {
            staffId: `auth:${authUserProfile.id}`,
            cafeId: targetCafeId,
            cafeName: cafe?.name,
            userId: authUserProfile.id,
            fullName: authUserProfile.fullName?.trim() || 'مالك النشاط',
            contact: authUserProfile.email || '',
            role: 'owner',
            permissions: getDefaultPermissionsForRole('owner'),
            authMethod: 'supabase_auth',
            loggedInAt: new Date().toISOString(),
          };
          saveActiveStaffSession(ownerSession);
          onLoginSuccess(ownerSession, null);
          return;
        }
      }

      if (authUserProfile.role === 'admin' && merchants.length > 0) {
        // Admin fallback binds strictly to their assigned or first business without showing a list in the gate
        const adminCafe =
          (authUserProfile.cafeId
            ? merchants.find((m) => m.id === authUserProfile.cafeId)
            : undefined) ?? merchants[0];
        const adminSession: ActiveStaffSession = {
          staffId: `auth:${authUserProfile.id}`,
          cafeId: adminCafe.id,
          cafeName: adminCafe.name,
          userId: authUserProfile.id,
          fullName: authUserProfile.fullName?.trim() || 'مدير المنصة',
          contact: authUserProfile.email || '',
          role: 'manager',
          permissions: getDefaultPermissionsForRole('manager'),
          authMethod: 'supabase_auth',
          loggedInAt: new Date().toISOString(),
        };
        saveActiveStaffSession(adminSession);
        onLoginSuccess(adminSession, null);
        return;
      }

      setErrorMessage(
        'حساب Supabase الحالي غير مرتبط بموظف نشط في جدول public.cafe_staff. استخدم رقم الهاتف أو البريد ورمز PIN للدخول.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto py-4 sm:py-8">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Neutral Branded Header — does not leak any business names before login */}
        <div className="bg-[#071022] text-white px-6 py-6 sm:px-7">
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-2xl bg-[#1D63ED]/25 border border-[#7EA9FB]/30 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5 text-[#7EA9FB]" />
            </span>
            <div className="min-w-0">
              <h2 className="text-xl font-bold truncate">دخول الموظف</h2>
              <p className="text-xs text-slate-300 mt-0.5 truncate">
                بوابة الكاشير ونقطة البيع · WAFR | وفر
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          {/* Session Revoked / Switched Notice */}
          {statusBanner && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 flex items-start gap-2.5 text-xs font-medium text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{statusBanner}</span>
            </div>
          )}

          {/* Error Feedback */}
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 flex items-start gap-2.5 text-xs font-medium text-rose-800"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          )}

          {/* Step 2 (Only shown if the verified phone/email + PIN belongs to >1 active business) */}
          {matchedOptions && matchedOptions.length > 1 ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#1D63ED]/20 bg-[#EEF4FF]/70 px-3.5 py-3 flex items-start gap-2.5 text-xs font-medium text-[#071022]">
                <CheckCircle2 className="w-4 h-4 text-[#1D63ED] shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  تم التحقق من هويتك بنجاح. حسابك نشط في الأنشطة التالية فقط — اختر النشاط الذي
                  تريد فتح نقطة البيع له الآن:
                </span>
              </div>

              <div className="space-y-2.5">
                {matchedOptions.map((opt) => (
                  <button
                    key={`${opt.cafeId}:${opt.member.id}`}
                    type="button"
                    onClick={() => handleSelectMatchedCafe(opt)}
                    className="w-full p-4 rounded-2xl border border-slate-200 hover:border-[#1D63ED] hover:bg-[#EEF4FF]/40 flex items-center justify-between gap-3 text-right transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[#071022] text-white flex items-center justify-center shrink-0">
                        <Store className="w-4.5 h-4.5 text-[#7EA9FB]" />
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
                      دخول
                    </span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setMatchedOptions(null)}
                className="w-full h-10 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>العودة لتغيير بيانات الدخول</span>
              </button>
            </div>
          ) : (
            <>
              <form onSubmit={(e) => void handleContactLogin(e)} className="space-y-4">
                <p className="text-xs text-slate-500 leading-relaxed">
                  أدخل رقم الهاتف أو البريد الإلكتروني ورمز PIN الخاص بك، وسيتم نقلك تلقائياً إلى
                  نشاطك التجاري فقط بعد التحقق.
                </p>

                {/* Phone or Email */}
                <div>
                  <label
                    htmlFor="staff-login-identifier"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    رقم الهاتف أو البريد الإلكتروني المسجّل{' '}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="staff-login-identifier"
                    type="text"
                    required
                    dir="ltr"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="07701234567 أو staff@cafe.com"
                    className="w-full h-12 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:border-[#1D63ED] text-sm text-right outline-none transition-colors"
                  />
                </div>

                {/* Mandatory PIN */}
                <div>
                  <label
                    htmlFor="staff-login-pin"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    رمز PIN <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="staff-login-pin"
                      type={showPin ? 'text' : 'password'}
                      required
                      inputMode="numeric"
                      minLength={4}
                      maxLength={8}
                      dir="ltr"
                      autoComplete="current-password"
                      value={pinCode}
                      onChange={(e) => {
                        const digits = normalizeArabicDigits(e.target.value)
                          .replace(/\D/g, '')
                          .slice(0, 8);
                        setPinCode(digits);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="أدخل رمز PIN المكوّن من 4 - 8 أرقام"
                      className="w-full h-12 pr-10 pl-10 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:border-[#1D63ED] text-sm text-right font-mono outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      aria-label={showPin ? 'إخفاء رمز PIN' : 'إظهار رمز PIN'}
                      className="w-9 h-9 rounded-lg hover:bg-slate-200/60 flex items-center justify-center text-slate-500 absolute left-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{submitting ? 'جارٍ التحقق من البيانات...' : 'دخول الموظف'}</span>
                </button>
              </form>

              {/* Optional Supabase Auth Quick Link (neutral text, no other business names revealed) */}
              {hasSupabaseAuthOption && (
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <p className="text-[11px] font-semibold text-slate-500 text-center">
                    أو الدخول باستخدام جلسة الحساب الموثّقة
                  </p>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSupabaseAuthLogin()}
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-[#F4F7FB] hover:bg-[#E8EFFA] disabled:opacity-60 text-[#071022] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#1D63ED] shrink-0" />
                    <span className="truncate">
                      المتابعة بحساب الجلسة ({authUserProfile?.fullName || authUserProfile?.email || 'مسجّل'})
                    </span>
                  </button>
                </div>
              )}

              {onGoToMerchantDashboard && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={onGoToMerchantDashboard}
                    className="text-xs font-semibold text-[#1D63ED] hover:underline cursor-pointer"
                  >
                    إدارة الموظفين ورموز PIN من لوحة التاجر ←
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
