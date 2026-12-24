import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  Lock,
  Mail,
  Phone,
  Plus,
  Power,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {normalizeArabicDigits} from '../lib/supabaseDb';
import {
  CAFE_STAFF_SETUP_SQL,
  CAFE_STAFF_UPDATED_EVENT,
  STAFF_PERMISSION_META,
  STAFF_ROLES,
  STAFF_ROLE_LABELS,
  canRoleManageStaff,
  deleteCafeStaffMemberDb,
  fetchCafeStaffDb,
  getDefaultPermissionsForRole,
  getStaffDisplayContact,
  normalizeCafeIdKey,
  normalizePermissionsForRole,
  resolveActiveStaffForCafe,
  saveCafeStaffMemberDb,
} from '../lib/cafeStaff';
import {CafeStaffMember, Merchant, StaffPermissions, StaffRole} from '../types/wafr';

interface MerchantStaffRolesSectionProps {
  merchant: Merchant;
}

const ROLE_BADGE_STYLES: Record<StaffRole, string> = {
  owner: 'bg-[#071022] text-white border-[#071022]',
  manager: 'bg-[#EEF4FF] text-[#1D63ED] border-[#1D63ED]/25',
  cashier: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  employee: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function MerchantStaffRolesSection({merchant}: MerchantStaffRolesSectionProps) {
  const {authUserProfile, notify} = useWafr();

  const [staff, setStaff] = useState<CafeStaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataSource, setDataSource] = useState<'supabase' | 'profiles_fallback' | 'local_fallback'>(
    'supabase'
  );
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [showSql, setShowSql] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filter state
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRole>('all');

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<CafeStaffMember | null>(null);
  const [formName, setFormName] = useState('');
  const [formContact, setFormContact] = useState('');
  const [formPin, setFormPin] = useState('');
  const [formRole, setFormRole] = useState<StaffRole>('cashier');
  const [formActive, setFormActive] = useState(true);
  const [formPermissions, setFormPermissions] = useState<StaffPermissions>(() =>
    getDefaultPermissionsForRole('cashier')
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const modalBodyRef = useRef<HTMLDivElement>(null);

  // Delete confirmation modal state
  const [deletingMember, setDeletingMember] = useState<CafeStaffMember | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const result = await fetchCafeStaffDb(merchant.id);
      setStaff(result.staff);
      setDataSource(result.source);
      setStorageWarning(result.warning || null);
    } finally {
      setLoading(false);
    }
  }, [merchant.id]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  useEffect(() => {
    const onStaffUpdated = (evt: Event) => {
      const custom = evt as CustomEvent<{cafeId?: string}>;
      if (
        !custom.detail?.cafeId ||
        normalizeCafeIdKey(custom.detail.cafeId) === normalizeCafeIdKey(merchant.id)
      ) {
        void loadStaff();
      }
    };
    window.addEventListener(CAFE_STAFF_UPDATED_EVENT, onStaffUpdated);
    return () => window.removeEventListener(CAFE_STAFF_UPDATED_EVENT, onStaffUpdated);
  }, [loadStaff, merchant.id]);

  // Body scroll lock & Escape handler for modals
  useEffect(() => {
    if (!modalOpen && !deletingMember) return;
    if (modalOpen && modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deletingMember && !deleting) setDeletingMember(null);
        else if (modalOpen && !submitting) setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modalOpen, deletingMember, deleting, submitting]);

  const activeUserResolved = useMemo(
    () => resolveActiveStaffForCafe(staff, authUserProfile),
    [staff, authUserProfile]
  );

  // Admin and business owner always retain staff management access; matched staff follow their permission flag.
  const canManageStaff =
    authUserProfile?.role === 'admin' ||
    authUserProfile?.role === 'owner' ||
    activeUserResolved.permissions.can_manage_staff;

  const activeCount = useMemo(() => staff.filter((m) => m.isActive).length, [staff]);
  const managerCount = useMemo(
    () => staff.filter((m) => m.isActive && canRoleManageStaff(m.role)).length,
    [staff]
  );

  const filteredStaff = useMemo(() => {
    if (roleFilter === 'all') return staff;
    return staff.filter((m) => m.role === roleFilter);
  }, [staff, roleFilter]);

  const openAddModal = () => {
    if (!canManageStaff) return;
    setEditingMember(null);
    setFormName('');
    setFormContact('');
    setFormPin('');
    setFormRole('cashier');
    setFormActive(true);
    setFormPermissions(getDefaultPermissionsForRole('cashier'));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (member: CafeStaffMember) => {
    if (!canManageStaff) return;
    setEditingMember(member);
    setFormName(member.fullName);
    setFormContact(getStaffDisplayContact(member));
    setFormPin(member.pinCode || '');
    setFormRole(member.role);
    setFormActive(member.isActive);
    setFormPermissions(normalizePermissionsForRole(member.role, member.permissions));
    setFormError(null);
    setModalOpen(true);
  };

  const handleRoleChange = (nextRole: StaffRole) => {
    setFormRole(nextRole);
    setFormPermissions(getDefaultPermissionsForRole(nextRole));
  };

  const toggleFormPermission = (key: keyof StaffPermissions) => {
    if (key === 'can_manage_staff' && !canRoleManageStaff(formRole)) return;
    setFormPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !canManageStaff) return;

    const cleanName = formName.trim();
    const cleanContact = formContact.trim();
    if (!cleanName) {
      setFormError('يرجى إدخال الاسم الكامل للموظف.');
      return;
    }
    if (!cleanContact) {
      setFormError('يرجى إدخال رقم الهاتف أو البريد الإلكتروني للموظف.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const cleanedPin = normalizeArabicDigits(formPin).replace(/\D/g, '');
      if (!cleanedPin) {
        setFormError(
          editingMember && !editingMember.pinCode
            ? 'لا يوجد رمز PIN محفوظ لهذا الموظف مسبقاً. يرجى تعيين رمز PIN (من 4 إلى 8 أرقام).'
            : 'رمز PIN إجباري للدخول إلى بوابة الموظف (من 4 إلى 8 أرقام).'
        );
        setSubmitting(false);
        return;
      }
      if (cleanedPin.length < 4 || cleanedPin.length > 8) {
        setFormError('رمز PIN يجب أن يكون بين 4 و 8 أرقام.');
        setSubmitting(false);
        return;
      }

      const normalizedPerms = normalizePermissionsForRole(formRole, formPermissions);
      const res = await saveCafeStaffMemberDb({
        id: editingMember?.id,
        cafeId: merchant.id,
        userId: editingMember?.userId ?? null,
        fullName: cleanName,
        contact: cleanContact,
        pinCode: cleanedPin,
        role: formRole,
        isActive: formActive,
        permissions: normalizedPerms,
      });

      if (!res.ok || !res.member) {
        const msg =
          res.error ||
          `تعذر حفظ الموظف (${res.errorCode || 'ERR'}). يرجى التحقق من صلاحيات Supabase وإعادة المحاولة.`;
        setFormError(msg);
        setStorageWarning(msg);
        setShowSql(Boolean(res.errorCode && ['42501', '42703', 'PGRST204', 'PGRST205', '42P01'].includes(res.errorCode)));
        notify('تعذر حفظ الموظف', msg, 'warning');
        return;
      }

      const savedMember = res.member;
      setStaff((prev) => {
        const exists = prev.some(
          (m) => m.id === savedMember.id || (editingMember && m.id === editingMember.id)
        );
        if (exists) {
          return prev.map((m) =>
            m.id === savedMember.id || (editingMember && m.id === editingMember.id)
              ? savedMember
              : m
          );
        }
        return [savedMember, ...prev];
      });
      setDataSource(res.source);
      setStorageWarning(res.warning || null);

      if (res.source === 'supabase') {
        notify(
          editingMember ? 'تم تحديث بيانات الموظف بنجاح' : 'تمت إضافة الموظف الجديد',
          res.warning
            ? `${savedMember.fullName} · ${STAFF_ROLE_LABELS[savedMember.role]} (ملاحظة: ${res.warning})`
            : `${savedMember.fullName} · ${STAFF_ROLE_LABELS[savedMember.role]}`,
          res.warning ? 'warning' : 'success'
        );
      } else {
        notify(
          editingMember ? 'تم التحديث محلياً مؤقتاً' : 'تم الحفظ في التخزين المحلي مؤقتاً',
          `${savedMember.fullName} · ${res.warning || STAFF_ROLE_LABELS[savedMember.role]}`,
          'warning'
        );
      }
      setModalOpen(false);
    } catch (err) {
      const msg =
        err instanceof Error ? `خطأ غير متوقع أثناء الحفظ: ${err.message}` : 'حدث خطأ غير متوقع أثناء الحفظ.';
      setFormError(msg);
      notify('تعذر حفظ الموظف', msg, 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (member: CafeStaffMember) => {
    if (!canManageStaff || busyId) return;
    setBusyId(member.id);
    const nextActive = !member.isActive;
    try {
      const res = await saveCafeStaffMemberDb({
        id: member.id,
        cafeId: merchant.id,
        userId: member.userId ?? null,
        fullName: member.fullName,
        contact: getStaffDisplayContact(member),
        pinCode: member.pinCode,
        role: member.role,
        isActive: nextActive,
        permissions: member.permissions,
      });

      if (!res.ok || !res.member) {
        const msg = res.error || 'تعذر تحديث حالة الموظف في Supabase.';
        setStorageWarning(msg);
        notify('تعذر تحديث حالة الموظف', msg, 'warning');
        return;
      }

      const savedMember = res.member;
      setStaff((prev) =>
        prev.map((m) => (m.id === member.id || m.id === savedMember.id ? savedMember : m))
      );
      setDataSource(res.source);
      if (res.warning) setStorageWarning(res.warning);

      notify(
        nextActive ? 'تم تفعيل حساب الموظف' : 'تم تعطيل حساب الموظف مؤقتاً',
        `${member.fullName} · ${STAFF_ROLE_LABELS[member.role]}`,
        nextActive ? 'success' : 'warning'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingMember || deleting || !canManageStaff) return;
    setDeleting(true);
    try {
      const res = await deleteCafeStaffMemberDb(merchant.id, deletingMember.id);
      if (!res.ok) {
        const msg = res.error || 'تعذر حذف الموظف من Supabase.';
        setStorageWarning(msg);
        notify('تعذر حذف الموظف', msg, 'warning');
        return;
      }
      setStaff((prev) => prev.filter((m) => m.id !== deletingMember.id));
      if (res.warning) setStorageWarning(res.warning);
      notify(
        'تم حذف وسحب صلاحية الموظف',
        `${deletingMember.fullName} لم يعد ضمن فريق ${merchant.name}`,
        'info'
      );
      setDeletingMember(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(CAFE_STAFF_SETUP_SQL);
      setCopiedSql(true);
      notify('تم نسخ كود SQL', 'يمكنك تشغيله مباشرة في محرر SQL داخل Supabase', 'success');
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      notify('تعذر النسخ التلقائي', 'يرجى تحديد الكود ونسخه يدوياً', 'warning');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Strip */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-[#071022] text-white flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-[#7EA9FB]" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-[#071022]">
                  الموظفين والأدوار والصلاحيات
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  إدارة فريق عمل <strong>{merchant.name}</strong> مع عزل كامل للبيانات والصلاحيات
                </p>
              </div>
            </div>
          </div>

          {canManageStaff ? (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة موظف</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
              <Lock className="w-3.5 h-3.5" />
              <span>إدارة الموظفين للمالك والمدير فقط</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#F4F7FB] border border-slate-200/80 px-4 py-3">
            <p className="text-[11px] text-slate-500">إجمالي الموظفين</p>
            <p className="text-xl font-bold text-[#071022] tabular-nums mt-0.5">
              {staff.length.toLocaleString('en-US')}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-4 py-3">
            <p className="text-[11px] text-emerald-700">الموظفون النشطون</p>
            <p className="text-xl font-bold text-emerald-800 tabular-nums mt-0.5">
              {activeCount.toLocaleString('en-US')}
            </p>
          </div>
          <div className="rounded-xl bg-[#EEF4FF]/70 border border-[#1D63ED]/20 px-4 py-3">
            <p className="text-[11px] text-[#1D63ED]">المالكون والمدراء</p>
            <p className="text-xl font-bold text-[#071022] tabular-nums mt-0.5">
              {managerCount.toLocaleString('en-US')}
            </p>
          </div>
        </div>

        {/* Warning / Error Banner with Copyable SQL */}
        {storageWarning && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed font-medium">{storageWarning}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSql((v) => !v)}
                className="h-8 px-3 rounded-lg bg-white hover:bg-amber-100/60 border border-amber-300 text-xs font-semibold text-amber-900 cursor-pointer whitespace-nowrap shrink-0"
              >
                {showSql ? 'إخفاء كود إنشاء الجدول' : 'عرض كود SQL لـ Supabase'}
              </button>
            </div>

            {showSql && (
              <div className="rounded-lg bg-[#071022] text-slate-100 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#7EA9FB]">
                    تشغيل في Supabase SQL Editor لإنشاء public.cafe_staff
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopySql()}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSql ? 'تم النسخ' : 'نسخ SQL'}</span>
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="text-[11px] leading-relaxed font-mono overflow-x-auto max-h-56 text-slate-200 whitespace-pre"
                >
                  {CAFE_STAFF_SETUP_SQL}
                </pre>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Staff List */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-bold text-[#071022]">قائمة فريق العمل</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              يظهر الاسم والدور الصحيح مباشرة داخل بوابة الموظف والكاشير
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', ...STAFF_ROLES] as const).map((r) => {
              const selected = roleFilter === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#071022] text-white border-[#071022]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {r === 'all' ? 'الكل' : STAFF_ROLE_LABELS[r]}
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">جارٍ تحميل قائمة الموظفين...</div>
        ) : filteredStaff.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] py-10 px-4 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#071022]">
                {staff.length === 0
                  ? `لا يوجد موظفون مسجّلون في ${merchant.name} بعد`
                  : 'لا يوجد موظفون ضمن هذا الدور حالياً'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                أضف أول موظف أو كاشير لتحديد دوره وصلاحياته في منح النقاط وصرف القسائم.
              </p>
            </div>
            {canManageStaff && staff.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة أول موظف</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {filteredStaff.map((member) => {
              const isBusy = busyId === member.id;
              const enabledPerms = STAFF_PERMISSION_META.filter((p) => member.permissions[p.key]);
              return (
                <article
                  key={member.id}
                  className={`rounded-2xl border p-4 sm:p-5 flex flex-col gap-4 transition-colors ${
                    member.isActive
                      ? 'border-slate-200 bg-white'
                      : 'border-slate-200 bg-slate-50/80 opacity-85'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h5 className="text-sm sm:text-base font-bold text-[#071022] truncate">
                          {member.fullName}
                        </h5>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${ROLE_BADGE_STYLES[member.role]}`}
                        >
                          {STAFF_ROLE_LABELS[member.role]}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        {(() => {
                          const displayContact = getStaffDisplayContact(member);
                          const hasBoth = Boolean(
                            member.email &&
                              member.phone &&
                              member.email.trim().toLowerCase() !== member.phone.trim().toLowerCase()
                          );
                          return (
                            <>
                              <p
                                className="inline-flex items-center gap-1 text-xs text-slate-600 font-mono break-all"
                                dir="ltr"
                              >
                                {displayContact.includes('@') ? (
                                  <Mail className="w-3 h-3 text-[#1D63ED] shrink-0" />
                                ) : (
                                  <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                )}
                                <span>{displayContact || 'غير مسجّل'}</span>
                              </p>
                              {hasBoth && (
                                <p
                                  className="inline-flex items-center gap-1 text-xs text-slate-500 font-mono break-all"
                                  dir="ltr"
                                >
                                  <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>{member.phone}</span>
                                </p>
                              )}
                            </>
                          );
                        })()}
                        {member.pinCode ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200">
                            <Lock className="w-2.5 h-2.5" />
                            <span>PIN مفعّل</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[10px] font-semibold border border-amber-200">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            <span>PIN غير معيّن</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                        member.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-200/80 text-slate-600 border border-slate-300'
                      }`}
                    >
                      {member.isActive ? 'نشط' : 'معطّل'}
                    </span>
                  </div>

                  {/* Enabled Permissions Chips */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500">الصلاحيات المفعّلة:</p>
                    {enabledPerms.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {enabledPerms.map((p) => (
                          <span
                            key={p.key}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F4F7FB] border border-slate-200 text-[11px] font-medium text-[#071022]"
                          >
                            <Check className="w-3 h-3 text-[#1D63ED]" />
                            <span>{p.shortLabel}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-rose-600">لا توجد صلاحيات مفعّلة حالياً</p>
                    )}
                  </div>

                  {/* Action Buttons */}
                  {canManageStaff && (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleActive(member)}
                        className={`inline-flex items-center gap-1.5 h-8.5 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                          member.isActive
                            ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800'
                            : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{member.isActive ? 'تعطيل' : 'تفعيل'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditModal(member)}
                        className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-[#071022] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#1D63ED]" />
                        <span>تعديل</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDeletingMember(member)}
                        className="inline-flex items-center gap-1.5 h-8.5 px-3 rounded-lg text-xs font-semibold border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors cursor-pointer mr-auto disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>سحب الصلاحية</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Permissions Matrix Table */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#1D63ED] shrink-0 mt-0.5" />
          <div>
            <h4 className="text-base font-bold text-[#071022]">مصفوفة الصلاحيات الافتراضية حسب الدور</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              يمكن تخصيص صلاحيات كل موظف بشكل فردي، مع حصر صلاحية إدارة الموظفين بالمالك والمدير فقط.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-xs min-w-[600px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-2 text-right font-semibold">الصلاحية</th>
                {STAFF_ROLES.map((role) => (
                  <th key={role} className="py-2.5 px-2 text-center font-semibold">
                    {STAFF_ROLE_LABELS[role]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {STAFF_PERMISSION_META.map((perm) => (
                <tr key={perm.key} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 px-2">
                    <p className="font-semibold text-[#071022]">{perm.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{perm.description}</p>
                  </td>
                  {STAFF_ROLES.map((role) => {
                    const allowed = getDefaultPermissionsForRole(role)[perm.key];
                    return (
                      <td key={role} className="py-3 px-2 text-center">
                        {allowed ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-400">
                            <X className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Staff Portal Modal */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingMember ? 'تعديل بيانات الموظف' : 'إضافة موظف جديد'}
            className="fixed inset-0 z-[120] bg-[#040914]/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-6"
            onClick={() => !submitting && setModalOpen(false)}
          >
            <div
              className="w-full sm:max-w-lg max-h-[88dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-modal-enter"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Pinned Header */}
              <div className="shrink-0 flex items-center justify-between gap-3 px-5 pt-4 pb-3.5 border-b border-slate-100 bg-white">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#1D63ED] flex items-center justify-center shrink-0">
                    <Shield className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#071022] truncate">
                      {editingMember ? 'تعديل بيانات وصلاحيات الموظف' : 'إضافة موظف جديد'}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate">{merchant.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="إغلاق"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Body + Pinned Footer */}
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="flex flex-col flex-1 min-h-0"
              >
                <div
                  ref={modalBodyRef}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-4"
                >
                  {formError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                      {formError}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      الاسم الكامل
                    </label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => {
                        setFormName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="مثال: علي حسين الكعبي"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm focus:border-[#1D63ED] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      رقم الهاتف أو البريد الإلكتروني
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={formContact}
                      onChange={(e) => {
                        setFormContact(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="07701234567 أو staff@cafe.com"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-right focus:border-[#1D63ED] outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        الدور الوظيفي
                      </label>
                      <select
                        value={formRole}
                        onChange={(e) => handleRoleChange(e.target.value as StaffRole)}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm font-medium text-[#071022]"
                      >
                        {STAFF_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {STAFF_ROLE_LABELS[r]} ({r})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col justify-end">
                      <label className="h-11 px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-2 cursor-pointer select-none">
                        <span className="text-xs font-semibold text-[#071022]">
                          الحالة: {formActive ? 'نشط' : 'معطّل'}
                        </span>
                        <input
                          type="checkbox"
                          checked={formActive}
                          onChange={(e) => setFormActive(e.target.checked)}
                          className="w-4 h-4 accent-[#1D63ED]"
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      رمز PIN للدخول لبوابة الموظف <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      minLength={4}
                      maxLength={8}
                      dir="ltr"
                      value={formPin}
                      onChange={(e) => {
                        const digits = normalizeArabicDigits(e.target.value).replace(/\D/g, '').slice(0, 8);
                        setFormPin(digits);
                        if (formError) setFormError(null);
                      }}
                      placeholder="4 - 8 أرقام (مثال: 1234)"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-mono text-right focus:border-[#1D63ED] outline-none"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      {editingMember && !editingMember.pinCode
                        ? 'هذا الموظف لا يملك رمز PIN محفوظاً بعد — يرجى تعيين رمز من 4 إلى 8 أرقام ليتمكن من الدخول.'
                        : 'إجباري لتسجيل دخول الموظف في بوابة نقاط البيع (من 4 إلى 8 أرقام).'}
                    </p>
                  </div>

                  {/* Per-Staff Permission Checkboxes */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#071022]">الصلاحيات المخصّصة</p>
                      <button
                        type="button"
                        onClick={() => setFormPermissions(getDefaultPermissionsForRole(formRole))}
                        className="text-[11px] font-semibold text-[#1D63ED] hover:underline cursor-pointer"
                      >
                        استعادة افتراضي الدور
                      </button>
                    </div>

                    <div className="space-y-2">
                      {STAFF_PERMISSION_META.map((perm) => {
                        const locked = perm.key === 'can_manage_staff' && !canRoleManageStaff(formRole);
                        const checked = locked ? false : Boolean(formPermissions[perm.key]);
                        return (
                          <label
                            key={perm.key}
                            className={`flex items-start gap-3 p-3 rounded-xl border transition-colors ${
                              locked
                                ? 'border-slate-100 bg-slate-50 opacity-65 cursor-not-allowed'
                                : checked
                                  ? 'border-[#1D63ED]/35 bg-[#EEF4FF]/50 cursor-pointer'
                                  : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              disabled={locked}
                              checked={checked}
                              onChange={() => toggleFormPermission(perm.key)}
                              className="w-4 h-4 mt-0.5 accent-[#1D63ED] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-[#071022]">{perm.label}</span>
                                {locked && <Lock className="w-3 h-3 text-slate-400" />}
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                {perm.description}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Pinned Footer */}
                <div className="shrink-0 px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 bg-white flex gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 h-11 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {submitting
                      ? 'جارٍ الحفظ...'
                      : editingMember
                        ? 'حفظ التعديلات'
                        : 'إضافة الموظف'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setModalOpen(false)}
                    className="px-5 h-11 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Delete / Revoke Confirmation Portal Modal */}
      {deletingMember &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تأكيد سحب صلاحية الموظف"
            className="fixed inset-0 z-[120] bg-[#040914]/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !deleting && setDeletingMember(null)}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden animate-modal-enter"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 pt-5 pb-4 space-y-3">
                <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#071022]">
                    حذف وسحب صلاحية «{deletingMember.fullName}»؟
                  </h3>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    سيتم إزالة هذا الموظف ({STAFF_ROLE_LABELS[deletingMember.role]}) من فريق{' '}
                    <strong>{merchant.name}</strong> وإلغاء صلاحياته فوراً.
                  </p>
                </div>
              </div>
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                  className="flex-1 h-10 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {deleting ? 'جارٍ الحذف...' : 'تأكيد الحذف وسحب الصلاحية'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeletingMember(null)}
                  className="px-4 h-10 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
