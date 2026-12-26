import {supabase} from './supabase';
import {isValidUuid, normalizeArabicDigits, phonesMatchIraq} from './supabaseDb';
import {
  ActiveStaffSession,
  AuthUserProfile,
  CafeStaffMember,
  StaffPermissions,
  StaffRole,
} from '../types/wafr';

export const STAFF_ROLES: StaffRole[] = ['owner', 'manager', 'cashier', 'employee'];

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  owner: 'مالك',
  manager: 'مدير',
  cashier: 'كاشير',
  employee: 'موظف',
};

export const STAFF_PERMISSION_META: Array<{
  key: keyof StaffPermissions;
  label: string;
  shortLabel: string;
  description: string;
  managerOnly?: boolean;
}> = [
  {
    key: 'can_award_points',
    label: 'منح النقاط والأختام',
    shortLabel: 'نقاط وأختام',
    description: 'تسجيل فواتير الزبائن ومنح النقاط والأختام الرقمية.',
  },
  {
    key: 'can_redeem_vouchers',
    label: 'التحقق وصرف القسائم',
    shortLabel: 'صرف القسائم',
    description: 'فحص رموز القسائم وتأكيد صرف المكافآت للزبائن.',
  },
  {
    key: 'can_view_logs',
    label: 'عرض سجل العمليات',
    shortLabel: 'سجل العمليات',
    description: 'الاطلاع على آخر عمليات الشفت وحركات النقاط.',
  },
  {
    key: 'can_manage_rewards',
    label: 'تعديل المكافآت والكتالوج',
    shortLabel: 'إدارة المكافآت',
    description: 'إضافة وتعديل وحذف مكافآت النشاط التجاري.',
  },
  {
    key: 'can_manage_staff',
    label: 'إدارة الموظفين',
    shortLabel: 'إدارة الموظفين',
    description: 'إضافة وتعديل وسحب صلاحيات الموظفين (للمالك/المدير فقط).',
    managerOnly: true,
  },
];

export const CAFE_STAFF_UPDATED_EVENT = 'wafr:cafe-staff-updated';

const CAFE_STAFF_STORAGE_PREFIX = 'wafr_cafe_staff_v1:';
const CAFE_STAFF_PINS_STORAGE_PREFIX = 'wafr_cafe_staff_pins_v1:';
const STAFF_SESSION_STORAGE_PREFIX = 'wafr_active_staff_session_v1:';
const LAST_STAFF_CAFE_STORAGE_KEY = 'wafr_last_active_staff_cafe_v1';

let cafeStaffTableAvailable: boolean | null = null;

export const CAFE_STAFF_SETUP_SQL = `CREATE TABLE IF NOT EXISTS public.cafe_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES public.cafes(id) ON DELETE CASCADE,
  user_id uuid NULL,
  full_name text NOT NULL,
  contact text NOT NULL,
  phone text NULL,
  email text NULL,
  pin_code text NULL,
  role text NOT NULL DEFAULT 'cashier' CHECK (role IN ('cashier', 'employee', 'manager', 'owner')),
  is_active boolean NOT NULL DEFAULT true,
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Ensure required contact/email/phone/pin_code columns exist on older tables
ALTER TABLE public.cafe_staff ADD COLUMN IF NOT EXISTS contact text NULL;
ALTER TABLE public.cafe_staff ADD COLUMN IF NOT EXISTS phone text NULL;
ALTER TABLE public.cafe_staff ADD COLUMN IF NOT EXISTS email text NULL;
ALTER TABLE public.cafe_staff ADD COLUMN IF NOT EXISTS pin_code text NULL;

CREATE INDEX IF NOT EXISTS idx_cafe_staff_cafe_id ON public.cafe_staff(cafe_id);

ALTER TABLE public.cafe_staff ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cafe_staff TO authenticated;

DROP POLICY IF EXISTS "staff_read_own_cafe" ON public.cafe_staff;
CREATE POLICY "staff_read_own_cafe"
ON public.cafe_staff FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND (p.role = 'admin' OR p.cafe_id = cafe_staff.cafe_id)
  )
);

DROP POLICY IF EXISTS "managers_write_own_cafe_staff" ON public.cafe_staff;
CREATE POLICY "managers_write_own_cafe_staff"
ON public.cafe_staff FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND (p.role = 'admin' OR (p.role IN ('owner', 'manager') AND p.cafe_id = cafe_staff.cafe_id))
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
      AND (p.role = 'admin' OR (p.role IN ('owner', 'manager') AND p.cafe_id = cafe_staff.cafe_id))
  )
);`;

export function canRoleManageStaff(role: StaffRole): boolean {
  return role === 'owner' || role === 'manager';
}

export function getDefaultPermissionsForRole(role: StaffRole): StaffPermissions {
  switch (role) {
    case 'owner':
      return {
        can_award_points: false,
        can_redeem_vouchers: false,
        can_view_logs: true,
        can_manage_rewards: true,
        can_manage_staff: true,
      };
    case 'manager':
      return {
        can_award_points: true,
        can_redeem_vouchers: true,
        can_view_logs: true,
        can_manage_rewards: true,
        can_manage_staff: true,
      };
    case 'cashier':
      return {
        can_award_points: true,
        can_redeem_vouchers: true,
        can_view_logs: true,
        can_manage_rewards: false,
        can_manage_staff: false,
      };
    case 'employee':
    default:
      return {
        can_award_points: true,
        can_redeem_vouchers: true,
        can_view_logs: false,
        can_manage_rewards: false,
        can_manage_staff: false,
      };
  }
}

export function normalizePermissionsForRole(
  role: StaffRole,
  raw?: Partial<StaffPermissions> | null
): StaffPermissions {
  const defaults = getDefaultPermissionsForRole(role);
  const next: StaffPermissions = {
    can_award_points:
      typeof raw?.can_award_points === 'boolean'
        ? raw.can_award_points
        : defaults.can_award_points,
    can_redeem_vouchers:
      typeof raw?.can_redeem_vouchers === 'boolean'
        ? raw.can_redeem_vouchers
        : defaults.can_redeem_vouchers,
    can_view_logs:
      typeof raw?.can_view_logs === 'boolean' ? raw.can_view_logs : defaults.can_view_logs,
    can_manage_rewards:
      typeof raw?.can_manage_rewards === 'boolean'
        ? raw.can_manage_rewards
        : defaults.can_manage_rewards,
    can_manage_staff: canRoleManageStaff(role)
      ? typeof raw?.can_manage_staff === 'boolean'
        ? raw.can_manage_staff
        : defaults.can_manage_staff
      : false,
  };
  return next;
}

export function normalizeStaffRole(raw?: string | null): StaffRole {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'owner' || val === 'مالك') return 'owner';
  if (val === 'manager' || val === 'مدير') return 'manager';
  if (val === 'employee' || val === 'staff' || val === 'موظف') return 'employee';
  return 'cashier';
}

export function normalizeCafeIdKey(cafeId?: string | null): string {
  return String(cafeId || '').trim().toLowerCase();
}

function getStorageKey(cafeId: string): string {
  return `${CAFE_STAFF_STORAGE_PREFIX}${normalizeCafeIdKey(cafeId)}`;
}

function getPinsStorageKey(cafeId: string): string {
  return `${CAFE_STAFF_PINS_STORAGE_PREFIX}${normalizeCafeIdKey(cafeId)}`;
}

