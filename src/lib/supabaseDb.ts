import {
  ActiveVoucher,
  AuthUserProfile,
  ClaimCode,
  CustomerProfile,
  LoyaltyTransaction,
  Merchant,
  MerchantBranchRecord,
  MerchantStatus,
  QrMismatchAlert,
  RewardItem,
  RewardMode,
  SubscriptionPlanId,
  UserRole,
} from '../types/wafr';
import {
  ASSETS,
  DEFAULT_BIRTHDAY_SETTINGS,
  IRAQI_GOVERNORATES,
  POINT_VALUE_IQD,
  getPresetImageForRewardTitle,
} from '../data/demoData';
import {
  SUPABASE_HOST,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  WAFR_BUILD_ID,
  supabase,
  SupabaseConnectionState,
  nowTimeShort,
} from './supabase';
import {
  readCafeLogoLocal,
  removeCafeLogoLocal,
  saveCafeLogoLocal,
} from './businessLogo';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CUSTOMER_ALIAS_DOMAIN = 'customer.wafr.iq';

export function isValidUuid(value?: string | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

function toEnglishDigitsOnly(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\D/g, '');
}

export function normalizePasswordDigits(raw: string): string {
  return String(raw || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

export function sanitizeIraqPhoneInput(raw: string): string {
  const digits = toEnglishDigitsOnly(String(raw || ''));
  if (!digits) return '';
  let result = digits;
  if (result.startsWith('00964') && result.length > 11) {
    result = result.slice(5);
  } else if (result.startsWith('964') && result.length > 11) {
    result = result.slice(3);
  }
  if (result.startsWith('7') && result.length === 10) {
    result = `0${result}`;
  }
  return result.slice(0, 11);
}

export function normalizeIraqPhoneLocal(raw?: string | null): string {
  if (!raw) return '';
  const digits = toEnglishDigitsOnly(String(raw));
  if (!digits) return '';
  let normalized = digits;
  if (normalized.startsWith('00964')) {
    normalized = normalized.slice(5);
  } else if (normalized.startsWith('964') && normalized.length > 10) {
    normalized = normalized.slice(3);
  }
  if (normalized.startsWith('7') && normalized.length === 10) {
    normalized = `0${normalized}`;
  }
  return normalized;
}

export function isValidIraqPhone(raw?: string | null): boolean {
  const normalized = normalizeIraqPhoneLocal(raw);
  return /^07[0-9]{9}$/.test(normalized);
}

export function buildIraqPhoneVariants(raw?: string | null): string[] {
  const normalized = normalizeIraqPhoneLocal(raw);
  if (!normalized) return [];
  const variants = new Set<string>([normalized]);
  if (/^07[0-9]{9}$/.test(normalized)) {
    const withoutZero = normalized.slice(1); // 7xxxxxxxxx
    variants.add(withoutZero);
    variants.add(`964${withoutZero}`);
    variants.add(`+964${withoutZero}`);
    variants.add(`00964${withoutZero}`);
  }
  const rawTrimmed = String(raw || '').trim();
  if (rawTrimmed) variants.add(rawTrimmed);
  return Array.from(variants);
}

const GOVERNORATE_ALIASES: Record<string, string> = {
  بغداد: 'بغداد',
  بصره: 'البصرة',
  بصرة: 'البصرة',
  البصره: 'البصرة',
  البصرة: 'البصرة',
  نينوي: 'نينوى',
  نينوى: 'نينوى',
  موصل: 'نينوى',
  الموصل: 'نينوى',
  اربيل: 'أربيل',
  أربيل: 'أربيل',
  اربل: 'أربيل',
  هولير: 'أربيل',
  نجف: 'النجف',
  النجف: 'النجف',
  'النجف الاشرف': 'النجف',
  'النجف الأشرف': 'النجف',
  كربلا: 'كربلاء',
  كربلاء: 'كربلاء',
  'كربلاء المقدسه': 'كربلاء',
  'كربلاء المقدسة': 'كربلاء',
  انبار: 'الأنبار',
  أنبار: 'الأنبار',
  الانبار: 'الأنبار',
  الأنبار: 'الأنبار',
  رمادي: 'الأنبار',
  الرمادي: 'الأنبار',
  ديالي: 'ديالى',
  ديالى: 'ديالى',
  بعقوبه: 'ديالى',
  بعقوبة: 'ديالى',
  'ذي قار': 'ذي قار',
  'ذى قار': 'ذي قار',
  ناصريه: 'ذي قار',
  ناصرية: 'ذي قار',
  الناصرية: 'ذي قار',
  'صلاح الدين': 'صلاح الدين',
  تكريت: 'صلاح الدين',
  بابل: 'بابل',
  حله: 'بابل',
  حلة: 'بابل',
  الحلة: 'بابل',
  واسط: 'واسط',
  كوت: 'واسط',
  الكوت: 'واسط',
  ميسان: 'ميسان',
  عماره: 'ميسان',
  عمارة: 'ميسان',
  العمارة: 'ميسان',
  ديوانيه: 'الديوانية',
  ديوانية: 'الديوانية',
  الديوانيه: 'الديوانية',
  الديوانية: 'الديوانية',
  قادسيه: 'الديوانية',
  قادسية: 'الديوانية',
  القادسيه: 'الديوانية',
  القادسية: 'الديوانية',
  مثني: 'المثنى',
  مثنى: 'المثنى',
  المثني: 'المثنى',
  المثنى: 'المثنى',
  سماوه: 'المثنى',
  سماوة: 'المثنى',
  السماوة: 'المثنى',
  كركوك: 'كركوك',
  دهوك: 'دهوك',
  سليمانيه: 'السليمانية',
  سليمانية: 'السليمانية',
  السليمانيه: 'السليمانية',
  السليمانية: 'السليمانية',
};

export function normalizeIraqiGovernorate(raw?: string | null): string {
  if (!raw) return '';
  let cleaned = String(raw)
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^محافظة\s+/i, '')
    .trim();
  if (!cleaned || cleaned === '—' || cleaned === '-' || cleaned === 'غير محدد') return '';

  const exact = IRAQI_GOVERNORATES.find((g) => g === cleaned);
  if (exact) return exact;

  const lookup = cleaned
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();

  if (GOVERNORATE_ALIASES[cleaned]) return GOVERNORATE_ALIASES[cleaned];
  if (GOVERNORATE_ALIASES[lookup]) return GOVERNORATE_ALIASES[lookup];

  const matchedNormalized = IRAQI_GOVERNORATES.find((g) => {
    const gKey = g.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
    return gKey === lookup;
  });
  return matchedNormalized || cleaned;
}

export function extractCafeGovernorate(row: DbCafeRow | Record<string, unknown>): string {
  const candidates = [
    row.city,
    row.governorate,
    row.province,
    row.region,
    row.state,
    row.location,
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      const normalized = normalizeIraqiGovernorate(val);
      if (normalized) return normalized;
    }
  }
  return '';
}

export function phonesMatchIraq(a?: string | null, b?: string | null): boolean {
  const na = normalizeIraqPhoneLocal(a);
  const nb = normalizeIraqPhoneLocal(b);
  if (!na || !nb) return false;
  return na === nb;
}

export function toCustomerAuthEmail(phone: string): string {
  const normalized = normalizeIraqPhoneLocal(phone);
  return `c${normalized}@${CUSTOMER_ALIAS_DOMAIN}`;
}

export function isCustomerPhoneAliasEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith(`@${CUSTOMER_ALIAS_DOMAIN}`);
}

export function extractPhoneFromAliasEmail(email?: string | null): string {
  if (!email) return '';
  const match = email.trim().toLowerCase().match(/^c(07\d{9})@customer\.wafr\.iq$/);
  return match ? match[1] : '';
}

export function resolveValidCafeUuid(params: {
  candidateId?: string | null;
  merchantName?: string | null;
  merchants: Merchant[];
  activeCafeId?: string | null;
}): string | null {
  if (isValidUuid(params.candidateId)) {
    return params.candidateId.trim();
  }
  const targetName = params.merchantName?.trim();
  if (targetName) {
    const matchedByName = params.merchants.find(
      (m) => isValidUuid(m.id) && m.name.trim() === targetName
    );
    if (matchedByName) return matchedByName.id;
  }
  if (isValidUuid(params.activeCafeId)) {
    return params.activeCafeId.trim();
  }
  const firstValid = params.merchants.find((m) => isValidUuid(m.id));
  return firstValid ? firstValid.id : null;
}

export function resolveValidCustomerUuid(params: {
  candidateId?: string | null;
  customers: CustomerProfile[];
}): string | null {
  if (isValidUuid(params.candidateId)) {
    return params.candidateId.trim();
  }
  const firstValid = params.customers.find((c) => isValidUuid(c.id));
  return firstValid ? firstValid.id : null;
}

// Loose row shapes matching the user's existing Supabase schema with safe optional fallbacks
export interface DbCafeRow {
  id: string;
  name?: string | null;
  owner_email?: string | null;
  owner_name?: string | null;
  manager_name?: string | null;
  owner_full_name?: string | null;
  owner_phone?: string | null;
  phone?: string | null;
  city?: string | null;
  governorate?: string | null;
  province?: string | null;
  region?: string | null;
  state?: string | null;
  location?: string | null;
  category?: string | null;
  branches?: number | null;
  contact_name?: string | null;
  short_code?: string | null;
  reward_percentage?: number | null;
  reward_name?: string | null;
  reward_image_url?: string | null;
  logo_url?: string | null;
  birthday_reward_enabled?: boolean | null;
  birthday_reward_name?: string | null;
  birthday_message?: string | null;
  plan_name?: string | null;
  plan_id?: string | null;
  status?: string | null;
  subscription_ends_at?: string | null;
  rewards_catalog?: unknown;
  gps_lock_enabled?: boolean | null;
  branch_latitude?: number | null;
  branch_longitude?: number | null;
  branch_radius_meters?: number | null;
  created_at?: string | null;
}

export interface DbRewardRow {
  id: string;
  cafe_id?: string | null;
  business_id?: string | null;
  businessId?: string | null;
  merchant_id?: string | null;
  merchantId?: string | null;
  branch_id?: string | null;
  branchId?: string | null;
  title?: string | null;
  name?: string | null;
  description?: string | null;
  category?: string | null;
  reward_mode?: string | null;
  reward_type?: string | null;
  rewardMode?: string | null;
  points_cost?: number | string | null;
  pointsCost?: number | string | null;
  stamps_cost?: number | string | null;
  stampsCost?: number | string | null;
  voucher_label?: string | null;
  voucherLabel?: string | null;
  value_iqd?: number | string | null;
  valueIqd?: number | string | null;
  image_url?: string | null;
  imageUrl?: string | null;
  is_active?: boolean | number | string | null;
  isActive?: boolean | number | string | null;
  valid_days?: number | string | null;
  validDays?: number | string | null;
  stock_left?: number | string | null;
  stockLeft?: number | string | null;
  created_at?: string | null;
}

export interface DbCustomerRow {
  id: string;
  user_id?: string | null;
  cafe_id?: string | null;
  full_name?: string | null;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  birth_date?: string | null;
  points_balance?: number | null;
  last_visit_at?: string | null;
  created_at?: string | null;
}

export interface DbClaimCodeRow {
  id: string;
  cafe_id?: string | null;
  code?: string | null;
  reward_type?: string | null;
  points_value?: number | null;
  value?: number | null;
  is_used?: boolean | null;
  used_by_customer_id?: string | null;
  used_by_name?: string | null;
  used_at?: string | null;
  created_at?: string | null;
}

export interface DbVoucherRow {
  id: string;
  cafe_id?: string | null;
  business_id?: string | null;
  customer_id?: string | null;
  customer_phone?: string | null;
  phone?: string | null;
  customer_email?: string | null;
  email?: string | null;
  user_id?: string | null;
  voucher_code?: string | null;
  reward_name?: string | null;
  reward_image_url?: string | null;
  voucher_type?: string | null;
  status?: string | null;
  issued_at?: string | null;
  redeemed_at?: string | null;
  reward_id?: string | null;
  points_cost?: number | null;
  // Optional legacy aliases kept read-only for compatibility
  code?: string | null;
  title?: string | null;
  image_url?: string | null;
  points_used?: number | null;
  expires_at?: string | null;
  created_at?: string | null;
}

export interface DbTransactionRow {
  id: string;
  cafe_id?: string | null;
  customer_id?: string | null;
  customer_name?: string | null;
  type?: string | null;
  points_delta?: number | null;
  points?: number | null;
  amount_iqd?: number | null;
  note?: string | null;
  reference?: string | null;
  created_at?: string | null;
}

function mapStatusFromDb(raw?: string | null): MerchantStatus {
  if (raw === 'منتهي الاشتراك' || raw === 'expired' || raw === 'inactive') return 'منتهي الاشتراك';
  if (raw === 'قيد المراجعة' || raw === 'pending') return 'قيد المراجعة';
  return 'نشط';
}

function mapPlanFromDb(raw?: string | null): SubscriptionPlanId {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'free_trial' || val === 'trial' || val === 'free') return 'free_trial';
  return 'vip';
}

export function mapDbCafeToMerchant(row: DbCafeRow): Merchant {
  const rate =
    typeof row.reward_percentage === 'number' && row.reward_percentage > 0
      ? row.reward_percentage
      : 10;
  const rewardTitle = row.reward_name?.trim() || 'قهوة مجانية ☕';
  const birthdayGift = row.birthday_reward_name?.trim() || rewardTitle;
  const name = row.name?.trim() || 'نشاط تجاري شريك';
  const shortCode =
    row.short_code?.trim() ||
    name
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() ||
    String(row.id).slice(0, 3).toUpperCase();

  return {
    id: String(row.id),
    name,
    category: row.category?.trim() || 'نشاط تجاري',
    city: extractCafeGovernorate(row),
    branches: (() => {
      if (typeof row.branches === 'number' && row.branches > 0) return Math.floor(row.branches);
      const localBranches = readCafeBranchesLocal(String(row.id));
      return localBranches.length > 0 ? localBranches.length : 1;
    })(),
    activeMembers: 0,
    monthlyVolumePoints: 0,
    redemptionRate: 90,
    rewardRatePercent: rate,
    pointsPer1000Iqd: rate,
    rewardTitle,
    logoUrl:
      (typeof row.logo_url === 'string' && row.logo_url.trim()
        ? row.logo_url.trim()
        : readCafeLogoLocal(String(row.id))) || undefined,
    rewardImageUrl:
      typeof row.reward_image_url === 'string'
        ? row.reward_image_url
        : getPresetImageForRewardTitle(rewardTitle) ?? ASSETS.coffee,
    rewardImageIsCustom: Boolean(
      row.reward_image_url &&
        row.reward_image_url.startsWith('http')
    ),
    birthdaySettings: {
      ...DEFAULT_BIRTHDAY_SETTINGS,
      enabled:
        typeof row.birthday_reward_enabled === 'boolean' ? row.birthday_reward_enabled : true,
      giftLabel: birthdayGift,
      messageTemplate:
        row.birthday_message?.trim() || DEFAULT_BIRTHDAY_SETTINGS.messageTemplate,
    },
    planId: mapPlanFromDb(row.plan_name || row.plan_id),
    subscriptionEndsAt:
      row.subscription_ends_at?.slice(0, 10) ||
      new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    status: mapStatusFromDb(row.status),
    joinedAt: row.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    ...(() => {
      const resolvedOwner = extractCafeOwnerName(row, String(row.id));
      return {
        contactName: resolvedOwner || 'إدارة النشاط التجاري',
        ownerName: resolvedOwner || undefined,
      };
    })(),
    ownerPhone: (() => {
      const direct = row.owner_phone?.trim() || row.phone?.trim();
      if (direct) return direct;
      const emailMatch = (row.owner_email || '').match(/owner-(0?7[578]\d{8})/i);
      return emailMatch ? emailMatch[1] : undefined;
    })(),
    accentGradient: 'from-[#071022] via-[#122952] to-[#1D63ED]',
    shortCode,
    ...(() => {
      const gps = extractCafeGpsSettings(row, String(row.id));
      return {
        gpsLockEnabled: gps.enabled,
        branchLatitude: gps.latitude,
        branchLongitude: gps.longitude,
        branchRadiusMeters: gps.radiusMeters,
      };
    })(),
  };
}

function parseBirthDate(raw?: string | null): {day?: number; month?: number} {
  if (!raw) return {};
  const parts = raw.split('-');
  if (parts.length === 3) {
    const month = Number(parts[1]);
    const day = Number(parts[2].slice(0, 2));
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return {day, month};
  }
  return {};
}

export function formatBirthDateIso(day?: number, month?: number): string | null {
  if (!day || !month) return null;
  const mm = String(Math.min(12, Math.max(1, month))).padStart(2, '0');
  const dd = String(Math.min(31, Math.max(1, day))).padStart(2, '0');
  return `2000-${mm}-${dd}`;
}

export function mapDbCustomerToProfile(row: DbCustomerRow): CustomerProfile {
  const {day, month} = parseBirthDate(row.birth_date);
  const points = typeof row.points_balance === 'number' ? row.points_balance : 0;
  const resolvedName = row.full_name?.trim() || row.name?.trim() || 'زبون وفر';
  return {
    id: String(row.id),
    userId: row.user_id ? String(row.user_id) : undefined,
    cafeId: row.cafe_id ? String(row.cafe_id) : undefined,
    name: resolvedName,
    phone: row.phone?.trim() || '',
    email: row.email?.trim() || '',
    memberCode: `WFR-${String(row.id).slice(0, 4).toUpperCase()}`,
    tier: points >= 10000 ? 'بلاتيني' : points >= 3000 ? 'ذهبي' : 'فضي',
    points,
    lifetimePoints: points,
    totalVisits: 1,
    totalSavedIqd: points * 10,
    joinedAt: row.created_at?.slice(0, 10) || new Date().toISOString().slice(0, 10),
    favoriteBranch: 'النشاط التجاري الشريك',
    birthDay: day,
    birthMonth: month,
    birthDateLocked: Boolean(row.birth_date),
    birthdayClaimedYears: {},
  };
}

export function mapDbClaimCode(
  row: DbClaimCodeRow,
  merchantsById: Map<string, Merchant>,
  customersById: Map<string, CustomerProfile>
): ClaimCode {
  const merchant = row.cafe_id ? merchantsById.get(String(row.cafe_id)) : undefined;
  const usedCustomer = row.used_by_customer_id
    ? customersById.get(String(row.used_by_customer_id))
    : undefined;
  const rawType = row.reward_type === 'stamp' ? 'stamp' : 'points';
  const rawVal =
    typeof row.points_value === 'number'
      ? row.points_value
      : typeof row.value === 'number'
        ? row.value
        : rawType === 'stamp'
          ? 1
          : 100;

  return {
    id: String(row.id),
    code: String(row.code || '').toUpperCase(),
    merchantId: String(row.cafe_id || ''),
    merchantName: merchant?.name || 'نشاط تجاري شريك',
    rewardType: rawType,
    value: rawVal,
    status: row.is_used ? 'مستخدم' : 'متاح',
    createdAt: row.created_at?.slice(0, 16).replace('T', ' ') || '',
    usedByCustomerId: row.used_by_customer_id ? String(row.used_by_customer_id) : undefined,
    usedByCustomerName: row.used_by_name || usedCustomer?.name,
    usedAt: row.used_at?.slice(0, 16).replace('T', ' ') || undefined,
  };
}

export function compareVouchersNewestFirst(a: ActiveVoucher, b: ActiveVoucher): number {
  const parseTs = (v: ActiveVoucher): number => {
    const raw = String(v.createdAtIso || v.createdAt || '').trim();
    if (!raw) return 0;
    let normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
    // iOS/Safari requires full ±HH:MM offset and max 3-digit fractional seconds
    normalized = normalized
      .replace(/\.(\d{3})\d+/, '.$1')
      .replace(/([+-]\d{2})$/, '$1:00');
    const ms = Date.parse(normalized);
    return Number.isFinite(ms) ? ms : 0;
  };
  const tsA = parseTs(a);
  const tsB = parseTs(b);
  if (tsA !== tsB) return tsB - tsA;

  const strA = String(a.createdAtIso || a.createdAt || '').trim();
  const strB = String(b.createdAtIso || b.createdAt || '').trim();
  if (strA !== strB) return strB.localeCompare(strA);

  return String(b.id || '').localeCompare(String(a.id || ''), undefined, {numeric: true});
}

