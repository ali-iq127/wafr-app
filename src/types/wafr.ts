export type AppRoute =
  | 'landing'
  | 'customer'
  | 'merchant'
  | 'employee'
  | 'admin'
  | 'stamps'
  | 'rewards'
  | 'transactions';

export type UserTier = 'فضي' | 'ذهبي' | 'بلاتيني';

export type MerchantStatus = 'نشط' | 'قيد المراجعة' | 'منتهي الاشتراك';

export type SubscriptionPlanId = 'free_trial' | 'vip';

export type UserRole = 'admin' | 'owner' | 'staff';

export interface AuthUserProfile {
  id: string;
  role: UserRole;
  cafeId: string | null;
  fullName?: string | null;
  email?: string | null;
  branchName?: string | null;
  boundDeviceId?: string | null;
  authSource?: 'supabase_auth' | 'cafe_staff_pin';
}

export type StaffRole = 'cashier' | 'employee' | 'manager' | 'owner';

export interface StaffPermissions {
  can_award_points: boolean;
  can_redeem_vouchers: boolean;
  can_view_logs: boolean;
  can_manage_rewards: boolean;
  can_manage_staff: boolean;
}

export interface CafeStaffMember {
  id: string;
  cafeId: string;
  userId?: string | null;
  fullName: string;
  contact: string;
  phone?: string | null;
  email?: string | null;
  pinCode?: string | null;
  role: StaffRole;
  isActive: boolean;
  permissions: StaffPermissions;
  createdAt: string;
  updatedAt?: string;
}

export interface ActiveStaffSession {
  staffId: string;
  cafeId: string;
  cafeName?: string;
  userId?: string | null;
  fullName: string;
  contact: string;
  role: StaffRole;
  permissions: StaffPermissions;
  authMethod: 'contact' | 'supabase_auth';
  loggedInAt: string;
}

export interface QrMismatchAlert {
  id: string;
  merchantId: string;
  merchantName: string;
  originalBranchName: string;
  scannedBranchParam?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  reason: 'outside_gps' | 'different_branch';
  distanceMeters?: number;
  latitude?: number;
  longitude?: number;
  createdAt: string;
}

export interface CustomerAuthProfile {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  displayIdentifier: string;
  isPhoneAliasEmail: boolean;
}

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  priceIqd: number;
  billingLabel: string;
  maxBranches: string;
  description: string;
  features: string[];
}

export type TransactionType = 'كسب نقاط' | 'ختم جديد' | 'استبدال مكافأة' | 'مكافأة ترحيبية' | 'تعديل يدوي';

export type RewardCategory = 'الكل' | 'مشروبات' | 'مأكولات' | 'خصومات' | 'خدمات' | 'أخرى' | (string & {});

export interface CustomerProfile {
  id: string;
  userId?: string;
  cafeId?: string;
  name: string;
  phone: string;
  email: string;
  memberCode: string;
  tier: UserTier;
  points: number;
  lifetimePoints: number;
  totalVisits: number;
  totalSavedIqd: number;
  joinedAt: string;
  favoriteBranch: string;
  birthDay?: number;
  birthMonth?: number;
  birthDateLocked?: boolean;
  birthdayClaimedYears?: Record<string, number>;
}

export type BirthdayRewardType = 'voucher' | 'points';

export interface BirthdaySettings {
  enabled: boolean;
  rewardType: BirthdayRewardType;
  giftLabel: string;
  pointsBonus: number;
  messageTemplate: string;
}

export interface Merchant {
  id: string;
  name: string;
  category: string;
  city: string;
  branches: number;
  activeMembers: number;
  monthlyVolumePoints: number;
  redemptionRate: number;
  rewardRatePercent: number;
  pointsPer1000Iqd: number;
  rewardTitle: string;
  rewardImageUrl?: string;
  rewardImageIsCustom?: boolean;
  birthdaySettings: BirthdaySettings;
  planId: SubscriptionPlanId;
  subscriptionEndsAt: string;
  status: MerchantStatus;
  joinedAt: string;
  contactName: string;
  ownerName?: string;
  ownerPhone?: string;
  logoUrl?: string;
  imageUrl?: string;
  accentGradient: string;
  shortCode: string;
  gpsLockEnabled?: boolean;
  branchLatitude?: number;
  branchLongitude?: number;
  branchRadiusMeters?: number;
}

export interface MerchantBranchRecord {
  id: string;
  merchantId: string;
  name: string;
  city: string;
  cashierName: string;
  qrPayload: string;
  status: 'نشط' | 'موقوف';
  createdAt: string;
}

export interface StampCard {
  id: string;
  merchantId: string;
  merchantName: string;
  title: string;
  rewardLabel: string;
  currentStamps: number;
  totalStamps: number;
  expiresAt: string;
  lastVisit: string;
  unitLabel: string;
  themeVariant: 'navy' | 'cobalt' | 'slate' | 'midnight';
}

export type RewardMode = 'points' | 'voucher';

export interface RewardItem {
  id: string;
  merchantId: string;
  businessId?: string;
  branchId?: string | null;
  merchantName: string;
  title: string;
  description: string;
  category: string;
  rewardMode?: RewardMode;
  pointsCost: number;
  stampsCost?: number;
  voucherLabel?: string;
  valueIqd: number;
  stockLeft: number;
  validDays: number;
  isActive?: boolean;
  isPrimary?: boolean;
  imageUrl?: string;
}

export interface ActiveVoucher {
  id: string;
  rewardId: string;
  merchantId?: string;
  customerId?: string;
  customerPhone?: string;
  customerEmail?: string;
  userId?: string;
  title: string;
  merchantName: string;
  imageUrl?: string;
  code: string;
  qrPayload: string;
  pointsUsed: number;
  createdAt: string;
  createdAtIso?: string;
  expiresAt: string;
  status: 'جاهز للاستخدام' | 'تم الاستخدام';
  lifecycleStatus?: 'active' | 'redeemed' | 'expired';
  usedAt?: string;
}

export interface LoyaltyTransaction {
  id: string;
  reference: string;
  date: string;
  time: string;
  customerId: string;
  customerName: string;
  merchantId: string;
  merchantName: string;
  branch: string;
  employeeName: string;
  type: TransactionType;
  amountIqd?: number;
  pointsDelta: number;
  stampsDelta?: number;
  note: string;
}

export interface MerchantCampaign {
  id: string;
  title: string;
  type: 'مضاعفة نقاط' | 'ختم إضافي' | 'قسيمة موسمية';
  multiplier: string;
  audience: string;
  status: 'نشط' | 'مجدول' | 'منتهي';
  redemptions: number;
  endDate: string;
}

export interface MerchantRules {
  pointsPer1000Iqd: number;
  doublePointsWeekend: boolean;
  stampSystemEnabled: boolean;
  welcomeBonusPoints: number;
  minRedeemPoints: number;
  autoTierUpgrade: boolean;
}

export interface BranchMetric {
  id: string;
  name: string;
  city: string;
  visitsToday: number;
  pointsIssued: number;
  redemptions: number;
  manager: string;
}

export type ClaimCodeRewardType = 'stamp' | 'points';

export interface ClaimCode {
  id: string;
  code: string;
  merchantId: string;
  merchantName: string;
  rewardType: ClaimCodeRewardType;
  value: number;
  status: 'متاح' | 'مستخدم';
  createdAt: string;
  usedByCustomerId?: string;
  usedByCustomerName?: string;
  usedAt?: string;
}