function readStaffPinMap(cafeId: string): Record<string, string> {
  if (!cafeId || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getPinsStorageKey(cafeId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

function saveStaffPinForMember(cafeId: string, staffId: string, pinCode?: string | null): void {
  if (!cafeId || !staffId || typeof window === 'undefined') return;
  try {
    const map = readStaffPinMap(cafeId);
    if (pinCode) {
      map[staffId] = pinCode;
    } else {
      delete map[staffId];
    }
    window.localStorage.setItem(getPinsStorageKey(cafeId), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function readCafeStaffLocal(cafeId: string): CafeStaffMember[] {
  if (!cafeId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(cafeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const normalizedCafeId = normalizeCafeIdKey(cafeId);
    const pinMap = readStaffPinMap(cafeId);
    return (parsed as CafeStaffMember[])
      .filter(
        (m) =>
          m &&
          typeof m.id === 'string' &&
          normalizeCafeIdKey(m.cafeId) === normalizedCafeId
      )
      .map((m) => {
        const role = normalizeStaffRole(m.role);
        return {
          ...m,
          cafeId: cafeId.trim(),
          role,
          pinCode: normalizePin(m.pinCode) || normalizePin(pinMap[m.id]) || null,
          isActive: m.isActive !== false,
          permissions: normalizePermissionsForRole(role, m.permissions),
        };
      });
  } catch {
    return [];
  }
}

export function saveCafeStaffLocal(cafeId: string, staff: CafeStaffMember[]): void {
  if (!cafeId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(cafeId), JSON.stringify(staff));
  } catch {
    // Ignore storage quota errors
  }
}

function dispatchStaffUpdated(cafeId: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(CAFE_STAFF_UPDATED_EVENT, {detail: {cafeId: cafeId.trim()}})
  );
}

function isMissingTableError(err: {code?: string; message?: string} | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    /could not find the table|relation .* does not exist/i.test(err.message || '')
  );
}

function isMissingColumnError(err: {code?: string; message?: string} | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42703' ||
    err.code === 'PGRST204' ||
    /could not find the ['"]?\w+['"]? column|column .* does not exist/i.test(err.message || '')
  );
}

function extractMissingColumnName(message?: string): string | null {
  if (!message) return null;
  const pgrst = message.match(/could not find the ['"]?([a-zA-Z0-9_]+)['"]? column/i);
  if (pgrst?.[1]) return pgrst[1].toLowerCase();
  const pg1 = message.match(/column\s+["']?(?:[a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+)["']?\s+(?:of relation .* )?does not exist/i);
  if (pg1?.[1]) return pg1[1].toLowerCase();
  return null;
}

function isPermissionError(err: {code?: string; message?: string} | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42501' ||
    /row-level security|permission denied/i.test(err.message || '')
  );
}

function formatStaffDbError(err: {code?: string; message?: string}): string {
  const code = err.code || 'ERR';
  if (isPermissionError(err)) {
    return `تعذر حفظ الموظف في Supabase بسبب صلاحيات الأمان RLS (${code}). يرجى التحقق من سياسات جدول public.cafe_staff لحسابك الحالي.`;
  }
  if (code === '23505') {
    return `هذا الموظف مسجّل مسبقاً بنفس البيانات (${code}): ${err.message || 'قيمة مكررة'}`;
  }
  if (code === '23503') {
    return `تعذر ربط الموظف بالنشاط التجاري (${code}): تحقق من وجود cafe_id في جدول public.cafes.`;
  }
  if (code === '23514') {
    return `إحدى القيم غير مطابقة لقيود جدول الموظفين (${code}): ${err.message || ''}`;
  }
  if (code === '22P02') {
    return `صيغة أحد الحقول غير صالحة (${code}): ${err.message || ''}`;
  }
  return `فشل الحفظ في Supabase (${code}): ${err.message || 'خطأ غير معروف'}`;
}

interface DbCafeStaffRow {
  id: string;
  cafe_id: string;
  user_id?: string | null;
  full_name?: string | null;
  contact?: string | null;
  phone?: string | null;
  email?: string | null;
  pin?: string | number | null;
  pin_code?: string | number | null;
  role?: string | null;
  is_active?: boolean | string | number | null;
  permissions?: Partial<StaffPermissions> | null;
  created_at?: string | null;
  updated_at?: string | null;
}

function normalizePin(raw?: string | number | null): string | null {
  if (raw === null || raw === undefined) return null;
  const cleaned = normalizeArabicDigits(String(raw)).replace(/\s+/g, '');
  if (!cleaned) return null;
  return cleaned;
}

function isStaffRowActive(raw: DbCafeStaffRow['is_active']): boolean {
  if (raw === undefined || raw === null) return true;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  const val = String(raw).trim().toLowerCase();
  if (val === 'false' || val === '0' || val === 'no' || val === 'inactive') return false;
  return true;
}

export function getStaffDisplayContact(
  member: Pick<CafeStaffMember, 'email' | 'phone' | 'contact'>
): string {
  const email = member.email ? String(member.email).trim().toLowerCase() : '';
  const phone = member.phone ? String(member.phone).trim() : '';
  const contact = member.contact ? String(member.contact).trim() : '';
  if (email && email !== '—') return email;
  if (phone && phone !== '—') return phone;
  if (contact && contact !== '—') return contact;
  return '';
}

function mapDbStaffRow(row: DbCafeStaffRow, fallbackCafeId: string): CafeStaffMember {
  const role = normalizeStaffRole(row.role);
  const rawContact = row.contact ? String(row.contact).trim() : '';
  const rawEmail = row.email ? String(row.email).trim().toLowerCase() : '';
  const rawPhone = row.phone ? String(row.phone).trim() : '';
  const email =
    rawEmail && rawEmail !== '—'
      ? rawEmail
      : rawContact.includes('@')
        ? rawContact.toLowerCase()
        : null;
  const phone =
    rawPhone && rawPhone !== '—'
      ? rawPhone
      : rawContact && rawContact !== '—' && !rawContact.includes('@')
        ? rawContact
        : null;
  const contact = String(email || phone || (rawContact !== '—' ? rawContact : '')).trim();
  const pinCode = normalizePin(row.pin_code) ?? normalizePin(row.pin);
  return {
    id: String(row.id),
    cafeId: String(row.cafe_id || fallbackCafeId).trim(),
    userId: row.user_id ? String(row.user_id).trim() : null,
    fullName: String(row.full_name || 'موظف النشاط').trim(),
    contact,
    phone,
    email,
    pinCode,
    role,
    isActive: isStaffRowActive(row.is_active),
    permissions: normalizePermissionsForRole(role, row.permissions),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export interface FetchCafeStaffResult {
  staff: CafeStaffMember[];
  source: 'supabase' | 'profiles_fallback' | 'local_fallback';
  warning?: string;
  errorCode?: string;
}

export async function fetchCafeStaffDb(cafeId: string): Promise<FetchCafeStaffResult> {
  const cleanedCafeId = String(cafeId || '').trim();
  if (!cleanedCafeId) {
    return {staff: [], source: 'local_fallback'};
  }

  const localStaff = readCafeStaffLocal(cleanedCafeId);
  const pinMap = readStaffPinMap(cleanedCafeId);

  if (!isValidUuid(cleanedCafeId)) {
    return {
      staff: localStaff,
      source: 'local_fallback',
      warning: 'يتم عرض قائمة الموظفين من التخزين المحلي لهذا النشاط.',
    };
  }

  if (cafeStaffTableAvailable !== false) {
    const res = await supabase
      .from('cafe_staff')
      .select('*')
      .eq('cafe_id', cleanedCafeId)
      .order('created_at', {ascending: false});

    if (!res.error && Array.isArray(res.data)) {
      cafeStaffTableAvailable = true;
      const localPinById = new Map<string, string>();
      localStaff.forEach((m) => {
        if (m.pinCode) localPinById.set(m.id, m.pinCode);
      });
      const mapped = (res.data as DbCafeStaffRow[]).map((row) => {
        const member = mapDbStaffRow(row, cleanedCafeId);
        // Hydrate PIN from dedicated local map only when DB column/value isn't present
        if (!member.pinCode) {
          const fallbackPin =
            normalizePin(pinMap[member.id]) || normalizePin(localPinById.get(member.id));
          if (fallbackPin) {
            return {...member, pinCode: fallbackPin};
          }
        }
        return member;
      });
      saveCafeStaffLocal(cleanedCafeId, mapped);
      return {staff: mapped, source: 'supabase'};
    }

    if (res.error && isMissingTableError(res.error)) {
      cafeStaffTableAvailable = false;
      const profFallback = await tryReadProfilesFallback(cleanedCafeId);
      const merged = mergeUniqueStaff(localStaff, profFallback);
      return {
        staff: merged,
        source:
          profFallback.length > 0 && localStaff.length === 0
            ? 'profiles_fallback'
            : 'local_fallback',
        errorCode: res.error.code,
        warning: `جدول public.cafe_staff غير موجود بعد في Supabase (${res.error.code || 'PGRST205'}). يتم استخدام التخزين المحلي المقيّد بهذا النشاط مؤقتاً.`,
      };
    }

    if (res.error && isMissingColumnError(res.error)) {
      // Retry select without ordering by created_at in case that column differs
      const fallbackSelect = await supabase
        .from('cafe_staff')
        .select('*')
        .eq('cafe_id', cleanedCafeId);
      if (!fallbackSelect.error && Array.isArray(fallbackSelect.data)) {
        cafeStaffTableAvailable = true;
        const mapped = (fallbackSelect.data as DbCafeStaffRow[]).map((row) => {
          const member = mapDbStaffRow(row, cleanedCafeId);
          if (!member.pinCode && pinMap[member.id]) {
            return {...member, pinCode: normalizePin(pinMap[member.id])};
          }
          return member;
        });
        saveCafeStaffLocal(cleanedCafeId, mapped);
        return {
          staff: mapped,
          source: 'supabase',
          errorCode: res.error.code,
          warning: `بعض الأعمدة ناقصة في جدول public.cafe_staff (${res.error.code}): ${res.error.message}`,
        };
      }
      return {
        staff: localStaff,
        source: 'local_fallback',
        errorCode: res.error.code,
        warning: `نقص عمود في جدول public.cafe_staff (${res.error.code}): ${res.error.message}`,
      };
    }

    if (res.error && isPermissionError(res.error)) {
      return {
        staff: localStaff,
        source: 'local_fallback',
        errorCode: res.error.code || '42501',
        warning:
          'تعذر قراءة جدول public.cafe_staff بسبب صلاحيات الأمان RLS (42501). تحقق من سياسة SELECT لحسابك الحالي.',
      };
    }

    if (res.error) {
      return {
        staff: localStaff,
        source: 'local_fallback',
        errorCode: res.error.code || 'ERR',
        warning: `تعذر المزامنة مع جدول الموظفين (${res.error.code || 'ERR'}): ${res.error.message}`,
      };
    }
  }

  const profFallback = await tryReadProfilesFallback(cleanedCafeId);
  const merged = mergeUniqueStaff(localStaff, profFallback);
  return {
    staff: merged,
    source:
      profFallback.length > 0 && localStaff.length === 0 ? 'profiles_fallback' : 'local_fallback',
    warning:
      'جدول public.cafe_staff غير موجود بعد في Supabase (PGRST205). يتم استخدام التخزين المحلي المقيّد بهذا النشاط مؤقتاً.',
  };
}

async function tryReadProfilesFallback(cafeId: string): Promise<CafeStaffMember[]> {
  try {
    const res = await supabase
      .from('profiles')
      .select('id, full_name, email, role, cafe_id')
      .eq('cafe_id', cafeId);
    if (res.error || !Array.isArray(res.data)) return [];
    return res.data
      .filter((r) => r && r.id && String(r.role || '').toLowerCase() !== 'admin')
      .map((r) => {
        const role = normalizeStaffRole(String(r.role || 'cashier'));
        const email = r.email ? String(r.email).trim().toLowerCase() : null;
        return {
          id: `profile:${String(r.id)}`,
          cafeId,
          userId: String(r.id),
          fullName: String(r.full_name || email || 'موظف النشاط').trim(),
          contact: email || '—',
          phone: null,
          email,
          role,
          isActive: true,
          permissions: normalizePermissionsForRole(role),
          createdAt: new Date().toISOString(),
        };
      });
  } catch {
    return [];
  }
}

function mergeUniqueStaff(primary: CafeStaffMember[], secondary: CafeStaffMember[]): CafeStaffMember[] {
  const byId = new Map<string, CafeStaffMember>();
  const seenContacts = new Set<string>();
  primary.forEach((m) => {
    byId.set(m.id, m);
    if (m.contact && m.contact !== '—') seenContacts.add(m.contact.trim().toLowerCase());
    if (m.userId) seenContacts.add(`uid:${m.userId}`);
  });
  secondary.forEach((m) => {
    const contactKey = m.contact && m.contact !== '—' ? m.contact.trim().toLowerCase() : '';
    const uidKey = m.userId ? `uid:${m.userId}` : '';
    if (byId.has(m.id)) return;
    if (contactKey && seenContacts.has(contactKey)) return;
    if (uidKey && seenContacts.has(uidKey)) return;
    byId.set(m.id, m);
  });
  return Array.from(byId.values());
}

export interface SaveCafeStaffResult {
  ok: boolean;
  member?: CafeStaffMember;
  source: 'supabase' | 'local_fallback';
  warning?: string;
  error?: string;
  errorCode?: string;
}

const OPTIONAL_DB_COLUMNS = new Set([
  'pin_code',
  'contact',
  'phone',
  'email',
  'user_id',
  'permissions',
  'updated_at',
]);

export async function saveCafeStaffMemberDb(input: {
  id?: string;
  cafeId: string;
  userId?: string | null;
  fullName: string;
  contact: string;
  pinCode?: string | null;
  role: StaffRole;
  isActive: boolean;
  permissions: StaffPermissions;
}): Promise<SaveCafeStaffResult> {
  const cafeId = String(input.cafeId || '').trim();
  const role = normalizeStaffRole(input.role);
  const permissions = normalizePermissionsForRole(role, input.permissions);
  const rawContact = normalizeArabicDigits(input.contact).trim();
  const fullName = input.fullName.trim();
  const isEmail = rawContact.includes('@');
  const normalizedContact = isEmail ? rawContact.toLowerCase() : rawContact;
  const phone = isEmail ? null : normalizedContact;
  const email = isEmail ? normalizedContact : null;
  const pinCode = input.pinCode !== undefined ? normalizePin(input.pinCode) : undefined;
  const nowIso = new Date().toISOString();

  if (!cafeId) {
    return {
      ok: false,
      source: 'local_fallback',
      errorCode: 'MISSING_CAFE_ID',
      error: 'تعذر تحديد النشاط التجاري النشط (cafe_id فارغ).',
    };
  }
  if (!fullName) {
    return {
      ok: false,
      source: 'local_fallback',
      errorCode: 'MISSING_NAME',
      error: 'يرجى إدخال الاسم الكامل للموظف.',
    };
  }
  if (!normalizedContact) {
    return {
      ok: false,
      source: 'local_fallback',
      errorCode: 'MISSING_CONTACT',
      error: 'يرجى إدخال رقم الهاتف أو البريد الإلكتروني للموظف.',
    };
  }

  if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedContact)) {
    return {
      ok: false,
      source: 'local_fallback',
      errorCode: 'INVALID_EMAIL',
      error: 'صيغة البريد الإلكتروني غير صحيحة. مثال: staff@cafe.com',
    };
  }

  const localList = readCafeStaffLocal(cafeId);
  const existingLocal = input.id ? localList.find((m) => m.id === input.id) : undefined;
  const resolvedPinCode = pinCode !== undefined ? pinCode : existingLocal?.pinCode ?? null;
  const localId =
    input.id && !input.id.startsWith('profile:')
      ? input.id
      : `staff-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const localMember: CafeStaffMember = {
    id: localId,
    cafeId,
    userId: input.userId ?? existingLocal?.userId ?? null,
    fullName,
    contact: normalizedContact,
    phone,
    email,
    pinCode: resolvedPinCode,
    role,
    isActive: input.isActive,
    permissions,
    createdAt: existingLocal?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const commitLocalAndNotify = (member: CafeStaffMember) => {
    const current = readCafeStaffLocal(cafeId);
    const next = current.some((m) => m.id === member.id || (input.id && m.id === input.id))
      ? current.map((m) => (m.id === member.id || (input.id && m.id === input.id) ? member : m))
      : [member, ...current];
    saveCafeStaffLocal(cafeId, next);
    if (member.pinCode) {
      saveStaffPinForMember(cafeId, member.id, member.pinCode);
    }
    dispatchStaffUpdated(cafeId);
  };

  if (cafeStaffTableAvailable !== false && isValidUuid(cafeId)) {
    const isUpdate = Boolean(input.id && isValidUuid(input.id));
    const mutablePayload: Record<string, unknown> = {
      cafe_id: cafeId,
      user_id: localMember.userId || null,
      full_name: localMember.fullName,
      contact: localMember.contact,
      phone: localMember.phone,
      email: localMember.email,
      pin_code: localMember.pinCode,
      role: localMember.role,
      is_active: localMember.isActive,
      permissions: localMember.permissions,
      updated_at: nowIso,
    };

    const runSave = async (payload: Record<string, unknown>) =>
      isUpdate
        ? supabase
            .from('cafe_staff')
            .update(payload)
            .eq('id', input.id!)
            .eq('cafe_id', cafeId)
            .select('*')
            .maybeSingle()
        : supabase.from('cafe_staff').insert(payload).select('*').maybeSingle();

    const droppedColumns: string[] = [];
    let res = await runSave(mutablePayload);

    // Retry while stripping ONLY optional columns explicitly reported missing by Postgres/PostgREST
    for (let attempt = 0; attempt < 6; attempt += 1) {
      if (!res.error || !isMissingColumnError(res.error)) break;
      const missingCol = extractMissingColumnName(res.error.message);
      if (
        !missingCol ||
        !OPTIONAL_DB_COLUMNS.has(missingCol) ||
        !(missingCol in mutablePayload)
      ) {
        break;
      }
      // Do NOT silently drop the primary contact field if no backup column exists to persist it in Supabase!
      if (isEmail && missingCol === 'email' && !('contact' in mutablePayload)) {
        return {
          ok: false,
          source: 'supabase',
          errorCode: res.error.code || '42703',
          error: `تعذر حفظ البريد الإلكتروني لأن عمودي email و contact غير موجودين في جدول public.cafe_staff (${res.error.code || '42703'}). يرجى تشغيل كود SQL لتحديث الجدول.`,
        };
      }
      if (isEmail && missingCol === 'contact' && !('email' in mutablePayload)) {
        return {
          ok: false,
          source: 'supabase',
          errorCode: res.error.code || '42703',
          error: `تعذر حفظ البريد الإلكتروني لأن عمودي email و contact غير موجودين في جدول public.cafe_staff (${res.error.code || '42703'}). يرجى تشغيل كود SQL لتحديث الجدول.`,
        };
      }
      if (!isEmail && missingCol === 'phone' && !('contact' in mutablePayload)) {
        return {
          ok: false,
          source: 'supabase',
          errorCode: res.error.code || '42703',
          error: `تعذر حفظ رقم الهاتف لأن عمودي phone و contact غير موجودين في جدول public.cafe_staff (${res.error.code || '42703'}). يرجى تشغيل كود SQL لتحديث الجدول.`,
        };
      }
      if (!isEmail && missingCol === 'contact' && !('phone' in mutablePayload)) {
        return {
          ok: false,
          source: 'supabase',
          errorCode: res.error.code || '42703',
          error: `تعذر حفظ رقم الهاتف لأن عمودي phone و contact غير موجودين في جدول public.cafe_staff (${res.error.code || '42703'}). يرجى تشغيل كود SQL لتحديث الجدول.`,
        };
      }
      delete mutablePayload[missingCol];
      droppedColumns.push(missingCol);
      res = await runSave(mutablePayload);
    }

    if (!res.error) {
      cafeStaffTableAvailable = true;
      const row = res.data as DbCafeStaffRow | null;
      if (!row || !row.id) {
        return {
          ok: false,
          source: 'supabase',
          errorCode: 'NO_ROW_RETURNED',
          error:
            'لم يُرجِع Supabase السجل بعد الحفظ (NO_ROW_RETURNED). تحقق من سياسة SELECT / RLS على جدول public.cafe_staff.',
        };
      }

      const mapped = mapDbStaffRow(row, cafeId);
      const savedEmail = mapped.email || (isEmail ? localMember.email : null);
      const savedPhone = mapped.phone || (!isEmail ? localMember.phone : null);
      const finalMember: CafeStaffMember = {
        ...mapped,
        cafeId: mapped.cafeId || cafeId,
        email: isEmail ? savedEmail : mapped.email,
        phone: !isEmail ? savedPhone : mapped.phone,
        contact:
          mapped.contact ||
          (isEmail ? savedEmail || '' : savedPhone || '') ||
          localMember.contact,
        pinCode:
          row.pin_code !== undefined && row.pin_code !== null
            ? mapped.pinCode
            : localMember.pinCode,
      };

      // Always mirror PIN locally when table column pin_code is missing so login still works reliably
      if (droppedColumns.includes('pin_code') && localMember.pinCode) {
        saveStaffPinForMember(cafeId, finalMember.id, localMember.pinCode);
      } else if (finalMember.pinCode) {
        saveStaffPinForMember(cafeId, finalMember.id, finalMember.pinCode);
      }

      commitLocalAndNotify(finalMember);

      const warningParts: string[] = [];
      if (droppedColumns.includes('pin_code')) {
        warningParts.push('عمود pin_code غير موجود بعد في public.cafe_staff — تم حفظ الرمز محلياً.');
      }
      if (isEmail && droppedColumns.includes('email')) {
        warningParts.push('عمود email غير موجود بعد في public.cafe_staff — تم حفظ البريد داخل عمود contact.');
      }
      if (!isEmail && droppedColumns.includes('phone')) {
        warningParts.push('عمود phone غير موجود بعد في public.cafe_staff — تم حفظ الرقم داخل عمود contact.');
      }
      const remainingDropped = droppedColumns.filter(
        (c) =>
          c !== 'pin_code' &&
          !(isEmail && c === 'email') &&
          !(!isEmail && c === 'phone')
      );
      if (remainingDropped.length > 0) {
        warningParts.push(`تم تجاهل أعمدة غير موجودة: ${remainingDropped.join(', ')}`);
      }
      const warning = warningParts.length > 0 ? warningParts.join(' · ') : undefined;

      return {ok: true, member: finalMember, source: 'supabase', warning};
    }

    // Only fall back to localStorage when the table itself does not exist in Supabase yet
    if (isMissingTableError(res.error)) {
      cafeStaffTableAvailable = false;
      commitLocalAndNotify(localMember);
      const verified = readCafeStaffLocal(cafeId).some((m) => m.id === localMember.id);
      if (!verified) {
        return {
          ok: false,
          source: 'local_fallback',
          errorCode: res.error.code || 'PGRST205',
          error:
            'جدول public.cafe_staff غير موجود في Supabase وتعذر الحفظ في التخزين المحلي للمتصفح.',
        };
      }
      return {
        ok: true,
        member: localMember,
        source: 'local_fallback',
        errorCode: res.error.code || 'PGRST205',
        warning: `جدول public.cafe_staff غير موجود بعد في Supabase (${res.error.code || 'PGRST205'}). تم الحفظ محلياً لهذا النشاط فقط — يرجى تشغيل كود SQL أدناه.`,
      };
    }

    // Real Supabase error (RLS 42501, duplicate 23505, FK 23503, check 23514, missing required col, etc.)
    return {
      ok: false,
      source: 'supabase',
      errorCode: res.error.code || 'ERR',
      error: formatStaffDbError(res.error),
    };
  }

  // Non-UUID demo business or previously confirmed missing table
  commitLocalAndNotify(localMember);
  const verified = readCafeStaffLocal(cafeId).some((m) => m.id === localMember.id);
  if (!verified) {
    return {
      ok: false,
      source: 'local_fallback',
      errorCode: 'LOCAL_WRITE_FAILED',
      error: 'تعذر حفظ بيانات الموظف في التخزين المحلي للمتصفح.',
    };
  }
  return {
    ok: true,
    member: localMember,
    source: 'local_fallback',
    warning: isValidUuid(cafeId)
      ? 'تم الحفظ محلياً لهذا النشاط لأن جدول public.cafe_staff غير موجود بعد في Supabase (PGRST205).'
      : 'تم الحفظ محلياً لهذا النشاط التجريبي.',
  };
}

export async function deleteCafeStaffMemberDb(
  cafeId: string,
  staffId: string
): Promise<{
  ok: boolean;
  source: 'supabase' | 'local_fallback';
  warning?: string;
  error?: string;
  errorCode?: string;
}> {
  const cleanedCafeId = cafeId.trim();
  const removeLocal = () => {
    const next = readCafeStaffLocal(cleanedCafeId).filter((m) => m.id !== staffId);
    saveCafeStaffLocal(cleanedCafeId, next);
    saveStaffPinForMember(cleanedCafeId, staffId, null);
    dispatchStaffUpdated(cleanedCafeId);
  };

  if (cafeStaffTableAvailable !== false && isValidUuid(cleanedCafeId) && isValidUuid(staffId)) {
    const res = await supabase
      .from('cafe_staff')
      .delete()
      .eq('id', staffId)
      .eq('cafe_id', cleanedCafeId);
    if (!res.error) {
      removeLocal();
      return {ok: true, source: 'supabase'};
    }
    if (isMissingTableError(res.error)) {
      cafeStaffTableAvailable = false;
      removeLocal();
      return {
        ok: true,
        source: 'local_fallback',
        warning: `تم الحذف من التخزين المحلي لأن جدول public.cafe_staff غير موجود بعد في Supabase (${res.error.code || 'PGRST205'}).`,
      };
    }
    return {
      ok: false,
      source: 'supabase',
      errorCode: res.error.code || 'ERR',
      error: formatStaffDbError(res.error),
    };
  }

  removeLocal();
  return {
    ok: true,
    source: 'local_fallback',
  };
}

export function resolveActiveStaffForCafe(
  staffList: CafeStaffMember[],
  authUserProfile?: AuthUserProfile | null
): {
  member: CafeStaffMember | null;
  displayName: string;
  role: StaffRole;
  permissions: StaffPermissions;
} {
  const activeMembers = staffList.filter((m) => m.isActive);

  // 1) Try matching signed-in user by userId, email, phone, or fullName
  if (authUserProfile) {
    const authId = authUserProfile.id?.trim().toLowerCase();
    const authEmail = authUserProfile.email?.trim().toLowerCase();
    const authName = authUserProfile.fullName?.trim().toLowerCase();

    const matched = staffList.find((m) => {
      if (authId && m.userId && m.userId.trim().toLowerCase() === authId) return true;
      if (authEmail && m.email && m.email.trim().toLowerCase() === authEmail) return true;
      if (authEmail && m.contact && m.contact.trim().toLowerCase() === authEmail) return true;
      if (authEmail && m.phone && phonesMatchIraq(m.phone, authEmail)) return true;
      if (authName && m.fullName.trim().toLowerCase() === authName) return true;
      return false;
    });

    if (matched) {
      return {
        member: matched,
        displayName: matched.fullName,
        role: matched.role,
        permissions: matched.isActive
          ? normalizePermissionsForRole(matched.role, matched.permissions)
          : {
              can_award_points: false,
              can_redeem_vouchers: false,
              can_view_logs: false,
              can_manage_rewards: false,
              can_manage_staff: false,
            },
      };
    }
  }

  // 2) Fallback to signed-in admin/owner identity if explicitly owner/admin
  if (authUserProfile?.role === 'admin') {
    return {
      member: null,
      displayName: authUserProfile.fullName?.trim() || 'مدير المنصة',
      role: 'manager',
      permissions: getDefaultPermissionsForRole('manager'),
    };
  }

  if (authUserProfile?.role === 'owner') {
    return {
      member: null,
      displayName: authUserProfile.fullName?.trim() || 'مالك النشاط',
      role: 'owner',
      permissions: getDefaultPermissionsForRole('owner'),
    };
  }

  // 3) Fallback to first active staff member for this business
  if (activeMembers.length > 0) {
    const first = activeMembers[0];
    return {
      member: first,
      displayName: first.fullName,
      role: first.role,
      permissions: normalizePermissionsForRole(first.role, first.permissions),
    };
  }

  // 4) Dynamic safe default (never hardcoded "محمد طارق")
  const fallbackRole: StaffRole = 'cashier';
  return {
    member: null,
    displayName: authUserProfile?.fullName?.trim() || 'كاشير النشاط',
    role: fallbackRole,
    permissions: getDefaultPermissionsForRole(fallbackRole),
  };
}

// ============================================================
// Staff Login Session Helpers (Strictly scoped by cafe_id)
// ============================================================

function getStaffSessionKey(cafeId: string): string {
  return `${STAFF_SESSION_STORAGE_PREFIX}${String(cafeId || '').trim().toLowerCase()}`;
}

export function buildStaffSessionFromMember(
  member: CafeStaffMember,
  authMethod: ActiveStaffSession['authMethod'] = 'contact',
  cafeName?: string
): ActiveStaffSession {
  const role = normalizeStaffRole(member.role);
  return {
    staffId: member.id,
    cafeId: member.cafeId,
    cafeName: cafeName?.trim() || undefined,
    userId: member.userId ?? null,
    fullName: member.fullName,
    contact: member.contact,
    role,
    permissions: normalizePermissionsForRole(role, member.permissions),
    authMethod,
    loggedInAt: new Date().toISOString(),
  };
}

export function readActiveStaffSession(cafeId: string): ActiveStaffSession | null {
  if (!cafeId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getStaffSessionKey(cafeId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveStaffSession>;
    if (!parsed || typeof parsed.staffId !== 'string' || typeof parsed.cafeId !== 'string') {
      return null;
    }
    if (parsed.cafeId.trim().toLowerCase() !== cafeId.trim().toLowerCase()) {
      return null;
    }
    const role = normalizeStaffRole(parsed.role);
    return {
      staffId: parsed.staffId,
      cafeId: cafeId.trim(),
      cafeName: typeof parsed.cafeName === 'string' ? parsed.cafeName : undefined,
      userId: parsed.userId ?? null,
      fullName: String(parsed.fullName || 'موظف النشاط').trim(),
      contact: String(parsed.contact || '').trim(),
      role,
      permissions: normalizePermissionsForRole(role, parsed.permissions),
      authMethod: parsed.authMethod === 'supabase_auth' ? 'supabase_auth' : 'contact',
      loggedInAt: String(parsed.loggedInAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function readLastActiveStaffSession(): ActiveStaffSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const lastCafeId = window.localStorage.getItem(LAST_STAFF_CAFE_STORAGE_KEY);
    if (!lastCafeId) return null;
    return readActiveStaffSession(lastCafeId);
  } catch {
    return null;
  }
}

export function saveActiveStaffSession(session: ActiveStaffSession): void {
  if (!session.cafeId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStaffSessionKey(session.cafeId), JSON.stringify(session));
    window.localStorage.setItem(LAST_STAFF_CAFE_STORAGE_KEY, session.cafeId.trim());
  } catch {
    // Ignore storage quota errors
  }
}

export function clearActiveStaffSession(cafeId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (cafeId) {
      window.localStorage.removeItem(getStaffSessionKey(cafeId));
      const lastCafeId = window.localStorage.getItem(LAST_STAFF_CAFE_STORAGE_KEY);
      if (lastCafeId && lastCafeId.trim().toLowerCase() === cafeId.trim().toLowerCase()) {
        window.localStorage.removeItem(LAST_STAFF_CAFE_STORAGE_KEY);
      }
    } else {
      window.localStorage.removeItem(LAST_STAFF_CAFE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function staffIdentifierMatches(member: CafeStaffMember, rawIdentifier: string): boolean {
  const normalized = normalizeArabicDigits(rawIdentifier || '');
  const cleanedTrimmed = normalized.trim();
  if (!cleanedTrimmed) return false;
  const isEmail = cleanedTrimmed.includes('@');
  const lower = cleanedTrimmed.toLowerCase();
  const compact = normalized.replace(/\s+/g, '').toLowerCase();

  const memberEmail = member.email ? normalizeArabicDigits(member.email).trim().toLowerCase() : '';
  const memberContactRaw = member.contact ? normalizeArabicDigits(member.contact) : '';
  const memberContactLower = memberContactRaw.trim().toLowerCase();
  const memberContactCompact = memberContactRaw.replace(/\s+/g, '').toLowerCase();
  const memberPhoneRaw = member.phone ? normalizeArabicDigits(member.phone) : '';
  const memberPhoneCompact = memberPhoneRaw.replace(/\s+/g, '').toLowerCase();

  if (isEmail) {
    if (memberEmail && memberEmail === lower) return true;
    if (memberContactLower && memberContactLower === lower) return true;
    return false;
  }

  if (memberEmail && memberEmail === compact) return true;
  if (memberContactCompact && memberContactCompact === compact) return true;
  if (memberPhoneCompact && memberPhoneCompact === compact) return true;
  if (memberPhoneRaw && phonesMatchIraq(memberPhoneRaw.replace(/\s+/g, ''), compact)) return true;
  if (
    memberContactRaw &&
    !memberContactRaw.includes('@') &&
    phonesMatchIraq(memberContactRaw.replace(/\s+/g, ''), compact)
  ) {
    return true;
  }
  const digitsOnly = compact.replace(/\D/g, '');
  if (digitsOnly.length >= 7) {
    const contactDigits = (memberPhoneCompact || memberContactCompact).replace(/\D/g, '');
    if (
      contactDigits &&
      (contactDigits === digitsOnly ||
        (contactDigits.length >= 9 &&
          digitsOnly.length >= 9 &&
          contactDigits.slice(-9) === digitsOnly.slice(-9)))
    ) {
      return true;
    }
  }
  return false;
}

export function matchAuthProfileToStaff(
  staffList: CafeStaffMember[],
  cafeId: string,
  authUserProfile?: AuthUserProfile | null
): CafeStaffMember | null {
  if (!authUserProfile) return null;
  const normalizedCafeId = cafeId.trim().toLowerCase();
  const authId = authUserProfile.id?.trim().toLowerCase();
  const authEmail = authUserProfile.email?.trim().toLowerCase();
  const authName = authUserProfile.fullName?.trim().toLowerCase();

  return (
    staffList.find((m) => {
      if (m.cafeId.trim().toLowerCase() !== normalizedCafeId) return false;
      if (authId && m.userId && m.userId.trim().toLowerCase() === authId) return true;
      if (authEmail && m.email && m.email.trim().toLowerCase() === authEmail) return true;
      if (authEmail && m.contact && m.contact.trim().toLowerCase() === authEmail) return true;
      if (authName && m.fullName.trim().toLowerCase() === authName) return true;
      return false;
    }) ?? null
  );
}

export interface MatchedStaffCafeOption {
  member: CafeStaffMember;
  cafeId: string;
  cafeName: string;
  cafeCity?: string;
}

export interface StaffLoginResult {
  ok: boolean;
  reason?:
    | 'empty'
    | 'pin_required'
    | 'pin_not_set'
    | 'not_found'
    | 'inactive'
    | 'invalid_pin'
    | 'rls_denied'
    | 'wrong_cafe'
    | 'multiple_matches';
  message?: string;
  session?: ActiveStaffSession;
  member?: CafeStaffMember;
  matches?: MatchedStaffCafeOption[];
  source?: FetchCafeStaffResult['source'];
  warning?: string;
}

function readAllLocalStaffRecords(knownCafeIds: string[]): CafeStaffMember[] {
  const seenIds = new Set<string>();
  const collected: CafeStaffMember[] = [];
  const pushList = (list: CafeStaffMember[]) => {
    list.forEach((m) => {
      const key = `${m.cafeId.trim().toLowerCase()}:${m.id}`;
      if (seenIds.has(key)) return;
      seenIds.add(key);
      collected.push(m);
    });
  };

  knownCafeIds.forEach((id) => {
    if (id) pushList(readCafeStaffLocal(id));
  });

  if (typeof window !== 'undefined') {
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith(CAFE_STAFF_STORAGE_PREFIX)) {
          const cafeId = key.slice(CAFE_STAFF_STORAGE_PREFIX.length);
          if (cafeId) pushList(readCafeStaffLocal(cafeId));
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return collected;
}

function mergeStaffRecordsByKey(
  primary: CafeStaffMember[],
  secondary: CafeStaffMember[]
): CafeStaffMember[] {
  const byKey = new Map<string, CafeStaffMember>();
  primary.forEach((m) => {
    byKey.set(`${m.cafeId.trim().toLowerCase()}:${m.id}`, m);
  });
  secondary.forEach((m) => {
    const k = `${m.cafeId.trim().toLowerCase()}:${m.id}`;
    const existing = byKey.get(k);
    if (!existing) {
      byKey.set(k, m);
    } else if (!existing.pinCode && m.pinCode) {
      byKey.set(k, {...existing, pinCode: m.pinCode});
    }
  });
  return Array.from(byKey.values());
}

export async function authenticateStaffAcrossBusinessesDb(input: {
  identifier: string;
  pinCode: string;
  knownCafes: Array<{id: string; name: string; city?: string}>;
  scopedCafeId?: string | null;
}): Promise<StaffLoginResult> {
  const normalizedInputs = normalizeStaffLoginInputs(input.identifier, input.pinCode);
  const identifier = normalizedInputs.cleanEmailOrContact;
  const pinInput = normalizePin(normalizedInputs.cleanPin);

  if (!identifier) {
    return {
      ok: false,
      reason: 'empty',
      message: 'يرجى إدخال رقم الهاتف أو البريد الإلكتروني المسجّل.',
    };
  }

  if (!pinInput) {
    return {
      ok: false,
      reason: 'pin_required',
      message: 'رمز PIN مطلوب لتسجيل الدخول. يرجى إدخال رمز PIN الخاص بك.',
    };
  }

  const cafeMap = new Map<string, {id: string; name: string; city?: string}>();
  input.knownCafes.forEach((c) => {
    cafeMap.set(c.id.trim().toLowerCase(), c);
  });

  const hydrateDbRows = (rows: DbCafeStaffRow[]): CafeStaffMember[] =>
    rows.map((row) => {
      const member = mapDbStaffRow(row, String(row.cafe_id || ''));
      if (!member.pinCode && member.cafeId) {
        const pinMap = readStaffPinMap(member.cafeId);
        const fallbackPin = normalizePin(pinMap[member.id]);
        if (fallbackPin) return {...member, pinCode: fallbackPin};
      }
      return member;
    });

  let candidates: CafeStaffMember[] = [];
  let source: FetchCafeStaffResult['source'] = 'local_fallback';
  let warning: string | undefined;
  let rlsError: {code?: string; message?: string} | null = null;
  let dbRows: CafeStaffMember[] = [];

  if (input.scopedCafeId) {
    const fetched = await fetchCafeStaffDb(input.scopedCafeId);
    candidates = fetched.staff.filter(
      (m) => normalizeCafeIdKey(m.cafeId) === normalizeCafeIdKey(input.scopedCafeId)
    );
    source = fetched.source;
    warning = fetched.warning;
    if (fetched.errorCode === '42501') {
      rlsError = {code: '42501', message: fetched.warning};
    }
  } else {
    const localAll = readAllLocalStaffRecords(input.knownCafes.map((c) => c.id));

    if (cafeStaffTableAvailable !== false) {
      const res = await supabase
        .from('cafe_staff')
        .select('*')
        .order('created_at', {ascending: false});

      if (!res.error && Array.isArray(res.data)) {
        cafeStaffTableAvailable = true;
        source = 'supabase';
        dbRows = hydrateDbRows(res.data as DbCafeStaffRow[]);
      } else if (res.error) {
        if (isMissingTableError(res.error)) {
          cafeStaffTableAvailable = false;
          warning = `جدول public.cafe_staff غير موجود بعد في Supabase (${res.error.code || 'PGRST205'}). يتم التحقق من البيانات المحلية.`;
        } else if (isPermissionError(res.error)) {
          rlsError = res.error;
          warning = formatStaffAuthErrorMessage(res.error);
        } else if (isMissingColumnError(res.error)) {
          const fallbackRes = await supabase.from('cafe_staff').select('*');
          if (!fallbackRes.error && Array.isArray(fallbackRes.data)) {
            cafeStaffTableAvailable = true;
            source = 'supabase';
            dbRows = hydrateDbRows(fallbackRes.data as DbCafeStaffRow[]);
          } else if (fallbackRes.error && isPermissionError(fallbackRes.error)) {
            rlsError = fallbackRes.error;
            warning = formatStaffAuthErrorMessage(fallbackRes.error);
          } else {
            warning = `نقص عمود في جدول public.cafe_staff (${res.error.code}): ${res.error.message}`;
          }
        }
      }

      // Targeted parameterized lookup across email / contact / phone if initial query returned no rows
      if (cafeStaffTableAvailable !== false && !rlsError && dbRows.length === 0) {
        const lookupCols: Array<{column: 'email' | 'contact' | 'phone'; value: string}> =
          normalizedInputs.isEmail
            ? [
                {column: 'email', value: normalizedInputs.cleanEmail},
                {column: 'contact', value: normalizedInputs.cleanEmail},
              ]
            : [
                {column: 'phone', value: normalizedInputs.cleanPhone},
                {column: 'contact', value: normalizedInputs.cleanPhone},
              ];

        const targetedRows: DbCafeStaffRow[] = [];
        const seenRowIds = new Set<string>();
        for (const target of lookupCols) {
          if (!target.value) continue;
          const q = await supabase
            .from('cafe_staff')
            .select('*')
            .eq(target.column, target.value);
          if (!q.error && Array.isArray(q.data)) {
            cafeStaffTableAvailable = true;
            source = 'supabase';
            (q.data as DbCafeStaffRow[]).forEach((row) => {
              const rowKey = `${String(row.cafe_id || '')}:${String(row.id || '')}`;
              if (!seenRowIds.has(rowKey)) {
                seenRowIds.add(rowKey);
                targetedRows.push(row);
              }
            });
          } else if (q.error && isPermissionError(q.error)) {
            rlsError = q.error;
            warning = formatStaffAuthErrorMessage(q.error);
            break;
          }
        }
        if (targetedRows.length > 0) {
          dbRows = hydrateDbRows(targetedRows);
        }
      }
    }

    candidates = mergeStaffRecordsByKey(dbRows, localAll);
  }

  // Hydrate missing PINs from per-cafe PIN map across all candidates
  candidates = candidates.map((m) => {
    if (m.pinCode || !m.cafeId) return m;
    const pinMap = readStaffPinMap(m.cafeId);
    const fallbackPin = normalizePin(pinMap[m.id]);
    return fallbackPin ? {...m, pinCode: fallbackPin} : m;
  });

  // Match identifier across available records (without revealing any business names on failure)
  const matchedByIdentifier = candidates.filter((m) => staffIdentifierMatches(m, identifier));

  if (matchedByIdentifier.length === 0) {
    if (rlsError) {
      return {
        ok: false,
        reason: 'rls_denied',
        message: `${formatStaffAuthErrorMessage(rlsError)}${rlsError.code ? ` (${rlsError.code})` : ''}`,
        source,
        warning,
      };
    }
    return {
      ok: false,
      reason: 'not_found',
      message:
        source === 'supabase' || cafeStaffTableAvailable === false
          ? 'لم يتم العثور على موظف مسجّل بهذا البريد الإلكتروني أو رقم الهاتف. تحقق من البيانات أو تواصل مع مدير نشاطك التجاري.'
          : 'لم يتم العثور على موظف مسجّل بهذا البريد الإلكتروني أو رقم الهاتف. تحقق من البيانات أو من سياسات القراءة (RLS) على جدول public.cafe_staff.',
      source,
      warning,
    };
  }

  const activeMatches = matchedByIdentifier.filter((m) => m.isActive);
  if (activeMatches.length === 0) {
    return {
      ok: false,
      reason: 'inactive',
      message:
        'حساب هذا الموظف معطّل حالياً. يرجى التواصل مع مدير النشاط لتفعيل الحساب.',
      source,
      warning,
    };
  }

  // Enforce mandatory PIN matching (normalized against both pin and pin_code columns)
  const verifiedMatches = activeMatches.filter(
    (m) => Boolean(m.pinCode) && normalizePin(m.pinCode) === pinInput
  );

  if (verifiedMatches.length === 0) {
    const anyMissingPin = activeMatches.some((m) => !m.pinCode);
    if (anyMissingPin && activeMatches.every((m) => !m.pinCode)) {
      return {
        ok: false,
        reason: 'pin_not_set',
        message:
          'لم يتم تعيين رمز PIN لهذا الحساب بعد. يرجى الطلب من مدير النشاط تعيين رمز PIN من تبويب «الموظفين والأدوار والصلاحيات».',
        source,
        warning,
      };
    }
    return {
      ok: false,
      reason: 'invalid_pin',
      message: 'رمز PIN غير مطابق للسجل المسجّل. يرجى التحقق والمحاولة مرة أخرى.',
      source,
      warning,
    };
  }

  const enrichedMatches: MatchedStaffCafeOption[] = verifiedMatches.map((member) => {
    const cafeInfo = cafeMap.get(member.cafeId.trim().toLowerCase());
    return {
      member,
      cafeId: cafeInfo?.id || member.cafeId,
      cafeName: cafeInfo?.name || 'النشاط التجاري',
      cafeCity: cafeInfo?.city,
    };
  });

  // Deduplicate by cafeId in case duplicate records exist for the same business
  const uniqueByCafe = new Map<string, MatchedStaffCafeOption>();
  enrichedMatches.forEach((opt) => {
    const key = opt.cafeId.trim().toLowerCase();
    if (!uniqueByCafe.has(key)) uniqueByCafe.set(key, opt);
  });
  const finalMatches = Array.from(uniqueByCafe.values());

  if (finalMatches.length > 1) {
    return {
      ok: false,
      reason: 'multiple_matches',
      message: 'تم التحقق من هويتك في أكثر من نشاط تجاري نشط. اختر النشاط الذي تريد الدخول إليه الآن.',
      matches: finalMatches,
      source,
      warning,
    };
  }

  const chosen = finalMatches[0];
  const session = buildStaffSessionFromMember(chosen.member, 'contact', chosen.cafeName);
  saveActiveStaffSession(session);

  return {
    ok: true,
    session,
    member: chosen.member,
    source,
    warning,
  };
}

export async function authenticateStaffMemberDb(input: {
  cafeId: string;
  identifier: string;
  pinCode: string;
  cafeName?: string;
}): Promise<StaffLoginResult> {
  return authenticateStaffAcrossBusinessesDb({
    identifier: input.identifier,
    pinCode: input.pinCode,
    knownCafes: [{id: input.cafeId, name: input.cafeName || 'النشاط التجاري'}],
    scopedCafeId: input.cafeId,
  });
}



export function normalizeStaffLoginInputs(identifier: string, pinCode: string) {
  const normalizedIdentifier = normalizeArabicDigits(identifier || '');
  const trimmedIdentifier = normalizedIdentifier.trim();
  const isEmail = trimmedIdentifier.includes('@');
  const cleanEmail = trimmedIdentifier.toLowerCase();
  const cleanPhone = normalizedIdentifier.replace(/\s+/g, '');
  const cleanPin = normalizeArabicDigits(pinCode || '').replace(/\s+/g, '');
  return {
    cleanEmailOrContact: isEmail ? cleanEmail : cleanPhone,
    cleanEmail,
    cleanPhone,
    cleanPin,
    isEmail,
  };
}

export function formatStaffAuthErrorMessage(error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : (error as { code?: string; message?: string } | null)?.message || '';
  const code = (error as { code?: string } | null)?.code || '';
  if (
    code === '42501' ||
    raw.toLowerCase().includes('row-level security') ||
    raw.toLowerCase().includes('permission')
  ) {
    return 'تعذّر التحقق من جدول cafe_staff بسبب صلاحيات RLS.';
  }
  return raw || 'تعذّر تسجيل دخول الموظف أو الكاشير.';
}
export async function verifyStaffLoginRpc(
  supabase: { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> },
  identifier: string,
  pin: string
) {
  const cleaned = normalizeStaffLoginInputs(identifier, pin);
  const { data, error } = await supabase.rpc('verify_staff_login', {
    p_identifier: cleaned.identifier,
    p_pin: cleaned.pin,
  });

  if (error) {
    return {
      ok: false as const,
      message: formatStaffAuthErrorMessage(error),
      staff: null,
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') {
    return {
      ok: false as const,
      message: 'البريد الإلكتروني أو كلمة المرور / رمز PIN غير صحيحة. يرجى التحقق والمحاولة مرة أخرى.',
      staff: null,
    };
  }

  return {
    ok: true as const,
    message: null,
    staff: row as { staff_id: string; cafe_id: string; role: string },
  };
}
export function normalizeStaffLoginInputs(identifier: string, pinCode: string) {
  const cleanedIdentifier = normalizeArabicDigits(identifier).trim();
  const isEmail = cleanedIdentifier.includes('@');
  const cleanEmailOrContact = isEmail
    ? cleanedIdentifier.toLowerCase()
    : cleanedIdentifier.replace(/\s+/g, '');
  const cleanPin = normalizePin(pinCode) || '';
  return {
    identifier: cleanEmailOrContact,
    pin: cleanPin,
    cleanEmailOrContact,
    cleanPhone: cleanedIdentifier.replace(/\s+/g, ''),
    cleanPin,
  };
}

export function formatStaffAuthErrorMessage(error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : (error as { code?: string; message?: string } | null)?.message || '';
  const code = (error as { code?: string } | null)?.code || '';
  if (
    code === '42501' ||
    raw.toLowerCase().includes('row-level security') ||
    raw.toLowerCase().includes('permission')
  ) {
    return 'تعذّر التحقق من جدول cafe_staff بسبب صلاحيات RLS.';
  }
  return raw || 'تعذّر تسجيل دخول الموظف أو الكاشير.';
}

export async function verifyStaffLoginRpc(
  supabaseClient: typeof supabase,
  identifier: string,
  pin: string
) {
  const cleaned = normalizeStaffLoginInputs(identifier, pin);
  const { data, error } = await supabaseClient.rpc('verify_staff_login', {
    p_identifier: cleaned.identifier,
    p_pin: cleaned.pin,
  });

  if (error) {
    return {
      ok: false as const,
      message: formatStaffAuthErrorMessage(error),
      staff: null,
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') {
    return {
      ok: false as const,
      message:
        'البريد الإلكتروني أو كلمة المرور / رمز PIN غير صحيحة. يرجى التحقق والمحاولة مرة أخرى.',
      staff: null,
    };
  }

  return {
    ok: true as const,
    message: null,
    staff: row as { staff_id: string; cafe_id: string; role: string },
  };
}