export function mapDbVoucher(
  row: DbVoucherRow,
  merchantsById: Map<string, Merchant>
): ActiveVoucher {
  const rawCafeId = String(row.cafe_id || row.business_id || '').trim();
  const normalizedCafeId = rawCafeId.toLowerCase();
  let merchant = rawCafeId ? merchantsById.get(rawCafeId) : undefined;
  if (!merchant && normalizedCafeId) {
    for (const [k, m] of merchantsById.entries()) {
      if (k.trim().toLowerCase() === normalizedCafeId) {
        merchant = m;
        break;
      }
    }
  }
  const code = String(row.voucher_code || row.code || '').trim().toUpperCase();
  const title =
    row.reward_name?.trim() || row.title?.trim() || merchant?.rewardTitle || 'مكافأة مجانية';
  const imageUrl =
    row.reward_image_url ||
    row.image_url ||
    merchant?.rewardImageUrl ||
    getPresetImageForRewardTitle(title);
  const issuedAt = row.issued_at || row.created_at || '';
  const redeemedAtRaw = typeof row.redeemed_at === 'string' ? row.redeemed_at.trim() : '';
  const hasRedeemedAt = Boolean(
    redeemedAtRaw &&
      redeemedAtRaw.toLowerCase() !== 'null' &&
      redeemedAtRaw.toLowerCase() !== 'undefined'
  );
  const rawStatus = String(row.status || '').trim().toLowerCase();
  const isRedeemed =
    rawStatus === 'redeemed' ||
    rawStatus === 'used' ||
    rawStatus === 'completed' ||
    rawStatus === 'تم الاستخدام' ||
    rawStatus === 'مستخدم' ||
    hasRedeemedAt;
  const isExpired =
    !isRedeemed &&
    (rawStatus === 'expired' || rawStatus === 'منتهية' || rawStatus === 'منتهي');
  const lifecycleStatus: ActiveVoucher['lifecycleStatus'] = isRedeemed
    ? 'redeemed'
    : isExpired
      ? 'expired'
      : 'active';
  const customerPhone = String(row.customer_phone || row.phone || '').trim() || undefined;
  const customerEmail = String(row.customer_email || row.email || '').trim().toLowerCase() || undefined;
  const userId = String(row.user_id || '').trim() || undefined;
  const resolvedPointsUsed =
    typeof row.points_used === 'number'
      ? row.points_used
      : typeof row.points_cost === 'number'
        ? row.points_cost
        : 0;
  return {
    id: String(row.id),
    rewardId: row.reward_id ? String(row.reward_id).trim() : String(row.id),
    merchantId: rawCafeId || undefined,
    customerId: row.customer_id ? String(row.customer_id).trim() : undefined,
    customerPhone,
    customerEmail,
    userId,
    title,
    merchantName: merchant?.name || 'نشاط تجاري شريك',
    imageUrl,
    code,
    qrPayload: `WAFR|${(row.voucher_type || 'VOUCHER').toUpperCase()}|${code || row.id}|${merchant?.shortCode || 'WFR'}`,
    pointsUsed: resolvedPointsUsed,
    createdAt: issuedAt ? issuedAt.slice(0, 16).replace('T', ' ') : '',
    createdAtIso: (row.created_at || row.issued_at || '').trim() || undefined,
    expiresAt:
      row.expires_at?.slice(0, 10) ||
      new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    status: isRedeemed ? 'تم الاستخدام' : 'جاهز للاستخدام',
    lifecycleStatus,
    usedAt: hasRedeemedAt ? redeemedAtRaw.slice(0, 16).replace('T', ' ') : undefined,
  };
}

export function mapDbTransaction(
  row: DbTransactionRow,
  merchantsById: Map<string, Merchant>,
  customersById: Map<string, CustomerProfile>
): LoyaltyTransaction {
  const merchant = row.cafe_id ? merchantsById.get(String(row.cafe_id)) : undefined;
  const customer = row.customer_id ? customersById.get(String(row.customer_id)) : undefined;
  const delta =
    typeof row.points_delta === 'number'
      ? row.points_delta
      : typeof row.points === 'number'
        ? row.points
        : 0;
  const created = row.created_at || new Date().toISOString();
  const validTypes: LoyaltyTransaction['type'][] = [
    'كسب نقاط',
    'ختم جديد',
    'استبدال مكافأة',
    'مكافأة ترحيبية',
    'تعديل يدوي',
  ];
  const txType = validTypes.includes(row.type as LoyaltyTransaction['type'])
    ? (row.type as LoyaltyTransaction['type'])
    : delta < 0
      ? 'استبدال مكافأة'
      : 'كسب نقاط';

  return {
    id: String(row.id),
    reference: row.reference || `WFR-${String(row.id).slice(0, 6).toUpperCase()}`,
    date: created.slice(0, 10),
    time: created.length >= 16 ? created.slice(11, 16) : nowTimeShort(),
    customerId: String(row.customer_id || ''),
    customerName: row.customer_name || customer?.name || 'زبون وفر',
    merchantId: String(row.cafe_id || ''),
    merchantName: merchant?.name || 'نشاط تجاري شريك',
    branch: merchant?.city || 'العراق',
    employeeName: 'Supabase',
    type: txType,
    amountIqd: typeof row.amount_iqd === 'number' ? row.amount_iqd : undefined,
    pointsDelta: delta,
    note: row.note || '',
  };
}

export interface HydratedSupabaseData {
  connection: SupabaseConnectionState;
  cafesEmpty: boolean;
  merchants: Merchant[];
  customers: CustomerProfile[];
  claimCodes: ClaimCode[];
  vouchers: ActiveVoucher[];
  vouchersLoaded?: boolean;
  transactions: LoyaltyTransaction[];
  rewards: RewardItem[];
}

let rewardsTableAvailable: boolean | null = null;
let rewardsTableWritable: boolean | null = null;
const missingRewardColumns = new Set<string>();
let cafesColumnsCache: Set<string> | null = null;
const missingCafeColumns = new Set<string>();

const CAFE_GOVERNORATE_COLUMNS = ['city', 'governorate', 'province', 'region', 'state', 'location'];
const CAFE_OWNER_NAME_COLUMNS = ['owner_name', 'contact_name', 'manager_name', 'owner_full_name'] as const;
const OWNER_NAMES_STORAGE_KEY = 'wafr_cafe_owner_names_v1';

function readOwnerNameLocalCache(cafeId: string): string {
  if (!cafeId || typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(OWNER_NAMES_STORAGE_KEY);
    if (!raw) return '';
    const map = JSON.parse(raw) as Record<string, string>;
    const val = map?.[cafeId];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export function saveOwnerNameLocalCache(cafeId: string, ownerName: string): void {
  if (!cafeId || typeof window === 'undefined') return;
  const cleaned = ownerName.trim();
  if (!cleaned) return;
  try {
    const raw = window.localStorage.getItem(OWNER_NAMES_STORAGE_KEY);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[cafeId] = cleaned;
    window.localStorage.setItem(OWNER_NAMES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export function removeOwnerNameLocalCache(cafeId: string): void {
  if (!cafeId || typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(OWNER_NAMES_STORAGE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, string>;
    if (Object.prototype.hasOwnProperty.call(map, cafeId)) {
      delete map[cafeId];
      window.localStorage.setItem(OWNER_NAMES_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage errors
  }
}

export function extractCafeOwnerName(
  row: DbCafeRow | Record<string, unknown>,
  cafeId?: string
): string {
  const rec = row as Record<string, unknown>;
  for (const col of CAFE_OWNER_NAME_COLUMNS) {
    const val = rec[col];
    if (typeof val === 'string' && val.trim() && val.trim() !== 'إدارة النشاط التجاري') {
      return val.trim();
    }
  }
  const fallbackId = cafeId || (typeof rec.id === 'string' ? rec.id : '');
  return fallbackId ? readOwnerNameLocalCache(fallbackId) : '';
}

// ---------- Anti-Sharing: GPS Geofence Settings & Verification ----------
const GPS_SETTINGS_STORAGE_KEY = 'wafr_cafe_gps_settings_v1';
const BRANCHES_STORAGE_PREFIX = 'wafr_cafe_branches_v1:';
const SESSION_TOKEN_STORAGE_PREFIX = 'wafr_active_session_token_v1:';

export const SESSION_REPLACED_MESSAGE =
  'تم تسجيل الدخول من جهاز آخر — كل فرع يحتاج اشتراكاً وحساباً مستقلاً. لإضافة فرع جديد تواصل مع إدارة وفر';

export interface CafeGpsSettings {
  enabled: boolean;
  latitude?: number;
  longitude?: number;
  radiusMeters: number;
}

function readGpsSettingsLocalCache(cafeId: string): CafeGpsSettings | null {
  if (!cafeId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GPS_SETTINGS_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CafeGpsSettings>;
    return map?.[cafeId] ?? null;
  } catch {
    return null;
  }
}

export function saveGpsSettingsLocalCache(cafeId: string, settings: CafeGpsSettings): void {
  if (!cafeId || typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(GPS_SETTINGS_STORAGE_KEY);
    const map: Record<string, CafeGpsSettings> = raw
      ? (JSON.parse(raw) as Record<string, CafeGpsSettings>)
      : {};
    map[cafeId] = settings;
    window.localStorage.setItem(GPS_SETTINGS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function extractCafeGpsSettings(
  row: DbCafeRow | Record<string, unknown>,
  cafeId?: string
): CafeGpsSettings {
  const rec = row as Record<string, unknown>;
  const hasDbEnabled = typeof rec.gps_lock_enabled === 'boolean';
  const dbLat = typeof rec.branch_latitude === 'number' ? rec.branch_latitude : undefined;
  const dbLng = typeof rec.branch_longitude === 'number' ? rec.branch_longitude : undefined;
  const dbRad =
    typeof rec.branch_radius_meters === 'number' && rec.branch_radius_meters > 0
      ? rec.branch_radius_meters
      : undefined;

  if (hasDbEnabled || dbLat !== undefined || dbLng !== undefined) {
    return {
      enabled: Boolean(rec.gps_lock_enabled),
      latitude: dbLat,
      longitude: dbLng,
      radiusMeters: dbRad ?? 250,
    };
  }

  const fallbackId = cafeId || (typeof rec.id === 'string' ? rec.id : '');
  const cached = fallbackId ? readGpsSettingsLocalCache(fallbackId) : null;
  return cached ?? {enabled: false, radiusMeters: 250};
}

export async function updateCafeGpsSettingsDb(
  cafeId: string,
  settings: CafeGpsSettings
): Promise<{ok: boolean}> {
  saveGpsSettingsLocalCache(cafeId, settings);
  if (!isValidUuid(cafeId)) return {ok: true};

  const payload: Record<string, unknown> = {
    gps_lock_enabled: settings.enabled,
    branch_latitude: settings.latitude ?? null,
    branch_longitude: settings.longitude ?? null,
    branch_radius_meters: Math.max(50, Math.floor(settings.radiusMeters || 250)),
  };

  for (let attempt = 0; attempt < 4; attempt++) {
    const keys = Object.keys(payload);
    if (keys.length === 0) return {ok: true};
    const res = await supabase.from('cafes').update(payload).eq('id', cafeId);
    if (!res.error) return {ok: true};

    const missingCol = extractMissingSchemaColumn(res.error);
    if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
      missingCafeColumns.add(missingCol);
      cafesColumnsCache?.delete(missingCol);
      delete payload[missingCol];
      continue;
    }

    console.error('[WAFR DB] Failed updating GPS geofence settings:', res.error);
    return {ok: false};
  }

  return {ok: true};
}

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export async function verifyBranchGeofence(merchant: Merchant): Promise<{
  ok: boolean;
  distanceMeters?: number;
  radiusMeters?: number;
  latitude?: number;
  longitude?: number;
  reason?: 'disabled' | 'no_coords' | 'outside' | 'denied' | 'unsupported';
  message?: string;
}> {
  if (!merchant.gpsLockEnabled) {
    return {ok: true, reason: 'disabled'};
  }
  if (
    typeof merchant.branchLatitude !== 'number' ||
    typeof merchant.branchLongitude !== 'number'
  ) {
    return {ok: true, reason: 'no_coords'};
  }
  const radius = Math.max(50, Math.floor(merchant.branchRadiusMeters || 250));
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      radiusMeters: radius,
      reason: 'unsupported',
      message: 'المتصفح الحالي لا يدعم التحقق من الموقع الجغرافي (GPS).',
    };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const dist = calculateDistanceMeters(
          lat,
          lng,
          merchant.branchLatitude!,
          merchant.branchLongitude!
        );
        if (dist <= radius) {
          resolve({
            ok: true,
            distanceMeters: dist,
            radiusMeters: radius,
            latitude: lat,
            longitude: lng,
          });
        } else {
          resolve({
            ok: false,
            distanceMeters: dist,
            radiusMeters: radius,
            latitude: lat,
            longitude: lng,
            reason: 'outside',
            message: `تنبيه: أنت خارج النطاق الجغرافي للفرع المسجل (المسافة الحالية: ${dist.toLocaleString('en-US')} م · الحد المسموح: ${radius.toLocaleString('en-US')} م). لا يمكن إتمام العملية من خارج موقع الفرع.`,
          });
        }
      },
      () => {
        resolve({
          ok: false,
          radiusMeters: radius,
          reason: 'denied',
          message:
            'تنبيه: تعذر التحقق من الموقع الجغرافي (GPS). يرجى السماح بالوصول للموقع للتحقق من وجودك داخل الفرع المسجل.',
        });
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 15000}
    );
  });
}

// ---------- Anti-Sharing: Branch Records & QR Codes ----------
export function readCafeBranchesLocal(cafeId: string): MerchantBranchRecord[] {
  if (!cafeId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${BRANCHES_STORAGE_PREFIX}${cafeId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as MerchantBranchRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveCafeBranchesLocal(cafeId: string, branches: MerchantBranchRecord[]): void {
  if (!cafeId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${BRANCHES_STORAGE_PREFIX}${cafeId}`, JSON.stringify(branches));
  } catch {
    // Ignore storage quota errors
  }
}

export function removeCafeBranchesLocal(cafeId: string): void {
  if (!cafeId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${BRANCHES_STORAGE_PREFIX}${cafeId}`);
  } catch {
    // Ignore storage errors
  }
}

let branchesTableAvailable: boolean | null = null;

function makeBranchQrPayload(cafeId: string, branchId: string, branchName?: string): string {
  let savedBase = '';
  if (typeof window !== 'undefined') {
    try {
      savedBase = window.localStorage.getItem('wafr_base_qr_url_v1')?.trim() || '';
    } catch {
      savedBase = '';
    }
  }
  const rawBase =
    savedBase ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://wafr.iq');
  const safeBase = rawBase.replace(/\/+$/, '');
  const parts = [
    `cafe=${encodeURIComponent(cafeId.trim())}`,
    `branch=${encodeURIComponent(branchId.trim())}`,
  ];
  const trimmedName = branchName?.trim();
  if (trimmedName) {
    parts.push(`branchName=${encodeURIComponent(trimmedName)}`);
  }
  return `${safeBase}/?${parts.join('&')}`;
}

export function buildBranchRecordsForCafe(
  cafeId: string,
  city: string,
  branchInputs: Array<string | {id?: string; name: string; cashierName?: string; status?: 'نشط' | 'موقوف'}>,
  shortCode?: string
): MerchantBranchRecord[] {
  const gov = normalizeIraqiGovernorate(city) || '—';
  const today = new Date().toISOString().slice(0, 10);
  const codeSlug = (shortCode || cafeId.slice(0, 4)).toLowerCase().replace(/[^a-z0-9]/g, '') || 'br';
  const normalized = branchInputs
    .map((entry, idx) => {
      if (typeof entry === 'string') {
        const trimmed = entry.trim();
        return {
          id: undefined as string | undefined,
          name: trimmed || (idx === 0 ? 'الفرع الرئيسي' : `الفرع ${idx + 1}`),
          cashierName: `حساب كاشير ${idx === 0 ? 'الفرع الرئيسي' : `فرع ${idx + 1}`}`,
          status: 'نشط' as const,
        };
      }
      const trimmed = entry.name.trim();
      return {
        id: entry.id,
        name: trimmed || (idx === 0 ? 'الفرع الرئيسي' : `الفرع ${idx + 1}`),
        cashierName:
          entry.cashierName?.trim() ||
          `حساب كاشير ${idx === 0 ? 'الفرع الرئيسي' : `فرع ${idx + 1}`}`,
        status: (entry.status === 'موقوف' ? 'موقوف' : 'نشط') as 'نشط' | 'موقوف',
      };
    });

  const finalList =
    normalized.length > 0
      ? normalized
      : [
          {
            id: undefined,
            name: gov !== '—' ? `الفرع الرئيسي — ${gov}` : 'الفرع الرئيسي',
            cashierName: 'حساب الكاشير الرئيسي',
            status: 'نشط' as const,
          },
        ];

  return finalList.map((item, idx) => {
    const id = item.id || `br-${codeSlug}-${idx + 1}-${Date.now().toString(36)}`;
    return {
      id,
      merchantId: cafeId,
      name: item.name,
      city: gov,
      cashierName: item.cashierName,
      qrPayload: makeBranchQrPayload(cafeId, id, item.name),
      status: item.status,
      createdAt: today,
    };
  });
}

export async function fetchAllBranchesMapDb(): Promise<Record<string, MerchantBranchRecord[]>> {
  const result: Record<string, MerchantBranchRecord[]> = {};
  if (typeof window !== 'undefined') {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key || !key.startsWith(BRANCHES_STORAGE_PREFIX)) continue;
        const cafeId = key.slice(BRANCHES_STORAGE_PREFIX.length);
        const parsed = readCafeBranchesLocal(cafeId);
        if (parsed.length > 0) result[cafeId] = parsed;
      }
    } catch {
      // Ignore storage read errors
    }
  }

  if (branchesTableAvailable === false) return result;
  const res = await supabase.from('branches').select('*').order('created_at', {ascending: true});
  if (res.error) {
    if (isMissingTableError(res.error)) {
      branchesTableAvailable = false;
    } else {
      console.error('[WAFR DB] Failed reading branches table:', res.error);
    }
    return result;
  }

  branchesTableAvailable = true;
  const remoteMap: Record<string, MerchantBranchRecord[]> = {};
  ((res.data || []) as Record<string, unknown>[]).forEach((row) => {
    const cafeId = String(row.cafe_id || row.merchant_id || '');
    if (!cafeId) return;
    const id = String(row.id || `br-${Date.now()}`);
    const record: MerchantBranchRecord = {
      id,
      merchantId: cafeId,
      name: String(row.name || 'الفرع الرئيسي'),
      city: String(row.city || ''),
      cashierName: String(row.cashier_name || 'حساب الكاشير'),
      qrPayload: String(
        row.qr_payload || makeBranchQrPayload(cafeId, id, String(row.name || 'الفرع الرئيسي'))
      ),
      status: row.status === 'موقوف' ? 'موقوف' : 'نشط',
      createdAt: String(row.created_at || new Date().toISOString()).slice(0, 10),
    };
    if (!remoteMap[cafeId]) remoteMap[cafeId] = [];
    remoteMap[cafeId].push(record);
  });

  Object.entries(remoteMap).forEach(([cafeId, list]) => {
    result[cafeId] = list;
    saveCafeBranchesLocal(cafeId, list);
  });
  return result;
}

export async function syncCafeBranchesDb(
  cafeId: string,
  branches: MerchantBranchRecord[]
): Promise<void> {
  if (!cafeId) return;
  saveCafeBranchesLocal(cafeId, branches);
  if (!isValidUuid(cafeId) || branchesTableAvailable === false) return;

  // Replace branches for this cafe in the optional `branches` table
  const delRes = await supabase.from('branches').delete().eq('cafe_id', cafeId);
  if (delRes.error) {
    if (isMissingTableError(delRes.error)) {
      branchesTableAvailable = false;
      return;
    }
    console.error('[WAFR DB] Failed clearing old branches:', delRes.error);
  }

  const rows = branches.map((b) => ({
    cafe_id: cafeId,
    name: b.name,
    city: b.city || null,
    cashier_name: b.cashierName || null,
    qr_payload: b.qrPayload || null,
    status: b.status || 'نشط',
  }));
  if (rows.length === 0) return;

  const insRes = await supabase.from('branches').insert(rows).select('*');
  if (insRes.error) {
    if (isMissingTableError(insRes.error)) {
      branchesTableAvailable = false;
    } else {
      console.error('[WAFR DB] Failed inserting branches:', insRes.error);
    }
  } else {
    branchesTableAvailable = true;
  }
}

// ---------- Anti-Sharing: Single Session Lock (session_token) ----------
let sessionTokenColumnAvailable: boolean | null = null;

export function getSessionTokenStorageKey(userId: string): string {
  return `${SESSION_TOKEN_STORAGE_PREFIX}${userId}`;
}

export function generateSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getActiveSessionTokenLocal(userId: string): string | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(getSessionTokenStorageKey(userId));
  } catch {
    return null;
  }
}

export function setActiveSessionTokenLocal(userId: string, token: string): void {
  if (!userId || !token || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getSessionTokenStorageKey(userId), token);
  } catch {
    // Ignore storage errors
  }
}

export function clearActiveSessionTokenLocal(userId: string): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getSessionTokenStorageKey(userId));
  } catch {
    // Ignore storage errors
  }
}

export async function updateUserSessionTokenDb(
  userId: string,
  token: string
): Promise<{ok: boolean; columnMissing?: boolean}> {
  if (!isValidUuid(userId) || !token) return {ok: false};
  if (sessionTokenColumnAvailable === false) {
    return {ok: false, columnMissing: true};
  }
  const res = await supabase
    .from('user_profiles')
    .update({session_token: token})
    .eq('id', userId);
  if (res.error) {
    const missingCol = extractMissingSchemaColumn(res.error);
    if (missingCol === 'session_token') {
      sessionTokenColumnAvailable = false;
      console.error(
        '[WAFR Auth] user_profiles.session_token column not found; using same-browser lock fallback.'
      );
      return {ok: false, columnMissing: true};
    }
    console.error('[WAFR Auth] Failed updating session_token:', res.error);
    return {ok: false};
  }
  sessionTokenColumnAvailable = true;
  return {ok: true};
}

export async function fetchUserSessionTokenDb(
  userId: string
): Promise<{token: string | null; columnMissing?: boolean}> {
  if (!isValidUuid(userId)) return {token: null};
  if (sessionTokenColumnAvailable === false) {
    return {token: null, columnMissing: true};
  }
  const res = await supabase
    .from('user_profiles')
    .select('session_token')
    .eq('id', userId)
    .maybeSingle();
  if (res.error) {
    const missingCol = extractMissingSchemaColumn(res.error);
    if (missingCol === 'session_token') {
      sessionTokenColumnAvailable = false;
      return {token: null, columnMissing: true};
    }
    console.error('[WAFR Auth] Failed reading session_token:', res.error);
    return {token: null};
  }
  sessionTokenColumnAvailable = true;
  const val = (res.data as {session_token?: string | null} | null)?.session_token;
  return {token: typeof val === 'string' && val.trim() ? val.trim() : null};
}

// ---------- Rule 1: Owner Read-Only Analytics Message ----------
export const OWNER_READONLY_MESSAGE =
  'لإضافة نقاط أو صرف مكافأة، يرجى التنفيذ من حاسبة الكاشير';

// ---------- Rule 2: Branch / Device Binding for Cashier Accounts ----------
const DEVICE_ID_STORAGE_KEY = 'wafr_device_id_v1';
let branchBindingColumnsAvailable: boolean | null = null;

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated = generateSessionToken();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return generateSessionToken();
  }
}

export async function fetchUserBranchBindingDb(userId: string): Promise<{
  branchName: string | null;
  boundDeviceId: string | null;
  columnsMissing?: boolean;
}> {
  if (!isValidUuid(userId) || branchBindingColumnsAvailable === false) {
    return {branchName: null, boundDeviceId: null, columnsMissing: true};
  }
  const res = await supabase
    .from('user_profiles')
    .select('branch_name, bound_device_id')
    .eq('id', userId)
    .maybeSingle();
  if (res.error) {
    if (extractMissingSchemaColumn(res.error)) {
      branchBindingColumnsAvailable = false;
      return {branchName: null, boundDeviceId: null, columnsMissing: true};
    }
    return {branchName: null, boundDeviceId: null};
  }
  branchBindingColumnsAvailable = true;
  const row = res.data as {branch_name?: string | null; bound_device_id?: string | null} | null;
  return {
    branchName: row?.branch_name?.trim() || null,
    boundDeviceId: row?.bound_device_id?.trim() || null,
  };
}

export async function bindUserDeviceDb(
  userId: string,
  deviceId: string
): Promise<{ok: boolean}> {
  if (!isValidUuid(userId) || !deviceId || branchBindingColumnsAvailable === false) {
    return {ok: false};
  }
  const res = await supabase
    .from('user_profiles')
    .update({bound_device_id: deviceId})
    .eq('id', userId);
  if (res.error) {
    if (extractMissingSchemaColumn(res.error)) {
      branchBindingColumnsAvailable = false;
    }
    return {ok: false};
  }
  return {ok: true};
}

// ---------- Rules 3 & 4: Cross-Branch QR Mismatch Alerts (DB + localStorage fallback) ----------
const QR_ALERTS_STORAGE_KEY = 'wafr_qr_mismatch_alerts_v1';
let qrAlertsTableAvailable: boolean | null = null;

export function readQrAlertsLocal(): QrMismatchAlert[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(QR_ALERTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QrMismatchAlert[]) : [];
  } catch {
    return [];
  }
}

export function saveQrAlertLocal(alert: QrMismatchAlert): QrMismatchAlert[] {
  const existing = readQrAlertsLocal();
  const next = [alert, ...existing.filter((a) => a.id !== alert.id)].slice(0, 200);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(QR_ALERTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export async function fetchQrAlertsDb(): Promise<QrMismatchAlert[]> {
  const local = readQrAlertsLocal();
  if (qrAlertsTableAvailable === false) return local;

  const res = await supabase
    .from('qr_alerts')
    .select('*')
    .order('created_at', {ascending: false})
    .limit(100);
  if (res.error) {
    if (isMissingTableError(res.error)) {
      qrAlertsTableAvailable = false;
    } else {
      console.error('[WAFR DB] Failed reading qr_alerts:', res.error);
    }
    return local;
  }
  qrAlertsTableAvailable = true;
  const rows = (res.data || []) as Record<string, unknown>[];
  const remote: QrMismatchAlert[] = rows.map((r) => ({
    id: String(r.id || `qra-${Date.now()}`),
    merchantId: String(r.cafe_id || r.merchant_id || ''),
    merchantName: String(r.merchant_name || 'نشاط تجاري'),
    originalBranchName: String(r.original_branch_name || 'الفرع الأول'),
    scannedBranchParam: r.scanned_branch_param ? String(r.scanned_branch_param) : undefined,
    customerId: r.customer_id ? String(r.customer_id) : undefined,
    customerName: r.customer_name ? String(r.customer_name) : undefined,
    customerPhone: r.customer_phone ? String(r.customer_phone) : undefined,
    reason: r.reason === 'outside_gps' ? 'outside_gps' : 'different_branch',
    distanceMeters: typeof r.distance_meters === 'number' ? r.distance_meters : undefined,
    latitude: typeof r.latitude === 'number' ? r.latitude : undefined,
    longitude: typeof r.longitude === 'number' ? r.longitude : undefined,
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
  const seen = new Set(remote.map((a) => a.id));
  return [...remote, ...local.filter((a) => !seen.has(a.id))];
}

export async function insertQrAlertDb(alert: QrMismatchAlert): Promise<void> {
  saveQrAlertLocal(alert);
  if (qrAlertsTableAvailable === false || !isValidUuid(alert.merchantId)) return;

  const res = await supabase.from('qr_alerts').insert({
    cafe_id: alert.merchantId,
    merchant_name: alert.merchantName,
    original_branch_name: alert.originalBranchName,
    scanned_branch_param: alert.scannedBranchParam || null,
    customer_id: isValidUuid(alert.customerId) ? alert.customerId : null,
    customer_name: alert.customerName || null,
    customer_phone: alert.customerPhone || null,
    reason: alert.reason,
    distance_meters: alert.distanceMeters ?? null,
    latitude: alert.latitude ?? null,
    longitude: alert.longitude ?? null,
    created_at: alert.createdAt,
  });
  if (res.error) {
    if (isMissingTableError(res.error)) {
      qrAlertsTableAvailable = false;
    } else {
      console.error('[WAFR DB] Failed inserting qr_alert:', res.error);
    }
  } else {
    qrAlertsTableAvailable = true;
  }
}

function recordCafeColumns(row: unknown): void {
  if (!row || typeof row !== 'object') return;
  const keys = Object.keys(row as Record<string, unknown>);
  if (keys.length === 0) return;
  if (!cafesColumnsCache) {
    cafesColumnsCache = new Set(keys);
  } else {
    keys.forEach((k) => {
      cafesColumnsCache!.add(k);
      missingCafeColumns.delete(k);
    });
  }
}

function isCafeColumnAllowed(col: string): boolean {
  if (missingCafeColumns.has(col)) return false;
  if (!cafesColumnsCache) return true;
  return cafesColumnsCache.has(col);
}

function extractMissingSchemaColumn(
  error: {code?: string; message?: string} | null | undefined
): string | null {
  if (!error) return null;
  const msg = error.message || '';
  if (error.code === 'PGRST204' || /Could not find the '[^']+' column/i.test(msg)) {
    const pgrstMatch = msg.match(/Could not find the '([^']+)' column/i);
    if (pgrstMatch?.[1]) return pgrstMatch[1];
  }
  if (error.code === '42703' || /column\s+.*does not exist/i.test(msg)) {
    const pgMatch = msg.match(
      /column\s+(?:[a-zA-Z0-9_]+\.)?"?([a-zA-Z0-9_]+)"?\s+does not exist/i
    );
    if (pgMatch?.[1]) return pgMatch[1];
  }
  return null;
}

function isMissingTableError(error: {code?: string; message?: string} | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    /could not find the table|does not exist/i.test(error.message || '')
  );
}

export async function fetchPublicCafesDb(): Promise<Merchant[]> {
  // Query actual remote columns safely (avoids 42703 when optional columns like `category` are absent)
  // and strip owner contact fields before returning public display records.
  const res = await supabase.from('cafes').select('*');
  if (res.error || !Array.isArray(res.data)) {
    if (res.error) {
      console.error('[WAFR DB] Failed to fetch public cafes:', res.error);
    }
    return [];
  }
  if (res.data.length > 0) {
    recordCafeColumns(res.data[0]);
  }
  return (res.data as DbCafeRow[]).map((row) => {
    const mapped = mapDbCafeToMerchant(row);
    return {
      ...mapped,
      ownerName: undefined,
      ownerPhone: undefined,
      contactName: 'إدارة النشاط التجاري',
    };
  });
}

export async function fetchAllFromSupabase(): Promise<HydratedSupabaseData> {
  const checkedAt = nowTimeShort();
  const cafesRes = await supabase.from('cafes').select('*');

  if (cafesRes.error) {
    const code = cafesRes.error.code || '';
    const needsGrants = code === '42501' || /permission denied/i.test(cafesRes.error.message || '');
    return {
      connection: {
        status: 'error',
        code,
        needsGrants,
        lastCheckedAt: checkedAt,
        message: needsGrants
          ? 'تعذر مزامنة البيانات حالياً بسبب صلاحيات الوصول. يرجى التواصل مع مدير النظام.'
          : 'تعذر الاتصال بالخادم حالياً، يرجى المحاولة مرة أخرى.',
      },
      cafesEmpty: false,
      merchants: [],
      customers: [],
      claimCodes: [],
      vouchers: [],
      vouchersLoaded: false,
      transactions: [],
      rewards: [],
    };
  }

  const cafeRows = (cafesRes.data || []) as DbCafeRow[];
  if (cafeRows.length > 0) {
    recordCafeColumns(cafeRows[0]);
  }
  const merchants = cafeRows.map(mapDbCafeToMerchant);
  const merchantsById = new Map(merchants.map((m) => [m.id, m]));

  // Load dependent tables concurrently; skip `rewards` table once detected absent
  const [customersRes, claimCodesRes, initialVouchersRes, txRes, rewardsRes] = await Promise.all([
    supabase.from('customers').select('*'),
    supabase.from('claim_codes').select('*'),
    supabase.from('vouchers').select('*').order('created_at', {ascending: false}),
    supabase.from('transactions').select('*'),
    rewardsTableAvailable === false
      ? Promise.resolve({data: null, error: null})
      : supabase.from('rewards').select('*'),
  ]);
  const vouchersRes =
    initialVouchersRes.error &&
    (initialVouchersRes.error.code === '42703' || initialVouchersRes.error.code === 'PGRST204')
      ? await supabase.from('vouchers').select('*')
      : initialVouchersRes;

  const customers = ((customersRes.data || []) as DbCustomerRow[]).map(mapDbCustomerToProfile);
  const customersById = new Map(customers.map((c) => [c.id, c]));
  const customerCountByCafe = new Map<string, number>();
  customers.forEach((c) => {
    if (!c.cafeId) return;
    customerCountByCafe.set(c.cafeId, (customerCountByCafe.get(c.cafeId) || 0) + 1);
  });
  merchants.forEach((m) => {
    m.activeMembers = customerCountByCafe.get(m.id) ?? 0;
  });

  const claimCodes = ((claimCodesRes.data || []) as DbClaimCodeRow[]).map((r) =>
    mapDbClaimCode(r, merchantsById, customersById)
  );
  if (vouchersRes.error) {
    console.warn('[WAFR DB] Failed reading vouchers table:', {
      code: vouchersRes.error.code,
      message: vouchersRes.error.message,
      details: vouchersRes.error.details,
      hint: vouchersRes.error.hint,
    });
  }
  const vouchers = ((vouchersRes.data || []) as DbVoucherRow[])
    .map((r) => mapDbVoucher(r, merchantsById))
    .sort(compareVouchersNewestFirst);
  const transactions = ((txRes.data || []) as DbTransactionRow[]).map((r) =>
    mapDbTransaction(r, merchantsById, customersById)
  );

  // Hydrate per-business rewards: merge `rewards` table rows with JSON fallback so nothing is lost across environments
  const rewardsById = new Map<string, RewardItem>();
  if (rewardsTableAvailable !== false && !rewardsRes.error && Array.isArray(rewardsRes.data)) {
    rewardsTableAvailable = true;
    (rewardsRes.data as DbRewardRow[]).forEach((row) => {
      const normalized = mapDbRewardToItem(row, merchantsById);
      if (normalized && normalized.merchantId) {
        rewardsById.set(normalized.id, normalized);
      }
    });
  } else if (rewardsRes.error) {
    if (isMissingTableError(rewardsRes.error)) {
      rewardsTableAvailable = false;
    } else {
      console.error('[WAFR DB] Failed reading rewards table, using JSON fallback:', rewardsRes.error);
    }
  }

  cafeRows.forEach((cafeRow) => {
    const jsonList = parseRewardsJson(cafeRow.rewards_catalog, cafeRow.id, merchantsById);
    if (jsonList.length > 0) {
      jsonList.forEach((item) => {
        if (!rewardsById.has(item.id)) {
          rewardsById.set(item.id, item);
        }
      });
      if (rewardsTableAvailable === false || rewardsRes.error) {
        saveRewardsLocalCache(cafeRow.id, jsonList);
      }
    } else {
      const cached = readRewardsLocalCache(cafeRow.id, merchantsById);
      cached.forEach((item) => {
        if (!rewardsById.has(item.id)) {
          rewardsById.set(item.id, item);
        }
      });
    }
  });

  const rewards = Array.from(rewardsById.values());

  return {
    connection: {
      status: 'connected',
      cafesCount: merchants.length,
      lastCheckedAt: checkedAt,
      message:
        merchants.length === 0
          ? 'متصل بقاعدة البيانات بنجاح (لا توجد أنشطة تجارية مسجّلة حالياً)'
          : `متصل بقاعدة البيانات بنجاح · ${merchants.length} أنشطة تجارية متزامنة`,
    },
    cafesEmpty: merchants.length === 0,
    merchants,
    customers,
    claimCodes,
    vouchers,
    vouchersLoaded: !vouchersRes.error,
    transactions,
    rewards,
  };
}

const REWARDS_STORAGE_PREFIX = 'wafr_rewards_catalog_v1:';

export function normalizeArabicDigits(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

export function normalizePositiveInt(raw: unknown, fallback = 0): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return fallback;
    const floored = Math.floor(raw);
    return floored >= 1 ? floored : fallback;
  }
  if (typeof raw === 'string') {
    const cleaned = normalizeArabicDigits(raw).replace(/[,\s٬،]+/g, '').trim();
    if (!cleaned) return fallback;
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) return fallback;
    const floored = Math.floor(parsed);
    return floored >= 1 ? floored : fallback;
  }
  return fallback;
}

function normalizeBooleanDefaultTrue(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw !== 0;
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase();
    if (lower === 'false' || lower === '0' || lower === 'no' || lower === 'off') {
      return false;
    }
    if (lower === 'true' || lower === '1' || lower === 'yes' || lower === 'on') {
      return true;
    }
  }
  return true;
}

function normalizeEntityId(raw: unknown): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function getRewardBusinessId(
  raw: Partial<RewardItem> | Record<string, unknown> | null | undefined
): string {
  if (!raw || typeof raw !== 'object') return '';
  const record = raw as Record<string, unknown>;
  const candidates = [
    record.businessId,
    record.business_id,
    record.merchantId,
    record.cafe_id,
    record.cafeId,
    record.merchant_id,
  ];
  for (const candidate of candidates) {
    const cleaned = String(candidate ?? '').trim();
    if (cleaned) return cleaned;
  }
  return '';
}

export function rewardBelongsToCafe(
  reward: RewardItem | null | undefined,
  cafeId?: string | null,
  merchantNameFallback?: string | null
): boolean {
  const targetId = normalizeEntityId(cafeId);
  if (!reward || !targetId) return false;

  const rewardBizId = normalizeEntityId(getRewardBusinessId(reward));
  if (rewardBizId) {
    return rewardBizId === targetId;
  }

  // Safe fallback ONLY when a legacy/cached reward has an empty businessId/merchantId/cafe_id
  const targetName = String(merchantNameFallback || '').trim().toLowerCase();
  const rewardName = String(reward.merchantName || '').trim().toLowerCase();
  return Boolean(targetName && rewardName && rewardName === targetName);
}

export function isRewardActive(reward: Pick<RewardItem, 'isActive'> | null | undefined): boolean {
  return Boolean(reward) && reward?.isActive !== false;
}

export type RewardSourceTag = 'catalog' | 'primary';

export interface MergedRewardEntry {
  reward: RewardItem;
  source: RewardSourceTag;
}

export interface UnifiedCafeRewardsResult {
  rawCount: number;
  matchedBusinessRewards: RewardItem[];
  activeRewards: RewardItem[];
  catalogRewards: RewardItem[];
  primaryReward: RewardItem | null;
  mergedEntries: MergedRewardEntry[];
  mergedRewards: RewardItem[];
  unifiedRewards: RewardItem[];
  unifiedAllRewards: RewardItem[];
  sourceById: Record<string, RewardSourceTag>;
  catalogCount: number;
  primaryCount: number;
  mergedCount: number;
  droppedCafeMismatch: number;
  droppedInactive: number;
  droppedDuplicate: number;
  primaryGoalReward: RewardItem | null;
  hasMerchantPrimaryGoal: boolean;
}

export function normalizeRewardTitleForDedupe(raw?: string | null): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Single unified reward selector shared between the customer wallet "الهدف القادم" card,
 * the "المكافآت و QR" tab, and the "مكافآت وقسائم" screen.
 * - Never drops a reward due to empty/null or non-matching branchId as long as business matches and isActive !== false.
 * - Never lets the business primary reward replace or block the multi-reward catalog.
 * - Merges catalog + primary deduplicated by `id` OR normalized `title`, tracking drop counts transparently.
 */
export function getUnifiedCafeRewards(
  allRewards: RewardItem[],
  cafe: Pick<Merchant, 'id' | 'name' | 'rewardTitle' | 'rewardImageUrl'>,
  primaryTargetPoints = 500
): UnifiedCafeRewardsResult {
  const safeAll = Array.isArray(allRewards) ? allRewards : [];
  const rawCount = safeAll.length;
  const matchedBusinessRewards = safeAll.filter((r) =>
    rewardBelongsToCafe(r, cafe.id, cafe.name)
  );
  const droppedCafeMismatch = Math.max(0, rawCount - matchedBusinessRewards.length);
  const activeRewards = matchedBusinessRewards.filter(isRewardActive);
  const droppedInactive = Math.max(0, matchedBusinessRewards.length - activeRewards.length);

  const primaryId = `primary-goal:${cafe.id}`;
  const primaryTitle = String(cafe.rewardTitle || '').trim();
  const primaryTitleKey = normalizeRewardTitleForDedupe(primaryTitle);

  // Normalize all explicit primary records (supports MULTIPLE primary rewards per business!)
  const hasExplicitPrimaryFlag = matchedBusinessRewards.some(
    (r) =>
      r.isPrimary === true ||
      String(r.id || '').trim().toLowerCase() === primaryId.toLowerCase()
  );

  const normalizedBusinessRewards: RewardItem[] = matchedBusinessRewards.map((r) => {
    const idLower = String(r.id || '').trim().toLowerCase();
    const isLegacyTitleMatch =
      !hasExplicitPrimaryFlag &&
      Boolean(primaryTitleKey) &&
      normalizeRewardTitleForDedupe(r.title) === primaryTitleKey;
    const markedPrimary = r.isPrimary === true || idLower === primaryId.toLowerCase() || isLegacyTitleMatch;
    if (!markedPrimary) return r;
    return {
      ...r,
      isPrimary: true,
      imageUrl: r.imageUrl || cafe.rewardImageUrl,
    };
  });

  // Synthesize legacy primary reward ONLY when cafes.reward_name is non-empty
  // and no persisted reward is marked primary or matches its title.
  const explicitPrimaryMatches = normalizedBusinessRewards.filter((r) => r.isPrimary === true);
  const synthesizedPrimary: RewardItem | null =
    explicitPrimaryMatches.length === 0 && primaryTitle.length > 0
      ? {
          id: primaryId,
          merchantId: cafe.id,
          businessId: cafe.id,
          branchId: null,
          merchantName: cafe.name,
          title: primaryTitle,
          description: `مكافأتك الأساسية داخل ${cafe.name} عند جمع ${primaryTargetPoints.toLocaleString('en-US')} نقطة.`,
          category: 'أخرى',
          rewardMode: 'points',
          pointsCost: primaryTargetPoints,
          valueIqd: 5000,
          stockLeft: 99,
          validDays: 30,
          isActive: true,
          isPrimary: true,
          imageUrl: cafe.rewardImageUrl,
        }
      : null;

  const allPrimaryRewards = synthesizedPrimary
    ? [synthesizedPrimary, ...explicitPrimaryMatches]
    : explicitPrimaryMatches;
  const primaryReward: RewardItem | null = allPrimaryRewards[0] ?? null;
  const hasMerchantPrimaryGoal = allPrimaryRewards.length > 0;

  // Build unified ALL rewards list for merchant/admin management (keeps inactive items visible, all primaries first)
  const allMergedById = new Map<string, RewardItem>();
  const allSeenTitles = new Set<string>();
  const appendToAll = (reward: RewardItem) => {
    const idKey = String(reward.id || '').trim().toLowerCase();
    const titleKey = normalizeRewardTitleForDedupe(reward.title);
    if (!idKey) return;
    if (allMergedById.has(idKey) || (titleKey && allSeenTitles.has(titleKey))) return;
    allMergedById.set(idKey, reward);
    if (titleKey) allSeenTitles.add(titleKey);
  };
  allPrimaryRewards.forEach(appendToAll);
  normalizedBusinessRewards.forEach(appendToAll);
  const unifiedAllRewards = Array.from(allMergedById.values());

  // Build active customer-facing unified list (ALL active primaries first, then active catalog rewards)
  const mergedById = new Map<string, MergedRewardEntry>();
  const seenTitles = new Set<string>();
  const catalogRewards: RewardItem[] = [];
  let droppedDuplicate = 0;

  allPrimaryRewards.filter(isRewardActive).forEach((reward) => {
    const idKey = String(reward.id || '').trim().toLowerCase();
    const titleKey = normalizeRewardTitleForDedupe(reward.title);
    if (!idKey) {
      droppedDuplicate += 1;
      return;
    }
    if (mergedById.has(idKey) || (titleKey && seenTitles.has(titleKey))) {
      droppedDuplicate += 1;
      return;
    }
    mergedById.set(idKey, {reward, source: 'primary'});
    if (titleKey) seenTitles.add(titleKey);
  });

  normalizedBusinessRewards.filter(isRewardActive).forEach((reward) => {
    const idKey = String(reward.id || '').trim().toLowerCase();
    const titleKey = normalizeRewardTitleForDedupe(reward.title);
    if (!idKey) {
      droppedDuplicate += 1;
      return;
    }
    if (mergedById.has(idKey) || (titleKey && seenTitles.has(titleKey))) {
      if (!reward.isPrimary) {
        droppedDuplicate += 1;
      }
      return;
    }
    const source: RewardSourceTag = reward.isPrimary ? 'primary' : 'catalog';
    mergedById.set(idKey, {reward, source});
    if (titleKey) seenTitles.add(titleKey);
    if (source === 'catalog') catalogRewards.push(reward);
  });

  const mergedEntries = Array.from(mergedById.values());
  const mergedRewards = mergedEntries.map((entry) => entry.reward);
  const sourceById: Record<string, RewardSourceTag> = {};
  let catalogCount = 0;
  let primaryCount = 0;
  mergedEntries.forEach(({reward, source}) => {
    sourceById[reward.id] = source;
    if (source === 'primary' || reward.isPrimary) primaryCount += 1;
    else catalogCount += 1;
  });

  // Loyalty pass progress goal tracks the first active primary reward, falling back to first active points reward
  const primaryGoalReward: RewardItem | null =
    mergedRewards.find((r) => r.isPrimary === true && (r.rewardMode || 'points') === 'points') ??
    mergedRewards.find((r) => r.isPrimary === true) ??
    mergedRewards.find((r) => (r.rewardMode || 'points') === 'points') ??
    null;

  return {
    rawCount,
    matchedBusinessRewards,
    activeRewards,
    catalogRewards,
    primaryReward,
    mergedEntries,
    mergedRewards,
    unifiedRewards: mergedRewards,
    unifiedAllRewards,
    sourceById,
    catalogCount,
    primaryCount,
    mergedCount: mergedEntries.length,
    droppedCafeMismatch,
    droppedInactive,
    droppedDuplicate,
    primaryGoalReward,
    hasMerchantPrimaryGoal,
  };
}

function normalizeRewardMode(raw?: string | null): RewardMode {
  const val = String(raw || '').trim().toLowerCase();
  return val === 'voucher' || val === 'stamp' || val === 'stamps' ? 'voucher' : 'points';
}

function normalizeRewardCategory(raw?: string | null): RewardItem['category'] {
  const cleaned = String(raw ?? '').trim();
  if (!cleaned || cleaned === 'الكل' || cleaned.toLowerCase() === 'all') {
    return 'أخرى';
  }
  return cleaned;
}

export function normalizeRewardItem(
  raw: unknown,
  fallbackCafeId?: string,
  merchantsById?: Map<string, Merchant>
): RewardItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const merchantId = getRewardBusinessId(row) || String(fallbackCafeId || '').trim();
  if (!merchantId) return null;

  const merchant = merchantsById?.get(merchantId);
  const title =
    String(row.title ?? row.name ?? row.reward_title ?? row.reward_name ?? '').trim() ||
    'مكافأة خاصة';
  const mode = normalizeRewardMode(
    String(row.rewardMode ?? row.reward_mode ?? row.reward_type ?? row.type ?? 'points')
  );
  const rawPoints = normalizePositiveInt(
    row.pointsCost ?? row.points_cost ?? row.points ?? row.required_points,
    0
  );
  const rawStamps = normalizePositiveInt(
    row.stampsCost ?? row.stamps_cost ?? row.stamps ?? row.required_stamps,
    0
  );
  const rawBranch = row.branchId ?? row.branch_id;
  const branchId =
    typeof rawBranch === 'string' && rawBranch.trim() ? rawBranch.trim() : null;
  const rawIsActive =
    row.isActive !== undefined
      ? row.isActive
      : row.is_active !== undefined
        ? row.is_active
        : row.active !== undefined
          ? row.active
          : row.enabled;
  const rawVoucherLabel = row.voucherLabel ?? row.voucher_label;
  const rawImage = row.imageUrl ?? row.image_url ?? row.image;
  const imageUrl =
    typeof rawImage === 'string' && rawImage.trim()
      ? rawImage.trim()
      : getPresetImageForRewardTitle(title) || undefined;
  const rawStock = normalizePositiveInt(row.stockLeft ?? row.stock_left ?? row.stock, 99);
  const rawValidDays = normalizePositiveInt(row.validDays ?? row.valid_days, 30);
  const explicitValueIqd = normalizePositiveInt(row.valueIqd ?? row.value_iqd ?? row.value, 0);
  const rawValueIqd =
    explicitValueIqd > 0
      ? explicitValueIqd
      : mode === 'points' && rawPoints > 0
        ? rawPoints * POINT_VALUE_IQD
        : 0;
  const rawDesc = String(row.description ?? row.desc ?? '').trim();

  const rawIsPrimary = row.isPrimary ?? row.is_primary;
  const resolvedId = String(row.id || `rew-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const isPrimary =
    rawIsPrimary === true ||
    rawIsPrimary === 'true' ||
    resolvedId.toLowerCase().startsWith('primary-goal:');

  return {
    id: resolvedId,
    merchantId,
    businessId: merchantId,
    branchId,
    merchantName: String(row.merchantName || merchant?.name || 'نشاط تجاري شريك'),
    title,
    description:
      rawDesc || `مكافأة خاصة من ${merchant?.name || 'النشاط التجاري'} قابلة للاستبدال الفوري.`,
    category: normalizeRewardCategory(typeof row.category === 'string' ? row.category : ''),
    rewardMode: mode,
    pointsCost: mode === 'points' ? rawPoints : 0,
    stampsCost: mode === 'voucher' && rawStamps > 0 ? rawStamps : undefined,
    voucherLabel:
      mode === 'voucher' && typeof rawVoucherLabel === 'string' && rawVoucherLabel.trim()
        ? rawVoucherLabel.trim()
        : undefined,
    valueIqd: rawValueIqd,
    stockLeft: rawStock,
    validDays: rawValidDays,
    isActive: normalizeBooleanDefaultTrue(rawIsActive),
    isPrimary: isPrimary ? true : undefined,
    imageUrl,
  };
}

export function mapDbRewardToItem(
  row: DbRewardRow,
  merchantsById: Map<string, Merchant>
): RewardItem {
  return (
    normalizeRewardItem(row, String(row.cafe_id || row.business_id || ''), merchantsById) || {
      id: String(row.id),
      merchantId: String(row.cafe_id || row.business_id || ''),
      businessId: String(row.cafe_id || row.business_id || ''),
      branchId: null,
      merchantName: 'نشاط تجاري شريك',
      title: row.title?.trim() || row.name?.trim() || 'مكافأة خاصة',
      description: row.description?.trim() || '',
      category: normalizeRewardCategory(row.category),
      rewardMode: normalizeRewardMode(row.reward_mode || row.reward_type),
      pointsCost: normalizePositiveInt(row.points_cost, 0),
      valueIqd: normalizePositiveInt(
        row.value_iqd,
        normalizeRewardMode(row.reward_mode || row.reward_type) === 'points'
          ? normalizePositiveInt(row.points_cost, 0) * POINT_VALUE_IQD
          : 0
      ),
      stockLeft: normalizePositiveInt(row.stock_left, 99),
      validDays: normalizePositiveInt(row.valid_days, 30),
      isActive: normalizeBooleanDefaultTrue(row.is_active),
      imageUrl: row.image_url?.trim() || undefined,
    }
  );
}

function parseRewardsJson(
  raw: unknown,
  cafeId: string,
  merchantsById?: Map<string, Merchant>
): RewardItem[] {
  if (!raw) return [];
  const parsed =
    typeof raw === 'string'
      ? (() => {
          try {
            return JSON.parse(raw) as unknown;
          } catch {
            return [];
          }
        })()
      : raw;
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((item) => normalizeRewardItem(item, cafeId, merchantsById))
    .filter((item): item is RewardItem => Boolean(item));
}

export function readRewardsLocalCache(
  cafeId: string,
  merchantsById?: Map<string, Merchant>
): RewardItem[] {
  if (!cafeId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${REWARDS_STORAGE_PREFIX}${cafeId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeRewardItem(item, cafeId, merchantsById))
      .filter((item): item is RewardItem => Boolean(item));
  } catch {
    return [];
  }
}

export function saveRewardsLocalCache(cafeId: string, items: RewardItem[]): void {
  if (!cafeId || typeof window === 'undefined') return;
  try {
    const normalized = items
      .map((item) => normalizeRewardItem(item, cafeId))
      .filter((item): item is RewardItem => Boolean(item));
    window.localStorage.setItem(`${REWARDS_STORAGE_PREFIX}${cafeId}`, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export function removeRewardsLocalCache(cafeId: string): void {
  if (!cafeId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${REWARDS_STORAGE_PREFIX}${cafeId}`);
  } catch {
    // Ignore storage errors in restricted sandboxes
  }
}

export interface RewardsFetchDiagnostics {
  buildId: string;
  supabaseHost: string;
  sessionEmail: string;
  sessionMode: 'authenticated' | 'anon';
  tableStatus?: number;
  tableRawCount: number;
  tableMatchedCount: number;
  tableDroppedCafeMismatch: number;
  tableError?: string;
  anonRetryUsed: boolean;
  anonTableRawCount?: number;
  catalogStatus?: number;
  catalogShapeByCafe: Record<string, string>;
  catalogRowsMatched: number;
  catalogError?: string;
  cacheFallbackUsed: boolean;
  serverAuthoritative: boolean;
  fetchedAt: string;
}

export interface FetchRewardsResult {
  rewards: RewardItem[];
  authoritativeCafeIds: string[];
  serverCheckedCafeIds: string[];
  remoteSucceeded: boolean;
  tableRowsMatched: number;
  jsonRowsMatched: number;
  error?: string;
  tableError?: string;
  jsonError?: string;
  httpStatus?: number;
  diagnostics?: RewardsFetchDiagnostics;
}

function describeRewardsCatalogShape(raw: unknown): string {
  if (raw === null) return 'null';
  if (raw === undefined) return 'undefined';
  if (Array.isArray(raw)) return `array(${raw.length})`;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return 'string(empty)';
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) return `string(array:${parsed.length})`;
      return `string(${typeof parsed})`;
    } catch {
      return `string(invalid-json:${trimmed.length})`;
    }
  }
  if (typeof raw === 'object') return `object(${Object.keys(raw as Record<string, unknown>).length})`;
  return typeof raw;
}

function formatSupabaseOrHttpError(
  err: {code?: string; message?: string; details?: string; hint?: string} | null | undefined,
  status?: number
): string {
  const inferredStatus =
    typeof status === 'number' && status >= 400
      ? status
      : err?.code === 'PGRST205' || err?.code === 'PGRST125'
        ? 404
        : err?.code === '42703' || err?.code === 'PGRST204'
          ? 400
          : err?.code === '42501'
            ? 403
            : undefined;
  const parts: string[] = [];
  if (inferredStatus) parts.push(`HTTP ${inferredStatus}`);
  if (err?.code) parts.push(err.code);
  if (err?.message) parts.push(err.message);
  return parts.join(' — ') || 'خطأ غير معروف';
}

async function fetchRestJsonSafe(
  pathWithQuery: string,
  bearerToken?: string | null
): Promise<{data: unknown[] | null; status?: number; error?: string}> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    return {data: null, error: 'إعدادات الاتصال بالخادم غير مكتملة.'};
  }
  try {
    const token = bearerToken && bearerToken.trim() ? bearerToken.trim() : SUPABASE_PUBLISHABLE_KEY;
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${pathWithQuery}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      let detail = '';
      try {
        const errJson = (await response.json()) as {code?: string; message?: string};
        detail = [errJson?.code, errJson?.message].filter(Boolean).join(' — ');
      } catch {
        detail = await response.text().catch(() => '');
      }
      return {
        data: null,
        status: response.status,
        error: `HTTP ${response.status}${detail ? ` — ${detail.slice(0, 180)}` : ''}`,
      };
    }
    const json = (await response.json()) as unknown;
    return {
      data: Array.isArray(json) ? json : [],
      status: response.status,
    };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'تعذر الوصول للخادم (Network Error)',
    };
  }
}

export async function fetchRewardsForPublicCafesDb(
  cafeIds: string[],
  merchantsById?: Map<string, Merchant>,
  options?: {forceRemote?: boolean; bypassCache?: boolean}
): Promise<FetchRewardsResult> {
  const uniqueIds = Array.from(
    new Set(cafeIds.map((id) => String(id || '').trim()).filter(Boolean))
  );
  const fetchedAt = nowTimeShort();
  if (uniqueIds.length === 0) {
    return {
      rewards: [],
      authoritativeCafeIds: [],
      serverCheckedCafeIds: [],
      remoteSucceeded: false,
      tableRowsMatched: 0,
      jsonRowsMatched: 0,
    };
  }

  // Clear negative schema flags on explicit refresh/resync, but DO NOT wipe local cache before remote succeeds
  if (options?.forceRemote || options?.bypassCache) {
    if (rewardsTableAvailable === false) {
      rewardsTableAvailable = null;
    }
    missingCafeColumns.delete('rewards_catalog');
  }

  let sessionEmail = 'anon';
  let sessionMode: 'authenticated' | 'anon' = 'anon';
  let activeAccessToken: string | null = null;
  try {
    const {data: sess} = await supabase.auth.getSession();
    if (sess?.session?.access_token) {
      activeAccessToken = sess.session.access_token;
      sessionMode = 'authenticated';
      sessionEmail = sess.session.user?.email?.trim().toLowerCase() || 'authenticated';
    }
  } catch {
    sessionMode = 'anon';
    sessionEmail = 'anon';
  }

  const validUuids = uniqueIds.filter(isValidUuid);
  const validUuidSet = new Set(validUuids.map((id) => id.toLowerCase()));
  const byId = new Map<string, RewardItem>();
  const seenTitlesByCafe = new Map<string, Set<string>>();
  const remoteRewardsByCafe = new Map<string, RewardItem[]>();
  const authoritativeCafeSet = new Set<string>();
  const serverCheckedCafeSet = new Set<string>();
  const catalogShapeByCafe: Record<string, string> = {};
  let tableReadSucceeded = false;
  let jsonReadSucceeded = false;
  let tableStatus: number | undefined;
  let catalogStatus: number | undefined;
  let tableRawCount = 0;
  let tableRowsMatched = 0;
  let tableDroppedCafeMismatch = 0;
  let jsonRowsMatched = 0;
  let anonRetryUsed = false;
  let anonTableRawCount: number | undefined;
  let cacheFallbackUsed = false;
  let tableError: string | undefined;
  let jsonError: string | undefined;
  let tableSchemaError: string | undefined;
  let jsonSchemaError: string | undefined;
  let httpStatus: number | undefined;

  const pushRemoteReward = (item: RewardItem) => {
    const idKey = String(item.id || '').trim().toLowerCase();
    const cafeKey = normalizeEntityId(item.businessId || item.merchantId);
    const titleKey = normalizeRewardTitleForDedupe(item.title);
    if (!idKey || byId.has(idKey)) return;
    if (cafeKey && titleKey) {
      const seenSet = seenTitlesByCafe.get(cafeKey) || new Set<string>();
      if (seenSet.has(titleKey)) return;
      seenSet.add(titleKey);
      seenTitlesByCafe.set(cafeKey, seenSet);
    }
    byId.set(idKey, item);
    if (!cafeKey) return;
    const list = remoteRewardsByCafe.get(cafeKey) || [];
    if (!list.some((existing) => existing.id.trim().toLowerCase() === idKey)) {
      list.push(item);
      remoteRewardsByCafe.set(cafeKey, list);
    }
  };

  const ingestTableRows = (rows: DbRewardRow[]) => {
    tableRawCount = rows.length;
    rows.forEach((row) => {
      const record = row as unknown as Record<string, unknown>;
      const candidateKeys = [
        record.business_id,
        record.businessId,
        record.cafe_id,
        record.cafeId,
        record.merchant_id,
        record.merchantId,
      ]
        .map((val) => normalizeEntityId(val))
        .filter(Boolean);
      const matchedKey = candidateKeys.find((k) => validUuidSet.has(k));
      if (!matchedKey) {
        tableDroppedCafeMismatch += 1;
        return;
      }

      const canonicalCafeId =
        uniqueIds.find((id) => normalizeEntityId(id) === matchedKey) || matchedKey;
      const normalized = normalizeRewardItem(row, canonicalCafeId, merchantsById);
      if (!normalized) {
        tableDroppedCafeMismatch += 1;
        return;
      }

      const syncedReward: RewardItem = {
        ...normalized,
        merchantId: canonicalCafeId,
        businessId: canonicalCafeId,
      };
      pushRemoteReward(syncedReward);
      authoritativeCafeSet.add(matchedKey);
      serverCheckedCafeSet.add(matchedKey);
      tableRowsMatched += 1;
    });
  };

  const ingestJsonRows = (rows: Array<{id: string; rewards_catalog?: unknown}>) => {
    rows.forEach((row) => {
      const cafeId = String(row.id || '').trim();
      const bizKey = normalizeEntityId(cafeId);
      catalogShapeByCafe[cafeId] = describeRewardsCatalogShape(row.rewards_catalog);
      serverCheckedCafeSet.add(bizKey);
      const parsed = parseRewardsJson(row.rewards_catalog, cafeId, merchantsById);
      if (parsed.length > 0) {
        authoritativeCafeSet.add(bizKey);
        parsed.forEach((item) => {
          jsonRowsMatched += 1;
          const syncedItem: RewardItem = {
            ...item,
            merchantId: cafeId,
            businessId: cafeId,
          };
          pushRemoteReward(syncedItem);
        });
      }
    });
  };

  if (validUuids.length > 0) {
    const [tableRes, jsonRes] = await Promise.all([
      rewardsTableAvailable === false
        ? Promise.resolve({data: null, error: null, status: undefined})
        : supabase.from('rewards').select('*'),
      missingCafeColumns.has('rewards_catalog')
        ? Promise.resolve({data: null, error: null, status: undefined})
        : supabase.from('cafes').select('id, rewards_catalog').in('id', validUuids),
    ]);

    if (typeof tableRes.status === 'number') tableStatus = tableRes.status;
    if (typeof jsonRes.status === 'number') catalogStatus = jsonRes.status;

    if (rewardsTableAvailable !== false && !tableRes.error && Array.isArray(tableRes.data)) {
      rewardsTableAvailable = true;
      tableReadSucceeded = true;
      ingestTableRows(tableRes.data as DbRewardRow[]);
    } else if (tableRes.error) {
      if (typeof tableRes.status === 'number') httpStatus = tableRes.status;
      const formatted = formatSupabaseOrHttpError(tableRes.error, tableRes.status);
      if (isMissingTableError(tableRes.error)) {
        rewardsTableAvailable = false;
        tableSchemaError = formatted;
        if (!httpStatus) httpStatus = 404;
      } else {
        tableError = formatted;
        console.warn('[WAFR DB] Customer rewards table read failed:', tableError);
      }
    } else if (rewardsTableAvailable === false) {
      tableSchemaError = 'HTTP 404 — PGRST205 — جدول public.rewards غير موجود في قاعدة البيانات.';
      if (!httpStatus) httpStatus = 404;
    }

    if (jsonRes.error) {
      if (typeof jsonRes.status === 'number' && !httpStatus) httpStatus = jsonRes.status;
      const formatted = formatSupabaseOrHttpError(jsonRes.error, jsonRes.status);
      const missingCol = extractMissingSchemaColumn(jsonRes.error);
      if (missingCol === 'rewards_catalog') {
        missingCafeColumns.add('rewards_catalog');
        jsonSchemaError = formatted;
        if (!httpStatus) httpStatus = 400;
      } else {
        jsonError = formatted;
        console.warn('[WAFR DB] Customer cafes.rewards_catalog read failed:', jsonError);
      }
    } else if (Array.isArray(jsonRes.data)) {
      jsonReadSucceeded = true;
      ingestJsonRows(jsonRes.data as Array<{id: string; rewards_catalog?: unknown}>);
    } else if (missingCafeColumns.has('rewards_catalog')) {
      jsonSchemaError = 'HTTP 400 — 42703 — العمود cafes.rewards_catalog غير موجود في قاعدة البيانات.';
    }

    // If an authenticated customer JWT returned 0 rows cleanly on public.rewards, double-check anon key once to detect RLS role mismatch
    if (sessionMode === 'authenticated' && tableReadSucceeded && tableRawCount === 0) {
      anonRetryUsed = true;
      const anonCheck = await fetchRestJsonSafe('rewards?select=*', null);
      if (Array.isArray(anonCheck.data)) {
        anonTableRawCount = anonCheck.data.length;
        if (anonCheck.data.length > 0) {
          ingestTableRows(anonCheck.data as DbRewardRow[]);
        }
      }
    }

    // Safe fallback for mobile browsers when SDK call errored (skip pure missing-table/column errors)
    const shouldRetryViaRest =
      (Boolean(tableError) && !tableReadSucceeded) || (Boolean(jsonError) && !jsonReadSucceeded);
    if (shouldRetryViaRest) {
      let activeToken = activeAccessToken;
      if (activeToken && /401|JWT|PGRST301/i.test(`${tableError || ''} ${jsonError || ''}`)) {
        try {
          const refreshed = await supabase.auth.refreshSession();
          activeToken = refreshed.data?.session?.access_token ?? null;
        } catch {
          activeToken = null;
        }
      }

      if (tableError && !tableReadSucceeded) {
        const restTable = await fetchRestJsonSafe('rewards?select=*', activeToken);
        if (restTable.status) tableStatus = restTable.status;
        if (Array.isArray(restTable.data)) {
          tableReadSucceeded = true;
          tableError = undefined;
          rewardsTableAvailable = true;
          ingestTableRows(restTable.data as DbRewardRow[]);
        } else if (restTable.error) {
          anonRetryUsed = true;
          const anonTable = activeToken
            ? await fetchRestJsonSafe('rewards?select=*', null)
            : restTable;
          if (anonTable.status) tableStatus = anonTable.status;
          if (Array.isArray(anonTable.data)) {
            anonTableRawCount = anonTable.data.length;
            tableReadSucceeded = true;
            tableError = undefined;
            rewardsTableAvailable = true;
            ingestTableRows(anonTable.data as DbRewardRow[]);
          } else {
            tableError = anonTable.error || restTable.error;
            if (anonTable.status) httpStatus = anonTable.status;
          }
        }
      }

      if (jsonError && !jsonReadSucceeded) {
        const inClause = `(${validUuids.map((id) => encodeURIComponent(id)).join(',')})`;
        const restJson = await fetchRestJsonSafe(
          `cafes?select=id,rewards_catalog&id=in.${inClause}`,
          activeToken
        );
        if (restJson.status) catalogStatus = restJson.status;
        if (Array.isArray(restJson.data)) {
          jsonReadSucceeded = true;
          jsonError = undefined;
          ingestJsonRows(restJson.data as Array<{id: string; rewards_catalog?: unknown}>);
        } else if (restJson.error) {
          anonRetryUsed = true;
          const anonJson = activeToken
            ? await fetchRestJsonSafe(`cafes?select=id,rewards_catalog&id=in.${inClause}`, null)
            : restJson;
          if (anonJson.status) catalogStatus = anonJson.status;
          if (Array.isArray(anonJson.data)) {
            jsonReadSucceeded = true;
            jsonError = undefined;
            ingestJsonRows(anonJson.data as Array<{id: string; rewards_catalog?: unknown}>);
          } else {
            jsonError = anonJson.error || restJson.error;
            if (!httpStatus && anonJson.status) httpStatus = anonJson.status;
          }
        }
      }
    }
  }

  // Server-authoritative cache sync: overwrite local cache ONLY when server returned valid rows cleanly
  remoteRewardsByCafe.forEach((items, bizKey) => {
    const matchedCafeId = uniqueIds.find((id) => normalizeEntityId(id) === bizKey) || bizKey;
    saveRewardsLocalCache(matchedCafeId, items);
  });

  // If BOTH remote sources responded cleanly with 0 rows for a cafe on bypassCache, treat server as authoritative (do NOT serve stale conflicting local cache)
  const bothRemoteHealthy = tableReadSucceeded && jsonReadSucceeded && !tableError && !jsonError;
  if (bothRemoteHealthy && options?.bypassCache) {
    uniqueIds.forEach((cafeId) => {
      const bizKey = normalizeEntityId(cafeId);
      if (!authoritativeCafeSet.has(bizKey)) {
        saveRewardsLocalCache(cafeId, []);
        serverCheckedCafeSet.add(bizKey);
      }
    });
  } else {
    // Fall back to local cache only when remote failed or had no authoritative data
    uniqueIds.forEach((cafeId) => {
      const bizKey = normalizeEntityId(cafeId);
      if (authoritativeCafeSet.has(bizKey)) {
        return;
      }
      if (bothRemoteHealthy && serverCheckedCafeSet.has(bizKey)) {
        return;
      }
      const cached = readRewardsLocalCache(cafeId, merchantsById);
      if (cached.length > 0) {
        cacheFallbackUsed = true;
        cached.forEach((item) => {
          pushRemoteReward(item);
        });
      }
    });
  }

  const remoteSucceeded = tableReadSucceeded || jsonReadSucceeded;
  const effectiveTableError = tableError || (!remoteSucceeded ? tableSchemaError : undefined);
  const effectiveJsonError = jsonError || (!remoteSucceeded ? jsonSchemaError : undefined);

  const combinedErrors = [
    effectiveTableError ? `rewards: ${effectiveTableError}` : '',
    effectiveJsonError ? `catalog: ${effectiveJsonError}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const diagnostics: RewardsFetchDiagnostics = {
    buildId: WAFR_BUILD_ID,
    supabaseHost: SUPABASE_HOST,
    sessionEmail,
    sessionMode,
    tableStatus,
    tableRawCount,
    tableMatchedCount: tableRowsMatched,
    tableDroppedCafeMismatch,
    tableError: effectiveTableError,
    anonRetryUsed,
    anonTableRawCount,
    catalogStatus,
    catalogShapeByCafe,
    catalogRowsMatched: jsonRowsMatched,
    catalogError: effectiveJsonError,
    cacheFallbackUsed,
    serverAuthoritative: bothRemoteHealthy || authoritativeCafeSet.size > 0,
    fetchedAt,
  };

  if (import.meta.env.DEV) {
    console.debug('[WAFR Rewards Fetch Diagnostics]', diagnostics);
  }

  return {
    rewards: Array.from(byId.values()),
    authoritativeCafeIds: Array.from(authoritativeCafeSet),
    serverCheckedCafeIds: Array.from(serverCheckedCafeSet),
    remoteSucceeded,
    tableRowsMatched,
    jsonRowsMatched,
    error: combinedErrors || undefined,
    tableError: effectiveTableError,
    jsonError: effectiveJsonError,
    httpStatus,
    diagnostics,
  };
}

async function syncRewardsJsonToCafeDb(
  cafeId: string,
  items: RewardItem[]
): Promise<{ok: boolean; columnMissing?: boolean; error?: string}> {
  if (!isValidUuid(cafeId)) return {ok: false, columnMissing: true};
  if (missingCafeColumns.has('rewards_catalog')) {
    return {ok: false, columnMissing: true};
  }
  try {
    const existing = await supabase
      .from('cafes')
      .select('rewards_catalog')
      .eq('id', cafeId)
      .maybeSingle();
    if (existing.error) {
      const missingCol = extractMissingSchemaColumn(existing.error);
      if (missingCol === 'rewards_catalog') {
        missingCafeColumns.add('rewards_catalog');
        return {ok: false, columnMissing: true};
      }
      return {ok: false, error: existing.error.message};
    }
    const {error} = await supabase
      .from('cafes')
      .update({rewards_catalog: items})
      .eq('id', cafeId);
    if (error) {
      console.error('[WAFR DB] Failed to sync rewards_catalog JSON:', error);
      return {ok: false, error: error.message};
    }
    return {ok: true};
  } catch (err) {
    console.error('[WAFR DB] Exception syncing rewards_catalog JSON:', err);
    return {ok: false, error: err instanceof Error ? err.message : 'خطأ غير متوقع أثناء الحفظ'};
  }
}

export async function saveRewardToSupabaseDb(
  mode: 'create' | 'update',
  reward: RewardItem,
  allCafeRewardsAfterChange: RewardItem[]
): Promise<{persistedId: string; syncedRemote: boolean; error?: string; syncWarning?: string}> {
  const normalizedReward = normalizeRewardItem(reward, reward.merchantId) || reward;
  const normalizedCafeRewards = allCafeRewardsAfterChange
    .map((item) => normalizeRewardItem(item, normalizedReward.merchantId))
    .filter((item): item is RewardItem => Boolean(item));

  if (!isValidUuid(normalizedReward.merchantId)) {
    saveRewardsLocalCache(normalizedReward.merchantId, normalizedCafeRewards);
    return {persistedId: normalizedReward.id, syncedRemote: false};
  }

  const basePayload: Record<string, unknown> = {
    cafe_id: normalizedReward.merchantId,
    business_id: normalizedReward.businessId || normalizedReward.merchantId,
    branch_id: normalizedReward.branchId || null,
    title: normalizedReward.title,
    description: normalizedReward.description || null,
    category: normalizedReward.category,
    reward_mode: normalizedReward.rewardMode || 'points',
    points_cost: normalizedReward.rewardMode === 'voucher' ? 0 : normalizedReward.pointsCost,
    stamps_cost:
      normalizedReward.rewardMode === 'voucher' ? normalizedReward.stampsCost || null : null,
    voucher_label:
      normalizedReward.rewardMode === 'voucher' ? normalizedReward.voucherLabel || null : null,
    value_iqd: normalizedReward.valueIqd,
    image_url: normalizedReward.imageUrl || null,
    is_active: normalizedReward.isActive !== false,
    valid_days: normalizedReward.validDays,
    stock_left: normalizedReward.stockLeft,
  };

  // Skip columns already known absent on remote schema (business_id & branch_id default skipped only after first PGRST204)
  missingRewardColumns.forEach((col) => {
    delete basePayload[col];
  });

  let remoteTableError: string | undefined;

  if (rewardsTableAvailable !== false && rewardsTableWritable !== false) {
    const workingPayload: Record<string, unknown> = {...basePayload};
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        if (mode === 'create') {
          const res = await supabase
            .from('rewards')
            .insert(workingPayload)
            .select('*')
            .maybeSingle();
          if (!res.error && res.data) {
            rewardsTableAvailable = true;
            rewardsTableWritable = true;
            const persistedId = String((res.data as DbRewardRow).id);
            const updatedCache = normalizedCafeRewards.map((item) =>
              item.id === normalizedReward.id ? {...item, id: persistedId} : item
            );
            saveRewardsLocalCache(normalizedReward.merchantId, updatedCache);
            void syncRewardsJsonToCafeDb(normalizedReward.merchantId, updatedCache);
            return {persistedId, syncedRemote: true};
          }
          if (res.error) {
            if (isMissingTableError(res.error)) {
              rewardsTableAvailable = false;
              break;
            }
            const missingCol = extractMissingSchemaColumn(res.error);
            if (missingCol && missingCol !== 'cafe_id' && missingCol !== 'title') {
              missingRewardColumns.add(missingCol);
              delete workingPayload[missingCol];
              continue;
            }
            if (res.error.code === '42501') {
              rewardsTableWritable = false;
              remoteTableError = 'لا تملك صلاحية حفظ المكافآت في جدول rewards حالياً.';
              console.warn(
                '[WAFR DB] public.rewards insert denied (42501); using cafes.rewards_catalog fallback.'
              );
              break;
            }
            remoteTableError = 'تعذر حفظ المكافأة في قاعدة البيانات. يرجى المحاولة مرة أخرى.';
            console.error('[WAFR DB] Insert into rewards table failed, using fallback:', res.error);
            break;
          }
        } else if (isValidUuid(normalizedReward.id)) {
          const res = await supabase
            .from('rewards')
            .update(workingPayload)
            .eq('id', normalizedReward.id)
            .eq('cafe_id', normalizedReward.merchantId)
            .select('*')
            .maybeSingle();
          if (!res.error && res.data) {
            rewardsTableAvailable = true;
            rewardsTableWritable = true;
            saveRewardsLocalCache(normalizedReward.merchantId, normalizedCafeRewards);
            void syncRewardsJsonToCafeDb(normalizedReward.merchantId, normalizedCafeRewards);
            return {persistedId: String((res.data as DbRewardRow).id), syncedRemote: true};
          }
          if (res.error) {
            if (isMissingTableError(res.error)) {
              rewardsTableAvailable = false;
              break;
            }
            const missingCol = extractMissingSchemaColumn(res.error);
            if (missingCol && missingCol !== 'cafe_id' && missingCol !== 'title') {
              missingRewardColumns.add(missingCol);
              delete workingPayload[missingCol];
              continue;
            }
            if (res.error.code === '42501') {
              rewardsTableWritable = false;
              remoteTableError = 'لا تملك صلاحية تعديل المكافآت في جدول rewards حالياً.';
              console.warn(
                '[WAFR DB] public.rewards update denied (42501); using cafes.rewards_catalog fallback.'
              );
              break;
            }
            remoteTableError = 'تعذر تحديث المكافأة في قاعدة البيانات. يرجى المحاولة مرة أخرى.';
            console.error('[WAFR DB] Update in rewards table failed, using fallback:', res.error);
            break;
          }
          // Row not found in rewards table (maybe originally saved in JSON fallback)
          break;
        } else {
          break;
        }
      } catch (err) {
        remoteTableError = 'تعذر الاتصال بالخادم لحفظ المكافأة.';
        console.error('[WAFR DB] Unexpected rewards table error:', err);
        break;
      }
    }
  }

  const jsonRes = await syncRewardsJsonToCafeDb(normalizedReward.merchantId, normalizedCafeRewards);
  if (jsonRes.ok) {
    saveRewardsLocalCache(normalizedReward.merchantId, normalizedCafeRewards);
    return {persistedId: normalizedReward.id, syncedRemote: true};
  }

  // Only surface an error when there was an actual remote failure (not simply missing optional schema)
  if (remoteTableError || jsonRes.error) {
    return {
      persistedId: normalizedReward.id,
      syncedRemote: false,
      error:
        remoteTableError ||
        'تعذر حفظ المكافأة في قاعدة البيانات حالياً. يرجى المحاولة مرة أخرى.',
    };
  }

  // Schema lacks both `rewards` table and `cafes.rewards_catalog` column — keep saved locally and warn clearly
  saveRewardsLocalCache(normalizedReward.merchantId, normalizedCafeRewards);
  return {
    persistedId: normalizedReward.id,
    syncedRemote: false,
    syncWarning:
      'تم حفظ المكافأة محلياً على هذا الجهاز فقط لأن جدول public.rewards (PGRST205) والعمود cafes.rewards_catalog (42703) غير موجودين في Supabase، لذا لن تظهر تلقائياً على أجهزة الزبائن الأخرى حتى إضافتهما.',
  };
}

export async function deleteRewardFromSupabaseDb(
  cafeId: string,
  rewardId: string,
  remainingCafeRewards: RewardItem[]
): Promise<{ok: boolean; error?: string}> {
  saveRewardsLocalCache(cafeId, remainingCafeRewards);

  if (!isValidUuid(cafeId)) return {ok: true};

  let deleteError: string | undefined;
  if (rewardsTableAvailable !== false && rewardsTableWritable !== false && isValidUuid(rewardId)) {
    try {
      const res = await supabase
        .from('rewards')
        .delete()
        .eq('id', rewardId)
        .eq('cafe_id', cafeId);
      if (res.error) {
        if (isMissingTableError(res.error)) {
          rewardsTableAvailable = false;
        } else if (res.error.code === '42501') {
          rewardsTableWritable = false;
          deleteError = 'لا تملك صلاحية حذف هذه المكافأة من جدول rewards.';
          console.warn(
            '[WAFR DB] public.rewards delete denied (42501); using cafes.rewards_catalog fallback.'
          );
        } else {
          deleteError = 'تعذر حذف المكافأة من قاعدة البيانات.';
          console.error('[WAFR DB] Delete from rewards table failed, using fallback:', res.error);
        }
      } else {
        rewardsTableAvailable = true;
        rewardsTableWritable = true;
      }
    } catch (err) {
      deleteError = 'تعذر الاتصال بالخادم لحذف المكافأة.';
      console.error('[WAFR DB] Unexpected reward delete error:', err);
    }
  }

  const jsonRes = await syncRewardsJsonToCafeDb(cafeId, remainingCafeRewards);
  if (!jsonRes.ok && jsonRes.error && deleteError) {
    return {ok: false, error: deleteError};
  }
  return {ok: !deleteError || jsonRes.ok, error: deleteError && !jsonRes.ok ? deleteError : undefined};
}

export interface DbUserProfileRow {
  role?: string | null;
  cafe_id?: string | null;
  full_name?: string | null;
}

export function mapAuthErrorMessage(raw?: string | null): string {
  const text = (raw || '').toLowerCase();
  if (text.includes('invalid login credentials') || text.includes('invalid_credentials')) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (text.includes('email not confirmed')) {
    return 'لم يتم تأكيد البريد الإلكتروني لهذا الحساب بعد. يرجى مراجعة بريدك أو التواصل مع الإدارة.';
  }
  if (text.includes('too many requests') || text.includes('rate limit')) {
    return 'تم تجاوز عدد محاولات الدخول المسموح بها مؤقتاً. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
  }
  if (text.includes('network') || text.includes('fetch')) {
    return 'تعذر الاتصال بالخادم. تأكد من اتصال الإنترنت وحاول مرة أخرى.';
  }
  if (text.includes('user banned') || text.includes('disabled')) {
    return 'هذا الحساب موقوف حالياً. يرجى التواصل مع إدارة المنصة.';
  }
  return 'تعذر تسجيل الدخول حالياً. يرجى التحقق من البيانات والمحاولة مرة أخرى.';
}

export function mapCustomerAuthErrorMessage(
  raw?: string | null,
  mode: 'signin' | 'signup' = 'signin',
  meta?: {code?: string | null; status?: number | null}
): string {
  const text = `${meta?.code || ''} ${raw || ''}`.toLowerCase();
  const detailParts: string[] = [];
  if (typeof meta?.status === 'number' && meta.status > 0) detailParts.push(`HTTP ${meta.status}`);
  if (meta?.code) detailParts.push(meta.code);
  if (raw && raw.trim()) detailParts.push(raw.trim());
  const detailSuffix = detailParts.length > 0 ? ` (${detailParts.join(' — ')})` : '';

  if (text.includes('invalid login credentials') || text.includes('invalid_credentials')) {
    return `رقم الهاتف / البريد الإلكتروني أو كلمة المرور غير صحيحة.${detailSuffix}`;
  }
  if (text.includes('user already registered') || text.includes('already exists')) {
    return 'هذا الحساب مسجّل مسبقاً. يرجى تسجيل الدخول بدلاً من إنشاء حساب جديد.';
  }
  if (text.includes('password should be at least') || text.includes('weak password')) {
    return 'كلمة المرور غير مقبولة. يرجى تجربة كلمة مرور أخرى.';
  }
  if (text.includes('email not confirmed')) {
    return `يرجى تأكيد بريدك الإلكتروني أولاً عبر الرابط المرسل إليك، ثم تسجيل الدخول.${detailSuffix}`;
  }
  if (text.includes('invalid format') || text.includes('unable to validate email')) {
    return `يرجى إدخال بريد إلكتروني صحيح أو رقم هاتف عراقي مكون من 11 رقماً.${detailSuffix}`;
  }
  if (text.includes('too many requests') || text.includes('rate limit')) {
    return `تم تجاوز عدد المحاولات المسموح بها مؤقتاً. يرجى الانتظار قليلاً ثم المحاولة.${detailSuffix}`;
  }
  if (text.includes('invalid path specified in request url') || text.includes('pgrst125')) {
    return `خطأ في مسار رابط الاتصال بقاعدة البيانات.${detailSuffix}`;
  }
  if (text.includes('network') || text.includes('fetch')) {
    return `تعذر الاتصال بالخادم. تأكد من اتصال الإنترنت وحاول مرة أخرى.${detailSuffix}`;
  }
  if (text.includes('signups not allowed')) {
    return `إنشاء الحسابات الجديدة موقوف مؤقتاً. يرجى المحاولة لاحقاً.${detailSuffix}`;
  }
  return mode === 'signup'
    ? `تعذر إنشاء الحساب حالياً.${detailSuffix || ' يرجى التحقق من البيانات والمحاولة مرة أخرى.'}`
    : `تعذر تسجيل الدخول حالياً.${detailSuffix || ' يرجى التحقق من البيانات والمحاولة مرة أخرى.'}`;
}

export async function fetchUserProfileDb(
  userId: string,
  fallbackEmail?: string | null,
  accessToken?: string | null,
  options?: {silentNotFound?: boolean}
): Promise<{profile: AuthUserProfile | null; error: string | null}> {
  if (!isValidUuid(userId)) {
    console.error('[WAFR Auth] Invalid authenticated user id format:', userId);
    return {
      profile: null,
      error: 'تعذر التحقق من صلاحيات الحساب. يرجى تسجيل الدخول مرة أخرى.',
    };
  }

  let data: DbUserProfileRow | null = null;
  let error: {code?: string; message?: string; details?: string; hint?: string} | null = null;

  const queryPrimary = await supabase
    .from('user_profiles')
    .select('role, cafe_id, full_name')
    .eq('id', userId)
    .maybeSingle();

  data = (queryPrimary.data as DbUserProfileRow | null) ?? null;
  error = queryPrimary.error;

  // Retry without full_name if column does not exist in remote schema
  if (error && (error.code === '42703' || /full_name/i.test(error.message || ''))) {
    console.error('[WAFR Auth] Retrying user_profiles query without full_name:', error);
    const retryMinimal = await supabase
      .from('user_profiles')
      .select('role, cafe_id')
      .eq('id', userId)
      .maybeSingle();
    data = (retryMinimal.data as DbUserProfileRow | null) ?? null;
    error = retryMinimal.error;
  }

  // Fallback with explicit session JWT header (protects against iframe storage/session timing)
  if ((error || !data) && accessToken) {
    try {
      const restUrl = `${SUPABASE_URL}/rest/v1/user_profiles?id=eq.${encodeURIComponent(userId)}&select=role,cafe_id,full_name`;
      let resp = await fetch(restUrl, {
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      });
      if (!resp.ok && resp.status === 400) {
        const retryUrl = `${SUPABASE_URL}/rest/v1/user_profiles?id=eq.${encodeURIComponent(userId)}&select=role,cafe_id`;
        resp = await fetch(retryUrl, {
          headers: {
            apikey: SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
          },
        });
      }
      if (resp.ok) {
        const rows = (await resp.json()) as DbUserProfileRow[];
        if (Array.isArray(rows) && rows.length > 0) {
          data = rows[0];
          error = null;
        }
      } else {
        const bodyText = await resp.text().catch(() => '');
        console.error('[WAFR Auth] REST fallback user_profiles failed:', resp.status, bodyText);
      }
    } catch (restErr) {
      console.error('[WAFR Auth] REST fallback exception:', restErr);
    }
  }

  if (error) {
    console.error('[WAFR Auth] Failed to read user_profiles:', {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    return {
      profile: null,
      error: 'تعذر قراءة صلاحيات حسابك حالياً. يرجى التواصل مع إدارة المنصة.',
    };
  }

  if (!data) {
    if (!options?.silentNotFound) {
      console.error('[WAFR Auth] No matching row in user_profiles for user id:', userId);
    }
    return {
      profile: null,
      error: 'حسابك غير مفعّل أو لم تُحدّد له صلاحية بعد. يرجى التواصل مع إدارة المنصة.',
    };
  }

  const normalizedRole = String(data.role || '').trim().toLowerCase();
  if (normalizedRole !== 'admin' && normalizedRole !== 'owner' && normalizedRole !== 'staff') {
    console.error('[WAFR Auth] Unsupported role value in user_profiles:', data.role);
    return {
      profile: null,
      error: 'صلاحية هذا الحساب غير مدعومة. يرجى التواصل مع إدارة المنصة.',
    };
  }

  const cafeId = data.cafe_id && isValidUuid(String(data.cafe_id)) ? String(data.cafe_id) : null;
  if ((normalizedRole === 'owner' || normalizedRole === 'staff') && !cafeId) {
    console.error('[WAFR Auth] Missing valid cafe_id for role:', normalizedRole, 'user:', userId);
    return {
      profile: null,
      error: 'لم يتم ربط حسابك بنشاط تجاري بعد. يرجى التواصل مع إدارة المنصة.',
    };
  }

  return {
    profile: {
      id: userId,
      role: normalizedRole as UserRole,
      cafeId,
      fullName: data.full_name?.trim() || null,
      email: fallbackEmail?.trim() || null,
    },
    error: null,
  };
}

function sanitizeOwnerEmail(rawEmail?: string): string {
  const cleaned = (rawEmail || '').trim().toLowerCase();
  if (cleaned && cleaned.includes('@')) return cleaned;
  const suffix = Math.random().toString(36).slice(2, 8);
  return `cafe-${suffix}@wafr.iq`;
}

function appendUniqueSuffixToEmail(email: string): string {
  const atIndex = email.indexOf('@');
  const suffix = `${Date.now().toString(36).slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
  if (atIndex === -1) return `cafe-${suffix}@wafr.iq`;
  return `${email.slice(0, atIndex)}-${suffix}${email.slice(atIndex)}`;
}

function isUniqueEmailViolation(error: {code?: string; message?: string} | null): boolean {
  if (!error) return false;
  return (
    error.code === '23505' ||
    /duplicate key|unique constraint/i.test(error.message || '')
  );
}

// Helper for resilient inserts/updates if user's Supabase schema uses slightly smaller column sets
export async function insertCafeRow(
  payload: {
    name: string;
    owner_name?: string;
    contact_name?: string;
    owner_email: string;
    owner_phone?: string;
    city: string;
    reward_percentage: number;
    reward_name: string;
    reward_image_url?: string;
    logo_url?: string | null;
    birthday_reward_enabled: boolean;
    birthday_reward_name: string;
    plan_name?: string;
    plan_id?: string;
    branches?: number;
    monthly_price_iqd?: number;
    subscription_ends_at?: string;
    status?: string;
  },
  options?: {onDuplicate?: 'fetch_existing' | 'append_suffix'}
): Promise<{
  data: DbCafeRow | null;
  error: {code?: string; message: string} | null;
  reusedExisting?: boolean;
  usedEmail?: string;
}> {
  const trimmedName = payload.name.trim();
  if (!trimmedName) {
    return {data: null, error: {message: 'اسم النشاط التجاري مطلوب قبل الحفظ'}};
  }

  let ownerEmail = sanitizeOwnerEmail(payload.owner_email);
  const strategy = options?.onDuplicate ?? 'append_suffix';

  const attemptInsert = async (emailToUse: string) => {
    const cleanedCity = normalizeIraqiGovernorate(payload.city);
    const cleanedOwnerName = (payload.owner_name || payload.contact_name || '').trim();
    const insertPayload: Record<string, unknown> = {
      name: trimmedName,
      owner_email: emailToUse,
      reward_percentage: payload.reward_percentage,
      reward_name: payload.reward_name,
      reward_image_url: payload.reward_image_url || null,
      birthday_reward_enabled: payload.birthday_reward_enabled,
      birthday_reward_name: payload.birthday_reward_name,
    };

    const cleanedLogoUrl =
      typeof payload.logo_url === 'string' && payload.logo_url.trim()
        ? payload.logo_url.trim()
        : '';
    if (cleanedLogoUrl && isCafeColumnAllowed('logo_url')) {
      insertPayload.logo_url = cleanedLogoUrl;
    }

    if (cleanedCity) {
      const targetGovCol = CAFE_GOVERNORATE_COLUMNS.find((col) => isCafeColumnAllowed(col));
      if (targetGovCol) {
        insertPayload[targetGovCol] = cleanedCity;
      }
    }

    let attemptedOwnerCol: string | null = null;
    if (cleanedOwnerName) {
      const cachedOwnerCol = CAFE_OWNER_NAME_COLUMNS.find(
        (col) => cafesColumnsCache?.has(col) && !missingCafeColumns.has(col)
      );
      const targetOwnerCol =
        cachedOwnerCol || CAFE_OWNER_NAME_COLUMNS.find((col) => isCafeColumnAllowed(col)) || null;
      if (targetOwnerCol) {
        insertPayload[targetOwnerCol] = cleanedOwnerName;
        attemptedOwnerCol = targetOwnerCol;
      }
    }

    if (payload.owner_phone && isCafeColumnAllowed('owner_phone')) {
      insertPayload.owner_phone = payload.owner_phone;
    } else if (payload.owner_phone && isCafeColumnAllowed('phone')) {
      insertPayload.phone = payload.owner_phone;
    }

    if (payload.plan_name && isCafeColumnAllowed('plan_name')) {
      insertPayload.plan_name = payload.plan_name;
    }
    if (payload.plan_id && isCafeColumnAllowed('plan_id')) {
      insertPayload.plan_id = payload.plan_id;
    }
    if (payload.subscription_ends_at && isCafeColumnAllowed('subscription_ends_at')) {
      insertPayload.subscription_ends_at = payload.subscription_ends_at;
    }
    if (typeof payload.branches === 'number' && Number.isFinite(payload.branches) && isCafeColumnAllowed('branches')) {
      insertPayload.branches = Math.max(1, Math.floor(payload.branches));
    }
    if (
      typeof payload.monthly_price_iqd === 'number' &&
      Number.isFinite(payload.monthly_price_iqd) &&
      isCafeColumnAllowed('monthly_price_iqd')
    ) {
      insertPayload.monthly_price_iqd = Math.max(0, Math.round(payload.monthly_price_iqd));
    }
    if (payload.status && isCafeColumnAllowed('status')) {
      insertPayload.status = payload.status;
    }

    // Retry cleanly while stripping any optional column absent from the remote `cafes` schema cache
    for (let attempt = 0; attempt < 12; attempt++) {
      const res = await supabase.from('cafes').insert(insertPayload).select('*').single();
      if (!res.error && res.data) {
        const insertedRow = res.data as DbCafeRow;
        recordCafeColumns(insertedRow);
        if (cleanedOwnerName) {
          const persistedOwner = extractCafeOwnerName(insertedRow, insertedRow.id);
          if (!persistedOwner) {
            console.error(
              '[WAFR DB] No owner name column available on cafes table; keeping owner name locally.',
              {cafeId: insertedRow.id}
            );
            saveOwnerNameLocalCache(insertedRow.id, cleanedOwnerName);
          }
        }
        if (cleanedLogoUrl) {
          const persistedLogo =
            typeof insertedRow.logo_url === 'string' && insertedRow.logo_url.trim();
          if (!persistedLogo) {
            saveCafeLogoLocal(insertedRow.id, cleanedLogoUrl);
          }
        }
        return {data: insertedRow, error: null};
      }

      if (isUniqueEmailViolation(res.error)) {
        return {data: null, error: res.error};
      }

      const missingCol = extractMissingSchemaColumn(res.error);
      if (missingCol && Object.prototype.hasOwnProperty.call(insertPayload, missingCol)) {
        missingCafeColumns.add(missingCol);
        cafesColumnsCache?.delete(missingCol);
        delete insertPayload[missingCol];

        // If `city` was missing, fall back to any other known governorate column alias if available
        if (missingCol === 'city' && cleanedCity) {
          const aliasCol = CAFE_GOVERNORATE_COLUMNS.find(
            (col) => col !== 'city' && isCafeColumnAllowed(col) && cafesColumnsCache?.has(col)
          );
          if (aliasCol) {
            insertPayload[aliasCol] = cleanedCity;
          }
        }

        // If owner name column was missing, fall back to the next alias (owner_name -> contact_name -> manager_name -> owner_full_name)
        if (
          cleanedOwnerName &&
          (CAFE_OWNER_NAME_COLUMNS as readonly string[]).includes(missingCol)
        ) {
          const nextOwnerCol =
            CAFE_OWNER_NAME_COLUMNS.find(
              (col) => col !== missingCol && cafesColumnsCache?.has(col) && !missingCafeColumns.has(col)
            ) || CAFE_OWNER_NAME_COLUMNS.find((col) => isCafeColumnAllowed(col));
          if (nextOwnerCol) {
            insertPayload[nextOwnerCol] = cleanedOwnerName;
            attemptedOwnerCol = nextOwnerCol;
          } else {
            attemptedOwnerCol = null;
          }
        }
        continue;
      }

      console.error('[WAFR DB] Cafe insert failed:', res.error);
      return {data: null, error: res.error};
    }

    if (cleanedOwnerName && !attemptedOwnerCol) {
      console.error(
        '[WAFR DB] No owner name column available on cafes table; insert retry limit reached.'
      );
    }

    return {
      data: null,
      error: {code: 'PGRST204', message: 'Could not insert cafe with available schema columns'},
    };
  };

  let result = await attemptInsert(ownerEmail);
  if (!result.error && result.data) {
    return {...result, reusedExisting: false, usedEmail: ownerEmail};
  }

  if (isUniqueEmailViolation(result.error)) {
    if (strategy === 'fetch_existing') {
      const existing = await supabase
        .from('cafes')
        .select('*')
        .eq('owner_email', ownerEmail)
        .maybeSingle();
      if (!existing.error && existing.data) {
        return {
          data: existing.data as DbCafeRow,
          error: null,
          reusedExisting: true,
          usedEmail: ownerEmail,
        };
      }
    }

    // Automatically retry with a unique suffix so creation succeeds cleanly
    ownerEmail = appendUniqueSuffixToEmail(ownerEmail);
    result = await attemptInsert(ownerEmail);
    return {...result, reusedExisting: false, usedEmail: ownerEmail};
  }

  return {...result, usedEmail: ownerEmail};
}

export async function updateCafeRewardPercentageDb(cafeId: string, rewardPercentage: number) {
  return supabase
    .from('cafes')
    .update({reward_percentage: rewardPercentage})
    .eq('id', cafeId);
}

export async function updateCafeMerchantFieldsDb(
  cafeId: string,
  fields: {
    reward_name?: string;
    reward_image_url?: string | null;
    birthday_reward_enabled?: boolean;
    birthday_reward_name?: string;
  }
) {
  return supabase.from('cafes').update(fields).eq('id', cafeId);
}

export async function updateCafeSubscriptionDb(
  cafeId: string,
  fields: {
    status?: string;
    plan_name?: string;
    plan_id?: string;
    subscription_ends_at?: string;
    monthly_price_iqd?: number;
  }
) {
  const payload: Record<string, string | number> = {};
  if (fields.plan_name) {
    if (isCafeColumnAllowed('plan_name')) {
      payload.plan_name = fields.plan_name;
    } else if (isCafeColumnAllowed('plan_id')) {
      payload.plan_id = fields.plan_name;
    }
  }
  if (fields.plan_id && isCafeColumnAllowed('plan_id')) {
    payload.plan_id = fields.plan_id;
  }
  if (fields.subscription_ends_at && isCafeColumnAllowed('subscription_ends_at')) {
    payload.subscription_ends_at = fields.subscription_ends_at;
  }
  if (
    typeof fields.monthly_price_iqd === 'number' &&
    Number.isFinite(fields.monthly_price_iqd) &&
    isCafeColumnAllowed('monthly_price_iqd')
  ) {
    payload.monthly_price_iqd = Math.max(0, Math.round(fields.monthly_price_iqd));
  }
  if (fields.status && isCafeColumnAllowed('status')) {
    payload.status = fields.status;
  }

  // Strip any missing optional columns (e.g., `status`, `plan_id`) and retry cleanly
  for (let attempt = 0; attempt < 5; attempt++) {
    if (Object.keys(payload).length === 0) {
      return {data: null, error: null, count: null, status: 200, statusText: 'OK'};
    }

    const res = await supabase.from('cafes').update(payload).eq('id', cafeId);
    if (!res.error) return res;

    const missingCol = extractMissingSchemaColumn(res.error);
    if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
      missingCafeColumns.add(missingCol);
      cafesColumnsCache?.delete(missingCol);
      delete payload[missingCol];

      // Fall back from plan_name to plan_id if only plan_id exists
      if (missingCol === 'plan_name' && fields.plan_name && isCafeColumnAllowed('plan_id')) {
        payload.plan_id = fields.plan_name;
      }
      continue;
    }

    console.error('[WAFR DB] Subscription update failed:', res.error);
    return res;
  }

  return {data: null, error: null, count: null, status: 200, statusText: 'OK'};
}

function formatCafeUpdateErrorForAdmin(error: {
  code?: string;
  message?: string;
  details?: string | null;
  hint?: string | null;
}): string {
  const code = error.code || '';
  const msg = error.message || '';
  if (code === '42501' || /permission denied|row-level security|policy/i.test(msg)) {
    return `تم رفض التعديل بسبب صلاحيات قاعدة البيانات (رمز: ${code || '42501'}). تأكد من تفعيل صلاحية التعديل للمدير العام.`;
  }
  if (code === 'RLS_OR_NO_ROWS') {
    return 'لم يُحدَّث أي سجل للنشاط التجاري. يرجى التأكد من صلاحية التعديل لهذا الحساب أو وجود النشاط في قاعدة البيانات.';
  }
  if (code === 'NOT_FOUND') {
    return 'لم يتم العثور على سجل هذا النشاط التجاري في قاعدة البيانات.';
  }
  if (code === '23505' || /duplicate key|unique/i.test(msg)) {
    return 'توجد قيمة مكررة تتعارض مع التعديل المطلوب (مثل رقم هاتف أو بريد مستخدم مسبقاً).';
  }
  if (code === '22P02' || /invalid input syntax/i.test(msg)) {
    return `أحد الحقول المدخلة بصيغة غير صالحة (${msg}).`;
  }
  if (code === 'PGRST204' || code === '42703') {
    return `أحد الحقول غير متطابق مع أعمدة البيانات الحالية (${msg}).`;
  }
  if (/fetch|network/i.test(msg)) {
    return 'تعذر الاتصال بالخادم حالياً. تحقق من اتصال الإنترنت وحاول مرة أخرى.';
  }
  return `تعذر حفظ التعديلات: ${msg || 'خطأ غير معروف'}${code ? ` (رمز: ${code})` : ''}`;
}

export async function updateCafeLogoDb(
  cafeId: string,
  logoUrl: string | null
): Promise<{ok: boolean; syncedRemote: boolean; error?: string}> {
  const cleaned = typeof logoUrl === 'string' && logoUrl.trim() ? logoUrl.trim() : null;
  if (cleaned) {
    saveCafeLogoLocal(cafeId, cleaned);
  } else {
    removeCafeLogoLocal(cafeId);
  }

  if (!isValidUuid(cafeId)) {
    return {ok: true, syncedRemote: false};
  }

  try {
    const res = await supabase
      .from('cafes')
      .update({logo_url: cleaned})
      .eq('id', cafeId)
      .select('id, logo_url')
      .maybeSingle();

    if (res.error) {
      const missingCol = extractMissingSchemaColumn(res.error);
      if (missingCol === 'logo_url') {
        missingCafeColumns.add('logo_url');
        cafesColumnsCache?.delete('logo_url');
        return {
          ok: true,
          syncedRemote: false,
          error: 'عمود logo_url غير موجود بعد في جدول cafes؛ تم حفظ الشعار محلياً.',
        };
      }
      return {
        ok: true,
        syncedRemote: false,
        error: res.error.message || 'تعذر حفظ رابط الشعار في الخادم؛ تم الحفظ محلياً.',
      };
    }
    return {ok: true, syncedRemote: true};
  } catch {
    return {
      ok: true,
      syncedRemote: false,
      error: 'تعذر الاتصال بالخادم حالياً؛ تم حفظ الشعار محلياً.',
    };
  }
}

export async function updateCafeDetailsDb(
  cafeId: string,
  fields: {
    name: string;
    owner_name: string;
    owner_phone: string;
    city: string;
    branches: number;
    logo_url?: string | null;
  }
): Promise<{
  data: DbCafeRow | null;
  error: {code?: string; message: string} | null;
  adminMessage?: string;
}> {
  // 1) Read the current row to discover the exact existing columns in the remote `cafes` table
  const existingRes = await supabase
    .from('cafes')
    .select('*')
    .eq('id', cafeId)
    .maybeSingle();

  if (existingRes.error) {
    console.error('[WAFR DB] Failed to fetch cafe before update:', {
      cafeId,
      code: existingRes.error.code,
      message: existingRes.error.message,
      details: existingRes.error.details,
      hint: existingRes.error.hint,
    });
    return {
      data: null,
      error: existingRes.error,
      adminMessage: formatCafeUpdateErrorForAdmin(existingRes.error),
    };
  }

  if (!existingRes.data) {
    const err = {code: 'NOT_FOUND', message: 'Cafe row not found'};
    console.error('[WAFR DB] Cafe row not found for update:', {cafeId});
    return {
      data: null,
      error: err,
      adminMessage: formatCafeUpdateErrorForAdmin(err),
    };
  }

  const existingRow = existingRes.data as Record<string, unknown>;
  recordCafeColumns(existingRow);
  const hasCol = (col: string) => Object.prototype.hasOwnProperty.call(existingRow, col);

  // 2) Build payload strictly using columns that exist in the table, with zero undefined values
  const updatePayload: Record<string, string | number> = {};

  if (hasCol('name') && typeof fields.name === 'string') {
    updatePayload.name = fields.name;
  }
  const cleanedOwnerName = typeof fields.owner_name === 'string' ? fields.owner_name.trim() : '';
  const matchedOwnerCol = CAFE_OWNER_NAME_COLUMNS.find(hasCol);
  if (typeof fields.owner_name === 'string') {
    if (matchedOwnerCol) {
      updatePayload[matchedOwnerCol] = cleanedOwnerName;
    } else if (cleanedOwnerName) {
      console.error('[WAFR DB] No owner name column found on cafes table; keeping value locally.', {
        cafeId,
      });
      saveOwnerNameLocalCache(cafeId, cleanedOwnerName);
    }
  }
  if (hasCol('owner_phone') && typeof fields.owner_phone === 'string') {
    updatePayload.owner_phone = fields.owner_phone;
  } else if (hasCol('phone') && typeof fields.owner_phone === 'string') {
    updatePayload.phone = fields.owner_phone;
  }
  const normalizedCity =
    typeof fields.city === 'string' ? normalizeIraqiGovernorate(fields.city) : '';
  const governorateColumns = ['city', 'governorate', 'province', 'region', 'state'];
  const matchedGovernorateColumns = governorateColumns.filter(hasCol);
  if (normalizedCity) {
    if (matchedGovernorateColumns.length > 0) {
      matchedGovernorateColumns.forEach((col) => {
        updatePayload[col] = normalizedCity;
      });
    } else {
      console.error('[WAFR DB] No governorate/city column found on cafes table:', {
        cafeId,
        existingColumns: Object.keys(existingRow),
      });
    }
  }
  if (hasCol('branches') && Number.isFinite(fields.branches)) {
    updatePayload.branches = Math.max(1, Math.floor(fields.branches));
  }

  const updatePayloadAny: Record<string, string | number | null> = {...updatePayload};
  if (fields.logo_url !== undefined) {
    const cleanedLogo =
      typeof fields.logo_url === 'string' && fields.logo_url.trim()
        ? fields.logo_url.trim()
        : null;
    if (hasCol('logo_url')) {
      updatePayloadAny.logo_url = cleanedLogo;
    }
    if (cleanedLogo) {
      saveCafeLogoLocal(cafeId, cleanedLogo);
    } else {
      removeCafeLogoLocal(cafeId);
    }
  }

  if (Object.keys(updatePayloadAny).length === 0) {
    const err = {
      code: 'PGRST204',
      message: 'No matching updatable columns found on cafes table',
    };
    console.error('[WAFR DB] No matching updatable columns for cafe:', {
      cafeId,
      existingColumns: Object.keys(existingRow),
    });
    return {
      data: null,
      error: err,
      adminMessage: formatCafeUpdateErrorForAdmin(err),
    };
  }

  const res = await supabase
    .from('cafes')
    .update(updatePayloadAny)
    .eq('id', cafeId)
    .select('*')
    .maybeSingle();

  if (res.error) {
    console.error('[WAFR DB] Cafe details update failed:', {
      cafeId,
      updatePayload,
      code: res.error.code,
      message: res.error.message,
      details: res.error.details,
      hint: res.error.hint,
    });
    return {
      data: null,
      error: res.error,
      adminMessage: formatCafeUpdateErrorForAdmin(res.error),
    };
  }

  if (!res.data) {
    const err = {
      code: 'RLS_OR_NO_ROWS',
      message: 'Update affected 0 rows (possible RLS policy restriction)',
    };
    console.error('[WAFR DB] Cafe details update affected 0 rows:', {
      cafeId,
      updatePayload,
    });
    return {
      data: null,
      error: err,
      adminMessage: formatCafeUpdateErrorForAdmin(err),
    };
  }

  return {data: res.data as DbCafeRow, error: null};
}

export async function deleteCafeWithRelationsDb(
  cafeId: string
): Promise<{ok: boolean; error: {code?: string; message: string} | null}> {
  if (!isValidUuid(cafeId)) {
    removeRewardsLocalCache(cafeId);
    return {ok: true, error: null};
  }

  // Delete dependent rows first in safe FK order in case CASCADE is not configured
  const dependentTables = ['transactions', 'vouchers', 'claim_codes', 'customers'] as const;
  for (const table of dependentTables) {
    const depRes = await supabase.from(table).delete().eq('cafe_id', cafeId);
    if (depRes.error && !isMissingTableError(depRes.error)) {
      console.error(`[WAFR DB] Failed deleting related ${table} for cafe ${cafeId}:`, depRes.error);
    }
  }

  if (rewardsTableAvailable !== false) {
    const rewRes = await supabase.from('rewards').delete().eq('cafe_id', cafeId);
    if (rewRes.error) {
      if (isMissingTableError(rewRes.error)) {
        rewardsTableAvailable = false;
      } else {
        console.error(`[WAFR DB] Failed deleting related rewards for cafe ${cafeId}:`, rewRes.error);
      }
    }
  }

  const res = await supabase.from('cafes').delete().eq('id', cafeId).select('id');
  if (res.error) {
    console.error('[WAFR DB] Failed to delete cafe:', res.error);
    return {ok: false, error: res.error};
  }

  if (!res.data || res.data.length === 0) {
    const err = {
      code: 'RLS_OR_NO_ROWS',
      message: 'Cafe delete affected 0 rows (possible RLS restriction or row not found)',
    };
    console.error('[WAFR DB] Cafe delete affected 0 rows:', {cafeId});
    return {ok: false, error: err};
  }

  if (branchesTableAvailable !== false) {
    const brRes = await supabase.from('branches').delete().eq('cafe_id', cafeId);
    if (brRes.error) {
      if (isMissingTableError(brRes.error)) {
        branchesTableAvailable = false;
      } else {
        console.error(`[WAFR DB] Failed deleting related branches for cafe ${cafeId}:`, brRes.error);
      }
    }
  }

  removeRewardsLocalCache(cafeId);
  removeOwnerNameLocalCache(cafeId);
  removeCafeBranchesLocal(cafeId);
  return {ok: true, error: null};
}

function isMissingCustomerColumnError(
  error: {code?: string; message?: string} | null | undefined,
  columnName: string
): boolean {
  if (!error) return false;
  const msg = String(error.message || '');
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    new RegExp(`\\b${columnName}\\b`, 'i').test(msg)
  );
}

export async function insertCustomerDb(payload: {
  cafe_id: string;
  user_id?: string | null;
  full_name: string;
  phone: string;
  birth_date?: string | null;
  points_balance?: number;
}): Promise<{
  data: DbCustomerRow | null;
  error: {code?: string; message: string} | null;
  duplicate?: boolean;
}> {
  const fullName = payload.full_name.trim();
  const phone = normalizeIraqPhoneLocal(payload.phone) || payload.phone.trim();
  const userId = payload.user_id?.trim() || null;

  if (!fullName || !phone || !payload.cafe_id) {
    return {data: null, error: {message: 'الاسم ورقم الهاتف والنشاط التجاري النشط مطلوبة.'}};
  }

  // Pre-check duplicate by (cafe_id, user_id) when linked to a unified account
  if (userId) {
    const existingByUser = await supabase
      .from('customers')
      .select('id, phone')
      .eq('cafe_id', payload.cafe_id)
      .eq('user_id', userId)
      .maybeSingle();

    if (existingByUser.error && !isMissingCustomerColumnError(existingByUser.error, 'user_id')) {
      console.error('[WAFR DB] Error checking customer by user_id & cafe_id:', existingByUser.error);
    } else if (existingByUser.data) {
      return {
        data: null,
        duplicate: true,
        error: {code: '23505', message: 'بطاقة العضوية مفعّلة مسبقاً في هذا النشاط التجاري.'},
      };
    }
  }

  // Pre-check duplicate phone inside the same cafe_id
  const existing = await supabase
    .from('customers')
    .select('id, phone')
    .eq('cafe_id', payload.cafe_id)
    .eq('phone', phone)
    .maybeSingle();

  if (existing.data) {
    return {
      data: null,
      duplicate: true,
      error: {code: '23505', message: 'رقم الهاتف مسجّل مسبقاً في هذا النشاط التجاري.'},
    };
  }

  const baseFields: Record<string, unknown> = {
    cafe_id: payload.cafe_id,
    phone,
    birth_date: payload.birth_date || null,
    points_balance: payload.points_balance ?? 0,
    last_visit_at: new Date().toISOString(),
  };

  const fieldsWithUser: Record<string, unknown> = userId
    ? {...baseFields, user_id: userId}
    : {...baseFields};

  const primary = await supabase
    .from('customers')
    .insert({...fieldsWithUser, full_name: fullName})
    .select('*')
    .single();

  if (!primary.error && primary.data) {
    return {data: primary.data as DbCustomerRow, error: null};
  }

  if (
    primary.error?.code === '23505' ||
    /duplicate key|unique constraint/i.test(primary.error?.message || '')
  ) {
    return {
      data: null,
      duplicate: true,
      error: {code: '23505', message: 'رقم الهاتف مسجّل مسبقاً في هذا النشاط التجاري.'},
    };
  }

  // Fallback retry without user_id if the remote customers table does not have that column yet
  if (userId && isMissingCustomerColumnError(primary.error, 'user_id')) {
    console.error('[WAFR DB] customers.user_id column unavailable, retrying without user_id:', primary.error);
    const withoutUser = await supabase
      .from('customers')
      .insert({...baseFields, full_name: fullName})
      .select('*')
      .single();

    if (!withoutUser.error && withoutUser.data) {
      return {data: withoutUser.data as DbCustomerRow, error: null};
    }
    if (
      withoutUser.error?.code === '23505' ||
      /duplicate key|unique constraint/i.test(withoutUser.error?.message || '')
    ) {
      return {
        data: null,
        duplicate: true,
        error: {code: '23505', message: 'رقم الهاتف مسجّل مسبقاً في هذا النشاط التجاري.'},
      };
    }
  }

  // Fallback retry if column is named "name" instead of "full_name"
  const fallback = await supabase
    .from('customers')
    .insert({...fieldsWithUser, name: fullName})
    .select('*')
    .single();

  if (!fallback.error && fallback.data) {
    return {data: fallback.data as DbCustomerRow, error: null};
  }

  if (userId && isMissingCustomerColumnError(fallback.error, 'user_id')) {
    const fallbackNoUser = await supabase
      .from('customers')
      .insert({...baseFields, name: fullName})
      .select('*')
      .single();

    if (
      fallbackNoUser.error?.code === '23505' ||
      /duplicate key|unique constraint/i.test(fallbackNoUser.error?.message || '')
    ) {
      return {
        data: null,
        duplicate: true,
        error: {code: '23505', message: 'رقم الهاتف مسجّل مسبقاً في هذا النشاط التجاري.'},
      };
    }
    return {data: (fallbackNoUser.data as DbCustomerRow) || null, error: fallbackNoUser.error};
  }

  if (
    fallback.error?.code === '23505' ||
    /duplicate key|unique constraint/i.test(fallback.error?.message || '')
  ) {
    return {
      data: null,
      duplicate: true,
      error: {code: '23505', message: 'رقم الهاتف مسجّل مسبقاً في هذا النشاط التجاري.'},
    };
  }

  return {data: (fallback.data as DbCustomerRow) || null, error: fallback.error};
}

export async function upsertCustomerDb(payload: {
  cafe_id: string;
  user_id?: string | null;
  name: string;
  phone: string;
  birth_date?: string | null;
  points_balance?: number;
}) {
  const existing = await supabase
    .from('customers')
    .select('*')
    .eq('cafe_id', payload.cafe_id)
    .eq('phone', payload.phone)
    .maybeSingle();

  if (existing.data) return {data: existing.data as DbCustomerRow, error: null};

  const inserted = await insertCustomerDb({
    cafe_id: payload.cafe_id,
    user_id: payload.user_id,
    full_name: payload.name,
    phone: payload.phone,
    birth_date: payload.birth_date,
    points_balance: payload.points_balance,
  });
  return {data: inserted.data, error: inserted.error};
}

export async function linkCustomerUserIdDb(
  customerId: string,
  cafeId: string,
  userId: string
): Promise<{ok: boolean; missingColumn?: boolean}> {
  if (!customerId || !userId || !isValidUuid(cafeId)) return {ok: false};
  const res = await supabase
    .from('customers')
    .update({user_id: userId})
    .eq('id', customerId)
    .eq('cafe_id', cafeId);

  if (res.error) {
    if (isMissingCustomerColumnError(res.error, 'user_id')) {
      console.error('[WAFR DB] customers.user_id column unavailable during link:', res.error);
      return {ok: false, missingColumn: true};
    }
    console.error('[WAFR DB] Failed to link user_id to customer row:', res.error);
    return {ok: false};
  }
  return {ok: true};
}

export async function findCustomerForCafeByPhoneDb(
  cafeId: string,
  phone: string
): Promise<{data: DbCustomerRow | null; error: {code?: string; message: string} | null}> {
  if (!isValidUuid(cafeId)) return {data: null, error: null};
  const normalized = normalizeIraqPhoneLocal(phone);
  if (!normalized) return {data: null, error: null};

  const res = await supabase
    .from('customers')
    .select('*')
    .eq('cafe_id', cafeId)
    .eq('phone', normalized)
    .maybeSingle();

  if (res.error) {
    console.error('[WAFR DB] Error looking up customer by cafe & phone:', res.error);
    return {data: null, error: res.error};
  }
  return {data: (res.data as DbCustomerRow | null) ?? null, error: null};
}

export async function findCustomerForCafeByUserDb(
  cafeId: string,
  userId: string,
  phone?: string
): Promise<{
  data: DbCustomerRow | null;
  error: {code?: string; message: string} | null;
}> {
  if (!isValidUuid(cafeId) || !userId) return {data: null, error: null};

  // 1) Primary match strictly by (user_id, cafe_id)
  const byUser = await supabase
    .from('customers')
    .select('*')
    .eq('cafe_id', cafeId)
    .eq('user_id', userId)
    .maybeSingle();

  if (!byUser.error && byUser.data) {
    return {data: byUser.data as DbCustomerRow, error: null};
  }
  if (byUser.error && !isMissingCustomerColumnError(byUser.error, 'user_id')) {
    console.error('[WAFR DB] Error looking up customer by user_id & cafe_id:', byUser.error);
  }

  // 2) Fallback: check legacy membership by (cafe_id, Iraqi phone variants) and link user_id if unlinked
  const variants = buildIraqPhoneVariants(phone);
  if (variants.length > 0) {
    const byPhone = await supabase
      .from('customers')
      .select('*')
      .eq('cafe_id', cafeId)
      .in('phone', variants);

    if (byPhone.error) {
      console.error('[WAFR DB] Error looking up customer by cafe & phone variants:', byPhone.error);
      return {data: null, error: byPhone.error};
    }

    const candidates = (byPhone.data || []) as DbCustomerRow[];
    const matched = candidates.find((row) => !row.user_id || row.user_id === userId) ?? null;
    if (matched) {
      if (!matched.user_id) {
        const linked = await linkCustomerUserIdDb(matched.id, cafeId, userId);
        if (linked.ok) {
          return {data: {...matched, user_id: userId}, error: null};
        }
      }
      return {data: matched, error: null};
    }
  }

  return {data: null, error: null};
}

export async function fetchCustomersByUserDb(
  userId: string,
  phone?: string
): Promise<DbCustomerRow[]> {
  if (!userId) return [];
  const merged = new Map<string, DbCustomerRow>();

  // 1) Primary match: all memberships linked to this auth user_id
  const byUser = await supabase
    .from('customers')
    .select('*')
    .eq('user_id', userId);

  if (byUser.error) {
    if (!isMissingCustomerColumnError(byUser.error, 'user_id')) {
      console.error('[WAFR DB] Error fetching customer memberships by user_id:', byUser.error);
    }
  } else {
    ((byUser.data || []) as DbCustomerRow[]).forEach((row) => {
      merged.set(String(row.id), row);
    });
  }

  // 2) Secondary match: normalized Iraqi phone variants, auto-linking unlinked rows to user_id
  const variants = buildIraqPhoneVariants(phone);
  if (variants.length > 0) {
    const byPhone = await supabase
      .from('customers')
      .select('*')
      .in('phone', variants);

    if (byPhone.error) {
      console.error('[WAFR DB] Error fetching customer memberships by phone:', byPhone.error);
    } else {
      const linkTasks: Array<Promise<void>> = [];
      ((byPhone.data || []) as DbCustomerRow[]).forEach((row) => {
        const rowId = String(row.id);
        // Never claim a record explicitly owned by another user account
        if (row.user_id && row.user_id !== userId) return;

        if (!row.user_id && row.cafe_id && isValidUuid(String(row.cafe_id))) {
          merged.set(rowId, {...row, user_id: userId});
          linkTasks.push(
            linkCustomerUserIdDb(rowId, String(row.cafe_id), userId).then((res) => {
              if (!res.ok && !res.missingColumn) {
                merged.set(rowId, row);
              }
            })
          );
        } else if (!merged.has(rowId)) {
          merged.set(rowId, row);
        }
      });

      if (linkTasks.length > 0) {
        await Promise.all(linkTasks);
      }
    }
  }

  return Array.from(merged.values());
}

export async function updateCustomerDb(
  customerId: string,
  fields: {birth_date?: string | null; points_balance?: number; last_visit_at?: string},
  cafeId?: string | null
) {
  let query = supabase.from('customers').update(fields).eq('id', customerId);
  if (cafeId && isValidUuid(cafeId)) {
    query = query.eq('cafe_id', cafeId);
  }
  return query;
}

export async function insertClaimCodesDb(
  rows: Array<{cafe_id: string; code: string; reward_type: string; points_value: number; is_used: boolean}>
) {
  const primary = await supabase.from('claim_codes').insert(rows).select('*');
  if (!primary.error) return primary;
  const minimal = rows.map((r) => ({
    cafe_id: r.cafe_id,
    code: r.code,
    points_value: r.points_value,
    is_used: false,
  }));
  return supabase.from('claim_codes').insert(minimal).select('*');
}

export async function verifyAndConsumeClaimCodeDb(
  cafeId: string | undefined,
  code: string,
  customerId: string
) {
  let query = supabase.from('claim_codes').select('*').eq('code', code.toUpperCase());
  if (cafeId) query = query.eq('cafe_id', cafeId);
  const found = await query.maybeSingle();
  if (found.error || !found.data) {
    return {row: null, reason: 'not_found' as const, error: found.error};
  }
  const row = found.data as DbClaimCodeRow;
  if (row.is_used) {
    return {row, reason: 'used' as const, error: null};
  }
  const updated = await supabase
    .from('claim_codes')
    .update({
      is_used: true,
      used_by_customer_id: customerId,
      used_at: new Date().toISOString(),
    })
    .eq('id', row.id)
    .eq('is_used', false)
    .select('*')
    .maybeSingle();

  if (updated.error || !updated.data) {
    return {row, reason: 'used' as const, error: updated.error};
  }
  return {row: updated.data as DbClaimCodeRow, reason: 'ok' as const, error: null};
}

export async function fetchVouchersForCustomerDb(params: {
  cafeId: string;
  customerIds?: string[];
  userId?: string | null;
  phone?: string | null;
  email?: string | null;
  merchantsById?: Map<string, Merchant>;
}): Promise<{
  data: ActiveVoucher[] | null;
  ok: boolean;
  error?: string;
  code?: string;
}> {
  const cleanedCafeId = String(params.cafeId || '').trim();
  if (!cleanedCafeId || !isValidUuid(cleanedCafeId)) {
    return {data: null, ok: false, error: 'INVALID_CAFE_UUID'};
  }

  const normalizedCafeId = cleanedCafeId.toLowerCase();
  const validCustomerIds = Array.from(
    new Set(
      (params.customerIds || [])
        .map((id) => String(id || '').trim())
        .filter((id) => isValidUuid(id))
    )
  );
  const normalizedCustomerIdSet = new Set(validCustomerIds.map((id) => id.toLowerCase()));
  const normalizedUserId = String(params.userId || '').trim().toLowerCase();
  const rawPhone = String(params.phone || '').trim();
  const normalizedEmail = String(params.email || '').trim().toLowerCase();
  const hasCustomerContext = Boolean(
    normalizedCustomerIdSet.size > 0 || normalizedUserId || rawPhone || normalizedEmail
  );

  // Build merchants map for fallback title/image/shortCode enrichment
  const merchantsMap = params.merchantsById ?? new Map<string, Merchant>();

  const dedupeAndMap = (rows: DbVoucherRow[]): ActiveVoucher[] => {
    const byKey = new Map<string, ActiveVoucher>();
    rows.forEach((row) => {
      const mapped = mapDbVoucher(row, merchantsMap);
      const vMerchantId = String(mapped.merchantId || '').trim().toLowerCase();
      if (vMerchantId && vMerchantId !== normalizedCafeId) return;

      if (hasCustomerContext) {
        const vCustId = String(mapped.customerId || '').trim().toLowerCase();
        const vUserId = String(mapped.userId || '').trim().toLowerCase();
        const vPhone = mapped.customerPhone || '';
        const vEmail = String(mapped.customerEmail || '').trim().toLowerCase();

        const matchesId = Boolean(vCustId && normalizedCustomerIdSet.has(vCustId));
        const matchesUser = Boolean(vUserId && normalizedUserId && vUserId === normalizedUserId);
        const matchesPhone = Boolean(vPhone && rawPhone && phonesMatchIraq(vPhone, rawPhone));
        const matchesEmail = Boolean(vEmail && normalizedEmail && vEmail === normalizedEmail);
        const isUnattributed = !vCustId && !vUserId && !vPhone && !vEmail;

        if (!matchesId && !matchesUser && !matchesPhone && !matchesEmail && !isUnattributed) {
          return;
        }
      }

      const dedupeKey = mapped.code
        ? `code:${mapped.code.trim().toUpperCase()}`
        : `id:${mapped.id.trim().toLowerCase()}`;
      const existing = byKey.get(dedupeKey);
      if (!existing) {
        byKey.set(dedupeKey, mapped);
      } else {
        const preferNew =
          (isValidUuid(mapped.id) && !isValidUuid(existing.id)) ||
          (mapped.status === 'تم الاستخدام' && existing.status !== 'تم الاستخدام');
        if (preferNew) {
          byKey.set(dedupeKey, {
            ...existing,
            ...mapped,
            pointsUsed: mapped.pointsUsed || existing.pointsUsed,
            rewardId: existing.rewardId || mapped.rewardId,
          });
        }
      }
    });

    return Array.from(byKey.values()).sort(compareVouchersNewestFirst);
  };

  // Query 1: Refresh by cafe_id ordered newest-first (RLS scopes to authorized rows; client-side filter enforces strict customer isolation)
  let primaryRes = await supabase
    .from('vouchers')
    .select('*')
    .eq('cafe_id', cleanedCafeId)
    .order('created_at', {ascending: false});

  // Handle missing created_at or cafe_id column (42703 / PGRST204)
  if (
    primaryRes.error &&
    (primaryRes.error.code === '42703' || primaryRes.error.code === 'PGRST204')
  ) {
    const errMsg = String(primaryRes.error.message || '').toLowerCase();
    if (errMsg.includes('created_at')) {
      primaryRes = await supabase.from('vouchers').select('*').eq('cafe_id', cleanedCafeId);
    } else {
      primaryRes = await supabase
        .from('vouchers')
        .select('*')
        .eq('business_id', cleanedCafeId)
        .order('created_at', {ascending: false});
      if (
        primaryRes.error &&
        (primaryRes.error.code === '42703' || primaryRes.error.code === 'PGRST204')
      ) {
        primaryRes = await supabase.from('vouchers').select('*').eq('business_id', cleanedCafeId);
      }
    }
  }

  // If RLS rejects broad cafe query (42501) and we have explicit customer UUIDs, retry narrowed by customer_id
  if (
    primaryRes.error &&
    (primaryRes.error.code === '42501' ||
      /row-level security|permission denied/i.test(primaryRes.error.message || '')) &&
    validCustomerIds.length > 0
  ) {
    let narrowed = await supabase
      .from('vouchers')
      .select('*')
      .eq('cafe_id', cleanedCafeId)
      .in('customer_id', validCustomerIds)
      .order('created_at', {ascending: false});
    if (
      narrowed.error &&
      (narrowed.error.code === '42703' || narrowed.error.code === 'PGRST204')
    ) {
      narrowed = await supabase
        .from('vouchers')
        .select('*')
        .eq('cafe_id', cleanedCafeId)
        .in('customer_id', validCustomerIds);
    }
    primaryRes = narrowed;
  }

  if (primaryRes.error) {
    console.warn('[WAFR DB] fetchVouchersForCustomerDb failed:', {
      cafeId: cleanedCafeId,
      code: primaryRes.error.code,
      message: primaryRes.error.message,
      details: primaryRes.error.details,
      hint: primaryRes.error.hint,
    });
    return {
      data: null,
      ok: false,
      code: primaryRes.error.code,
      error: primaryRes.error.message,
    };
  }

  const allRows = (primaryRes.data || []) as DbVoucherRow[];

  // If cafe_id query succeeded with 0 rows AND we have known customer UUIDs, also check by customer_id alone
  // in case a voucher row stores a differently formatted cafe_id/business_id or null cafe_id.
  if (allRows.length === 0 && validCustomerIds.length > 0) {
    let byCust = await supabase
      .from('vouchers')
      .select('*')
      .in('customer_id', validCustomerIds)
      .order('created_at', {ascending: false});
    if (
      byCust.error &&
      (byCust.error.code === '42703' || byCust.error.code === 'PGRST204')
    ) {
      byCust = await supabase.from('vouchers').select('*').in('customer_id', validCustomerIds);
    }
    if (!byCust.error && Array.isArray(byCust.data) && byCust.data.length > 0) {
      const mergedRows = (byCust.data as DbVoucherRow[]).filter((row) => {
        const rCafe = String(row.cafe_id || row.business_id || '').trim().toLowerCase();
        return rCafe === normalizedCafeId;
      });
      if (mergedRows.length > 0) {
        const mapped = dedupeAndMap(mergedRows);
        if (import.meta.env.DEV) {
          console.debug('[WAFR Vouchers Debug] Recovered vouchers via customer_id lookup:', {
            cafeId: cleanedCafeId,
            matchedCount: mapped.length,
          });
        }
        return {data: mapped, ok: true};
      }
    }
  }

  const mapped = dedupeAndMap(allRows);
  if (import.meta.env.DEV) {
    console.debug('[WAFR Vouchers Debug] fetchVouchersForCustomerDb:', {
      cafeId: cleanedCafeId,
      rawCount: allRows.length,
      matchedCount: mapped.length,
      customerIdsCount: validCustomerIds.length,
    });
  }
  return {data: mapped, ok: true};
}

const VOUCHERS_CACHE_PREFIX = 'wafr_active_vouchers_v1:';
const missingVoucherColumns = new Set<string>();

function readRawVouchersCache(cafeId: string): ActiveVoucher[] {
  const key = `${VOUCHERS_CACHE_PREFIX}${String(cafeId || '').trim().toLowerCase()}`;
  if (!cafeId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ActiveVoucher[]) : [];
  } catch {
    return [];
  }
}

function writeRawVouchersCache(cafeId: string, vouchers: ActiveVoucher[]): void {
  const key = `${VOUCHERS_CACHE_PREFIX}${String(cafeId || '').trim().toLowerCase()}`;
  if (!cafeId || typeof window === 'undefined') return;
  try {
    const activeOnly = vouchers
      .filter(
        (v) =>
          v.status === 'جاهز للاستخدام' &&
          v.lifecycleStatus !== 'redeemed' &&
          v.lifecycleStatus !== 'expired'
      )
      .sort(compareVouchersNewestFirst);
    if (activeOnly.length === 0) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(activeOnly.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function readActiveVouchersLocalCache(cafeId?: string): ActiveVoucher[] {
  if (typeof window === 'undefined') return [];
  if (cafeId) return readRawVouchersCache(cafeId).sort(compareVouchersNewestFirst);
  const collected: ActiveVoucher[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(VOUCHERS_CACHE_PREFIX)) continue;
      const raw = window.localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        collected.push(...(parsed as ActiveVoucher[]));
      }
    }
  } catch {
    // Ignore storage errors
  }
  return collected.sort(compareVouchersNewestFirst);
}

export function saveActiveVoucherLocalCache(voucher: ActiveVoucher): void {
  const cafeId = String(voucher.merchantId || '').trim();
  if (!cafeId) return;
  const current = readRawVouchersCache(cafeId);
  const normCode = String(voucher.code || '').trim().toUpperCase();
  const next = [
    voucher,
    ...current.filter((v) => {
      const existingCode = String(v.code || '').trim().toUpperCase();
      if (normCode && existingCode) return existingCode !== normCode;
      return String(v.id || '').trim().toLowerCase() !== String(voucher.id || '').trim().toLowerCase();
    }),
  ];
  writeRawVouchersCache(cafeId, next);
}

export function removeActiveVoucherLocalCache(code: string, cafeId?: string): void {
  const normCode = String(code || '').trim().toUpperCase();
  if (!normCode || typeof window === 'undefined') return;
  const removeFromKey = (targetCafeId: string) => {
    const current = readRawVouchersCache(targetCafeId);
    const filtered = current.filter(
      (v) => String(v.code || '').trim().toUpperCase() !== normCode
    );
    if (filtered.length !== current.length) {
      writeRawVouchersCache(targetCafeId, filtered);
    }
  };
  if (cafeId) {
    removeFromKey(cafeId);
    return;
  }
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(VOUCHERS_CACHE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => removeFromKey(k.slice(VOUCHERS_CACHE_PREFIX.length)));
  } catch {
    // Ignore storage errors
  }
}

export function syncActiveVouchersLocalCacheForCafe(
  cafeId: string,
  vouchers: ActiveVoucher[]
): void {
  if (!cafeId) return;
  const redeemedCodes = new Set(
    vouchers
      .filter((v) => v.status === 'تم الاستخدام' || v.lifecycleStatus === 'redeemed' || v.lifecycleStatus === 'expired')
      .map((v) => String(v.code || '').trim().toUpperCase())
      .filter(Boolean)
  );
  const existing = readRawVouchersCache(cafeId).filter(
    (v) => !redeemedCodes.has(String(v.code || '').trim().toUpperCase())
  );
  const byKey = new Map<string, ActiveVoucher>();
  [...vouchers, ...existing].forEach((v) => {
    if (v.status === 'تم الاستخدام' || v.lifecycleStatus === 'redeemed' || v.lifecycleStatus === 'expired') {
      return;
    }
    const normCode = String(v.code || '').trim().toUpperCase();
    const key = normCode ? `code:${normCode}` : `id:${String(v.id || '').trim().toLowerCase()}`;
    const prev = byKey.get(key);
    if (!prev || (isValidUuid(v.id) && !isValidUuid(prev.id))) {
      byKey.set(key, v);
    }
  });
  writeRawVouchersCache(cafeId, Array.from(byKey.values()));
}

export async function insertVoucherDb(payload: {
  cafe_id: string;
  customer_id: string;
  voucher_code: string;
  reward_name: string;
  reward_image_url?: string | null;
  voucher_type: 'points' | 'stamp' | 'birthday';
  status?: 'active' | 'pending' | 'redeemed';
  issued_at?: string;
  redeemed_at?: string | null;
  reward_id?: string | null;
  points_cost?: number | null;
  customer_phone?: string | null;
  user_id?: string | null;
}): Promise<{data: DbVoucherRow | null; error: {code?: string; message: string} | null}> {
  if (!isValidUuid(payload.cafe_id)) {
    return {
      data: null,
      error: {
        code: 'INVALID_CAFE_UUID',
        message: 'يرجى اختيار نشاط تجاري مسجّل قبل إصدار القسيمة.',
      },
    };
  }
  if (!isValidUuid(payload.customer_id)) {
    return {
      data: null,
      error: {
        code: 'INVALID_CUSTOMER_UUID',
        message: 'يرجى اختيار أو إضافة زبون مسجّل قبل إصدار القسيمة.',
      },
    };
  }

  const normalizedCode = payload.voucher_code.trim().toUpperCase();
  const baseStatus = payload.status || 'active';

  const rowPayload: Record<string, unknown> = {
    cafe_id: payload.cafe_id.trim(),
    customer_id: payload.customer_id.trim(),
    voucher_code: normalizedCode,
    reward_name: payload.reward_name.trim(),
    reward_image_url: payload.reward_image_url || null,
    voucher_type: payload.voucher_type,
    status: baseStatus,
    issued_at: payload.issued_at || new Date().toISOString(),
    redeemed_at: payload.redeemed_at || null,
  };

  // Include optional schema fields only if not already known absent
  if (payload.reward_id && isValidUuid(payload.reward_id) && !missingVoucherColumns.has('reward_id')) {
    rowPayload.reward_id = payload.reward_id.trim();
  }
  if (typeof payload.points_cost === 'number' && !missingVoucherColumns.has('points_cost')) {
    rowPayload.points_cost = Math.max(0, Math.round(payload.points_cost));
  }
  if (payload.customer_phone && !missingVoucherColumns.has('customer_phone')) {
    rowPayload.customer_phone = payload.customer_phone.trim();
  }
  if (payload.user_id && isValidUuid(payload.user_id) && !missingVoucherColumns.has('user_id')) {
    rowPayload.user_id = payload.user_id.trim();
  }

  const minimalPayload: Record<string, unknown> = {
    cafe_id: String(rowPayload.cafe_id),
    customer_id: String(rowPayload.customer_id),
    voucher_code: normalizedCode,
    reward_name: String(rowPayload.reward_name),
    voucher_type: String(rowPayload.voucher_type),
    status: String(rowPayload.status),
  };

  const isRlsError = (err: {code?: string; message?: string} | null | undefined) =>
    Boolean(
      err &&
        (err.code === '42501' ||
          /row-level security|permission denied/i.test(err.message || ''))
    );

  const extractMissingColumn = (err: {code?: string; message?: string} | null | undefined): string | null => {
    if (!err) return null;
    if (err.code !== '42703' && err.code !== 'PGRST204') return null;
    const msg = err.message || '';
    const matchPgrst = msg.match(/Could not find the '([^']+)' column/i);
    if (matchPgrst?.[1]) return matchPgrst[1];
    const matchPg = msg.match(/column "([^"]+)" of relation/i);
    if (matchPg?.[1]) return matchPg[1];
    const matchGeneric = msg.match(/column\s+([a-zA-Z0-9_]+)\s+does not exist/i);
    if (matchGeneric?.[1]) return matchGeneric[1];
    return null;
  };

  const tryInsert = async (
    body: Record<string, unknown>,
    withProjection: boolean
  ): Promise<{data: DbVoucherRow | null; error: {code?: string; message: string; details?: string; hint?: string} | null}> => {
    if (withProjection) {
      const r = await supabase.from('vouchers').insert(body).select('*').single();
      if (!r.error && r.data) {
        return {data: r.data as DbVoucherRow, error: null};
      }
      return {data: null, error: r.error as {code?: string; message: string; details?: string; hint?: string} | null};
    }
    const r = await supabase.from('vouchers').insert(body);
    if (!r.error) {
      // Try one quick read-back by voucher_code so we capture the real DB UUID when SELECT RLS permits
      const readBack = await supabase
        .from('vouchers')
        .select('*')
        .eq('voucher_code', normalizedCode)
        .maybeSingle();
      if (!readBack.error && readBack.data) {
        return {data: readBack.data as DbVoucherRow, error: null};
      }
      return {
        data: {
          id: `vch-${Date.now()}`,
          ...(body as Partial<DbVoucherRow>),
          cafe_id: String(body.cafe_id || rowPayload.cafe_id),
          customer_id: String(body.customer_id || rowPayload.customer_id),
          voucher_code: normalizedCode,
          reward_name: String(body.reward_name || rowPayload.reward_name),
          status: String(body.status || rowPayload.status),
        } as DbVoucherRow,
        error: null,
      };
    }
    return {data: null, error: r.error as {code?: string; message: string; details?: string; hint?: string} | null};
  };

  // Strip any missing optional columns (42703 / PGRST204) and fall back from 'active' -> 'pending' on CHECK violation (23514)
  const workingPayload: Record<string, unknown> = {...rowPayload};
  let lastError: {code?: string; message: string; details?: string; hint?: string} | null = null;
  let statusFallbackTried = false;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const res = await tryInsert(workingPayload, true);
    if (res.data) {
      return {data: res.data, error: null};
    }
    lastError = res.error;
    const missingCol = extractMissingColumn(lastError);
    if (missingCol && missingCol in workingPayload) {
      missingVoucherColumns.add(missingCol);
      delete workingPayload[missingCol];
      if (missingCol in minimalPayload) {
        delete minimalPayload[missingCol];
      }
      continue;
    }
    if (
      lastError?.code === '23514' &&
      workingPayload.status === 'active' &&
      !statusFallbackTried
    ) {
      statusFallbackTried = true;
      workingPayload.status = 'pending';
      minimalPayload.status = 'pending';
      continue;
    }
    break;
  }

  if (isRlsError(lastError)) {
    // Attempt 1: Refresh session JWT in case an expired token downgraded the request to anon
    try {
      const {data: sessionData} = await supabase.auth.getSession();
      let authUser = sessionData?.session?.user ?? null;
      if (sessionData?.session) {
        const refreshed = await supabase.auth.refreshSession();
        if (!refreshed.error && refreshed.data?.session?.user) {
          authUser = refreshed.data.session.user;
          const retryRefreshed = await tryInsert(workingPayload, true);
          if (retryRefreshed.data) {
            return {data: retryRefreshed.data, error: null};
          }
          if (retryRefreshed.error) lastError = retryRefreshed.error;
        }
      } else {
        const {data: userData} = await supabase.auth.getUser();
        authUser = userData?.user ?? null;
      }

      // Attempt 2: For customer accounts, link user_id if the customer row is currently unlinked
      const isCustomerAccount = Boolean(
        authUser &&
          (isCustomerPhoneAliasEmail(authUser.email) ||
            String(authUser.user_metadata?.role || '').trim().toLowerCase() === 'customer')
      );
      if (authUser?.id && isCustomerAccount && isRlsError(lastError)) {
        const custCheck = await supabase
          .from('customers')
          .select('user_id')
          .eq('id', String(workingPayload.customer_id))
          .eq('cafe_id', String(workingPayload.cafe_id))
          .maybeSingle();
        if (!custCheck.error && custCheck.data && !custCheck.data.user_id) {
          await linkCustomerUserIdDb(
            String(workingPayload.customer_id),
            String(workingPayload.cafe_id),
            authUser.id
          );
          const retryLinked = await tryInsert(workingPayload, true);
          if (retryLinked.data) {
            return {data: retryLinked.data, error: null};
          }
          if (retryLinked.error) lastError = retryLinked.error;
        }
      }
    } catch {
      // Ignore auth refresh errors and continue fallback attempts
    }

    // Attempt 3: Insert without returning projection in case SELECT RLS is stricter than INSERT RLS
    if (isRlsError(lastError)) {
      const insertOnly = await tryInsert(workingPayload, false);
      if (insertOnly.data) {
        return {data: insertOnly.data, error: null};
      }
      if (insertOnly.error) lastError = insertOnly.error;
    }

    // Attempt 4: Insert minimal required columns in case optional columns lack INSERT grant
    if (isRlsError(lastError)) {
      const minInsert = await tryInsert(minimalPayload, false);
      if (minInsert.data) {
        return {data: minInsert.data, error: null};
      }
      if (minInsert.error) lastError = minInsert.error;
    }

    console.warn('[WAFR DB] insertVoucherDb rejected by database permissions:', {
      code: lastError?.code || '42501',
      message: lastError?.message,
      details: lastError?.details,
      hint: lastError?.hint,
    });

    const realReason = [lastError?.message, lastError?.details, lastError?.hint]
      .filter((part): part is string => typeof part === 'string' && Boolean(part.trim()))
      .join(' — ');

    return {
      data: null,
      error: {
        code: lastError?.code || '42501',
        message: realReason
          ? `تم رفض إصدار القسيمة (${lastError?.code || '42501'}): ${realReason}`
          : 'تم رفض إصدار القسيمة بسبب صلاحيات قاعدة البيانات.',
      },
    };
  }

  return {data: null, error: lastError};
}

export async function deleteVoucherDb(
  voucherId: string,
  cafeId?: string
): Promise<{ok: boolean; error?: string}> {
  if (!isValidUuid(voucherId)) return {ok: false, error: 'INVALID_VOUCHER_UUID'};
  let query = supabase.from('vouchers').delete().eq('id', voucherId.trim());
  if (cafeId && isValidUuid(cafeId)) {
    query = query.eq('cafe_id', cafeId.trim());
  }
  const res = await query;
  if (res.error) {
    console.warn('[WAFR DB] deleteVoucherDb rollback failed:', res.error);
    return {ok: false, error: res.error.message};
  }
  return {ok: true};
}

export async function redeemVoucherDb(
  voucherCode: string
): Promise<{
  data: DbVoucherRow | null;
  reason: 'ok' | 'not_found' | 'already_redeemed' | 'error';
  error: {code?: string; message: string} | null;
}> {
  const normalized = voucherCode.trim().toUpperCase();
  let lookup = await supabase
    .from('vouchers')
    .select('*')
    .eq('voucher_code', normalized)
    .maybeSingle();

  if (lookup.error && (lookup.error.code === '42703' || lookup.error.code === 'PGRST204')) {
    lookup = await supabase
      .from('vouchers')
      .select('*')
      .eq('code', normalized)
      .maybeSingle();
  }

  if (lookup.error) {
    return {data: null, reason: 'error', error: lookup.error};
  }

  if (!lookup.data) {
    return {data: null, reason: 'not_found', error: null};
  }

  const existing = lookup.data as DbVoucherRow;
  const existingStatus = String(existing.status || '').trim().toLowerCase();
  const redeemedAtRaw = typeof existing.redeemed_at === 'string' ? existing.redeemed_at.trim() : '';
  const hasRedeemedAt = Boolean(
    redeemedAtRaw &&
      redeemedAtRaw.toLowerCase() !== 'null' &&
      redeemedAtRaw.toLowerCase() !== 'undefined'
  );
  if (
    existingStatus === 'redeemed' ||
    existingStatus === 'used' ||
    existingStatus === 'completed' ||
    existingStatus === 'تم الاستخدام' ||
    existingStatus === 'مستخدم' ||
    hasRedeemedAt
  ) {
    return {data: existing, reason: 'already_redeemed', error: null};
  }

  const redeemedAt = new Date().toISOString();
  const updated = await supabase
    .from('vouchers')
    .update({status: 'redeemed', redeemed_at: redeemedAt})
    .eq('id', existing.id)
    .neq('status', 'redeemed')
    .select('*')
    .maybeSingle();

  if (updated.error) {
    return {data: null, reason: 'error', error: updated.error};
  }

  if (!updated.data) {
    return {data: existing, reason: 'already_redeemed', error: null};
  }

  removeActiveVoucherLocalCache(normalized, existing.cafe_id || existing.business_id || undefined);
  return {data: updated.data as DbVoucherRow, reason: 'ok', error: null};
}

export async function insertTransactionDb(payload: {
  cafe_id: string;
  customer_id: string;
  type: string;
  points_delta: number;
  amount_iqd?: number;
  note?: string;
}) {
  if (!isValidUuid(payload.cafe_id) || !isValidUuid(payload.customer_id)) {
    return {
      data: null,
      error: {
        code: 'INVALID_UUID',
        message: 'تعذر تسجيل الحركة لأن النشاط التجاري أو الزبون غير مسجّل بشكل صالح.',
      },
    };
  }
  const full = await supabase
    .from('transactions')
    .insert({
      cafe_id: payload.cafe_id.trim(),
      customer_id: payload.customer_id.trim(),
      type: payload.type,
      points_delta: payload.points_delta,
      amount_iqd: payload.amount_iqd ?? null,
      note: payload.note || null,
    })
    .select('*')
    .single();
  if (!full.error) return full;

  return supabase
    .from('transactions')
    .insert({
      cafe_id: payload.cafe_id,
      customer_id: payload.customer_id,
      type: payload.type,
      points_delta: payload.points_delta,
    })
    .select('*')
    .single();
}
