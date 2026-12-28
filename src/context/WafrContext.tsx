import React, {createContext, useContext, useEffect, useRef, useState, useCallback} from 'react';
import {
  ActiveVoucher,
  AppRoute,
  AuthUserProfile,
  BirthdaySettings,
  ClaimCode,
  ClaimCodeRewardType,
  CustomerAuthProfile,
  CustomerProfile,
  LoyaltyTransaction,
  Merchant,
  MerchantBranchRecord,
  MerchantCampaign,
  MerchantRules,
  MerchantStatus,
  QrMismatchAlert,
  RewardItem,
  RewardMode,
  StampCard,
  SubscriptionPlanId,
} from '../types/wafr';
import {
  ASSETS,
  DEFAULT_BIRTHDAY_SETTINGS,
  INITIAL_CAMPAIGNS,
  INITIAL_CLAIM_CODES,
  INITIAL_CUSTOMERS,
  INITIAL_MERCHANTS,
  INITIAL_MERCHANT_RULES,
  INITIAL_REWARDS,
  INITIAL_STAMP_CARDS,
  INITIAL_TRANSACTIONS,
  INITIAL_VOUCHERS,
  POINT_VALUE_IQD,
  VOUCHER_TARGET_POINTS,
  VOUCHER_VALUE_IQD,
  calculateMonthlySubscriptionPrice,
  calculatePointsFromBill,
  formatBirthdayMessage,
  formatMonthlyBillingLabel,
  getPlanById,
  getPresetImageForRewardTitle,
  getTodayMonthDay,
  isCustomerBirthdayToday,
} from '../data/demoData';
import {SupabaseConnectionState, supabase} from '../lib/supabase';
import {
  CafeGpsSettings,
  OWNER_READONLY_MESSAGE,
  SESSION_REPLACED_MESSAGE,
  bindUserDeviceDb,
  buildBranchRecordsForCafe,
  clearActiveSessionTokenLocal,
  compareVouchersNewestFirst,
  deleteCafeWithRelationsDb,
  deleteRewardFromSupabaseDb,
  deleteVoucherDb,
  extractPhoneFromAliasEmail,
  fetchAllBranchesMapDb,
  fetchAllFromSupabase,
  fetchCustomersByUserDb,
  fetchPublicCafesDb,
  fetchQrAlertsDb,
  fetchRewardsForPublicCafesDb,
  type RewardsFetchDiagnostics,
  fetchUserBranchBindingDb,
  fetchUserProfileDb,
  fetchUserSessionTokenDb,
  fetchVouchersForCustomerDb,
  findCustomerForCafeByUserDb,
  formatBirthDateIso,
  generateSessionToken,
  getActiveSessionTokenLocal,
  getOrCreateDeviceId,
  getSessionTokenStorageKey,
  insertCafeRow,
  insertClaimCodesDb,
  insertQrAlertDb,
  mapAuthErrorMessage,
  mapCustomerAuthErrorMessage,
  insertCustomerDb,
  insertTransactionDb,
  insertVoucherDb,
  isCustomerPhoneAliasEmail,
  isValidIraqPhone,
  isValidUuid,
  mapDbCafeToMerchant,
  mapDbCustomerToProfile,
  normalizeIraqPhoneLocal,
  normalizeIraqiGovernorate,
  normalizePasswordDigits,
  normalizePositiveInt,
  normalizeRewardItem,
  phonesMatchIraq,
  readActiveVouchersLocalCache,
  readCafeBranchesLocal,
  readQrAlertsLocal,
  redeemVoucherDb,
  removeActiveVoucherLocalCache,
  removeCafeBranchesLocal,
  resolveValidCafeUuid,
  resolveValidCustomerUuid,
  rewardBelongsToCafe,
  saveActiveVoucherLocalCache,
  saveCafeBranchesLocal,
  saveRewardToSupabaseDb,
  setActiveSessionTokenLocal,
  syncActiveVouchersLocalCacheForCafe,
  syncCafeBranchesDb,
  toCustomerAuthEmail,
  updateCafeDetailsDb,
  updateCafeGpsSettingsDb,
  updateCafeLogoDb,
  updateCafeMerchantFieldsDb,
  updateCafeRewardPercentageDb,
  updateCafeSubscriptionDb,
  updateCustomerDb,
  updateUserSessionTokenDb,
  verifyAndConsumeClaimCodeDb,
  verifyBranchGeofence,
} from '../lib/supabaseDb';
import {removeCafeLogoLocal, saveCafeLogoLocal} from '../lib/businessLogo';
import {
  RewardsSubView,
  clearCustomerNavHash,
  clearCustomerNavState,
  customerTabToRoute,
  readInitialCustomerNav,
  routeToCustomerTab,
  saveCustomerNavState,
} from '../lib/customerNavState';
import {
  MatchedStaffCafeOption,
  STAFF_ROLE_LABELS,
  authenticateStaffAcrossBusinessesDb,
  buildStaffSessionFromMember,
  clearActiveStaffSession,
  normalizeStaffLoginInputs,
  readLastActiveStaffSession,
  saveActiveStaffSession,
} from '../lib/cafeStaff';

const PORTAL_STAFF_SESSION_FLAG = 'wafr_portal_staff_session_active_v1';

function setPortalStaffSessionFlag(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(PORTAL_STAFF_SESSION_FLAG, '1');
    } else {
      window.localStorage.removeItem(PORTAL_STAFF_SESSION_FLAG);
    }
  } catch {
    // ignore storage errors
  }
}

function hasPortalStaffSessionFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PORTAL_STAFF_SESSION_FLAG) === '1';
  } catch {
    return false;
  }
}

interface ToastMessage {
  id: number;
  title: string;
  detail?: string;
  tone: 'success' | 'info' | 'warning';
}

export type PushPermissionStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export interface PushBannerPayload {
  id: number;
  title: string;
  body: string;
  merchantId: string;
  merchantName: string;
  customerId: string;
  giftLabel: string;
  imageUrl?: string;
}

export interface BirthdayFocusRequest {
  merchantId: string;
  customerId: string;
  nonce: number;
}

export interface PendingQrConfirm {
  merchant: Merchant;
  originalBranchName: string;
  scannedBranchParam?: string;
  reason: 'outside_gps' | 'different_branch';
  distanceMeters?: number;
  latitude?: number;
  longitude?: number;
}

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export const IFRAME_NOTIFICATIONS_NOTICE =
  'الإشعارات لا تعمل داخل معاينة AI Studio، افتح التطبيق في تبويب مستقل أو بعد النشر لتفعيلها.';

function getBrowserNotificationPermission(): PushPermissionStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as PushPermissionStatus;
}

interface PersistedState {
  customers: CustomerProfile[];
  activeCustomerId: string;
  merchants: Merchant[];
  stampCards: StampCard[];
  rewards: RewardItem[];
  vouchers: ActiveVoucher[];
  transactions: LoyaltyTransaction[];
  campaigns: MerchantCampaign[];
  merchantRules: MerchantRules;
  claimCodes: ClaimCode[];
  birthdayGreetingsSent: Record<string, string>;
}

const DEFAULT_STATE: PersistedState = {
  customers: INITIAL_CUSTOMERS,
  activeCustomerId: INITIAL_CUSTOMERS[0].id,
  merchants: INITIAL_MERCHANTS,
  stampCards: INITIAL_STAMP_CARDS,
  rewards: INITIAL_REWARDS,
  vouchers: INITIAL_VOUCHERS,
  transactions: INITIAL_TRANSACTIONS,
  campaigns: INITIAL_CAMPAIGNS,
  merchantRules: INITIAL_MERCHANT_RULES,
  claimCodes: INITIAL_CLAIM_CODES,
  birthdayGreetingsSent: {},
};

function nowDateAndTime() {
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const hours = String(now.getHours()).padStart(2, '0');
  const mins = String(now.getMinutes()).padStart(2, '0');
  return {date, time: `${hours}:${mins}`};
}

function makeReference(): string {
  const num = Math.floor(10000 + Math.random() * 89999);
  return `WFR-${num}`;
}

function makeVoucherCode(shortCode: string): string {
  const digits = Math.floor(1000 + Math.random() * 8999);
  return `WFR-${digits}-${shortCode}`;
}

interface WafrContextValue {
  route: AppRoute;
  setRoute: (route: AppRoute) => void;
  authUserProfile: AuthUserProfile | null;
  authLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithPassword: (
    identifier: string,
    password: string
  ) => Promise<{
    ok: boolean;
    message?: string;
    staffMatches?: MatchedStaffCafeOption[];
  }>;
  completeStaffPortalLogin: (option: MatchedStaffCafeOption) => Promise<{ok: boolean; message?: string}>;
  signOut: () => Promise<void>;
  customerAuthProfile: CustomerAuthProfile | null;
  customerMembershipsLoading: boolean;
  customerAuthError: string | null;
  clearCustomerAuthError: () => void;
  selectedCustomerCafeId: string | null;
  setSelectedCustomerCafeId: (cafeId: string | null) => void;
  selectedCustomerBranchId: string | null;
  setSelectedCustomerBranchId: (branchId: string | null) => void;
  rewardsSubView: RewardsSubView;
  setRewardsSubView: (view: RewardsSubView) => void;
  pendingQrCafeId: string | null;
  pendingQrBranchName: string | null;
  pendingQrConfirm: PendingQrConfirm | null;
  confirmPendingQrMismatch: () => Promise<void>;
  cancelPendingQrMismatch: () => void;
  qrAlerts: QrMismatchAlert[];
  isJoiningFromQr: boolean;
  customerSignIn: (identifier: string, password: string) => Promise<{ok: boolean; message?: string}>;
  customerSignUp: (input: {
    fullName: string;
    phone: string;
    email?: string;
    password: string;
  }) => Promise<{ok: boolean; needsEmailConfirmation?: boolean; message?: string}>;
  customerSignOut: () => Promise<void>;
  getCustomerRecordForCafe: (cafeId: string) => CustomerProfile | null;
  ensureCustomerRecordForCafe: (cafeId: string) => Promise<CustomerProfile | null>;
  getCustomerVouchersForCafe: (cafeId: string) => ActiveVoucher[];
  refreshVouchersForCafe: (
    cafeId: string,
    options?: {knownCustomerIds?: string[]; optimisticVoucher?: ActiveVoucher | null}
  ) => Promise<{vouchers: ActiveVoucher[]; ok: boolean; error?: string}>;
  getCustomerTransactionsForCafe: (cafeId: string) => LoyaltyTransaction[];
  getCustomerAllIds: () => Set<string>;
  customers: CustomerProfile[];
  activeCustomer: CustomerProfile;
  setActiveCustomerId: (id: string) => void;
  addCustomer: (input: {
    cafeId: string;
    fullName: string;
    phone: string;
    birthDate?: string;
  }) => Promise<{ok: boolean; duplicate?: boolean; message: string; customer?: CustomerProfile}>;
  merchants: Merchant[];
  branchesByMerchant: Record<string, MerchantBranchRecord[]>;
  stampCards: StampCard[];
  rewards: RewardItem[];
  vouchers: ActiveVoucher[];
  transactions: LoyaltyTransaction[];
  campaigns: MerchantCampaign[];
  merchantRules: MerchantRules;
  claimCodes: ClaimCode[];
  birthdayGreetingsSent: Record<string, string>;
  supabaseConnection: SupabaseConnectionState;
  cafesEmpty: boolean;
  isSyncingSupabase: boolean;
  rewardsRefreshing: boolean;
  lastRewardsSyncError: string | null;
  lastRewardsDiagnostics: RewardsFetchDiagnostics | null;
  refreshRewards: (
    cafeId?: string,
    options?: {forceRemote?: boolean; bypassCache?: boolean; notifyOnSuccess?: boolean}
  ) => Promise<void>;
  refreshFromSupabase: (customerOverride?: CustomerAuthProfile | null) => Promise<void>;
  createDemoCafeInSupabase: () => Promise<boolean>;
  toast: ToastMessage | null;
  dismissToast: () => void;
  notify: (title: string, detail?: string, tone?: ToastMessage['tone']) => void;
  pushPermission: PushPermissionStatus;
  pushBanner: PushBannerPayload | null;
  dismissPushBanner: () => void;
  birthdayFocusRequest: BirthdayFocusRequest | null;
  clearBirthdayFocusRequest: () => void;
  requestPushPermission: () => Promise<PushPermissionStatus>;
  sendBrowserNotification: (event: {
    key: string;
    title: string;
    body: string;
    icon?: string;
    forceTest?: boolean;
  }) => boolean;
  sendTestBrowserNotification: () => {ok: boolean; message: string};
  triggerBirthdayPushNotification: (merchantId: string, customerId?: string) => void;
  openBirthdayGiftFromPush: (merchantId: string, customerId: string) => void;
  updateCustomerBirthDate: (customerId: string, day: number, month: number) => boolean;
  simulateCustomerBirthdayToday: (customerId: string, merchantId?: string) => void;
  updateMerchantBirthdaySettings: (merchantId: string, partial: Partial<BirthdaySettings>) => void;
  claimBirthdayGift: (
    merchantId: string,
    customerId?: string
  ) => Promise<{ok: boolean; message: string; voucher?: ActiveVoucher; pointsAdded?: number}>;
  sendBirthdayGreetingSimulation: (
    merchantId: string,
    customerId: string
  ) => {ok: boolean; formattedMessage: string};
  grantPurchasePoints: (params: {
    customerId: string;
    merchantId: string;
    amountIqd: number;
    branch: string;
    employeeName: string;
    note?: string;
    includeStamp?: boolean;
  }) => {pointsEarned: number; reference: string} | null;
  grantBonusPoints: (params: {
    customerId: string;
    merchantId: string;
    points: number;
    branch?: string;
    employeeName?: string;
    note?: string;
  }) => {pointsEarned: number; reference: string} | null;
  addStampToCard: (cardId: string, employeeName?: string) => boolean;
  claimStampCardReward: (cardId: string) => Promise<ActiveVoucher | null>;
  redeemReward: (rewardId: string, expectedCafeId?: string) => Promise<ActiveVoucher | null>;
  redeemMerchantPointsVoucher: (merchantId: string) => Promise<ActiveVoucher | null>;
  verifyVoucherCode: (
    code: string
  ) => Promise<{ok: boolean; message: string; voucher?: ActiveVoucher}>;
  generateClaimCodes: (params: {
    merchantId: string;
    count: number;
    rewardType: ClaimCodeRewardType;
    value: number;
  }) => ClaimCode[];
  redeemClaimCode: (
    rawCode: string,
    expectedCafeId?: string
  ) => Promise<{
    ok: boolean;
    reason?: 'invalid' | 'used' | 'wrong_cafe';
    message: string;
    claimCode?: ClaimCode;
  }>;
  updateMerchantStatus: (merchantId: string, status: MerchantStatus) => void;
  deleteMerchant: (merchantId: string) => Promise<{ok: boolean}>;
  updateMerchantDetails: (
    merchantId: string,
    input: {
      name: string;
      ownerName: string;
      ownerPhone: string;
      city: string;
      branches: number;
      logoUrl?: string | null;
      branchList?: Array<{id?: string; name: string; cashierName?: string; status?: 'نشط' | 'موقوف'}>;
    }
  ) => Promise<{ok: boolean; message?: string}>;
  updateMerchantLogo: (
    merchantId: string,
    logoUrl: string | null
  ) => Promise<{ok: boolean; syncedRemote?: boolean; message?: string}>;
  updateMerchantGpsSettings: (
    merchantId: string,
    settings: CafeGpsSettings
  ) => Promise<{ok: boolean}>;
  updateMerchantRewardRate: (merchantId: string, rewardRatePercent: number) => void;
  updateMerchantRewardTitle: (merchantId: string, rewardTitle: string) => boolean;
  updateMerchantRewardConfig: (
    merchantId: string,
    config: {
      rewardTitle: string;
      rewardImageUrl: string;
      rewardImageIsCustom: boolean;
    }
  ) => boolean;
  addMerchantReward: (input: {
    merchantId: string;
    branchId?: string | null;
    title: string;
    description: string;
    category: RewardItem['category'];
    rewardMode?: RewardMode;
    pointsCost: number;
    stampsCost?: number;
    voucherLabel?: string;
    valueIqd: number;
    isActive?: boolean;
    isPrimary?: boolean;
    imageUrl?: string;
  }) => Promise<{ok: boolean; reward?: RewardItem; error?: string}>;
  updateMerchantReward: (
    rewardId: string,
    input: {
      merchantId?: string;
      isPrimary?: boolean;
      branchId?: string | null;
      title: string;
      description: string;
      category: RewardItem['category'];
      rewardMode: RewardMode;
      pointsCost: number;
      stampsCost?: number;
      voucherLabel?: string;
      valueIqd: number;
      isActive?: boolean;
      imageUrl?: string;
    }
  ) => Promise<{ok: boolean; error?: string}>;
  toggleMerchantRewardActive: (rewardId: string, merchantId?: string) => void;
  deleteMerchantReward: (rewardId: string, merchantId?: string) => void;
  renewMerchantSubscription: (
    merchantId: string,
    planId: SubscriptionPlanId,
    paymentMethod: string
  ) => Promise<boolean>;
  addMerchant: (input: {
    name: string;
    ownerPhone?: string;
    ownerEmail?: string;
    category?: string;
    city: string;
    branches: number;
    branchNames?: string[];
    contactName: string;
    rewardRatePercent: number;
    planId: SubscriptionPlanId;
    logoUrl?: string | null;
    onPersisted?: (merchant: Merchant, branches: MerchantBranchRecord[]) => void;
  }) => {
    ok: boolean;
    message?: string;
    createdMerchant?: Merchant;
    createdBranches?: MerchantBranchRecord[];
    persistingRemotely?: boolean;
  };
  updateMerchantRules: (partial: Partial<MerchantRules>) => void;
  addCampaign: (campaign: Omit<MerchantCampaign, 'id' | 'redemptions'>) => void;
  resetDemoData: () => void;
}

function readQueryParamAlias(keys: string[]): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const searchParams = new URLSearchParams(window.location.search);
    for (const key of keys) {
      const value = searchParams.get(key);
      if (value && value.trim()) return value.trim();
    }
    if (window.location.hash.includes('?')) {
      const hashQuery = window.location.hash.slice(window.location.hash.indexOf('?') + 1);
      const hashParams = new URLSearchParams(hashQuery);
      for (const key of keys) {
        const value = hashParams.get(key);
        if (value && value.trim()) return value.trim();
      }
    }
    return null;
  } catch {
    return null;
  }
}

function readInitialQrCafeId(): string | null {
  const cleaned = readQueryParamAlias(['cafe', 'cafe_id', 'cafeId']);
  if (!cleaned || cleaned.length > 128 || !/^[A-Za-z0-9_-]+$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function readInitialQrBranchId(): string | null {
  const cleaned = readQueryParamAlias(['branch', 'branch_id', 'branchId']);
  if (!cleaned || cleaned.length > 128) return null;
  return cleaned;
}

function readInitialQrBranchName(): string | null {
  const cleaned = readQueryParamAlias(['branchName', 'branch_name']);
  if (!cleaned || cleaned.length > 128) return null;
  return cleaned;
}

function clearQrCafeIdFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of [
      'cafe',
      'cafe_id',
      'cafeId',
      'branch',
      'branch_id',
      'branchId',
      'branchName',
      'branch_name',
    ]) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState({}, document.title, url.toString());
    }
  } catch {
    // Ignore history API restrictions inside sandboxed iframes
  }
}

const WafrContext = createContext<WafrContextValue | null>(null);

export function WafrProvider({children}: {children: React.ReactNode}) {
  const [pendingQrCafeId, setPendingQrCafeId] = useState<string | null>(() => readInitialQrCafeId());
  const [pendingQrBranchId, setPendingQrBranchId] = useState<string | null>(() =>
    readInitialQrBranchId()
  );
  const [pendingQrBranchName, setPendingQrBranchName] = useState<string | null>(() =>
    readInitialQrBranchName()
  );
  const [pendingQrConfirm, setPendingQrConfirm] = useState<PendingQrConfirm | null>(null);
  const [qrAlerts, setQrAlerts] = useState<QrMismatchAlert[]>(() => readQrAlertsLocal());
  const [branchesByMerchant, setBranchesByMerchant] = useState<
    Record<string, MerchantBranchRecord[]>
  >({});
  const [isJoiningFromQr, setIsJoiningFromQr] = useState(false);
  const processedQrKeyRef = useRef<string | null>(null);
  const initialQrCafeIdRef = useRef<string | null>(readInitialQrCafeId());
  const initialCustomerNavRef = useRef(readInitialCustomerNav());
  const userNavigatedRef = useRef(false);
  const restoredNavUserIdRef = useRef<string | null>(null);
  const [route, setRouteRaw] = useState<AppRoute>(() => {
    if (initialQrCafeIdRef.current) return 'customer';
    const restoredRoute = customerTabToRoute(initialCustomerNavRef.current?.activeCustomerTab);
    return restoredRoute || 'landing';
  });
  const [authUserProfile, setAuthUserProfile] = useState<AuthUserProfile | null>(null);
  const [customerAuthProfile, setCustomerAuthProfile] = useState<CustomerAuthProfile | null>(null);
  const [customerMembershipsLoading, setCustomerMembershipsLoading] = useState(false);
  const customerAuthProfileRef = useRef<CustomerAuthProfile | null>(null);
  const activeSessionTokenRef = useRef<string | null>(null);
  const customerSigningInRef = useRef(false);
  useEffect(() => {
    customerAuthProfileRef.current = customerAuthProfile;
  }, [customerAuthProfile]);
  const [customerAuthError, setCustomerAuthError] = useState<string | null>(null);
  const clearCustomerAuthError = useCallback(() => setCustomerAuthError(null), []);
  const SELECTED_CAFE_SESSION_KEY = 'wafr_selected_customer_cafe_id_v1';
  const [selectedCustomerCafeId, setSelectedCustomerCafeIdRaw] = useState<string | null>(() => {
    if (initialQrCafeIdRef.current) return null;
    if (initialCustomerNavRef.current?.activeBusinessId) {
      return initialCustomerNavRef.current.activeBusinessId;
    }
    if (typeof window === 'undefined') return null;
    try {
      const saved = window.sessionStorage.getItem(SELECTED_CAFE_SESSION_KEY)?.trim();
      return saved || null;
    } catch {
      return null;
    }
  });
  const selectedCustomerCafeIdRef = useRef<string | null>(selectedCustomerCafeId);
  useEffect(() => {
    selectedCustomerCafeIdRef.current = selectedCustomerCafeId;
  }, [selectedCustomerCafeId]);
  const [selectedCustomerBranchId, setSelectedCustomerBranchIdRaw] = useState<string | null>(() => {
    const qrBranch = readInitialQrBranchId();
    if (qrBranch) return qrBranch;
    return initialCustomerNavRef.current?.activeBranchId || null;
  });
  const setSelectedCustomerBranchId = useCallback((branchId: string | null) => {
    const cleaned = branchId?.trim() || null;
    setSelectedCustomerBranchIdRaw(cleaned);
  }, []);
  const [rewardsSubView, setRewardsSubView] = useState<RewardsSubView>(
    () => initialCustomerNavRef.current?.rewardsView || 'catalog'
  );
  const setSelectedCustomerCafeId = useCallback((cafeId: string | null) => {
    const cleaned = cafeId?.trim() || null;
    const prevCafeId = selectedCustomerCafeIdRef.current;
    selectedCustomerCafeIdRef.current = cleaned;
    setSelectedCustomerCafeIdRaw(cleaned);
    if (!cleaned || (prevCafeId && prevCafeId.toLowerCase() !== cleaned.toLowerCase())) {
      setSelectedCustomerBranchIdRaw(null);
    }
    if (typeof window === 'undefined') return;
    try {
      if (cleaned) {
        window.sessionStorage.setItem(SELECTED_CAFE_SESSION_KEY, cleaned);
      } else {
        window.sessionStorage.removeItem(SELECTED_CAFE_SESSION_KEY);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const clearAuthError = useCallback(() => setAuthError(null), []);
  const [state, setState] = useState<PersistedState>(DEFAULT_STATE);
  const merchantsRef = useRef<Merchant[]>(DEFAULT_STATE.merchants);
  useEffect(() => {
    merchantsRef.current = state.merchants;
  }, [state.merchants]);
  const customersRef = useRef<CustomerProfile[]>(DEFAULT_STATE.customers);
  useEffect(() => {
    customersRef.current = state.customers;
  }, [state.customers]);
  const recentIssuedVouchersRef = useRef<Map<string, {voucher: ActiveVoucher; issuedAt: number}>>(
    new Map()
  );
  const [supabaseConnection, setSupabaseConnection] = useState<SupabaseConnectionState>({
    status: 'checking',
    message: 'جارٍ التحقق من الاتصال...',
  });
  const [cafesEmpty, setCafesEmpty] = useState(false);
  const [isSyncingSupabase, setIsSyncingSupabase] = useState(false);
  const [rewardsRefreshing, setRewardsRefreshing] = useState(false);
  const [lastRewardsSyncError, setLastRewardsSyncError] = useState<string | null>(null);
  const [lastRewardsDiagnostics, setLastRewardsDiagnostics] =
    useState<RewardsFetchDiagnostics | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [pushPermission, setPushPermission] = useState<PushPermissionStatus>(() =>
    getBrowserNotificationPermission()
  );
  const [pushBanner, setPushBanner] = useState<PushBannerPayload | null>(null);
  const [birthdayFocusRequest, setBirthdayFocusRequest] =
    useState<BirthdayFocusRequest | null>(null);
  const sentBrowserNotificationsRef = useRef<Set<string>>(new Set());

  const sendBrowserNotification = useCallback(
    (event: {
      key: string;
      title: string;
      body: string;
      icon?: string;
      forceTest?: boolean;
    }): boolean => {
      if (typeof window === 'undefined' || !('Notification' in window)) {
        setPushPermission('unsupported');
        return false;
      }
      const perm = Notification.permission as PushPermissionStatus;
      setPushPermission(perm);
      if (perm !== 'granted') return false;

      if (!event.forceTest && sentBrowserNotificationsRef.current.has(event.key)) {
        return false;
      }

      sentBrowserNotificationsRef.current.add(event.key);
const options: NotificationOptions = {
  body: event.body,
  icon: event.icon || '/icons/icon-192.png',
  tag: event.key,
};

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.ready
    .then((reg) => reg.showNotification(event.title, options))
    .catch(() => {
      try {
        new Notification(event.title, options);
      } catch {
        // Fallback failed
      }
    });
  return true;
}

    try {
      new Notification(event.title, options);
      return true;
        } catch {
      return false;
    }
  }, []);


  const sendTestBrowserNotification = useCallback((): {ok: boolean; message: string} => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushPermission('unsupported');
      return {ok: false, message: 'المتصفح لا يدعم إشعارات سطح المكتب.'};
    }
    const perm = Notification.permission as PushPermissionStatus;
    setPushPermission(perm);
    if (perm !== 'granted') {
      if (isRunningInIframe()) {
        return {ok: false, message: IFRAME_NOTIFICATIONS_NOTICE};
      }
      return {
        ok: false,
        message:
          perm === 'denied'
            ? 'الإشعارات محظورة من إعدادات المتصفح.'
            : 'فعّل الإشعارات أولاً لإرسال إشعار تجريبي.',
      };
    }
    const sent = sendBrowserNotification({
      key: `wafr-test-${Date.now()}`,
      title: 'إشعار تجريبي من WAFR | وفر',
      body: 'إشعارات المتصفح تعمل بنجاح وستصلك تحديثات النقاط والقسائم فوراً.',
      forceTest: true,
    });
    return sent
      ? {ok: true, message: 'تم إرسال إشعار تجريبي بنجاح.'}
      : {ok: false, message: 'تعذر عرض الإشعار التجريبي في هذا المتصفح.'};
  }, [sendBrowserNotification]);

  const dismissPushBanner = useCallback(() => setPushBanner(null), []);
  const clearBirthdayFocusRequest = useCallback(() => setBirthdayFocusRequest(null), []);

  useEffect(() => {
    if (!pushBanner) return;
    const timer = window.setTimeout(() => {
      setPushBanner((curr) => (curr && curr.id === pushBanner.id ? null : curr));
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [pushBanner]);

  const refreshFromSupabase = useCallback(
    async (customerOverride?: CustomerAuthProfile | null) => {
      setIsSyncingSupabase(true);
      const effectiveCustomer =
        customerOverride !== undefined ? customerOverride : customerAuthProfileRef.current;
      if (effectiveCustomer) {
        setCustomerMembershipsLoading(true);
      }

      try {
        const [hydrated, publicCafes, userCustomerRows, fetchedAlerts, fetchedBranches] =
          await Promise.all([
            fetchAllFromSupabase(),
            effectiveCustomer ? fetchPublicCafesDb() : Promise.resolve([]),
            effectiveCustomer
              ? fetchCustomersByUserDb(effectiveCustomer.id, effectiveCustomer.phone)
              : Promise.resolve([]),
            fetchQrAlertsDb(),
            fetchAllBranchesMapDb(),
          ]);

        setSupabaseConnection(hydrated.connection);
        setCafesEmpty(hydrated.cafesEmpty);
        setQrAlerts(fetchedAlerts);
        setBranchesByMerchant((prev) => ({...prev, ...fetchedBranches}));

        const mappedUserCustomers = userCustomerRows.map(mapDbCustomerToProfile);

        setState((prev) => {
          // 1) Merge merchants: prefer freshly fetched DB rows and normalize governorate uniformly
          const merchantsById = new Map<string, Merchant>();
          if (hydrated.connection.status === 'connected') {
            hydrated.merchants.forEach((m) => merchantsById.set(m.id, m));
          } else {
            prev.merchants.forEach((m) => merchantsById.set(m.id, m));
          }
          publicCafes.forEach((cafe) => {
            const existing = merchantsById.get(cafe.id);
            if (!existing) {
              merchantsById.set(cafe.id, cafe);
            } else {
              merchantsById.set(cafe.id, {
                ...existing,
                ...cafe,
                city: normalizeIraqiGovernorate(cafe.city || existing.city),
              });
            }
          });
          const nextMerchants = (
            merchantsById.size > 0 ? Array.from(merchantsById.values()) : prev.merchants
          ).map((m) => {
            const knownBranches = fetchedBranches[m.id];
            if (knownBranches && knownBranches.length > 0 && knownBranches.length !== m.branches) {
              return {...m, branches: Math.max(m.branches || 1, knownBranches.length)};
            }
            return m;
          });

          // 2) Merge customers atomically so restored user memberships are NEVER wiped
          const customersById = new Map<string, CustomerProfile>();
          if (hydrated.connection.status === 'connected' && hydrated.customers.length > 0) {
            hydrated.customers.forEach((c) => customersById.set(c.id, c));
          } else {
            prev.customers.forEach((c) => customersById.set(c.id, c));
          }
          // Overlay freshly queried rows for the signed-in customer (matched by user_id / phone variants)
          mappedUserCustomers.forEach((mapped) => {
            const existing = customersById.get(mapped.id);
            customersById.set(
              mapped.id,
              existing ? {...existing, ...mapped, userId: mapped.userId || existing.userId} : mapped
            );
          });
          const nextCustomers =
            customersById.size > 0 ? Array.from(customersById.values()) : prev.customers;

          if (hydrated.connection.status === 'connected') {
            const rewardsById = new Map<string, RewardItem>();
            hydrated.rewards.forEach((rawReward) => {
              const normalized = normalizeRewardItem(rawReward, rawReward.merchantId, merchantsById);
              if (normalized) rewardsById.set(normalized.id, normalized);
            });
            // 3) Merge vouchers safely: Supabase is source of truth for redeemed/expired/active status,
            // while localStorage active-voucher cache preserves un-redeemed vouchers across page reloads
            // or transient/RLS SELECT delays.
            const cachedActiveVouchers = readActiveVouchersLocalCache();
            let nextVouchers = prev.vouchers;
            const byKey = new Map<string, ActiveVoucher>();
            const upsertVoucher = (v: ActiveVoucher) => {
              const normCode = String(v.code || '').trim().toUpperCase();
              const key = normCode ? `code:${normCode}` : `id:${String(v.id || '').trim().toLowerCase()}`;
              const existing = byKey.get(key);
              if (!existing) {
                byKey.set(key, v);
                return;
              }
              const incomingFinal =
                v.status === 'تم الاستخدام' ||
                v.lifecycleStatus === 'redeemed' ||
                v.lifecycleStatus === 'expired';
              const existingFinal =
                existing.status === 'تم الاستخدام' ||
                existing.lifecycleStatus === 'redeemed' ||
                existing.lifecycleStatus === 'expired';
              const preferIncoming =
                (incomingFinal && !existingFinal) ||
                (!existingFinal && isValidUuid(v.id) && !isValidUuid(existing.id));
              byKey.set(
                key,
                preferIncoming
                  ? {
                      ...existing,
                      ...v,
                      pointsUsed: v.pointsUsed || existing.pointsUsed,
                      rewardId: existing.rewardId || v.rewardId,
                      customerPhone: v.customerPhone || existing.customerPhone,
                      customerEmail: v.customerEmail || existing.customerEmail,
                      userId: v.userId || existing.userId,
                    }
                  : {
                      ...v,
                      ...existing,
                      customerPhone: existing.customerPhone || v.customerPhone,
                      customerEmail: existing.customerEmail || v.customerEmail,
                      userId: existing.userId || v.userId,
                    }
              );
            };

            if (hydrated.vouchersLoaded !== false) {
              hydrated.vouchers.forEach((v) => {
                upsertVoucher(v);
                if (
                  v.code &&
                  (v.status === 'تم الاستخدام' ||
                    v.lifecycleStatus === 'redeemed' ||
                    v.lifecycleStatus === 'expired')
                ) {
                  removeActiveVoucherLocalCache(v.code, v.merchantId);
                  recentIssuedVouchersRef.current.delete(`code:${v.code.trim().toUpperCase()}`);
                }
              });
              // Preserve active cached vouchers that were NOT marked redeemed/expired by the server
              cachedActiveVouchers.forEach((cv) => {
                const normCode = String(cv.code || '').trim().toUpperCase();
                const key = normCode ? `code:${normCode}` : `id:${String(cv.id || '').trim().toLowerCase()}`;
                if (!byKey.has(key)) {
                  upsertVoucher(cv);
                }
              });
              prev.vouchers.forEach((pv) => {
                const normCode = String(pv.code || '').trim().toUpperCase();
                const key = normCode ? `code:${normCode}` : `id:${String(pv.id || '').trim().toLowerCase()}`;
                if (
                  !byKey.has(key) &&
                  pv.status === 'جاهز للاستخدام' &&
                  pv.lifecycleStatus !== 'redeemed' &&
                  pv.lifecycleStatus !== 'expired'
                ) {
                  upsertVoucher(pv);
                }
              });
              for (const [key, entry] of recentIssuedVouchersRef.current.entries()) {
                if (!byKey.has(key)) {
                  upsertVoucher(entry.voucher);
                } else if (isValidUuid(byKey.get(key)?.id)) {
                  recentIssuedVouchersRef.current.delete(key);
                }
              }
              nextVouchers = Array.from(byKey.values()).sort(compareVouchersNewestFirst);
            } else {
              // Temporary/RLS SELECT failure: keep existing state + localStorage active cache intact
              prev.vouchers.forEach(upsertVoucher);
              cachedActiveVouchers.forEach(upsertVoucher);
              for (const [, entry] of recentIssuedVouchersRef.current.entries()) {
                upsertVoucher(entry.voucher);
              }
              nextVouchers = Array.from(byKey.values()).sort(compareVouchersNewestFirst);
            }

            return {
              ...prev,
              merchants: nextMerchants,
              customers: nextCustomers,
              activeCustomerId:
                hydrated.customers.length > 0 ? hydrated.customers[0].id : prev.activeCustomerId,
              claimCodes: hydrated.claimCodes,
              vouchers: nextVouchers,
              transactions: hydrated.transactions,
              rewards: Array.from(rewardsById.values()),
            };
          }

          return {
            ...prev,
            merchants: nextMerchants,
            customers: nextCustomers,
          };
        });
      } catch (err) {
        console.error('[WAFR Sync] Failed to refresh data:', err);
        setSupabaseConnection({
          status: 'error',
          message: 'تعذر الوصول إلى الخادم حالياً',
          lastCheckedAt: nowDateAndTime().time,
        });
      } finally {
        setIsSyncingSupabase(false);
        if (effectiveCustomer) {
          setCustomerMembershipsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    void refreshFromSupabase();
  }, [refreshFromSupabase]);

  const setRoute = useCallback(
    (next: AppRoute) => {
      userNavigatedRef.current = true;
      if (authUserProfile) {
        if (authUserProfile.role === 'staff' && (next === 'admin' || next === 'merchant')) {
          setRouteRaw('employee');
          window.scrollTo({top: 0, behavior: 'smooth'});
          return;
        }
        if (authUserProfile.role === 'owner' && next === 'admin') {
          setRouteRaw('merchant');
          window.scrollTo({top: 0, behavior: 'smooth'});
          return;
        }
      }
      if (next === 'landing') {
        clearCustomerNavHash();
        if (!authUserProfile) {
          saveCustomerNavState(
            {
              activeBusinessId: selectedCustomerCafeIdRef.current,
              activeBranchId: selectedCustomerBranchId,
              activeCustomerTab: null,
              rewardsView: rewardsSubView,
              updatedAt: Date.now(),
            },
            customerAuthProfileRef.current?.id
          );
        }
      }
      setRouteRaw(next);
      window.scrollTo({top: 0, behavior: 'smooth'});
    },
    [authUserProfile, rewardsSubView, selectedCustomerBranchId]
  );

  // Helper to build a customer profile strictly from authenticated Supabase user metadata
  const buildCustomerAuthProfile = useCallback(
    (user: {
      id: string;
      email?: string | null;
      user_metadata?: Record<string, unknown> | null;
    }): CustomerAuthProfile => {
      const meta = (user.user_metadata || {}) as Record<string, unknown>;
      const rawEmail = (user.email || '').trim().toLowerCase();
      const isAlias = isCustomerPhoneAliasEmail(rawEmail);
      const phoneFromMeta =
        typeof meta.phone === 'string' ? normalizeIraqPhoneLocal(meta.phone) : '';
      const phoneFromEmail = isAlias ? extractPhoneFromAliasEmail(rawEmail) : '';
      const phone = phoneFromMeta || phoneFromEmail || '';
      const fullName =
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.name === 'string' && meta.name.trim()) ||
        (phone ? `زبون ${phone.slice(-4)}` : 'زبون وفر');
      const displayIdentifier = isAlias ? phone || rawEmail : rawEmail || phone;
      return {
        id: user.id,
        fullName,
        phone,
        email: rawEmail,
        displayIdentifier,
        isPhoneAliasEmail: isAlias,
      };
    },
    []
  );

  // Restore real Supabase Auth session on mount and stay synced with auth changes
  useEffect(() => {
    let active = true;

    const loadSessionProfile = async (session: {
      user: {id: string; email?: string | null; user_metadata?: Record<string, unknown> | null};
      access_token?: string | null;
    }) => {
      const user = session.user;
      const metaRole = String(user.user_metadata?.role || '').trim().toLowerCase();
      const isPhoneAlias = isCustomerPhoneAliasEmail(user.email);
      const isMarkedCustomer = metaRole === 'customer' || isPhoneAlias;

      // Phone-alias accounts are strictly unified customer accounts and never have staff/admin roles
      if (isPhoneAlias) {
        const customerProfile = buildCustomerAuthProfile(user);
        customerAuthProfileRef.current = customerProfile;
        setAuthUserProfile(null);
        setAuthError(null);
        setCustomerAuthError(null);
        setCustomerAuthProfile(customerProfile);
        await refreshFromSupabase(customerProfile);
        return;
      }

      // Always check staff/owner/admin table first so roles come ONLY from user_profiles
      const {profile, error} = await fetchUserProfileDb(
        user.id,
        user.email,
        session.access_token,
        {silentNotFound: isMarkedCustomer}
      );
      if (!active) return;

      if (profile && !error) {
        let enrichedProfile: AuthUserProfile = profile;
        // Enforce branch/device binding for staff accounts on session restore
        if (profile.role === 'staff' && profile.cafeId) {
          const deviceId = getOrCreateDeviceId();
          const binding = await fetchUserBranchBindingDb(profile.id);
          if (!active) return;
          const cafeMerchant = merchantsRef.current.find((m) => m.id === profile.cafeId);
          const firstBranch = readCafeBranchesLocal(profile.cafeId)[0];
          const assignedBranchName =
            binding.branchName || firstBranch?.name || cafeMerchant?.name || 'الفرع الأول';
          if (binding.boundDeviceId && binding.boundDeviceId !== deviceId) {
            clearActiveSessionTokenLocal(profile.id);
            activeSessionTokenRef.current = null;
            setAuthUserProfile(null);
            setCustomerAuthProfile(null);
            setAuthError(`هذا الحساب خاص بفرع ${assignedBranchName} فقط`);
            setRouteRaw('employee');
            await supabase.auth.signOut();
            return;
          }
          enrichedProfile = {
            ...profile,
            branchName: assignedBranchName,
            boundDeviceId: binding.boundDeviceId || deviceId,
          };
        }

        // Single-session lock check for branch/owner/staff accounts on session restore
        if (profile.role === 'staff' || profile.role === 'owner') {
          const localToken = getActiveSessionTokenLocal(profile.id);
          const {token: dbToken} = await fetchUserSessionTokenDb(profile.id);
          if (!active) return;

          if (localToken && dbToken && localToken !== dbToken) {
            clearActiveSessionTokenLocal(profile.id);
            activeSessionTokenRef.current = null;
            setAuthUserProfile(null);
            setCustomerAuthProfile(null);
            setAuthError(SESSION_REPLACED_MESSAGE);
            setRouteRaw(profile.role === 'owner' ? 'merchant' : 'employee');
            await supabase.auth.signOut();
            return;
          }

          const tokenToKeep = localToken || dbToken || generateSessionToken();
          activeSessionTokenRef.current = tokenToKeep;
          setActiveSessionTokenLocal(profile.id, tokenToKeep);
          if (!dbToken && !localToken) {
            void updateUserSessionTokenDb(profile.id, tokenToKeep);
          }
        }
        setAuthError(null);
        setCustomerAuthError(null);
        setAuthUserProfile(enrichedProfile);
        setCustomerAuthProfile(null);
        return;
      }

      if (isMarkedCustomer) {
        const customerProfile = buildCustomerAuthProfile(user);
        customerAuthProfileRef.current = customerProfile;
        setAuthUserProfile(null);
        setAuthError(null);
        setCustomerAuthError(null);
        setCustomerAuthProfile(customerProfile);
        await refreshFromSupabase(customerProfile);
        return;
      }

      // Neither a verified staff/owner/admin nor a customer account
      setAuthUserProfile(null);
      setCustomerAuthProfile(null);
      setAuthError(error || 'تعذر التحقق من صلاحيات الحساب.');
      await supabase.auth.signOut();
    };

    const initAuth = async () => {
      try {
        const {data} = await supabase.auth.getSession();
        const session = data.session;
        if (session?.user) {
          await loadSessionProfile(session);
        } else if (active) {
          const restoredStaff = hasPortalStaffSessionFlag()
            ? readLastActiveStaffSession()
            : null;
          if (restoredStaff?.cafeId) {
            setAuthUserProfile({
              id: `cafe_staff:${restoredStaff.staffId}`,
              role: 'staff',
              cafeId: restoredStaff.cafeId,
              fullName: restoredStaff.fullName,
              email: restoredStaff.contact || null,
              branchName: restoredStaff.cafeName || null,
              authSource: 'cafe_staff_pin',
            });
            setCustomerAuthProfile(null);
          } else {
            setPortalStaffSessionFlag(false);
            setAuthUserProfile(null);
            setCustomerAuthProfile(null);
          }
        }
      } catch {
        if (active) {
          setAuthUserProfile(null);
          setCustomerAuthProfile(null);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    void initAuth();

    const {data: listener} = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        setAuthUserProfile(null);
        if (!customerSigningInRef.current) {
          setCustomerAuthProfile(null);
        }
        return;
      }
      if ((event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') && session?.user) {
        if (customerSigningInRef.current) return;
        void loadSessionProfile(session);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [buildCustomerAuthProfile]);

  const finalizeCafeStaffPortalLogin = useCallback(
    async (
      session: ReturnType<typeof buildStaffSessionFromMember>,
      cafeNameHint?: string
    ): Promise<{ok: boolean; message?: string}> => {
      saveActiveStaffSession(session);
      setPortalStaffSessionFlag(true);
      const staffProfile: AuthUserProfile = {
        id: `cafe_staff:${session.staffId}`,
        role: 'staff',
        cafeId: session.cafeId,
        fullName: session.fullName,
        email: session.contact || null,
        branchName: cafeNameHint || session.cafeName || null,
        authSource: 'cafe_staff_pin',
      };
      activeSessionTokenRef.current = null;
      setAuthUserProfile(staffProfile);
      setCustomerAuthProfile(null);
      setAuthError(null);
      await refreshFromSupabase();
      setRouteRaw('employee');
      window.scrollTo({top: 0, behavior: 'smooth'});
      const resolvedCafeName =
        cafeNameHint ||
        session.cafeName ||
        merchantsRef.current.find((m) => m.id === session.cafeId)?.name ||
        'النشاط التجاري';
      setToast({
        id: Date.now(),
        title: `مرحباً ${session.fullName}`,
        detail: `تم تسجيل الدخول بدور «${STAFF_ROLE_LABELS[session.role]}» في ${resolvedCafeName}`,
        tone: 'success',
      });
      return {ok: true};
    },
    [refreshFromSupabase]
  );

  const completeStaffPortalLogin = useCallback(
    async (option: MatchedStaffCafeOption): Promise<{ok: boolean; message?: string}> => {
      const session = buildStaffSessionFromMember(option.member, 'contact', option.cafeName);
      return finalizeCafeStaffPortalLogin(session, option.cafeName);
    },
    [finalizeCafeStaffPortalLogin]
  );

  const signInWithPassword = useCallback(
    async (
      identifier: string,
      password: string
    ): Promise<{
      ok: boolean;
      message?: string;
      staffMatches?: MatchedStaffCafeOption[];
    }> => {
      setAuthError(null);
      const normalized = normalizeStaffLoginInputs(identifier, password);
      const cleanedIdentifier = normalized.cleanEmailOrContact;
      const cleanedPassword = normalizePasswordDigits(password);
      const pinInput = normalized.cleanPin;
      const isEmail = normalized.isEmail;
      const isNumericPin = /^\d+$/.test(pinInput);

      try {
        // 1) For email inputs (unless clearly a short numeric PIN), try Supabase Auth first
        let authFallbackEligible = !isEmail || isNumericPin;
        let nonCredentialAuthError: string | null = null;
        if (isEmail && !(isNumericPin && pinInput.length < 6)) {
          const {data, error} = await supabase.auth.signInWithPassword({
            email: normalized.cleanEmail,
            password: cleanedPassword,
          });
          if (!error && data.user) {
            const {profile, error: profileError} = await fetchUserProfileDb(
              data.user.id,
              data.user.email,
              data.session?.access_token
            );
            if (!profile || profileError) {
              await supabase.auth.signOut();
              const message =
                profileError ||
                'حسابك غير مفعّل أو لم تُحدّد له صلاحية بعد. يرجى التواصل مع إدارة المنصة.';
              setAuthUserProfile(null);
              setCustomerAuthProfile(null);
              setAuthError(message);
              return {ok: false, message};
            }

            let finalProfile: AuthUserProfile = profile;
            // Rule 2: Prevent opening a cashier/branch account from another branch or unauthorized device
            if (profile.role === 'staff' && profile.cafeId) {
              const deviceId = getOrCreateDeviceId();
              const binding = await fetchUserBranchBindingDb(profile.id);
              const cafeMerchant = merchantsRef.current.find((m) => m.id === profile.cafeId);
              const firstBranch = readCafeBranchesLocal(profile.cafeId)[0];
              const assignedBranchName =
                binding.branchName || firstBranch?.name || cafeMerchant?.name || 'الفرع الأول';
              const branchMessage = `هذا الحساب خاص بفرع ${assignedBranchName} فقط`;

              const urlBranch = readInitialQrBranchId();
              const branchParamMismatch =
                Boolean(urlBranch) &&
                urlBranch!.toLowerCase() !== (firstBranch?.id || '').toLowerCase() &&
                urlBranch!.toLowerCase() !== assignedBranchName.toLowerCase();

              let outsideGps = false;
              if (cafeMerchant?.gpsLockEnabled) {
                const geoCheck = await verifyBranchGeofence(cafeMerchant);
                if (!geoCheck.ok && geoCheck.reason === 'outside') {
                  outsideGps = true;
                }
              }

              if (
                (binding.boundDeviceId && binding.boundDeviceId !== deviceId) ||
                branchParamMismatch ||
                outsideGps
              ) {
                await supabase.auth.signOut();
                setAuthUserProfile(null);
                setCustomerAuthProfile(null);
                setAuthError(branchMessage);
                return {ok: false, message: branchMessage};
              }

              if (!binding.boundDeviceId) {
                void bindUserDeviceDb(profile.id, deviceId);
              }
              finalProfile = {
                ...profile,
                branchName: assignedBranchName,
                boundDeviceId: binding.boundDeviceId || deviceId,
                authSource: 'supabase_auth',
              };
            } else {
              finalProfile = {
                ...profile,
                authSource: 'supabase_auth',
              };
            }

            // Issue a fresh unique session_token for branch/owner/staff accounts to end previous sessions
            if (profile.role === 'staff' || profile.role === 'owner') {
              const freshToken = generateSessionToken();
              activeSessionTokenRef.current = freshToken;
              setActiveSessionTokenLocal(profile.id, freshToken);
              await updateUserSessionTokenDb(profile.id, freshToken);
            } else {
              activeSessionTokenRef.current = null;
            }

            setPortalStaffSessionFlag(false);
            setAuthUserProfile(finalProfile);
            setCustomerAuthProfile(null);
            setAuthError(null);
            await refreshFromSupabase();

            if (profile.role === 'admin') {
              setRouteRaw('admin');
            } else if (profile.role === 'owner') {
              setRouteRaw('merchant');
            } else {
              setRouteRaw('employee');
            }
            window.scrollTo({top: 0, behavior: 'smooth'});
            return {ok: true};
          }

          const isExpectedCredentialError =
            error?.code === 'invalid_credentials' ||
            error?.code === 'email_not_confirmed' ||
            /invalid login credentials|email not confirmed/i.test(error?.message || '');
          if (!isExpectedCredentialError && error) {
            console.error('[WAFR Auth] signInWithPassword failed:', {
              code: error?.code,
              message: error?.message,
              status: error?.status,
            });
            nonCredentialAuthError = mapAuthErrorMessage(error?.message);
          }

          authFallbackEligible = true;
        }

        // 2) Fallback: check public.cafe_staff (email/contact/phone + pin/pin_code)
        if (authFallbackEligible) {
          const staffRes = await authenticateStaffAcrossBusinessesDb({
            identifier: cleanedIdentifier,
            pinCode: pinInput,
            knownCafes: merchantsRef.current.map((m) => ({
              id: m.id,
              name: m.name,
              city: m.city,
            })),
          });

          if (staffRes.reason === 'multiple_matches' && staffRes.matches && staffRes.matches.length > 1) {
            setAuthError(null);
            return {
              ok: false,
              message: staffRes.message,
              staffMatches: staffRes.matches,
            };
          }

          if (staffRes.ok && staffRes.session) {
            return finalizeCafeStaffPortalLogin(staffRes.session, staffRes.session.cafeName);
          }

          if (
            !isEmail ||
            isNumericPin ||
            staffRes.reason === 'rls_denied' ||
            staffRes.reason === 'inactive' ||
            staffRes.reason === 'invalid_pin' ||
            staffRes.reason === 'pin_not_set'
          ) {
            const message =
              staffRes.message ||
              'تعذر تسجيل الدخول. يرجى التحقق من البريد الإلكتروني أو رقم الهاتف ورمز PIN.';
            setAuthError(message);
            return {ok: false, message};
          }

          if (nonCredentialAuthError) {
            setAuthError(nonCredentialAuthError);
            return {ok: false, message: nonCredentialAuthError};
          }
        }

        const fallbackMessage =
          'البريد الإلكتروني أو كلمة المرور / رمز PIN غير صحيحة. يرجى التحقق والمحاولة مرة أخرى.';
        setAuthError(fallbackMessage);
        return {ok: false, message: fallbackMessage};
      } catch (err) {
        console.error('[WAFR Auth] Unexpected sign-in exception:', err);
        const message = 'تعذر الاتصال بالخادم حالياً. يرجى المحاولة مرة أخرى.';
        setAuthError(message);
        return {ok: false, message};
      }
    },
    [finalizeCafeStaffPortalLogin, refreshFromSupabase]
  );

  const customerSignIn = useCallback(
    async (identifier: string, password: string): Promise<{ok: boolean; message?: string}> => {
      setCustomerAuthError(null);
      const trimmed = identifier.trim();
      if (!trimmed) {
        const message = 'يرجى إدخال رقم الهاتف العراقي أو البريد الإلكتروني.';
        setCustomerAuthError(message);
        return {ok: false, message};
      }
      if (!password) {
        const message = 'يرجى إدخال كلمة المرور.';
        setCustomerAuthError(message);
        return {ok: false, message};
      }

      const isEmail = trimmed.includes('@');
      let authEmail = trimmed.toLowerCase();
      if (!isEmail) {
        if (!isValidIraqPhone(trimmed)) {
          const message =
            'يرجى إدخال رقم هاتف عراقي صحيح مكون من 11 رقماً يبدأ بـ 07 (مثال: 07701234567) أو بريد إلكتروني صحيح.';
          setCustomerAuthError(message);
          return {ok: false, message};
        }
        authEmail = toCustomerAuthEmail(trimmed);
      }

      customerSigningInRef.current = true;
      try {
        // Isolate customer login from any active admin/owner/staff session (e.g. bluemoon@wafr.com or alialrihe12@gmail.com)
        if (authUserProfile?.id) {
          clearActiveSessionTokenLocal(authUserProfile.id);
        }
        activeSessionTokenRef.current = null;
        setAuthUserProfile(null);
        setAuthError(null);

        try {
          const {data: existingSess} = await supabase.auth.getSession();
          const existingEmail = existingSess?.session?.user?.email?.trim().toLowerCase() || '';
          if (existingSess?.session && existingEmail && existingEmail !== authEmail) {
            await supabase.auth.signOut({scope: 'local'});
          }
        } catch {
          // Proceed with sign-in attempt even if checking prior session fails
        }

        const {data, error} = await supabase.auth.signInWithPassword({
          email: authEmail,
          password: normalizePasswordDigits(password),
        });
        if (error || !data.user) {
          console.error('[WAFR CustomerAuth] signIn failed:', {
            code: error?.code,
            status: error?.status,
            name: error?.name,
            message: error?.message,
            authEmail,
          });
          const message = mapCustomerAuthErrorMessage(error?.message, 'signin', {
            code: error?.code,
            status: error?.status,
          });
          setCustomerAuthError(message);
          return {ok: false, message};
        }

        // Guard against logging in with an admin/owner/staff email into the customer portal
        if (!isCustomerPhoneAliasEmail(data.user.email)) {
          const {profile: staffProfile} = await fetchUserProfileDb(
            data.user.id,
            data.user.email,
            data.session?.access_token,
            {silentNotFound: true}
          );
          if (staffProfile) {
            await supabase.auth.signOut({scope: 'local'});
            setCustomerAuthProfile(null);
            setAuthUserProfile(null);
            const roleLabel =
              staffProfile.role === 'admin'
                ? 'مدير المنصة'
                : staffProfile.role === 'owner'
                  ? 'صاحب نشاط تجاري'
                  : 'موظف/كاشير';
            const message = `هذا البريد الإلكتروني مخصّص لحساب ${roleLabel} وليس لحساب الزبون. يرجى تسجيل الدخول برقم هاتف الزبون (07...) أو استخدام بوابة الإدارة/الشريك.`;
            setCustomerAuthError(message);
            return {ok: false, message};
          }
        }

        const profile = buildCustomerAuthProfile(data.user);
        customerAuthProfileRef.current = profile;
        setAuthUserProfile(null);
        setAuthError(null);
        setCustomerAuthProfile(profile);
        setCustomerAuthError(null);

        const savedNav = !pendingQrCafeId ? readInitialCustomerNav(profile.id) : null;
        restoredNavUserIdRef.current = profile.id;
        userNavigatedRef.current = true;
        if (!pendingQrCafeId && savedNav?.activeBusinessId) {
          setSelectedCustomerCafeId(savedNav.activeBusinessId);
          setSelectedCustomerBranchId(savedNav.activeBranchId ?? null);
          setRewardsSubView(savedNav.rewardsView ?? 'catalog');
        } else {
          setSelectedCustomerCafeId(null);
          setSelectedCustomerBranchId(null);
          setRewardsSubView('catalog');
        }

        const targetRoute = !pendingQrCafeId
          ? customerTabToRoute(savedNav?.activeCustomerTab) ||
            (routeToCustomerTab(route) ? route : 'customer')
          : 'customer';
        setRouteRaw(targetRoute);

        // Reload businesses + all customer memberships (e.g. كافيه المنصور & Blue moon perfume) right away
        await refreshFromSupabase(profile);

        // Keep user inside customer portal (never bounce back to landing)
        setRouteRaw((curr) => (routeToCustomerTab(curr) ? curr : targetRoute));
        window.scrollTo({top: 0, behavior: 'smooth'});
        setToast({
          id: Date.now(),
          title: `أهلاً بك يا ${profile.fullName}`,
          detail: 'تم فتح حسابك الموحّد وعرض بطاقاتك والأنشطة التجارية',
          tone: 'success',
        });
        return {ok: true};
      } catch (err) {
        console.error('[WAFR CustomerAuth] unexpected sign-in error:', err);
        const detail = err instanceof Error ? err.message : String(err);
        const message = detail
          ? `تعذر الاتصال بالخادم حالياً (${detail}).`
          : 'تعذر الاتصال بالخادم حالياً. يرجى المحاولة مرة أخرى.';
        setCustomerAuthError(message);
        return {ok: false, message};
      } finally {
        customerSigningInRef.current = false;
      }
    },
    [
      authUserProfile?.id,
      buildCustomerAuthProfile,
      pendingQrCafeId,
      refreshFromSupabase,
      route,
      setSelectedCustomerBranchId,
      setSelectedCustomerCafeId,
    ]
  );

  const customerSignUp = useCallback(
    async (input: {
      fullName: string;
      phone: string;
      email?: string;
      password: string;
    }): Promise<{ok: boolean; needsEmailConfirmation?: boolean; message?: string}> => {
      setCustomerAuthError(null);
      const fullName = input.fullName.trim();
      const normalizedPhone = normalizeIraqPhoneLocal(input.phone);
      const rawEmail = (input.email || '').trim().toLowerCase();
      const password = normalizePasswordDigits(input.password);

      if (!fullName) {
        const message = 'يرجى إدخال اسمك الكامل.';
        setCustomerAuthError(message);
        return {ok: false, message};
      }
      if (!isValidIraqPhone(normalizedPhone)) {
        const message =
          'يرجى إدخال رقم هاتف عراقي صحيح مكون من 11 رقماً يبدأ بـ 07 (مثال: 07701234567).';
        setCustomerAuthError(message);
        return {ok: false, message};
      }
      if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        const message = 'يرجى إدخال بريد إلكتروني صحيح أو ترك الحقل فارغاً.';
        setCustomerAuthError(message);
        return {ok: false, message};
      }
      if (!password) {
        const message = 'يرجى إدخال كلمة المرور.';
        setCustomerAuthError(message);
        return {ok: false, message};
      }

      const authEmail = rawEmail || toCustomerAuthEmail(normalizedPhone);

      try {
        const {data, error} = await supabase.auth.signUp({
          email: authEmail,
          password,
          options: {
            data: {
              role: 'customer',
              full_name: fullName,
              phone: normalizedPhone,
            },
          },
        });

        if (error) {
          console.error('[WAFR CustomerAuth] signUp failed:', {
            code: error.code,
            status: error.status,
            message: error.message,
            authEmail,
          });
          const message = mapCustomerAuthErrorMessage(error.message, 'signup', {
            code: error.code,
            status: error.status,
          });
          setCustomerAuthError(message);
          return {ok: false, message};
        }

        if (!data.user) {
          const message = 'تعذر إنشاء الحساب حالياً. يرجى المحاولة مرة أخرى.';
          setCustomerAuthError(message);
          return {ok: false, message};
        }

        // If email confirmation is required by remote settings and no session was returned
        if (!data.session) {
          const message = rawEmail
            ? 'تم إنشاء حسابك بنجاح! يرجى تأكيد بريدك الإلكتروني عبر الرابط المرسل إليك ثم تسجيل الدخول.'
            : 'تم إنشاء حسابك بنجاح! يمكنك الآن تسجيل الدخول برقم هاتفك وكلمة المرور.';
          setCustomerAuthError(null);
          return {ok: true, needsEmailConfirmation: true, message};
        }

        const profile = buildCustomerAuthProfile(data.user);
        const fullProfile: CustomerAuthProfile = {
          ...profile,
          fullName,
          phone: normalizedPhone,
        };
        customerAuthProfileRef.current = fullProfile;
        setAuthUserProfile(null);
        setAuthError(null);
        setCustomerAuthProfile(fullProfile);
        setCustomerAuthError(null);
        setSelectedCustomerCafeId(null);
        await refreshFromSupabase(fullProfile);
        setRouteRaw('customer');
        window.scrollTo({top: 0, behavior: 'smooth'});
        setToast({
          id: Date.now(),
          title: `تم إنشاء حسابك بنجاح يا ${fullName}`,
          detail: 'كل بطاقاتك ونقاطك في مختلف الأنشطة أصبحت في مكان واحد',
          tone: 'success',
        });
        return {ok: true};
      } catch (err) {
        console.error('[WAFR CustomerAuth] unexpected sign-up error:', err);
        const message = 'تعذر الاتصال بالخادم حالياً. يرجى المحاولة مرة أخرى.';
        setCustomerAuthError(message);
        return {ok: false, message};
      }
    },
    [buildCustomerAuthProfile, refreshFromSupabase]
  );

  const customerSignOut = useCallback(async () => {
    const signingOutCustomerId = customerAuthProfileRef.current?.id;
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore network sign-out errors and clear local state
    }
    clearCustomerNavState(signingOutCustomerId);
    restoredNavUserIdRef.current = null;
    userNavigatedRef.current = false;
    customerAuthProfileRef.current = null;
    setCustomerAuthProfile(null);
    setCustomerMembershipsLoading(false);
    setCustomerAuthError(null);
    setSelectedCustomerCafeId(null);
    setSelectedCustomerBranchId(null);
    setRewardsSubView('catalog');
    // Drop ephemeral local-only customer records so the next login strictly restores from DB
    setState((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => !c.id.startsWith('cus-')),
    }));
    setRouteRaw('customer');
    window.scrollTo({top: 0, behavior: 'smooth'});
    setToast({
      id: Date.now(),
      title: 'تم تسجيل الخروج من حسابك بنجاح',
      tone: 'info',
    });
  }, [setSelectedCustomerBranchId, setSelectedCustomerCafeId]);

  // Watch single-session lock for branch/owner/staff accounts across devices (DB poll) and tabs (storage event)
  useEffect(() => {
    const profile = authUserProfile;
    if (
      !profile ||
      profile.authSource === 'cafe_staff_pin' ||
      (profile.role !== 'staff' && profile.role !== 'owner')
    )
      return;

    let cancelled = false;
    const storageKey = getSessionTokenStorageKey(profile.id);

    const forceKick = async () => {
      if (cancelled) return;
      cancelled = true;
      clearActiveSessionTokenLocal(profile.id);
      activeSessionTokenRef.current = null;
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore network errors while terminating kicked session
      }
      setAuthUserProfile(null);
      setCustomerAuthProfile(null);
      setAuthError(SESSION_REPLACED_MESSAGE);
      setRouteRaw(profile.role === 'owner' ? 'merchant' : 'employee');
      setToast({
        id: Date.now(),
        title: 'تم إنهاء الجلسة',
        detail: SESSION_REPLACED_MESSAGE,
        tone: 'warning',
      });
    };

    const verifyTokenWithDb = async () => {
      if (cancelled) return;
      const myToken = activeSessionTokenRef.current || getActiveSessionTokenLocal(profile.id);
      if (!myToken) return;
      const {token: dbToken, columnMissing} = await fetchUserSessionTokenDb(profile.id);
      if (cancelled || columnMissing || !dbToken) return;
      if (dbToken !== myToken) {
        await forceKick();
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key !== storageKey || !e.newValue) return;
      const myToken = activeSessionTokenRef.current;
      if (myToken && e.newValue !== myToken) {
        void forceKick();
      }
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void verifyTokenWithDb();
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    const intervalId = window.setInterval(() => {
      void verifyTokenWithDb();
    }, 15000);

    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [authUserProfile]);

  const signOut = useCallback(async () => {
    const currentId = authUserProfile?.id;
    const currentCafeId = authUserProfile?.cafeId;
    const currentAuthSource = authUserProfile?.authSource;
    if (currentId && currentAuthSource !== 'cafe_staff_pin') {
      clearActiveSessionTokenLocal(currentId);
    }
    if (currentAuthSource === 'cafe_staff_pin') {
      clearActiveStaffSession(currentCafeId);
      setPortalStaffSessionFlag(false);
    }
    activeSessionTokenRef.current = null;
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore network sign-out errors and clear local session state
    }
    setAuthUserProfile(null);
    setCustomerAuthProfile(null);
    setSelectedCustomerCafeId(null);
    setSelectedCustomerBranchId(null);
    clearCustomerNavHash();
    restoredNavUserIdRef.current = null;
    setAuthError(null);
    setRouteRaw('landing');
    window.scrollTo({top: 0, behavior: 'smooth'});
    setToast({
      id: Date.now(),
      title: 'تم تسجيل الخروج بنجاح',
      tone: 'info',
    });
  }, [
    authUserProfile?.authSource,
    authUserProfile?.cafeId,
    authUserProfile?.id,
    setSelectedCustomerBranchId,
    setSelectedCustomerCafeId,
  ]);

  const notify = useCallback(
    (title: string, detail?: string, tone: ToastMessage['tone'] = 'success') => {
      const id = Date.now();
      setToast({id, title, detail, tone});
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === toast.id ? null : curr));
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const getCustomerRecordForCafe = useCallback(
    (cafeId: string): CustomerProfile | null => {
      const normalizedCafeId = String(cafeId || '').trim().toLowerCase();
      if (!normalizedCafeId) return null;
      const matchesCafe = (c: CustomerProfile) =>
        String(c.cafeId || '').trim().toLowerCase() === normalizedCafeId;

      if (customerAuthProfile) {
        // 1) Primary strict match by (user_id, cafe_id)
        const byUserId = state.customers.find(
          (c) => matchesCafe(c) && c.userId === customerAuthProfile.id
        );
        if (byUserId) return byUserId;

        // 2) Legacy fallback match for unlinked rows with matching Iraqi phone or email
        const byLegacy = state.customers.find((c) => {
          if (!matchesCafe(c)) return false;
          if (c.userId && c.userId !== customerAuthProfile.id) return false;
          if (customerAuthProfile.phone && phonesMatchIraq(c.phone, customerAuthProfile.phone)) {
            return true;
          }
          if (
            !customerAuthProfile.isPhoneAliasEmail &&
            customerAuthProfile.email &&
            c.email &&
            c.email.trim().toLowerCase() === customerAuthProfile.email.trim().toLowerCase()
          ) {
            return true;
          }
          return false;
        });
        return byLegacy ?? null;
      }
      // For staff/admin/unauthenticated demo views, never cross-match another cafe's customer if cafeId is set
      const active =
        state.customers.find((c) => c.id === state.activeCustomerId) ?? state.customers[0];
      if (!active) return null;
      if (active.cafeId && !matchesCafe(active)) return null;
      return active;
    },
    [customerAuthProfile, state.activeCustomerId, state.customers]
  );

  const getCustomerAllIds = useCallback((): Set<string> => {
    const ids = new Set<string>();
    if (!customerAuthProfile) {
      if (state.activeCustomerId) ids.add(state.activeCustomerId);
      return ids;
    }
    state.customers.forEach((c) => {
      if (c.userId === customerAuthProfile.id) {
        ids.add(c.id);
        return;
      }
      if (c.userId && c.userId !== customerAuthProfile.id) {
        return;
      }
      if (customerAuthProfile.phone && phonesMatchIraq(c.phone, customerAuthProfile.phone)) {
        ids.add(c.id);
      } else if (
        !customerAuthProfile.isPhoneAliasEmail &&
        customerAuthProfile.email &&
        c.email &&
        c.email.trim().toLowerCase() === customerAuthProfile.email.trim().toLowerCase()
      ) {
        ids.add(c.id);
      }
    });
    return ids;
  }, [customerAuthProfile, state.activeCustomerId, state.customers]);

  const getCustomerVouchersForCafe = useCallback(
    (cafeId: string): ActiveVoucher[] => {
      const normalizedCafeId = String(cafeId || '').trim().toLowerCase();
      if (!normalizedCafeId) return [];

      const record = getCustomerRecordForCafe(cafeId);
      const allIds = getCustomerAllIds();
      const normalizedIds = new Set(
        Array.from(allIds)
          .map((id) => String(id || '').trim().toLowerCase())
          .filter(Boolean)
      );
      if (record?.id) {
        normalizedIds.add(String(record.id).trim().toLowerCase());
      }
      // Also include any customer rows in this cafe matching the current auth profile's phone/email/userId
      const authUserId = customerAuthProfile?.id?.trim().toLowerCase() || '';
      const authPhone = customerAuthProfile?.phone || '';
      const authEmail =
        customerAuthProfile && !customerAuthProfile.isPhoneAliasEmail && customerAuthProfile.email
          ? customerAuthProfile.email.trim().toLowerCase()
          : '';
      if (customerAuthProfile) {
        state.customers.forEach((c) => {
          const cCafe = String(c.cafeId || '').trim().toLowerCase();
          if (cCafe && cCafe !== normalizedCafeId) return;
          if (c.userId && c.userId.trim().toLowerCase() === authUserId) {
            normalizedIds.add(String(c.id).trim().toLowerCase());
            return;
          }
          if (c.userId && c.userId.trim().toLowerCase() !== authUserId) return;
          if (authPhone && phonesMatchIraq(c.phone, authPhone)) {
            normalizedIds.add(String(c.id).trim().toLowerCase());
          } else if (authEmail && c.email && c.email.trim().toLowerCase() === authEmail) {
            normalizedIds.add(String(c.id).trim().toLowerCase());
          }
        });
      }

      const byKey = new Map<string, ActiveVoucher>();
      const pushVoucher = (v: ActiveVoucher) => {
        const normCode = String(v.code || '').trim().toUpperCase();
        const key = normCode ? `code:${normCode}` : `id:${String(v.id || '').trim().toLowerCase()}`;
        const existing = byKey.get(key);
        if (!existing) {
          byKey.set(key, v);
        } else {
          const preferNew =
            (isValidUuid(v.id) && !isValidUuid(existing.id)) ||
            (v.status === 'تم الاستخدام' && existing.status !== 'تم الاستخدام');
          byKey.set(key, preferNew ? {...existing, ...v} : existing);
        }
      };

      const cafeVouchers = state.vouchers.filter(
        (v) => String(v.merchantId || '').trim().toLowerCase() === normalizedCafeId
      );
      const cachedCafeVouchers = readActiveVouchersLocalCache(cafeId);

      const matchesCurrentCustomer = (v: ActiveVoucher): boolean => {
        if (!customerAuthProfile) return true;
        const vCustId = String(v.customerId || '').trim().toLowerCase();
        const vUserId = String(v.userId || '').trim().toLowerCase();
        const vPhone = v.customerPhone || '';
        const vEmail = String(v.customerEmail || '').trim().toLowerCase();

        const matchId = Boolean(vCustId && normalizedIds.has(vCustId));
        const matchUser = Boolean(vUserId && authUserId && vUserId === authUserId);
        const matchPhone = Boolean(vPhone && authPhone && phonesMatchIraq(vPhone, authPhone));
        const matchEmail = Boolean(vEmail && authEmail && vEmail === authEmail);
        const isUnattributed = !vCustId && !vUserId && !vPhone && !vEmail;

        return matchId || matchUser || matchPhone || matchEmail || isUnattributed;
      };

      // State vouchers first so redeemed/expired statuses win over localStorage active cache
      cafeVouchers.forEach((v) => {
        if (matchesCurrentCustomer(v)) pushVoucher(v);
      });

      cachedCafeVouchers.forEach((v) => {
        if (String(v.merchantId || '').trim().toLowerCase() !== normalizedCafeId) return;
        if (!matchesCurrentCustomer(v)) return;
        const normCode = String(v.code || '').trim().toUpperCase();
        const key = normCode ? `code:${normCode}` : `id:${String(v.id || '').trim().toLowerCase()}`;
        if (!byKey.has(key)) {
          pushVoucher(v);
        }
      });

      // Also include any freshly issued voucher cached in recentIssuedVouchersRef for this cafe & customer
      for (const [, entry] of recentIssuedVouchersRef.current.entries()) {
        const v = entry.voucher;
        if (String(v.merchantId || '').trim().toLowerCase() !== normalizedCafeId) continue;
        if (!matchesCurrentCustomer(v)) continue;
        const normCode = String(v.code || '').trim().toUpperCase();
        const key = normCode ? `code:${normCode}` : `id:${String(v.id || '').trim().toLowerCase()}`;
        if (!byKey.has(key)) {
          pushVoucher(v);
        }
      }

      return Array.from(byKey.values()).sort(compareVouchersNewestFirst);
    },
    [customerAuthProfile, getCustomerAllIds, getCustomerRecordForCafe, state.customers, state.vouchers]
  );

  const refreshVouchersForCafe = useCallback(
    async (
      cafeId: string,
      options?: {knownCustomerIds?: string[]; optimisticVoucher?: ActiveVoucher | null}
    ): Promise<{vouchers: ActiveVoucher[]; ok: boolean; error?: string}> => {
      const cleanedCafeId = String(cafeId || '').trim();
      const normalizedCafeId = cleanedCafeId.toLowerCase();
      if (!cleanedCafeId) {
        return {vouchers: [], ok: false, error: 'EMPTY_CAFE_ID'};
      }

      const activeAuth = customerAuthProfileRef.current;
      const customerIdSet = new Set<string>();
      (options?.knownCustomerIds || []).forEach((id) => {
        const trimmed = String(id || '').trim();
        if (trimmed) customerIdSet.add(trimmed);
      });
      if (options?.optimisticVoucher?.customerId) {
        customerIdSet.add(String(options.optimisticVoucher.customerId).trim());
      }
      customersRef.current.forEach((c) => {
        const cCafe = String(c.cafeId || '').trim().toLowerCase();
        if (cCafe && cCafe !== normalizedCafeId) return;
        if (!activeAuth) return;
        if (c.userId && c.userId === activeAuth.id) {
          customerIdSet.add(c.id);
          return;
        }
        if (c.userId && c.userId !== activeAuth.id) return;
        if (activeAuth.phone && phonesMatchIraq(c.phone, activeAuth.phone)) {
          customerIdSet.add(c.id);
        } else if (
          !activeAuth.isPhoneAliasEmail &&
          activeAuth.email &&
          c.email &&
          c.email.trim().toLowerCase() === activeAuth.email.trim().toLowerCase()
        ) {
          customerIdSet.add(c.id);
        }
      });

      const merchantsById = new Map(merchantsRef.current.map((m) => [m.id, m]));
      const res = await fetchVouchersForCustomerDb({
        cafeId: cleanedCafeId,
        customerIds: Array.from(customerIdSet),
        userId: activeAuth?.id || null,
        phone: activeAuth?.phone || null,
        email: activeAuth && !activeAuth.isPhoneAliasEmail ? activeAuth.email : null,
        merchantsById,
      });

      if (!res.ok || !res.data) {
        // Temporary/RLS SELECT failure: keep existing state + localStorage active cache intact
        const cached = readActiveVouchersLocalCache(cleanedCafeId);
        if (options?.optimisticVoucher) saveActiveVoucherLocalCache(options.optimisticVoucher);
        return {
          vouchers: options?.optimisticVoucher
            ? [options.optimisticVoucher, ...cached.filter((v) => v.code !== options.optimisticVoucher?.code)]
            : cached,
          ok: false,
          error: res.error,
        };
      }

      const remoteVouchers = res.data;
      const mergedByKey = new Map<string, ActiveVoucher>();
      const pushMerged = (v: ActiveVoucher) => {
        const normCode = String(v.code || '').trim().toUpperCase();
        const key = normCode ? `code:${normCode}` : `id:${String(v.id || '').trim().toLowerCase()}`;
        const existing = mergedByKey.get(key);
        if (!existing) {
          mergedByKey.set(key, v);
          return;
        }
        const incomingFinal =
          v.status === 'تم الاستخدام' ||
          v.lifecycleStatus === 'redeemed' ||
          v.lifecycleStatus === 'expired';
        const existingFinal =
          existing.status === 'تم الاستخدام' ||
          existing.lifecycleStatus === 'redeemed' ||
          existing.lifecycleStatus === 'expired';
        const preferNew =
          (incomingFinal && !existingFinal) ||
          (!existingFinal && isValidUuid(v.id) && !isValidUuid(existing.id));
        mergedByKey.set(
          key,
          preferNew
            ? {
                ...existing,
                ...v,
                pointsUsed: v.pointsUsed || existing.pointsUsed,
                rewardId: existing.rewardId || v.rewardId,
                customerPhone: v.customerPhone || existing.customerPhone,
                customerEmail: v.customerEmail || existing.customerEmail,
                userId: v.userId || existing.userId,
              }
            : {
                ...v,
                ...existing,
                customerPhone: existing.customerPhone || v.customerPhone,
                customerEmail: existing.customerEmail || v.customerEmail,
                userId: existing.userId || v.userId,
              }
        );
      };

      // 1) Ingest authoritative server rows first
      remoteVouchers.forEach((v) => {
        pushMerged(v);
        const normCode = String(v.code || '').trim().toUpperCase();
        if (
          normCode &&
          (v.status === 'تم الاستخدام' ||
            v.lifecycleStatus === 'redeemed' ||
            v.lifecycleStatus === 'expired')
        ) {
          removeActiveVoucherLocalCache(normCode, cleanedCafeId);
          recentIssuedVouchersRef.current.delete(`code:${normCode}`);
        } else if (normCode && isValidUuid(v.id)) {
          recentIssuedVouchersRef.current.delete(`code:${normCode}`);
        }
      });

      // 2) Keep optimistic voucher if just issued and not yet visible from SELECT
      if (options?.optimisticVoucher) {
        const opt = options.optimisticVoucher;
        const optKey = opt.code
          ? `code:${opt.code.trim().toUpperCase()}`
          : `id:${opt.id.trim().toLowerCase()}`;
        if (!mergedByKey.has(optKey)) {
          console.warn(
            '[WAFR Vouchers] Newly issued voucher not yet visible from SELECT (check Supabase RLS policy on public.vouchers):',
            {
              cafeId: cleanedCafeId,
              code: opt.code,
              customerId: opt.customerId,
            }
          );
          recentIssuedVouchersRef.current.set(optKey, {voucher: opt, issuedAt: Date.now()});
        }
        saveActiveVoucherLocalCache(opt);
        pushMerged(opt);
      }

      // 3) Safely merge any active cached vouchers from localStorage for this cafe+customer
      // that were NOT explicitly returned as redeemed/used/expired by Supabase
      const normCustSet = new Set(Array.from(customerIdSet).map((id) => id.toLowerCase()));
      const authUserIdLower = activeAuth?.id?.trim().toLowerCase() || '';
      const authPhone = activeAuth?.phone || '';
      const authEmail =
        activeAuth && !activeAuth.isPhoneAliasEmail && activeAuth.email
          ? activeAuth.email.trim().toLowerCase()
          : '';
      const cachedMatchesCustomer = (v: ActiveVoucher): boolean => {
        if (!activeAuth) return true;
        const vCust = String(v.customerId || '').trim().toLowerCase();
        const vUser = String(v.userId || '').trim().toLowerCase();
        const vPhone = v.customerPhone || '';
        const vEmail = String(v.customerEmail || '').trim().toLowerCase();
        if (vCust && normCustSet.has(vCust)) return true;
        if (vUser && authUserIdLower && vUser === authUserIdLower) return true;
        if (vPhone && authPhone && phonesMatchIraq(vPhone, authPhone)) return true;
        if (vEmail && authEmail && vEmail === authEmail) return true;
        if (!vCust && !vUser && !vPhone && !vEmail) return true;
        return false;
      };

      readActiveVouchersLocalCache(cleanedCafeId).forEach((cv) => {
        if (!cachedMatchesCustomer(cv)) return;
        const normCode = String(cv.code || '').trim().toUpperCase();
        const key = normCode ? `code:${normCode}` : `id:${String(cv.id || '').trim().toLowerCase()}`;
        if (!mergedByKey.has(key)) {
          pushMerged(cv);
        }
      });

      for (const [key, entry] of recentIssuedVouchersRef.current.entries()) {
        if (String(entry.voucher.merchantId || '').trim().toLowerCase() !== normalizedCafeId) {
          continue;
        }
        if (!mergedByKey.has(key)) {
          pushMerged(entry.voucher);
        }
      }

      const finalCafeVouchers = Array.from(mergedByKey.values()).sort(compareVouchersNewestFirst);

      // Sync localStorage cache: stores active vouchers only, strips any redeemed/expired codes
      syncActiveVouchersLocalCacheForCafe(cleanedCafeId, finalCafeVouchers);

      setState((prev) => {
        // Never wipe previously known active vouchers from this cafe unless explicitly redeemed/expired
        const nextByKey = new Map<string, ActiveVoucher>();
        finalCafeVouchers.forEach((v) => {
          const normCode = String(v.code || '').trim().toUpperCase();
          const key = normCode ? `code:${normCode}` : `id:${String(v.id || '').trim().toLowerCase()}`;
          nextByKey.set(key, v);
        });

        prev.vouchers.forEach((v) => {
          const normCode = String(v.code || '').trim().toUpperCase();
          const key = normCode ? `code:${normCode}` : `id:${String(v.id || '').trim().toLowerCase()}`;
          if (nextByKey.has(key)) return;
          const vCafe = String(v.merchantId || '').trim().toLowerCase();
          if (vCafe !== normalizedCafeId) {
            nextByKey.set(key, v);
            return;
          }
          // Same cafe, not in finalCafeVouchers: preserve if it belongs to another customer OR is still active locally
          const vCust = String(v.customerId || '').trim().toLowerCase();
          const belongsToOther = Boolean(activeAuth && vCust && !normCustSet.has(vCust));
          const stillActive =
            v.status === 'جاهز للاستخدام' &&
            v.lifecycleStatus !== 'redeemed' &&
            v.lifecycleStatus !== 'expired';
          if (belongsToOther || stillActive) {
            nextByKey.set(key, v);
          }
        });

        return {
          ...prev,
          vouchers: Array.from(nextByKey.values()).sort(compareVouchersNewestFirst),
        };
      });

      return {vouchers: finalCafeVouchers, ok: true};
    },
    []
  );

  const getCustomerTransactionsForCafe = useCallback(
    (cafeId: string): LoyaltyTransaction[] => {
      if (!cafeId) return [];
      const record = getCustomerRecordForCafe(cafeId);
      if (customerAuthProfile) {
        if (!record) return [];
        return state.transactions.filter(
          (t) => t.merchantId === cafeId && t.customerId === record.id
        );
      }
      return state.transactions.filter((t) => t.merchantId === cafeId);
    },
    [customerAuthProfile, getCustomerRecordForCafe, state.transactions]
  );

  const ensureCustomerRecordForCafe = useCallback(
    async (cafeId: string): Promise<CustomerProfile | null> => {
      const existing = getCustomerRecordForCafe(cafeId);
      if (existing) return existing;
      if (!customerAuthProfile) return null;

      const merchant = state.merchants.find((m) => m.id === cafeId);
      const phone = customerAuthProfile.phone;
      const fullName = customerAuthProfile.fullName;

      if (supabaseConnection.status === 'connected' && isValidUuid(cafeId)) {
        const remoteExisting = await findCustomerForCafeByUserDb(
          cafeId,
          customerAuthProfile.id,
          phone
        );
        if (remoteExisting.data) {
          const mapped = mapDbCustomerToProfile(remoteExisting.data);
          const synced: CustomerProfile = {
            ...mapped,
            userId: mapped.userId || customerAuthProfile.id,
            cafeId,
            favoriteBranch: merchant?.name || mapped.favoriteBranch,
          };
          setState((prev) => ({
            ...prev,
            customers: prev.customers.some((c) => c.id === synced.id)
              ? prev.customers.map((c) => (c.id === synced.id ? synced : c))
              : [synced, ...prev.customers],
          }));
          return synced;
        }

        if (phone) {
          const inserted = await insertCustomerDb({
            cafe_id: cafeId,
            user_id: customerAuthProfile.id,
            full_name: fullName,
            phone,
            points_balance: 0,
          });
          if (inserted.data) {
            const mapped = mapDbCustomerToProfile(inserted.data);
            const created: CustomerProfile = {
              ...mapped,
              userId: customerAuthProfile.id,
              cafeId,
              name: fullName,
              phone,
              email: customerAuthProfile.isPhoneAliasEmail ? '' : customerAuthProfile.email,
              favoriteBranch: merchant?.name || mapped.favoriteBranch,
            };
            setState((prev) => ({
              ...prev,
              customers: prev.customers.some((c) => c.id === created.id)
                ? prev.customers
                : [created, ...prev.customers],
            }));
            return created;
          }
          if (inserted.duplicate) {
            const recovered = await findCustomerForCafeByUserDb(
              cafeId,
              customerAuthProfile.id,
              phone
            );
            if (recovered.data) {
              const mapped = mapDbCustomerToProfile(recovered.data);
              const synced: CustomerProfile = {
                ...mapped,
                userId: mapped.userId || customerAuthProfile.id,
                cafeId,
                favoriteBranch: merchant?.name || mapped.favoriteBranch,
              };
              setState((prev) => ({
                ...prev,
                customers: prev.customers.some((c) => c.id === synced.id)
                  ? prev.customers.map((c) => (c.id === synced.id ? synced : c))
                  : [synced, ...prev.customers],
              }));
              return synced;
            }
          }
          if (inserted.error) {
            console.error('[WAFR Customer] Failed to create per-cafe customer record:', inserted.error);
          }
        }
      }

      // Safe local-only fallback isolated strictly to this cafeId and user_id
      const localRecord: CustomerProfile = {
        id: `cus-${cafeId.slice(0, 6)}-${Date.now()}`,
        userId: customerAuthProfile.id,
        cafeId,
        name: fullName,
        phone: phone || '',
        email: customerAuthProfile.isPhoneAliasEmail ? '' : customerAuthProfile.email,
        memberCode: `WFR-${(merchant?.shortCode || 'USR').slice(0, 3)}-${Math.floor(1000 + Math.random() * 8999)}`,
        tier: 'فضي',
        points: 0,
        lifetimePoints: 0,
        totalVisits: 0,
        totalSavedIqd: 0,
        joinedAt: new Date().toISOString().slice(0, 10),
        favoriteBranch: merchant?.name || 'نشاط تجاري شريك',
        birthdayClaimedYears: {},
      };
      setState((prev) => ({
        ...prev,
        customers: [localRecord, ...prev.customers],
      }));
      return localRecord;
    },
    [customerAuthProfile, getCustomerRecordForCafe, state.merchants, supabaseConnection.status]
  );

  // Keep customer hub synchronized when connection state transitions or customer restores session
  useEffect(() => {
    if (!customerAuthProfile || supabaseConnection.status === 'checking') return;
    let cancelled = false;

    const syncCustomerHub = async () => {
      setCustomerMembershipsLoading(true);
      try {
        const [publicCafes, rows] = await Promise.all([
          fetchPublicCafesDb(),
          fetchCustomersByUserDb(customerAuthProfile.id, customerAuthProfile.phone),
        ]);
        if (cancelled) return;

        const mappedRows = rows.map(mapDbCustomerToProfile);
        const cafeIdsToFetchRewards = Array.from(
          new Set([
            ...publicCafes.map((c) => c.id),
            ...mappedRows.map((c) => c.cafeId || '').filter(Boolean),
          ])
        );
        const publicMerchantsById = new Map(publicCafes.map((c) => [c.id, c]));
        const fetchedRewardsResult =
          cafeIdsToFetchRewards.length > 0
            ? await fetchRewardsForPublicCafesDb(cafeIdsToFetchRewards, publicMerchantsById)
            : {
                rewards: [],
                authoritativeCafeIds: [],
                serverCheckedCafeIds: [],
                remoteSucceeded: false,
                diagnostics: undefined,
              };
        if (cancelled) return;

        if (fetchedRewardsResult.diagnostics) {
          setLastRewardsDiagnostics(fetchedRewardsResult.diagnostics);
        }
        const fetchedCustomerRewards = fetchedRewardsResult.rewards;
        const authoritativeSet = new Set(
          fetchedRewardsResult.authoritativeCafeIds.map((id) => id.trim().toLowerCase())
        );

        setState((prev) => {
          let changed = false;
          let nextMerchants = prev.merchants;
          if (publicCafes.length > 0) {
            const merchantsById = new Map(prev.merchants.map((m) => [m.id, m]));
            let merchantsChanged = false;
            publicCafes.forEach((cafe) => {
              const existing = merchantsById.get(cafe.id);
              if (!existing) {
                merchantsById.set(cafe.id, cafe);
                merchantsChanged = true;
              } else {
                const resolvedCity = normalizeIraqiGovernorate(cafe.city || existing.city);
                if (resolvedCity !== existing.city) {
                  merchantsById.set(cafe.id, {...existing, city: resolvedCity});
                  merchantsChanged = true;
                }
              }
            });
            if (merchantsChanged) {
              nextMerchants = Array.from(merchantsById.values());
              changed = true;
            }
          }

          let nextCustomers = prev.customers;
          if (mappedRows.length > 0) {
            const byId = new Map(prev.customers.map((c) => [c.id, c]));
            let customersChanged = false;
            mappedRows.forEach((mapped) => {
              const existing = byId.get(mapped.id);
              if (!existing) {
                byId.set(mapped.id, mapped);
                customersChanged = true;
              } else if (
                existing.userId !== mapped.userId ||
                existing.points !== mapped.points ||
                existing.cafeId !== mapped.cafeId
              ) {
                byId.set(mapped.id, {
                  ...existing,
                  ...mapped,
                  userId: mapped.userId || existing.userId,
                });
                customersChanged = true;
              }
            });
            if (customersChanged) {
              nextCustomers = Array.from(byId.values());
              changed = true;
            }
          }

          let nextRewards = prev.rewards;
          if (fetchedCustomerRewards.length > 0 || authoritativeSet.size > 0) {
            const merchantsById = new Map(nextMerchants.map((m) => [m.id, m]));
            const rewardsById = new Map<string, RewardItem>();
            // Keep rewards for cafes without authoritative remote results; replace stale items for authoritative cafes
            prev.rewards.forEach((r) => {
              const norm = normalizeRewardItem(r, r.merchantId, merchantsById);
              if (!norm) return;
              const bizKey = (norm.businessId || norm.merchantId || '').trim().toLowerCase();
              if (!authoritativeSet.has(bizKey)) {
                rewardsById.set(norm.id, norm);
              }
            });
            fetchedCustomerRewards.forEach((r) => {
              const norm = normalizeRewardItem(r, r.merchantId, merchantsById);
              if (norm) rewardsById.set(norm.id, norm);
            });
            const mergedList = Array.from(rewardsById.values());
            if (
              mergedList.length !== prev.rewards.length ||
              mergedList.some((r, idx) => {
                const old = prev.rewards[idx];
                return (
                  !old ||
                  old.id !== r.id ||
                  old.title !== r.title ||
                  old.pointsCost !== r.pointsCost ||
                  old.isActive !== r.isActive ||
                  old.merchantId !== r.merchantId ||
                  old.businessId !== r.businessId ||
                  old.branchId !== r.branchId ||
                  old.rewardMode !== r.rewardMode ||
                  old.stampsCost !== r.stampsCost ||
                  old.voucherLabel !== r.voucherLabel ||
                  old.imageUrl !== r.imageUrl
                );
              })
            ) {
              nextRewards = mergedList;
              changed = true;
            }
          }

          return changed
            ? {...prev, merchants: nextMerchants, customers: nextCustomers, rewards: nextRewards}
            : prev;
        });
      } finally {
        if (!cancelled) setCustomerMembershipsLoading(false);
      }
    };

    void syncCustomerHub();
    return () => {
      cancelled = true;
    };
  }, [customerAuthProfile, supabaseConnection.status]);

  // Restore account-scoped customer navigation state once the session profile is ready
  useEffect(() => {
    if (!customerAuthProfile || pendingQrCafeId || authUserProfile) return;
    if (restoredNavUserIdRef.current === customerAuthProfile.id) return;
    restoredNavUserIdRef.current = customerAuthProfile.id;

    const saved = readInitialCustomerNav(customerAuthProfile.id);
    if (!saved) return;

    if (!userNavigatedRef.current) {
      const targetRoute = customerTabToRoute(saved.activeCustomerTab);
      if (targetRoute) {
        setRouteRaw(targetRoute);
      }
      if (saved.activeBusinessId) {
        setSelectedCustomerCafeId(saved.activeBusinessId);
        setSelectedCustomerBranchId(saved.activeBranchId ?? null);
      }
      setRewardsSubView(saved.rewardsView ?? 'catalog');
    }
  }, [
    authUserProfile,
    customerAuthProfile,
    pendingQrCafeId,
    setSelectedCustomerBranchId,
    setSelectedCustomerCafeId,
  ]);

  // Persist customer navigation (wallet, branch, active tab, rewards sub-tab) in localStorage & safe URL hash
  useEffect(() => {
    if (authLoading || pendingQrCafeId || authUserProfile) return;
    const customerTab = routeToCustomerTab(route);
    if (!customerTab) return;

    saveCustomerNavState(
      {
        activeBusinessId: selectedCustomerCafeId,
        activeBranchId: selectedCustomerBranchId,
        activeCustomerTab: customerTab,
        rewardsView: rewardsSubView,
        updatedAt: Date.now(),
      },
      customerAuthProfile?.id
    );
  }, [
    authLoading,
    authUserProfile,
    customerAuthProfile?.id,
    pendingQrCafeId,
    rewardsSubView,
    route,
    selectedCustomerBranchId,
    selectedCustomerCafeId,
  ]);

  // Clear stale saved selectedCustomerCafeId once merchants load if it no longer exists, falling back to the main customer hub
  useEffect(() => {
    if (
      !selectedCustomerCafeId ||
      supabaseConnection.status !== 'connected' ||
      customerMembershipsLoading ||
      isSyncingSupabase
    ) {
      return;
    }
    const targetLower = selectedCustomerCafeId.trim().toLowerCase();
    const exists = state.merchants.some((m) => m.id.trim().toLowerCase() === targetLower);
    if (!exists && state.merchants.length > 0) {
      setSelectedCustomerCafeId(null);
      setSelectedCustomerBranchId(null);
      if (routeToCustomerTab(route)) {
        setRouteRaw('customer');
      }
    }
  }, [
    customerMembershipsLoading,
    isSyncingSupabase,
    route,
    selectedCustomerCafeId,
    setSelectedCustomerBranchId,
    setSelectedCustomerCafeId,
    state.merchants,
    supabaseConnection.status,
  ]);

  const refreshRewards = useCallback(
    async (
      cafeId?: string,
      options?: {forceRemote?: boolean; bypassCache?: boolean; notifyOnSuccess?: boolean}
    ) => {
      const targetIds = cafeId
        ? [cafeId.trim()].filter(Boolean)
        : Array.from(new Set(merchantsRef.current.map((m) => m.id).filter(Boolean)));
      if (targetIds.length === 0) return;

      setRewardsRefreshing(true);
      try {
        const merchantsById = new Map(merchantsRef.current.map((m) => [m.id, m]));
        const [freshCafes, result] = await Promise.all([
          fetchPublicCafesDb().catch(() => [] as Merchant[]),
          fetchRewardsForPublicCafesDb(targetIds, merchantsById, {
            forceRemote: options?.forceRemote !== false,
            bypassCache: Boolean(options?.bypassCache),
          }),
        ]);
        const authoritativeSet = new Set(
          result.authoritativeCafeIds.map((id) => id.trim().toLowerCase())
        );

        const mergeMerchants = (prevMerchants: Merchant[]): Merchant[] => {
          if (freshCafes.length === 0) return prevMerchants;
          const byCafeId = new Map(prevMerchants.map((m) => [m.id, m]));
          let changed = false;
          freshCafes.forEach((cafe) => {
            const existing = byCafeId.get(cafe.id);
            if (!existing) {
              byCafeId.set(cafe.id, cafe);
              changed = true;
            } else {
              const resolvedCity = normalizeIraqiGovernorate(cafe.city || existing.city);
              if (
                resolvedCity !== existing.city ||
                cafe.rewardTitle !== existing.rewardTitle ||
                cafe.rewardImageUrl !== existing.rewardImageUrl ||
                cafe.name !== existing.name ||
                cafe.status !== existing.status
              ) {
                byCafeId.set(cafe.id, {
                  ...existing,
                  ...cafe,
                  city: resolvedCity,
                  ownerName: existing.ownerName ?? cafe.ownerName,
                  ownerPhone: existing.ownerPhone ?? cafe.ownerPhone,
                });
                changed = true;
              }
            }
          });
          return changed ? Array.from(byCafeId.values()) : prevMerchants;
        };

        if (result.diagnostics) {
          setLastRewardsDiagnostics(result.diagnostics);
        }

        // Keep existing list intact whenever remote sync failed; expose the REAL error code/reason
        if (!result.remoteSucceeded && result.rewards.length === 0) {
          const realErr = result.error || 'تعذر الوصول إلى جدول المكافآت حالياً.';
          setLastRewardsSyncError(realErr);
          if (freshCafes.length > 0) {
            setState((prev) => ({
              ...prev,
              merchants: mergeMerchants(prev.merchants),
            }));
          }
          if (options?.notifyOnSuccess) {
            notify('تعذر إعادة مزامنة المكافآت', `أبقينا القائمة الحالية. السبب: ${realErr}`, 'warning');
          }
          return;
        }

        setLastRewardsSyncError(result.error || null);

        const requestedCafeSet = new Set(targetIds.map((id) => id.trim().toLowerCase()));
        const serverCheckedSet = new Set(
          (result.serverCheckedCafeIds || []).map((id) => id.trim().toLowerCase())
        );
        setState((prev) => {
          const nextMerchants = mergeMerchants(prev.merchants);
          const nextMerchantsById = new Map(nextMerchants.map((m) => [m.id, m]));
          const byId = new Map<string, RewardItem>();

          // Preserve existing items if a remote error occurred or a cafe had no authoritative remote data.
          // Make server strictly authoritative when remoteSucceeded cleanly with NO error (ignores conflicting stale cache).
          const canStrictReplace =
            result.remoteSucceeded && !result.error && Boolean(result.diagnostics?.serverAuthoritative);
          prev.rewards.forEach((r) => {
            const norm = normalizeRewardItem(r, r.merchantId, nextMerchantsById);
            if (!norm) return;
            const bizKey = (norm.businessId || norm.merchantId || '').trim().toLowerCase();
            if (canStrictReplace && (requestedCafeSet.has(bizKey) || serverCheckedSet.has(bizKey))) {
              return;
            }
            if (!authoritativeSet.has(bizKey) || result.error) {
              byId.set(norm.id, norm);
            }
          });

          result.rewards.forEach((r) => {
            const norm = normalizeRewardItem(r, r.merchantId, nextMerchantsById);
            if (norm) byId.set(norm.id, norm);
          });

          return {
            ...prev,
            merchants: nextMerchants,
            rewards: Array.from(byId.values()),
          };
        });

        if (options?.notifyOnSuccess) {
          const count = cafeId
            ? result.rewards.filter((r) => rewardBelongsToCafe(r, cafeId) && r.isActive !== false)
                .length
            : result.rewards.filter((r) => r.isActive !== false).length;
          if (result.error) {
            notify(
              result.remoteSucceeded ? 'مزامنة جزئية للمكافآت' : 'تعذر مزامنة المكافآت من الخادم',
              result.remoteSucceeded
                ? `تم الاحتفاظ بـ ${count} مكافأة · تنبيه: ${result.error}`
                : `تم الاحتفاظ بالقائمة الحالية (${count} مكافأة) · السبب: ${result.error}`,
              'warning'
            );
          } else {
            notify(
              result.remoteSucceeded ? 'تمت إعادة مزامنة المكافآت والنشاط' : 'تم التحقق من المكافآت',
              count > 0
                ? `${count} مكافأة مفعّلة محمّلة مباشرة من قاعدة البيانات.`
                : 'لا توجد مكافآت إضافية مفعّلة في قاعدة البيانات حالياً.',
              'info'
            );
          }
        }
      } catch (err) {
        const realMsg = err instanceof Error ? err.message : String(err);
        setLastRewardsSyncError(realMsg);
        console.warn('[WAFR Rewards] Refresh failed:', realMsg);
        if (options?.notifyOnSuccess) {
          notify('تعذر إعادة المزامنة', `أبقينا القائمة الحالية. السبب: ${realMsg}`, 'warning');
        }
      } finally {
        setRewardsRefreshing(false);
      }
    },
    [notify]
  );

  // Silently re-fetch rewards when mobile browser returns to foreground
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (route === 'rewards' || route === 'customer') {
        void refreshRewards(selectedCustomerCafeId || undefined, {forceRemote: true});
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [refreshRewards, route, selectedCustomerCafeId]);

  const finalizeQrJoin = useCallback(
    async (targetMerchant: Merchant, scannedBranchId?: string | null) => {
      setIsJoiningFromQr(true);
      setRouteRaw('customer');
      try {
        const alreadyHadRecord = Boolean(getCustomerRecordForCafe(targetMerchant.id));
        const ensured = await ensureCustomerRecordForCafe(targetMerchant.id);

        setSelectedCustomerCafeId(targetMerchant.id);
        setSelectedCustomerBranchId(scannedBranchId || null);
        clearQrCafeIdFromUrl();
        setPendingQrCafeId(null);
        setPendingQrBranchId(null);
        setPendingQrBranchName(null);

        if (ensured) {
          setToast({
            id: Date.now(),
            title: alreadyHadRecord
              ? `مرحباً بعودتك إلى ${targetMerchant.name}`
              : `تم تفعيل بطاقة عضويتك في ${targetMerchant.name}`,
            detail: alreadyHadRecord
              ? 'تم فتح محفظتك الخاصة بهذا النشاط بنجاح'
              : 'أضيفت البطاقة تلقائياً إلى قائمة أنشطتك التجارية',
            tone: 'success',
          });
        }
      } catch (err) {
        console.error('[WAFR QR] Auto-join failed:', err);
        setPendingQrCafeId(null);
        setPendingQrBranchId(null);
        setPendingQrBranchName(null);
        clearQrCafeIdFromUrl();
      } finally {
        setIsJoiningFromQr(false);
      }
    },
    [
      ensureCustomerRecordForCafe,
      getCustomerRecordForCafe,
      setSelectedCustomerBranchId,
      setSelectedCustomerCafeId,
    ]
  );

  // Rule 4: Log customer confirmation click on cross-branch/GPS QR warning and continue
  const confirmPendingQrMismatch = useCallback(async () => {
    const pending = pendingQrConfirm;
    if (!pending) return;

    const alert: QrMismatchAlert = {
      id: `qra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      merchantId: pending.merchant.id,
      merchantName: pending.merchant.name,
      originalBranchName: pending.originalBranchName,
      scannedBranchParam: pending.scannedBranchParam,
      customerId: customerAuthProfile?.id,
      customerName: customerAuthProfile?.fullName || undefined,
      customerPhone: customerAuthProfile?.phone || undefined,
      reason: pending.reason,
      distanceMeters: pending.distanceMeters,
      latitude: pending.latitude,
      longitude: pending.longitude,
      createdAt: new Date().toISOString(),
    };

    setQrAlerts((prev) => [alert, ...prev.filter((a) => a.id !== alert.id)].slice(0, 200));
    void insertQrAlertDb(alert);

    setPendingQrConfirm(null);
    await finalizeQrJoin(pending.merchant, pendingQrBranchId || pending.scannedBranchParam || null);
  }, [customerAuthProfile, finalizeQrJoin, pendingQrBranchId, pendingQrConfirm]);

  const cancelPendingQrMismatch = useCallback(() => {
    setPendingQrConfirm(null);
    setPendingQrCafeId(null);
    setPendingQrBranchId(null);
    setPendingQrBranchName(null);
    clearQrCafeIdFromUrl();
    setRouteRaw('customer');
  }, []);

  // Cashier QR deep-link flow (?cafe=...&branch=...&branchName=...): verify branch/GPS before auto-joining
  useEffect(() => {
    if (!pendingQrCafeId) return;
    if (authLoading || supabaseConnection.status === 'checking') return;
    if (!customerAuthProfile) {
      if (route !== 'customer') setRouteRaw('customer');
      return;
    }
    if (state.merchants.length === 0 && !cafesEmpty) return;

    const runKey = `${customerAuthProfile.id}:${pendingQrCafeId}:${pendingQrBranchId || ''}:${pendingQrBranchName || ''}`;
    if (processedQrKeyRef.current === runKey) return;
    processedQrKeyRef.current = runKey;

    const targetMerchant = state.merchants.find((m) => m.id === pendingQrCafeId);
    if (!targetMerchant) {
      setToast({
        id: Date.now(),
        title: 'لم يتم العثور على هذا النشاط التجاري',
        detail: 'تحقق من رمز المسح أو اختر نشاطاً من القائمة.',
        tone: 'warning',
      });
      clearQrCafeIdFromUrl();
      setPendingQrCafeId(null);
      setPendingQrBranchId(null);
      setPendingQrBranchName(null);
      setRouteRaw('customer');
      return;
    }

    let cancelled = false;
    const evaluateAndJoin = async () => {
      const storedBranches = readCafeBranchesLocal(targetMerchant.id);
      const primaryBranch = storedBranches[0];
      const originalBranchName =
        primaryBranch?.name ||
        (targetMerchant.city ? `فرع ${targetMerchant.city}` : targetMerchant.name);

      // Rule 3A: Different branch parameter (ID or name) in QR link
      if (pendingQrBranchId || pendingQrBranchName) {
        const idLower = (pendingQrBranchId || '').trim().toLowerCase();
        const nameLower = (pendingQrBranchName || '').trim().toLowerCase();
        const primaryIdLower = (primaryBranch?.id || '').trim().toLowerCase();
        const primaryNameLower = (primaryBranch?.name || '').trim().toLowerCase();
        const originalLabelLower = originalBranchName.trim().toLowerCase();

        const idMatchesPrimary =
          !idLower ||
          idLower === primaryIdLower ||
          idLower === primaryNameLower ||
          idLower === originalLabelLower;
        const nameMatchesPrimary =
          !nameLower || nameLower === primaryNameLower || nameLower === originalLabelLower;

        if (!idMatchesPrimary || !nameMatchesPrimary) {
          if (!cancelled) {
            setPendingQrConfirm({
              merchant: targetMerchant,
              originalBranchName,
              scannedBranchParam: pendingQrBranchName || pendingQrBranchId || undefined,
              reason: 'different_branch',
            });
          }
          return;
        }
      }

      // Rule 3B: Customer is outside the registered branch GPS geofence
      if (targetMerchant.gpsLockEnabled) {
        const geoCheck = await verifyBranchGeofence(targetMerchant);
        if (cancelled) return;
        if (!geoCheck.ok && geoCheck.reason === 'outside') {
          setPendingQrConfirm({
            merchant: targetMerchant,
            originalBranchName,
            scannedBranchParam: pendingQrBranchName || pendingQrBranchId || undefined,
            reason: 'outside_gps',
            distanceMeters: geoCheck.distanceMeters,
            latitude: geoCheck.latitude,
            longitude: geoCheck.longitude,
          });
          return;
        }
      }

      if (!cancelled) {
        await finalizeQrJoin(targetMerchant, pendingQrBranchId || null);
      }
    };

    void evaluateAndJoin();
    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    cafesEmpty,
    customerAuthProfile,
    finalizeQrJoin,
    pendingQrBranchId,
    pendingQrBranchName,
    pendingQrCafeId,
    route,
    state.merchants,
    supabaseConnection.status,
  ]);

  // Scoped activeCustomer: when a customer is signed in and has a selected business, always reflect THAT business only!
  const scopedCafeCustomer =
    customerAuthProfile && selectedCustomerCafeId
      ? getCustomerRecordForCafe(selectedCustomerCafeId)
      : null;

  const activeCustomer: CustomerProfile = customerAuthProfile
    ? scopedCafeCustomer ?? {
        id: `virtual-${customerAuthProfile.id}-${selectedCustomerCafeId || 'hub'}`,
        cafeId: selectedCustomerCafeId || undefined,
        name: customerAuthProfile.fullName,
        phone: customerAuthProfile.phone,
        email: customerAuthProfile.isPhoneAliasEmail ? '' : customerAuthProfile.email,
        memberCode: `WFR-${(customerAuthProfile.phone || customerAuthProfile.id).slice(-4).toUpperCase()}`,
        tier: 'فضي',
        points: 0,
        lifetimePoints: 0,
        totalVisits: 0,
        totalSavedIqd: 0,
        joinedAt: new Date().toISOString().slice(0, 10),
        favoriteBranch:
          (selectedCustomerCafeId &&
            state.merchants.find((m) => m.id === selectedCustomerCafeId)?.name) ||
          'حساب وفر الموحّد',
        birthdayClaimedYears: {},
      }
    : (state.customers.find((c) => c.id === state.activeCustomerId) ?? state.customers[0]);

  const setActiveCustomerId = useCallback((id: string) => {
    setState((prev) => ({...prev, activeCustomerId: id}));
  }, []);

  const addCustomer = useCallback(
    async (input: {cafeId: string; fullName: string; phone: string; birthDate?: string}) => {
      const fullName = input.fullName.trim();
      const normalizedPhone = input.phone.replace(/\s+/g, '').trim();
      const birthDate = input.birthDate?.trim() || undefined;
      const cafe = state.merchants.find((m) => m.id === input.cafeId) ?? state.merchants[0];

      if (!fullName) {
        return {ok: false, message: 'يرجى إدخال الاسم الكامل للزبون.'};
      }
      if (!/^07[0-9]{9}$/.test(normalizedPhone)) {
        return {
          ok: false,
          message: 'يرجى إدخال رقم هاتف عراقي صحيح مكون من 11 رقماً يبدأ بـ 07 (مثال: 07701234567).',
        };
      }
      if (!cafe) {
        return {ok: false, message: 'يرجى اختيار أو إنشاء نشاط تجاري نشط أولاً.'};
      }

      if (supabaseConnection.status === 'connected') {
        const res = await insertCustomerDb({
          cafe_id: cafe.id,
          full_name: fullName,
          phone: normalizedPhone,
          birth_date: birthDate || null,
          points_balance: 0,
        });

        if (res.duplicate) {
          const msg = `رقم الهاتف (${normalizedPhone}) مسجّل مسبقاً لدى ${cafe.name}.`;
          notify('رقم هاتف مكرر', msg, 'warning');
          return {ok: false, duplicate: true, message: msg};
        }

        if (res.error || !res.data) {
          const msg = 'تعذر حفظ الزبون حالياً، يرجى المحاولة مرة أخرى.';
          notify('تعذر حفظ الزبون', msg, 'warning');
          return {ok: false, message: msg};
        }

        const mapped = mapDbCustomerToProfile(res.data);
        const createdCustomer: CustomerProfile = {
          ...mapped,
          cafeId: cafe.id,
          name: fullName,
          phone: normalizedPhone,
          favoriteBranch: cafe.name,
        };

        setState((prev) => ({
          ...prev,
          customers: [createdCustomer, ...prev.customers],
          activeCustomerId: createdCustomer.id,
        }));

        notify(
          `تمت إضافة الزبون ${createdCustomer.name} بنجاح ✅`,
          'تم حفظه واختياره تلقائياً في المحفظة',
          'success'
        );
        return {ok: true, message: 'تمت إضافة الزبون وحفظه بنجاح.', customer: createdCustomer};
      }

      // Preview-memory fallback when Supabase table permissions are pending
      const localDuplicate = state.customers.some(
        (c) => c.phone.replace(/\s+/g, '') === normalizedPhone
      );
      if (localDuplicate) {
        const msg = `رقم الهاتف (${normalizedPhone}) مسجّل مسبقاً في هذا النشاط التجاري.`;
        notify('رقم هاتف مكرر', msg, 'warning');
        return {ok: false, duplicate: true, message: msg};
      }

      let birthDay: number | undefined;
      let birthMonth: number | undefined;
      if (birthDate) {
        const parts = birthDate.split('-');
        if (parts.length === 3) {
          birthMonth = Number(parts[1]);
          birthDay = Number(parts[2]);
        }
      }

      const localCustomer: CustomerProfile = {
        id: `cus-${Date.now()}`,
        name: fullName,
        phone: normalizedPhone,
        email: '',
        memberCode: `WFR-${Math.floor(1000 + Math.random() * 8999)}`,
        tier: 'فضي',
        points: 0,
        lifetimePoints: 0,
        totalVisits: 0,
        totalSavedIqd: 0,
        joinedAt: nowDateAndTime().date,
        favoriteBranch: cafe.name,
        birthDay,
        birthMonth,
        birthDateLocked: Boolean(birthDate),
        birthdayClaimedYears: {},
      };

      setState((prev) => ({
        ...prev,
        customers: [localCustomer, ...prev.customers],
        activeCustomerId: localCustomer.id,
      }));

      notify(
        `تمت إضافة الزبون ${localCustomer.name} في المعاينة`,
        'تم اختياره تلقائياً في المحفظة (المزامنة الحية تنتظر صلاحيات Supabase)',
        'info'
      );
      return {ok: true, message: 'تمت إضافة الزبون واختياره تلقائياً.', customer: localCustomer};
    },
    [notify, state.customers, state.merchants, supabaseConnection.status]
  );

  const grantPurchasePoints = useCallback(
    (params: {
      customerId: string;
      merchantId: string;
      amountIqd: number;
      branch: string;
      employeeName: string;
      note?: string;
      includeStamp?: boolean;
    }) => {
      // Rule 1: Owner account is read & analytics only
      if (authUserProfile?.role === 'owner') {
        notify(OWNER_READONLY_MESSAGE, undefined, 'warning');
        return null;
      }
      const customer = state.customers.find((c) => c.id === params.customerId);
      const merchant = state.merchants.find((m) => m.id === params.merchantId);
      if (!customer || !merchant || params.amountIqd <= 0) return null;
      // Strict isolation: never credit points to a membership card belonging to another business
      if (customer.cafeId && customer.cafeId !== params.merchantId) {
        notify('لا يمكن إضافة نقاط لبطاقة تابعة لنشاط تجاري آخر', undefined, 'warning');
        return null;
      }

      // Fixed WAFR reward formula controlled exclusively by Super Admin's rewardRatePercent:
      // reward IQD = amountIqd * (rate / 100), 1 point = 10 د.ع => points = amountIqd * rate / 1000
      const pointsEarned = calculatePointsFromBill(params.amountIqd, merchant.rewardRatePercent);
      const {date, time} = nowDateAndTime();
      const reference = makeReference();

      const newTx: LoyaltyTransaction = {
        id: `tx-${Date.now()}`,
        reference,
        date,
        time,
        customerId: customer.id,
        customerName: customer.name,
        merchantId: merchant.id,
        merchantName: merchant.name,
        branch: params.branch,
        employeeName: params.employeeName,
        type: 'كسب نقاط',
        amountIqd: params.amountIqd,
        pointsDelta: pointsEarned,
        stampsDelta: params.includeStamp ? 1 : undefined,
        note:
          params.note?.trim() ||
          `طلب مسجّل بنسبة مكافأة مثبتة ${merchant.rewardRatePercent}%`,
      };

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customer.id
            ? {
                ...c,
                points: c.points + pointsEarned,
                lifetimePoints: c.lifetimePoints + pointsEarned,
                totalVisits: c.totalVisits + 1,
                totalSavedIqd: c.totalSavedIqd + pointsEarned * POINT_VALUE_IQD,
              }
            : c
        ),
        stampCards: params.includeStamp
          ? prev.stampCards.map((card) =>
              card.merchantId === merchant.id && card.currentStamps < card.totalStamps
                ? {...card, currentStamps: card.currentStamps + 1, lastVisit: date}
                : card
            )
          : prev.stampCards,
        transactions: [newTx, ...prev.transactions],
      }));

      if (supabaseConnection.status === 'connected') {
        void updateCustomerDb(
          customer.id,
          {
            points_balance: customer.points + pointsEarned,
            last_visit_at: new Date().toISOString(),
          },
          merchant.id
        );
        void insertTransactionDb({
          cafe_id: merchant.id,
          customer_id: customer.id,
          type: 'كسب نقاط',
          points_delta: pointsEarned,
          amount_iqd: params.amountIqd,
          note: newTx.note,
        });
      }

      notify(
        `عاشت إيدك! تمت إضافة ${pointsEarned.toLocaleString('en-US')} نقطة لـ ${customer.name}`,
        `رقم المرجع: ${reference}`,
        'success'
      );
      sendBrowserNotification({
        key: `pts-${reference}`,
        title: `تم منح ${pointsEarned.toLocaleString('en-US')} نقطة جديدة`,
        body: `${merchant.name} · ${customer.name} · المرجع: ${reference}`,
        icon: merchant.logoUrl,
      });
      return {pointsEarned, reference};
    },
    [
      authUserProfile?.role,
      notify,
      sendBrowserNotification,
      state.customers,
      state.merchants,
      supabaseConnection.status,
    ]
  );

  const grantBonusPoints = useCallback(
    (params: {
      customerId: string;
      merchantId: string;
      points: number;
      branch?: string;
      employeeName?: string;
      note?: string;
    }) => {
      const pointsToGrant = Math.round(Number(params.points));
      if (!Number.isFinite(pointsToGrant) || pointsToGrant <= 0) {
        notify('يرجى إدخال عدد نقاط صحيح أكبر من 0', undefined, 'warning');
        return null;
      }
      const customer = state.customers.find((c) => c.id === params.customerId);
      const merchant = state.merchants.find((m) => m.id === params.merchantId);
      if (!customer || !merchant) return null;
      if (customer.cafeId && customer.cafeId !== params.merchantId) {
        notify('لا يمكن إضافة نقاط لبطاقة تابعة لنشاط تجاري آخر', undefined, 'warning');
        return null;
      }

      const {date, time} = nowDateAndTime();
      const reference = makeReference();
      const noteText =
        params.note?.trim() || 'منح نقاط مباشر من لوحة تحكم التاجر';
      const newTx: LoyaltyTransaction = {
        id: `tx-${Date.now()}`,
        reference,
        date,
        time,
        customerId: customer.id,
        customerName: customer.name,
        merchantId: merchant.id,
        merchantName: merchant.name,
        branch: params.branch?.trim() || merchant.name,
        employeeName:
          params.employeeName?.trim() || authUserProfile?.fullName?.trim() || merchant.name,
        type: 'كسب نقاط',
        amountIqd: 0,
        pointsDelta: pointsToGrant,
        note: noteText,
      };

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customer.id
            ? {
                ...c,
                points: Math.max(0, Math.round(Number(c.points) || 0)) + pointsToGrant,
                lifetimePoints:
                  Math.max(0, Math.round(Number(c.lifetimePoints) || 0)) + pointsToGrant,
                totalVisits: (Number(c.totalVisits) || 0) + 1,
                totalSavedIqd:
                  (Number(c.totalSavedIqd) || 0) + pointsToGrant * POINT_VALUE_IQD,
              }
            : c
        ),
        transactions: [newTx, ...prev.transactions],
      }));

      if (supabaseConnection.status === 'connected') {
        void updateCustomerDb(
          customer.id,
          {
            points_balance: Math.max(0, Math.round(Number(customer.points) || 0)) + pointsToGrant,
            last_visit_at: new Date().toISOString(),
          },
          merchant.id
        );
        void insertTransactionDb({
          cafe_id: merchant.id,
          customer_id: customer.id,
          type: 'كسب نقاط',
          points_delta: pointsToGrant,
          amount_iqd: 0,
          note: noteText,
        });
      }

      notify(
        `تم منح ${pointsToGrant.toLocaleString('en-US')} نقطة لـ ${customer.name}`,
        `رقم المرجع: ${reference}`,
        'success'
      );
      sendBrowserNotification({
        key: `bonus-pts-${reference}`,
        title: `تم منح ${pointsToGrant.toLocaleString('en-US')} نقطة جديدة`,
        body: `${merchant.name} · ${customer.name} · المرجع: ${reference}`,
        icon: merchant.logoUrl,
      });
      return {pointsEarned: pointsToGrant, reference};
    },
    [
      authUserProfile?.fullName,
      notify,
      sendBrowserNotification,
      state.customers,
      state.merchants,
      supabaseConnection.status,
    ]
  );

  const addStampToCard = useCallback(
    (cardId: string, employeeName = 'كاشير النشاط') => {
      // Rule 1: Owner account is read & analytics only
      if (!customerAuthProfile && authUserProfile?.role === 'owner') {
        notify(OWNER_READONLY_MESSAGE, undefined, 'warning');
        return false;
      }
      const card = state.stampCards.find((s) => s.id === cardId);
      if (!card) return false;
      if (card.currentStamps >= card.totalStamps) {
        notify('البطاقة مكتملة ومبروك عليك!', 'تكدر تصدر قسيمة المكافأة المجانية هسة', 'info');
        return false;
      }

      const targetCustomer = getCustomerRecordForCafe(card.merchantId) ?? activeCustomer;
      const {date, time} = nowDateAndTime();
      const reference = makeReference();
      const nextCount = card.currentStamps + 1;

      const newTx: LoyaltyTransaction = {
        id: `tx-${Date.now()}`,
        reference,
        date,
        time,
        customerId: targetCustomer.id,
        customerName: targetCustomer.name,
        merchantId: card.merchantId,
        merchantName: card.merchantName,
        branch: card.merchantName,
        employeeName,
        type: 'ختم جديد',
        pointsDelta: 25,
        stampsDelta: 1,
        note: `إضافة ختم (${nextCount}/${card.totalStamps}) - ${card.title}`,
      };

      setState((prev) => ({
        ...prev,
        stampCards: prev.stampCards.map((s) =>
          s.id === cardId ? {...s, currentStamps: nextCount, lastVisit: date} : s
        ),
        customers: prev.customers.map((c) =>
          c.id === targetCustomer.id && (!c.cafeId || c.cafeId === card.merchantId)
            ? {
                ...c,
                points: c.points + 25,
                lifetimePoints: c.lifetimePoints + 25,
                totalVisits: c.totalVisits + 1,
              }
            : c
        ),
        transactions: [newTx, ...prev.transactions],
      }));

      if (nextCount >= card.totalStamps) {
        notify(`ألف مبروك! اكتملت بطاقة ${card.merchantName}`, `هديتك جاهزة: ${card.rewardLabel}`, 'success');
      } else {
        notify(`انضاف ختم جديد لحسابك`, `${nextCount} من ${card.totalStamps} في ${card.merchantName}`, 'success');
      }
      sendBrowserNotification({
        key: `stamp-${newTx.id}`,
        title:
          nextCount >= card.totalStamps
            ? `اكتملت بطاقة الأختام في ${card.merchantName}`
            : `تمت إضافة ختم جديد (${nextCount}/${card.totalStamps})`,
        body: `${targetCustomer.name} · ${card.title}`,
      });
      return true;
    },
    [
      activeCustomer,
      authUserProfile?.role,
      customerAuthProfile,
      getCustomerRecordForCafe,
      notify,
      sendBrowserNotification,
      state.stampCards,
    ]
  );

  const claimStampCardReward = useCallback(
    async (cardId: string) => {
      const card = state.stampCards.find((s) => s.id === cardId);
      if (!card || card.currentStamps < card.totalStamps) {
        notify('البطاقة بعد ما كملت', 'كمّل جميع الأختام حتى تحصل المكافأة المجانية', 'warning');
        return null;
      }
      const merchant = state.merchants.find((m) => m.id === card.merchantId);
      const code = makeVoucherCode(merchant?.shortCode || 'WFR');
      const {date, time} = nowDateAndTime();
      const issuedAtIso = new Date().toISOString();
      const expiryDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

      const resolvedTitle = merchant?.rewardTitle || card.rewardLabel;
      const resolvedImage =
        merchant?.rewardImageUrl ?? getPresetImageForRewardTitle(resolvedTitle);
      const txNote = `إصدار قسيمة إتمام بطاقة الأختام: ${resolvedTitle} (${code})`;

      const cafeCustomer = customerAuthProfile
        ? await ensureCustomerRecordForCafe(card.merchantId)
        : getCustomerRecordForCafe(card.merchantId) ?? activeCustomer;

      if (!cafeCustomer) {
        notify('تعذر إصدار القسيمة', 'يرجى تسجيل الدخول أو اختيار النشاط التجاري أولاً.', 'warning');
        return null;
      }

      let voucherId = `vch-${Date.now()}`;
      let resolvedCafeId = card.merchantId;
      let resolvedCustomerId = cafeCustomer.id;
      if (supabaseConnection.status === 'connected') {
        const cafeUuid = isValidUuid(merchant?.id || card.merchantId)
          ? (merchant?.id || card.merchantId).trim()
          : null;
        const customerUuid = isValidUuid(cafeCustomer.id) ? cafeCustomer.id.trim() : null;

        if (!cafeUuid) {
          notify(
            'لا يوجد نشاط تجاري مسجّل حالياً',
            'يرجى إنشاء أو اختيار نشاط تجاري أولاً.',
            'warning'
          );
          return null;
        }
        if (!customerUuid) {
          notify(
            'تعذر إصدار القسيمة لهذا النشاط',
            'يرجى الانضمام إلى هذا النشاط التجاري أولاً.',
            'warning'
          );
          return null;
        }
        resolvedCafeId = cafeUuid;
        resolvedCustomerId = customerUuid;

        const vRes = await insertVoucherDb({
          cafe_id: resolvedCafeId,
          customer_id: resolvedCustomerId,
          voucher_code: code,
          reward_name: resolvedTitle,
          reward_image_url: resolvedImage || null,
          voucher_type: 'stamp',
          status: 'active',
          issued_at: issuedAtIso,
          redeemed_at: null,
          points_cost: 0,
          customer_phone: cafeCustomer.phone || customerAuthProfile?.phone || null,
          user_id: cafeCustomer.userId || customerAuthProfile?.id || null,
        });

        if (vRes.error || !vRes.data) {
          console.warn('[WAFR] claimStampCardReward voucher insert failed:', vRes.error);
          notify(
            'فشل إصدار القسيمة',
            vRes.error?.code === '42501'
              ? 'لم يتم خصم أي أختام. يلزم تفعيل صلاحية إصدار القسائم من إدارة النظام.'
              : 'تعذر حفظ القسيمة حالياً، يرجى المحاولة مرة أخرى.',
            'warning'
          );
          return null;
        }
        voucherId = String(vRes.data.id);

        const txRes = await insertTransactionDb({
          cafe_id: resolvedCafeId,
          customer_id: resolvedCustomerId,
          type: 'استبدال مكافأة',
          points_delta: 0,
          note: txNote,
        });
        if (txRes.error) {
          console.error('[WAFR] claimStampCardReward tx insert failed:', txRes.error);
        }
      }

      const newVoucher: ActiveVoucher = {
        id: voucherId,
        rewardId: card.id,
        merchantId: resolvedCafeId,
        customerId: resolvedCustomerId,
        customerPhone: cafeCustomer.phone || customerAuthProfile?.phone || undefined,
        customerEmail:
          cafeCustomer.email ||
          (customerAuthProfile && !customerAuthProfile.isPhoneAliasEmail
            ? customerAuthProfile.email
            : undefined),
        userId: cafeCustomer.userId || customerAuthProfile?.id || undefined,
        title: resolvedTitle,
        merchantName: card.merchantName,
        imageUrl: resolvedImage,
        code,
        qrPayload: `WAFR|STAMP|${code}|${merchant?.shortCode || 'WFR'}|FREE`,
        pointsUsed: 0,
        createdAt: `${date} ${time}`,
        createdAtIso: issuedAtIso,
        expiresAt: expiryDate,
        status: 'جاهز للاستخدام',
        lifecycleStatus: 'active',
      };

      const stampVoucherKey = code
        ? `code:${code.trim().toUpperCase()}`
        : `id:${voucherId.trim().toLowerCase()}`;
      recentIssuedVouchersRef.current.set(stampVoucherKey, {
        voucher: newVoucher,
        issuedAt: Date.now(),
      });
      saveActiveVoucherLocalCache(newVoucher);

      const newTx: LoyaltyTransaction = {
        id: `tx-${Date.now()}`,
        reference: makeReference(),
        date,
        time,
        customerId: resolvedCustomerId,
        customerName: cafeCustomer.name,
        merchantId: resolvedCafeId,
        merchantName: card.merchantName,
        branch: card.merchantName,
        employeeName: 'خدمة ذاتية',
        type: 'استبدال مكافأة',
        pointsDelta: 0,
        stampsDelta: -card.totalStamps,
        note: txNote,
      };

      setState((prev) => ({
        ...prev,
        stampCards: prev.stampCards.map((s) =>
          s.id === cardId ? {...s, currentStamps: 0, lastVisit: date} : s
        ),
        vouchers: [
          newVoucher,
          ...prev.vouchers.filter((v) => v.code.trim().toUpperCase() !== code.trim().toUpperCase()),
        ],
        transactions: [newTx, ...prev.transactions],
      }));

      if (supabaseConnection.status === 'connected' && isValidUuid(resolvedCafeId)) {
        await refreshVouchersForCafe(resolvedCafeId, {
          knownCustomerIds: [resolvedCustomerId],
          optimisticVoucher: newVoucher,
        });
      }

      notify('بالعافية! تم إصدار قسيمتك المجانية', `رمز القسيمة: ${code}`, 'success');
      sendBrowserNotification({
        key: `voucher-issue-${code.trim().toUpperCase()}`,
        title: 'تم إصدار قسيمة مكافأة مجانية',
        body: `${card.merchantName} · ${newVoucher.title} · الرمز: ${code}`,
        icon: merchant?.logoUrl,
      });
      return newVoucher;
    },
    [
      activeCustomer,
      customerAuthProfile,
      ensureCustomerRecordForCafe,
      getCustomerRecordForCafe,
      notify,
      refreshVouchersForCafe,
      sendBrowserNotification,
      state.merchants,
      state.stampCards,
      supabaseConnection.status,
    ]
  );

  const redeemReward = useCallback(
    async (rewardId: string, expectedCafeId?: string) => {
      const cleanedRewardId = String(rewardId || '').trim();
      const reward = state.rewards.find((r) => r.id === cleanedRewardId);
      if (!reward) {
        notify(
          'فشل إصدار القسيمة',
          `لم يتم العثور على المكافأة المطلوبة (ID: ${cleanedRewardId || 'فارغ'}).`,
          'warning'
        );
        return null;
      }

      const targetBusinessId = String(
        reward.businessId || reward.merchantId || expectedCafeId || ''
      ).trim();
      if (expectedCafeId && !rewardBelongsToCafe(reward, expectedCafeId)) {
        notify(
          'عملية غير مسموحة',
          'لا يمكن استخدام نقاط نشاط تجاري لاستبدال مكافأة في نشاط تجاري آخر.',
          'warning'
        );
        return null;
      }
      if (reward.isActive === false) {
        notify('هذه المكافأة موقوفة حالياً', undefined, 'warning');
        return null;
      }

      const merchant = state.merchants.find(
        (m) => m.id.trim().toLowerCase() === targetBusinessId.toLowerCase()
      );
      const effectiveBusinessId = merchant?.id || targetBusinessId;
      const mode: RewardMode = reward.rewardMode || 'points';
      const rewardPointsCost = Math.max(0, Math.round(Number(reward.pointsCost) || 0));
      const pointsToDeduct = mode === 'points' ? rewardPointsCost : 0;
      const rewardValueIqd = Math.max(0, Number(reward.valueIqd) || 0);
      const rewardValidDays = Math.max(1, Math.round(Number(reward.validDays) || 30));
      const requiredStamps = Math.max(0, Math.round(Number(reward.stampsCost) || 0));

      // STRICT per-business isolation: ONLY read points from the customer record belonging to effectiveBusinessId!
      const strictCafeCustomer = getCustomerRecordForCafe(effectiveBusinessId);
      const cafePointsBalance = Number(strictCafeCustomer?.points ?? 0) || 0;

      if (mode === 'points' && cafePointsBalance < pointsToDeduct) {
        notify(
          `رصيدك في ${merchant?.name || reward.merchantName} غير كافٍ`,
          `رصيدك الحالي ${cafePointsBalance.toLocaleString('en-US')} نقطة والمطلوب ${pointsToDeduct.toLocaleString('en-US')} نقطة (تحتاج ${(pointsToDeduct - cafePointsBalance).toLocaleString('en-US')} نقطة إضافية).`,
          'warning'
        );
        return null;
      }

      const matchingCard =
        mode === 'voucher' && requiredStamps > 0
          ? state.stampCards.find((card) => card.merchantId === effectiveBusinessId)
          : undefined;

      if (matchingCard && requiredStamps > 0 && Number(matchingCard.currentStamps) < requiredStamps) {
        notify(
          'عدد الأختام غير كافٍ حالياً',
          `تحتاج ${requiredStamps - Number(matchingCard.currentStamps)} أختام إضافية لاستلام ${reward.title}`,
          'warning'
        );
        return null;
      }

      // For 0-point voucher/stamp rewards, ensure a customer record exists strictly inside this cafe_id
      const cafeCustomer =
        strictCafeCustomer ??
        (customerAuthProfile
          ? await ensureCustomerRecordForCafe(effectiveBusinessId)
          : null);

      if (!cafeCustomer) {
        notify(
          `رصيدك في ${merchant?.name || reward.merchantName} غير كافٍ`,
          'لا يمكن استخدام نقاط من نشاط تجاري آخر داخل هذا النشاط.',
          'warning'
        );
        return null;
      }

      const currentPointsNum = Number(cafeCustomer.points ?? 0) || 0;
      const nextPointsBalance = Math.max(0, currentPointsNum - pointsToDeduct);

      const code = makeVoucherCode(merchant?.shortCode || 'WFR');
      const {date, time} = nowDateAndTime();
      const issuedAtIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + rewardValidDays * 86400000).toISOString().slice(0, 10);
      const resolvedImage = reward.imageUrl ?? merchant?.rewardImageUrl;
      const txNote =
        mode === 'voucher'
          ? `استبدال مكافأة قسيمة/أختام: ${reward.title}${reward.voucherLabel ? ` (${reward.voucherLabel})` : ''} (${code})`
          : `استبدال مكافأة مقابل نقاط: ${reward.title} (${pointsToDeduct} نقطة) - ${code}`;

      let voucherId = `vch-${Date.now()}`;
      let resolvedCafeId = effectiveBusinessId;
      let resolvedCustomerId = String(cafeCustomer.id || '').trim();
      let resolvedMerchantName = merchant?.name || reward.merchantName;
      if (supabaseConnection.status === 'connected') {
        const cafeUuid = isValidUuid(effectiveBusinessId) ? effectiveBusinessId.trim() : null;
        const customerUuid = isValidUuid(resolvedCustomerId) ? resolvedCustomerId : null;

        if (!cafeUuid) {
          notify(
            'فشل إصدار القسيمة',
            `معرّف النشاط التجاري غير صالح (${effectiveBusinessId || 'فارغ'}).`,
            'warning'
          );
          return null;
        }
        if (!customerUuid) {
          notify(
            'فشل إصدار القسيمة',
            'لم يتم العثور على سجل عضويتك في هذا النشاط. يرجى إعادة فتح المحفظة أو الانضمام أولاً.',
            'warning'
          );
          return null;
        }

        resolvedCafeId = cafeUuid;
        resolvedCustomerId = customerUuid;
        resolvedMerchantName =
          state.merchants.find((m) => m.id === cafeUuid)?.name || resolvedMerchantName;

        // Step 1: Create voucher
        const vRes = await insertVoucherDb({
          cafe_id: resolvedCafeId,
          customer_id: resolvedCustomerId,
          voucher_code: code,
          reward_name: reward.title,
          reward_image_url: resolvedImage || null,
          voucher_type: mode === 'voucher' ? 'stamp' : 'points',
          status: 'active',
          issued_at: issuedAtIso,
          redeemed_at: null,
          reward_id: isValidUuid(reward.id) ? reward.id : null,
          points_cost: pointsToDeduct,
          customer_phone: cafeCustomer.phone || customerAuthProfile?.phone || null,
          user_id: cafeCustomer.userId || customerAuthProfile?.id || null,
        });

        if (vRes.error || !vRes.data) {
          const reason = [vRes.error?.code, vRes.error?.message]
            .filter((part): part is string => Boolean(part && part.trim()))
            .join(' — ');
          console.warn('[WAFR] redeemReward voucher insert failed:', {
            rewardId: reward.id,
            businessId: resolvedCafeId,
            customerId: resolvedCustomerId,
            pointsCost: pointsToDeduct,
            customerPoints: currentPointsNum,
            error: vRes.error,
          });
          notify(
            'فشل إصدار القسيمة',
            `لم يتم خصم أي نقاط من رصيدك. السبب: ${reason || 'تعذر حفظ القسيمة في قاعدة البيانات.'}`,
            'warning'
          );
          return null;
        }
        voucherId = String(vRes.data.id);

        // Step 2: Deduct points atomically (rollback voucher if balance update fails)
        if (pointsToDeduct > 0) {
          const cusRes = await updateCustomerDb(
            resolvedCustomerId,
            {
              points_balance: nextPointsBalance,
              last_visit_at: issuedAtIso,
            },
            resolvedCafeId
          );
          if (cusRes.error) {
            await deleteVoucherDb(voucherId, resolvedCafeId);
            const reason = [cusRes.error.code, cusRes.error.message]
              .filter((part): part is string => Boolean(part && part.trim()))
              .join(' — ');
            console.warn('[WAFR] redeemReward balance update failed — rolled back voucher:', {
              voucherId,
              businessId: resolvedCafeId,
              customerId: resolvedCustomerId,
              error: cusRes.error,
            });
            notify(
              'فشل خصم النقاط وتم التراجع عن القسيمة',
              `لم يتم خصم أي نقاط. السبب: ${reason || 'تعذر تحديث الرصيد.'}`,
              'warning'
            );
            return null;
          }
        }

        // Step 3: Record audit transaction
        const txRes = await insertTransactionDb({
          cafe_id: resolvedCafeId,
          customer_id: resolvedCustomerId,
          type: 'استبدال مكافأة',
          points_delta: -pointsToDeduct,
          note: txNote,
        });
        if (txRes.error) {
          console.warn('[WAFR] redeemReward tx insert failed (voucher & balance committed):', txRes.error);
        }
      }

      const newVoucher: ActiveVoucher = {
        id: voucherId,
        rewardId: reward.id,
        merchantId: resolvedCafeId,
        customerId: resolvedCustomerId,
        customerPhone: cafeCustomer.phone || customerAuthProfile?.phone || undefined,
        customerEmail:
          cafeCustomer.email ||
          (customerAuthProfile && !customerAuthProfile.isPhoneAliasEmail
            ? customerAuthProfile.email
            : undefined),
        userId: cafeCustomer.userId || customerAuthProfile?.id || undefined,
        title: reward.title,
        merchantName: resolvedMerchantName,
        imageUrl: resolvedImage,
        code,
        qrPayload: `WAFR|${mode === 'voucher' ? 'VOUCHER' : 'POINTS'}|${code}|${merchant?.shortCode || 'WFR'}|${pointsToDeduct}`,
        pointsUsed: pointsToDeduct,
        createdAt: `${date} ${time}`,
        createdAtIso: issuedAtIso,
        expiresAt,
        status: 'جاهز للاستخدام',
        lifecycleStatus: 'active',
      };

      const rewardVoucherKey = code
        ? `code:${code.trim().toUpperCase()}`
        : `id:${voucherId.trim().toLowerCase()}`;
      recentIssuedVouchersRef.current.set(rewardVoucherKey, {
        voucher: newVoucher,
        issuedAt: Date.now(),
      });
      saveActiveVoucherLocalCache(newVoucher);

      const newTx: LoyaltyTransaction = {
        id: `tx-${Date.now()}`,
        reference: makeReference(),
        date,
        time,
        customerId: resolvedCustomerId,
        customerName: cafeCustomer.name,
        merchantId: resolvedCafeId,
        merchantName: resolvedMerchantName,
        branch: resolvedMerchantName,
        employeeName: 'استبدال فوري',
        type: 'استبدال مكافأة',
        pointsDelta: -pointsToDeduct,
        note: txNote,
      };

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === resolvedCustomerId && (!c.cafeId || c.cafeId === resolvedCafeId)
            ? {
                ...c,
                points: nextPointsBalance,
                totalSavedIqd: (Number(c.totalSavedIqd) || 0) + rewardValueIqd,
              }
            : c
        ),
        stampCards:
          matchingCard && requiredStamps > 0
            ? prev.stampCards.map((card) =>
                card.id === matchingCard.id
                  ? {
                      ...card,
                      currentStamps: Math.max(0, Number(card.currentStamps) - requiredStamps),
                    }
                  : card
              )
            : prev.stampCards,
        rewards: prev.rewards.map((r) =>
          r.id === reward.id ? {...r, stockLeft: Math.max(0, (Number(r.stockLeft) || 0) - 1)} : r
        ),
        vouchers: [
          newVoucher,
          ...prev.vouchers.filter((v) => v.code.trim().toUpperCase() !== code.trim().toUpperCase()),
        ],
        transactions: [newTx, ...prev.transactions],
      }));

      if (supabaseConnection.status === 'connected' && isValidUuid(resolvedCafeId)) {
        await refreshVouchersForCafe(resolvedCafeId, {
          knownCustomerIds: [resolvedCustomerId],
          optimisticVoucher: newVoucher,
        });
      }

      notify('بالعافية! تم استبدال المكافأة بنجاح', `أظهر رمز القسيمة ${code} للكاشير`, 'success');
      sendBrowserNotification({
        key: `voucher-issue-${code.trim().toUpperCase()}`,
        title: 'تم إصدار قسيمة مكافأة جديدة',
        body: `${newVoucher.merchantName} · ${newVoucher.title} · الرمز: ${code}`,
        icon: merchant?.logoUrl,
      });
      return newVoucher;
    },
    [
      customerAuthProfile,
      ensureCustomerRecordForCafe,
      getCustomerRecordForCafe,
      notify,
      refreshVouchersForCafe,
      sendBrowserNotification,
      state.merchants,
      state.rewards,
      state.stampCards,
      supabaseConnection.status,
    ]
  );

  const redeemMerchantPointsVoucher = useCallback(
    async (merchantId: string) => {
      const cleanedMerchantId = String(merchantId || '').trim();
      const merchant = state.merchants.find(
        (m) => m.id.trim().toLowerCase() === cleanedMerchantId.toLowerCase()
      );
      if (!merchant) {
        notify('فشل إصدار القسيمة', 'لم يتم العثور على النشاط التجاري المختار.', 'warning');
        return null;
      }

      // STRICT per-business isolation: ONLY check balance inside merchant.id!
      const cafeCustomer = getCustomerRecordForCafe(merchant.id);
      const cafePointsBalance = Number(cafeCustomer?.points ?? 0) || 0;
      const targetPoints = Number(VOUCHER_TARGET_POINTS) || 500;

      if (!cafeCustomer || cafePointsBalance < targetPoints) {
        notify(
          `رصيدك في ${merchant.name} غير كافٍ`,
          `رصيدك الحالي ${cafePointsBalance.toLocaleString('en-US')} نقطة والمطلوب ${targetPoints.toLocaleString('en-US')} نقطة.`,
          'warning'
        );
        return null;
      }

      const nextPointsBalance = Math.max(0, cafePointsBalance - targetPoints);
      const code = makeVoucherCode(merchant.shortCode || 'WFR');
      const {date, time} = nowDateAndTime();
      const issuedAtIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
      const txNote = `إصدار قسيمة ${merchant.rewardTitle} (${targetPoints} نقطة) - ${code}`;

      let voucherId = `vch-${Date.now()}`;
      let resolvedCafeId = merchant.id;
      let resolvedCustomerId = String(cafeCustomer.id || '').trim();
      if (supabaseConnection.status === 'connected') {
        const cafeUuid = isValidUuid(merchant.id) ? merchant.id.trim() : null;
        const customerUuid = isValidUuid(resolvedCustomerId) ? resolvedCustomerId : null;

        if (!cafeUuid) {
          notify('فشل إصدار القسيمة', 'معرّف النشاط التجاري غير صالح.', 'warning');
          return null;
        }
        if (!customerUuid) {
          notify(
            'فشل إصدار القسيمة',
            'لم يتم العثور على سجل عضويتك في هذا النشاط. يرجى إعادة فتح المحفظة أو الانضمام أولاً.',
            'warning'
          );
          return null;
        }
        resolvedCafeId = cafeUuid;
        resolvedCustomerId = customerUuid;

        // Step 1: Create voucher
        const vRes = await insertVoucherDb({
          cafe_id: resolvedCafeId,
          customer_id: resolvedCustomerId,
          voucher_code: code,
          reward_name: merchant.rewardTitle,
          reward_image_url: merchant.rewardImageUrl || null,
          voucher_type: 'points',
          status: 'active',
          issued_at: issuedAtIso,
          redeemed_at: null,
          points_cost: targetPoints,
          customer_phone: cafeCustomer.phone || customerAuthProfile?.phone || null,
          user_id: cafeCustomer.userId || customerAuthProfile?.id || null,
        });

        if (vRes.error || !vRes.data) {
          const reason = [vRes.error?.code, vRes.error?.message]
            .filter((part): part is string => Boolean(part && part.trim()))
            .join(' — ');
          console.warn('[WAFR] redeemMerchantPointsVoucher failed:', {
            businessId: resolvedCafeId,
            customerId: resolvedCustomerId,
            targetPoints,
            customerPoints: cafePointsBalance,
            error: vRes.error,
          });
          notify(
            'فشل إصدار القسيمة',
            `لم يتم خصم أي نقاط من رصيدك. السبب: ${reason || 'تعذر حفظ القسيمة في قاعدة البيانات.'}`,
            'warning'
          );
          return null;
        }
        voucherId = String(vRes.data.id);

        // Step 2: Deduct points atomically (rollback voucher if balance update fails)
        const cusRes = await updateCustomerDb(
          resolvedCustomerId,
          {
            points_balance: nextPointsBalance,
            last_visit_at: issuedAtIso,
          },
          resolvedCafeId
        );
        if (cusRes.error) {
          await deleteVoucherDb(voucherId, resolvedCafeId);
          const reason = [cusRes.error.code, cusRes.error.message]
            .filter((part): part is string => Boolean(part && part.trim()))
            .join(' — ');
          console.warn('[WAFR] redeemMerchantPointsVoucher balance update failed — rolled back voucher:', {
            voucherId,
            businessId: resolvedCafeId,
            customerId: resolvedCustomerId,
            error: cusRes.error,
          });
          notify(
            'فشل خصم النقاط وتم التراجع عن القسيمة',
            `لم يتم خصم أي نقاط. السبب: ${reason || 'تعذر تحديث الرصيد.'}`,
            'warning'
          );
          return null;
        }

        // Step 3: Record audit transaction
        const txRes = await insertTransactionDb({
          cafe_id: resolvedCafeId,
          customer_id: resolvedCustomerId,
          type: 'استبدال مكافأة',
          points_delta: -targetPoints,
          note: txNote,
        });
        if (txRes.error) {
          console.warn(
            '[WAFR] redeemMerchantPointsVoucher tx insert failed (voucher & balance committed):',
            txRes.error
          );
        }
      }

      const newVoucher: ActiveVoucher = {
        id: voucherId,
        rewardId: `goal-${resolvedCafeId}`,
        merchantId: resolvedCafeId,
        customerId: resolvedCustomerId,
        customerPhone: cafeCustomer.phone || customerAuthProfile?.phone || undefined,
        customerEmail:
          cafeCustomer.email ||
          (customerAuthProfile && !customerAuthProfile.isPhoneAliasEmail
            ? customerAuthProfile.email
            : undefined),
        userId: cafeCustomer.userId || customerAuthProfile?.id || undefined,
        title: merchant.rewardTitle,
        merchantName: merchant.name,
        imageUrl: merchant.rewardImageUrl,
        code,
        qrPayload: `WAFR|VOUCHER|${code}|${merchant.shortCode || 'WFR'}|${targetPoints}`,
        pointsUsed: targetPoints,
        createdAt: `${date} ${time}`,
        createdAtIso: issuedAtIso,
        expiresAt,
        status: 'جاهز للاستخدام',
        lifecycleStatus: 'active',
      };

      const goalVoucherKey = code
        ? `code:${code.trim().toUpperCase()}`
        : `id:${voucherId.trim().toLowerCase()}`;
      recentIssuedVouchersRef.current.set(goalVoucherKey, {
        voucher: newVoucher,
        issuedAt: Date.now(),
      });
      saveActiveVoucherLocalCache(newVoucher);

      const newTx: LoyaltyTransaction = {
        id: `tx-${Date.now()}`,
        reference: makeReference(),
        date,
        time,
        customerId: resolvedCustomerId,
        customerName: cafeCustomer.name,
        merchantId: resolvedCafeId,
        merchantName: merchant.name,
        branch: merchant.name,
        employeeName: 'استبدال فوري',
        type: 'استبدال مكافأة',
        pointsDelta: -targetPoints,
        note: txNote,
      };

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === resolvedCustomerId && (!c.cafeId || c.cafeId === resolvedCafeId)
            ? {
                ...c,
                points: nextPointsBalance,
                totalSavedIqd: (Number(c.totalSavedIqd) || 0) + (Number(VOUCHER_VALUE_IQD) || 0),
              }
            : c
        ),
        vouchers: [
          newVoucher,
          ...prev.vouchers.filter((v) => v.code.trim().toUpperCase() !== code.trim().toUpperCase()),
        ],
        transactions: [newTx, ...prev.transactions],
      }));

      if (supabaseConnection.status === 'connected' && isValidUuid(resolvedCafeId)) {
        await refreshVouchersForCafe(resolvedCafeId, {
          knownCustomerIds: [resolvedCustomerId],
          optimisticVoucher: newVoucher,
        });
      }

      notify(
        `بالعافية! تم إصدار قسيمة: ${merchant.rewardTitle}`,
        `رمز القسيمة للكاشير: ${code}`,
        'success'
      );
      sendBrowserNotification({
        key: `voucher-issue-${code.trim().toUpperCase()}`,
        title: 'تم إصدار قسيمة مكافأة جديدة',
        body: `${merchant.name} · ${merchant.rewardTitle} · الرمز: ${code}`,
        icon: merchant.logoUrl,
      });
      return newVoucher;
    },
    [
      customerAuthProfile,
      getCustomerRecordForCafe,
      notify,
      refreshVouchersForCafe,
      sendBrowserNotification,
      state.merchants,
      supabaseConnection.status,
    ]
  );

  const verifyVoucherCode = useCallback(
    async (rawCode: string) => {
      // Rule 1: Owner account is read & analytics only
      if (authUserProfile?.role === 'owner') {
        notify(OWNER_READONLY_MESSAGE, undefined, 'warning');
        return {ok: false, message: OWNER_READONLY_MESSAGE};
      }
      const normalized = rawCode.trim().toUpperCase();
      if (!normalized) {
        return {ok: false, message: 'الرجاء إدخال رمز القسيمة أو مسحه أولاً'};
      }

      const localFound = state.vouchers.find((v) => v.code.toUpperCase() === normalized);
      const {date, time} = nowDateAndTime();
      const usedAtDisplay = `${date} ${time}`;

      if (supabaseConnection.status === 'connected') {
        const dbRes = await redeemVoucherDb(normalized);

        if (dbRes.reason === 'error' || dbRes.error) {
          const msg = `خطأ من Supabase: ${dbRes.error?.message || 'تعذر تحديث حالة القسيمة'}`;
          notify('فشل صرف القسيمة', msg, 'warning');
          return {ok: false, message: msg};
        }

        if (dbRes.reason === 'not_found') {
          const msg = 'ما لكَينا قسيمة مطابقة لهذا الرمز في قاعدة البيانات';
          notify('قسيمة غير موجودة', msg, 'warning');
          return {ok: false, message: msg};
        }

        if (dbRes.reason === 'already_redeemed') {
          const usedAt = dbRes.data?.redeemed_at?.slice(0, 16).replace('T', ' ') || '';
          const msg = `هاي القسيمة مستخدمة مسبقاً${usedAt ? ` بتاريخ ${usedAt}` : ''}`;
          notify('قسيمة مستخدمة مسبقاً', msg, 'warning');
          return {ok: false, message: msg};
        }

        const dbRow = dbRes.data!;
        const cafeId = dbRow.cafe_id || localFound?.merchantId || state.merchants[0]?.id || '';
        const customerId = dbRow.customer_id || activeCustomer.id;
        const rewardName = dbRow.reward_name || localFound?.title || 'مكافأة مجانية';
        const txNote = `صرف قسيمة ${normalized}: ${rewardName}`;

        const txRes = await insertTransactionDb({
          cafe_id: cafeId,
          customer_id: customerId,
          type: 'استبدال مكافأة',
          points_delta: 0,
          note: txNote,
        });

        if (txRes.error) {
          notify(
            'تم صرف القسيمة مع تعذر تسجيل الحركة',
            txRes.error.message,
            'warning'
          );
        }

        const merchant = state.merchants.find((m) => m.id === cafeId);
        const customer = state.customers.find((c) => c.id === customerId);
        const redeemedVoucher: ActiveVoucher = localFound
          ? {
              ...localFound,
              status: 'تم الاستخدام',
              lifecycleStatus: 'redeemed',
              usedAt: usedAtDisplay,
            }
          : {
              id: String(dbRow.id),
              rewardId: dbRow.reward_id ? String(dbRow.reward_id) : String(dbRow.id),
              merchantId: cafeId,
              title: rewardName,
              merchantName: merchant?.name || 'كافيه شريك',
              imageUrl: dbRow.reward_image_url || merchant?.rewardImageUrl,
              code: normalized,
              qrPayload: `WAFR|VOUCHER|${normalized}|${merchant?.shortCode || 'WFR'}`,
              pointsUsed:
                typeof dbRow.points_used === 'number'
                  ? dbRow.points_used
                  : typeof dbRow.points_cost === 'number'
                    ? dbRow.points_cost
                    : 0,
              createdAt: dbRow.issued_at?.slice(0, 16).replace('T', ' ') || usedAtDisplay,
              expiresAt: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
              status: 'تم الاستخدام',
              lifecycleStatus: 'redeemed',
              usedAt: usedAtDisplay,
            };

        removeActiveVoucherLocalCache(normalized, cafeId);
        recentIssuedVouchersRef.current.delete(`code:${normalized}`);

        const newTx: LoyaltyTransaction = {
          id: txRes.data?.id ? String(txRes.data.id) : `tx-${Date.now()}`,
          reference: makeReference(),
          date,
          time,
          customerId,
          customerName: customer?.name || activeCustomer.name,
          merchantId: cafeId,
          merchantName: merchant?.name || 'كافيه شريك',
          branch: 'نقطة الكاشير',
          employeeName: 'التحقق المباشر',
          type: 'استبدال مكافأة',
          pointsDelta: 0,
          note: txNote,
        };

        setState((prev) => ({
          ...prev,
          vouchers: prev.vouchers.some((v) => v.code.toUpperCase() === normalized)
            ? prev.vouchers.map((v) =>
                v.code.toUpperCase() === normalized ? redeemedVoucher : v
              )
            : [redeemedVoucher, ...prev.vouchers],
          transactions: [newTx, ...prev.transactions],
        }));

        notify('تمام! تم التحقق وصرف القسيمة بنجاح', redeemedVoucher.title, 'success');
        sendBrowserNotification({
          key: `voucher-redeem-${normalized}`,
          title: 'تم صرف قسيمة مكافأة',
          body: `${redeemedVoucher.merchantName} · ${redeemedVoucher.title} (${normalized})`,
        });
        return {
          ok: true,
          message: `تم صرف المكافأة للزبون: ${redeemedVoucher.title}`,
          voucher: redeemedVoucher,
        };
      }

      // Preview-memory fallback when Supabase permissions are pending
      if (!localFound) {
        return {ok: false, message: 'ما لكَينا قسيمة مطابقة لهذا الرمز'};
      }
      if (localFound.status === 'تم الاستخدام') {
        return {ok: false, message: `هاي القسيمة مستخدمة مسبقاً بتاريخ ${localFound.usedAt || ''}`};
      }

      const txNote = `صرف قسيمة ${normalized}: ${localFound.title}`;
      const newTx: LoyaltyTransaction = {
        id: `tx-${Date.now()}`,
        reference: makeReference(),
        date,
        time,
        customerId: activeCustomer.id,
        customerName: activeCustomer.name,
        merchantId: localFound.merchantId || '',
        merchantName: localFound.merchantName,
        branch: 'نقطة الكاشير',
        employeeName: 'معاينة محلية',
        type: 'استبدال مكافأة',
        pointsDelta: 0,
        note: txNote,
      };
      const redeemedLocal: ActiveVoucher = {
        ...localFound,
        status: 'تم الاستخدام',
        lifecycleStatus: 'redeemed',
        usedAt: usedAtDisplay,
      };
      removeActiveVoucherLocalCache(normalized, localFound.merchantId);
      recentIssuedVouchersRef.current.delete(`code:${normalized}`);

      setState((prev) => ({
        ...prev,
        vouchers: prev.vouchers.map((v) => (v.id === localFound.id ? redeemedLocal : v)),
        transactions: [newTx, ...prev.transactions],
      }));
      notify('تمام! تم التحقق وصرف القسيمة بنجاح', localFound.title, 'success');
      sendBrowserNotification({
        key: `voucher-redeem-${normalized}`,
        title: 'تم صرف قسيمة مكافأة',
        body: `${localFound.merchantName} · ${localFound.title} (${normalized})`,
      });
      return {ok: true, message: `تم صرف المكافأة للزبون: ${localFound.title}`, voucher: redeemedLocal};
    },
    [
      activeCustomer,
      authUserProfile?.role,
      notify,
      state.customers,
      state.merchants,
      state.vouchers,
      supabaseConnection.status,
    ]
  );

  const updateMerchantDetails = useCallback(
    async (
      merchantId: string,
      input: {
        name: string;
        ownerName: string;
        ownerPhone: string;
        city: string;
        branches: number;
        logoUrl?: string | null;
        branchList?: Array<{id?: string; name: string; cashierName?: string; status?: 'نشط' | 'موقوف'}>;
      }
    ): Promise<{ok: boolean; message?: string}> => {
      if (authUserProfile?.role !== 'admin') {
        const message = 'هذا الإجراء متاح للمدير العام فقط.';
        notify(message, undefined, 'warning');
        return {ok: false, message};
      }

      const cleanedName = input.name.trim();
      const cleanedOwnerName = input.ownerName.trim();
      const normalizedPhone = input.ownerPhone
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[\s\-()]+/g, '')
        .trim();
      const cleanedCity = normalizeIraqiGovernorate(input.city);
      const currentMerchant = state.merchants.find((m) => m.id === merchantId);
      const branchInputs =
        input.branchList && input.branchList.length > 0 ? input.branchList : undefined;
      const branches = branchInputs
        ? Math.max(1, branchInputs.length)
        : Math.max(1, Math.floor(Number(input.branches) || 1));

      if (!cleanedName) {
        return {ok: false, message: 'يرجى إدخال اسم النشاط التجاري.'};
      }
      if (!/^07[578][0-9]{8}$/.test(normalizedPhone)) {
        return {
          ok: false,
          message:
            'يرجى إدخال رقم هاتف عراقي صحيح مكون من 11 رقماً (077xxxxxxxx أو 078xxxxxxxx أو 075xxxxxxxx).',
        };
      }
      if (!cleanedCity) {
        return {ok: false, message: 'يرجى اختيار المحافظة.'};
      }

      // Build and persist updated named branch records immediately
      const existingBranches =
        branchesByMerchant[merchantId] || readCafeBranchesLocal(merchantId);
      const nextBranchInputs =
        branchInputs ??
        Array.from({length: branches}, (_, idx) => {
          const existing = existingBranches[idx];
          if (existing) {
            return {
              id: existing.id,
              name: existing.name,
              cashierName: existing.cashierName,
              status: existing.status,
            };
          }
          return {name: idx === 0 ? 'الفرع الرئيسي' : `الفرع ${idx + 1}`};
        });
      const nextBranchRecords = buildBranchRecordsForCafe(
        merchantId,
        cleanedCity,
        nextBranchInputs,
        currentMerchant?.shortCode
      );
      setBranchesByMerchant((prev) => ({...prev, [merchantId]: nextBranchRecords}));
      void syncCafeBranchesDb(merchantId, nextBranchRecords);

      if (supabaseConnection.status === 'connected' && isValidUuid(merchantId)) {
        const {data, error, adminMessage} = await updateCafeDetailsDb(merchantId, {
          name: cleanedName,
          owner_name: cleanedOwnerName,
          owner_phone: normalizedPhone,
          city: cleanedCity,
          branches,
          logo_url: input.logoUrl,
        });
        if (error) {
          console.error('[WAFR DB] Failed to save business details:', {
            merchantId,
            error,
            adminMessage,
          });
          const message =
            adminMessage || 'تعذر حفظ التعديلات حالياً. يرجى التحقق من البيانات وصلاحية الحساب.';
          notify('تعذر حفظ التعديلات', message, 'warning');
          return {ok: false, message};
        }
        const persisted = data ? mapDbCafeToMerchant(data) : null;
        const resolvedCity = normalizeIraqiGovernorate(persisted?.city) || cleanedCity;
        setState((prev) => ({
          ...prev,
          merchants: prev.merchants.map((m) =>
            m.id === merchantId
              ? {
                  ...m,
                  ...(persisted || {}),
                  name: cleanedName,
                  ownerName: cleanedOwnerName || undefined,
                  contactName: cleanedOwnerName || 'إدارة النشاط التجاري',
                  ownerPhone: normalizedPhone,
                  city: resolvedCity,
                  branches,
                  logoUrl:
                    input.logoUrl !== undefined
                      ? input.logoUrl?.trim() || undefined
                      : persisted?.logoUrl ?? m.logoUrl,
                }
              : m
          ),
        }));
      } else {
        if (input.logoUrl !== undefined) {
          if (input.logoUrl && input.logoUrl.trim()) {
            saveCafeLogoLocal(merchantId, input.logoUrl.trim());
          } else {
            removeCafeLogoLocal(merchantId);
          }
        }
        setState((prev) => ({
          ...prev,
          merchants: prev.merchants.map((m) =>
            m.id === merchantId
              ? {
                  ...m,
                  name: cleanedName,
                  ownerName: cleanedOwnerName || undefined,
                  contactName: cleanedOwnerName || 'إدارة النشاط التجاري',
                  ownerPhone: normalizedPhone,
                  city: cleanedCity,
                  branches,
                  logoUrl:
                    input.logoUrl !== undefined
                      ? input.logoUrl?.trim() || undefined
                      : m.logoUrl,
                }
              : m
          ),
        }));
      }

      if (currentMerchant?.planId === 'vip') {
        const newPrice = calculateMonthlySubscriptionPrice('vip', branches);
        void updateCafeSubscriptionDb(merchantId, {monthly_price_iqd: newPrice});
        notify(
          'تم حفظ التعديلات بنجاح',
          `عدد الفروع: ${branches} · السعر الشهري لباقة VIP: ${newPrice.toLocaleString('en-US')} د.ع`,
          'success'
        );
      } else {
        notify('تم حفظ التعديلات بنجاح', undefined, 'success');
      }
      return {ok: true};
    },
    [authUserProfile?.role, branchesByMerchant, notify, state.merchants, supabaseConnection.status]
  );

  const updateMerchantLogo = useCallback(
    async (
      merchantId: string,
      logoUrl: string | null
    ): Promise<{ok: boolean; syncedRemote?: boolean; message?: string}> => {
      const role = authUserProfile?.role;
      const allowed =
        role === 'admin' || (role === 'owner' && authUserProfile?.cafeId === merchantId);
      if (!allowed) {
        const message = 'تعديل شعار النشاط متاح لإدارة المنصة أو صاحب النشاط فقط.';
        notify(message, undefined, 'warning');
        return {ok: false, message};
      }

      const cleanedLogo = typeof logoUrl === 'string' && logoUrl.trim() ? logoUrl.trim() : null;
      setState((prev) => ({
        ...prev,
        merchants: prev.merchants.map((m) =>
          m.id === merchantId ? {...m, logoUrl: cleanedLogo || undefined} : m
        ),
      }));

      const res = await updateCafeLogoDb(merchantId, cleanedLogo);
      if (res.syncedRemote) {
        notify(cleanedLogo ? 'تم حفظ شعار النشاط التجاري' : 'تم حذف شعار النشاط التجاري', undefined, 'success');
        return {ok: true, syncedRemote: true};
      }
      notify(
        cleanedLogo ? 'تم حفظ شعار النشاط محلياً' : 'تم حذف شعار النشاط محلياً',
        res.error,
        res.error ? 'info' : 'success'
      );
      return {ok: true, syncedRemote: false, message: res.error};
    },
    [authUserProfile?.cafeId, authUserProfile?.role, notify]
  );

  const updateMerchantGpsSettings = useCallback(
    async (merchantId: string, settings: CafeGpsSettings): Promise<{ok: boolean}> => {
      if (authUserProfile?.role !== 'admin') {
        notify('إعدادات النطاق الجغرافي متاحة للمدير العام فقط', undefined, 'warning');
        return {ok: false};
      }
      const normalized: CafeGpsSettings = {
        enabled: Boolean(settings.enabled),
        latitude:
          typeof settings.latitude === 'number' && Number.isFinite(settings.latitude)
            ? settings.latitude
            : undefined,
        longitude:
          typeof settings.longitude === 'number' && Number.isFinite(settings.longitude)
            ? settings.longitude
            : undefined,
        radiusMeters: Math.max(50, Math.floor(settings.radiusMeters || 250)),
      };

      const res = await updateCafeGpsSettingsDb(merchantId, normalized);
      setState((prev) => ({
        ...prev,
        merchants: prev.merchants.map((m) =>
          m.id === merchantId
            ? {
                ...m,
                gpsLockEnabled: normalized.enabled,
                branchLatitude: normalized.latitude,
                branchLongitude: normalized.longitude,
                branchRadiusMeters: normalized.radiusMeters,
              }
            : m
        ),
      }));

      if (res.ok) {
        notify(
          normalized.enabled
            ? 'تم تفعيل التحقق من النطاق الجغرافي (GPS)'
            : 'تم إيقاف التحقق من النطاق الجغرافي (GPS)',
          normalized.enabled
            ? `النطاق المسموح: ${normalized.radiusMeters.toLocaleString('en-US')} متر`
            : undefined,
          'success'
        );
      }
      return res;
    },
    [authUserProfile?.role, notify]
  );

  const updateMerchantStatus = useCallback(
    (merchantId: string, status: MerchantStatus) => {
      if (authUserProfile?.role !== 'admin') {
        notify('هذا الإجراء متاح للمدير العام فقط', undefined, 'warning');
        return;
      }
      const target = state.merchants.find((m) => m.id === merchantId);
      setState((prev) => ({
        ...prev,
        merchants: prev.merchants.map((m) => (m.id === merchantId ? {...m, status} : m)),
      }));
      if (supabaseConnection.status === 'connected') {
        void updateCafeSubscriptionDb(merchantId, {status});
      }
      if (target) {
        notify(`تم تحديث حالة ${target.name}`, `الحالة الجديدة: ${status}`, 'info');
      }
    },
    [authUserProfile?.role, notify, state.merchants, supabaseConnection.status]
  );

  const deleteMerchant = useCallback(
    async (merchantId: string): Promise<{ok: boolean}> => {
      if (authUserProfile?.role !== 'admin') {
        notify('هذا الإجراء متاح للمدير العام فقط', undefined, 'warning');
        return {ok: false};
      }

      const target = state.merchants.find((m) => m.id === merchantId);
      if (supabaseConnection.status === 'connected') {
        try {
          const res = await deleteCafeWithRelationsDb(merchantId);
          if (!res.ok) {
            console.error('[WAFR] deleteMerchant failed:', res.error);
            return {ok: false};
          }
        } catch (err) {
          console.error('[WAFR] deleteMerchant exception:', err);
          return {ok: false};
        }
      }

      setState((prev) => ({
        ...prev,
        merchants: prev.merchants.filter((m) => m.id !== merchantId),
        customers: prev.customers.filter((c) => c.cafeId !== merchantId),
        transactions: prev.transactions.filter((t) => t.merchantId !== merchantId),
        vouchers: prev.vouchers.filter((v) => v.merchantId !== merchantId),
        claimCodes: prev.claimCodes.filter((c) => c.merchantId !== merchantId),
        rewards: prev.rewards.filter((r) => !rewardBelongsToCafe(r, merchantId)),
        stampCards: prev.stampCards.filter((s) => s.merchantId !== merchantId),
      }));

      setBranchesByMerchant((prev) => {
        const next = {...prev};
        delete next[merchantId];
        return next;
      });
      removeCafeBranchesLocal(merchantId);

      if (selectedCustomerCafeId === merchantId) {
        setSelectedCustomerCafeId(null);
      }

      notify(
        'تم حذف النشاط التجاري بنجاح',
        target ? `تمت إزالة ${target.name} وجميع البيانات المرتبطة به.` : undefined,
        'success'
      );
      return {ok: true};
    },
    [
      authUserProfile?.role,
      notify,
      selectedCustomerCafeId,
      state.merchants,
      supabaseConnection.status,
    ]
  );

  const renewMerchantSubscription = useCallback(
    async (
      merchantId: string,
      planId: SubscriptionPlanId,
      paymentMethod: string
    ): Promise<boolean> => {
      const role = authUserProfile?.role;
      const isAuthorized =
        role === 'admin' || (role === 'owner' && authUserProfile?.cafeId === merchantId);
      if (!isAuthorized) {
        notify('ليس لديك صلاحية تجديد هذا الاشتراك', undefined, 'warning');
        return false;
      }

      const target = state.merchants.find((m) => m.id === merchantId);
      const plan = getPlanById(planId);
      const branchCount = Math.max(
        1,
        target?.branches || branchesByMerchant[merchantId]?.length || 1
      );
      const monthlyPrice = calculateMonthlySubscriptionPrice(planId, branchCount);
      const billingLabel = formatMonthlyBillingLabel(planId, branchCount);
      const durationDays = planId === 'free_trial' ? 14 : 30;
      const nextExpiry = new Date(Date.now() + durationDays * 86400000)
        .toISOString()
        .slice(0, 10);

      if (supabaseConnection.status === 'connected') {
        const {error} = await updateCafeSubscriptionDb(merchantId, {
          plan_name: planId,
          status: 'نشط',
          subscription_ends_at: nextExpiry,
          monthly_price_iqd: monthlyPrice,
        });
        if (error) {
          console.error('[WAFR Auth/DB] Subscription renewal failed:', error);
          notify(
            'تعذر تجديد الاشتراك حالياً',
            'يرجى المحاولة مرة أخرى لاحقاً.',
            'warning'
          );
          return false;
        }
      }

      setState((prev) => ({
        ...prev,
        merchants: prev.merchants.map((m) =>
          m.id === merchantId
            ? {...m, planId, status: 'نشط', subscriptionEndsAt: nextExpiry}
            : m
        ),
      }));
      if (target) {
        notify(
          `تم تجديد اشتراك ${target.name} بنجاح`,
          `${plan.name} (${billingLabel}) · صالح حتى ${nextExpiry} عبر ${paymentMethod}`,
          'success'
        );
      }
      return true;
    },
    [
      authUserProfile?.cafeId,
      authUserProfile?.role,
      branchesByMerchant,
      notify,
      state.merchants,
      supabaseConnection.status,
    ]
  );

  const updateMerchantRewardRate = useCallback(
    (merchantId: string, rawRate: number) => {
      if (authUserProfile?.role !== 'admin') {
        notify('تعديل نسبة المكافأة متاح للمدير العام فقط', undefined, 'warning');
        return;
      }
      const clamped = Math.min(50, Math.max(1, Math.round(rawRate * 10) / 10));
      const target = state.merchants.find((m) => m.id === merchantId);
      setState((prev) => ({
        ...prev,
        merchants: prev.merchants.map((m) =>
          m.id === merchantId
            ? {...m, rewardRatePercent: clamped, pointsPer1000Iqd: clamped}
            : m
        ),
      }));
      if (supabaseConnection.status === 'connected') {
        void updateCafeRewardPercentageDb(merchantId, clamped).then(({error}) => {
          if (error) {
            notify('تعذر حفظ النسبة حالياً', 'يرجى المحاولة مرة أخرى.', 'warning');
          }
        });
      }
      if (target) {
        notify(
          `تم تثبيت نسبة المكافأة لـ ${target.name} عند ${clamped}%`,
          `تُطبّق تلقائياً على الفواتير والأكواد ومحفظة الزبون`,
          'success'
        );
      }
    },
    [authUserProfile?.role, notify, state.merchants, supabaseConnection.status]
  );

  const updateMerchantRewardTitle = useCallback(
    (merchantId: string, rawTitle: string) => {
      const cleaned = rawTitle.trim();
      if (!cleaned) {
        notify('يرجى كتابة اسم المكافأة أولاً', 'مثال: قهوة مجانية أو أركيلة مجانية', 'warning');
        return false;
      }
      const target = state.merchants.find((m) => m.id === merchantId);
      if (!target) return false;

      const autoPreset = getPresetImageForRewardTitle(cleaned);
      const nextImage = target.rewardImageIsCustom
        ? target.rewardImageUrl ?? ''
        : autoPreset ?? target.rewardImageUrl ?? '';

      setState((prev) => {
        const primaryRewardId = prev.rewards.find((r) => r.merchantId === merchantId)?.id;
        return {
          ...prev,
          merchants: prev.merchants.map((m) =>
            m.id === merchantId
              ? {...m, rewardTitle: cleaned, rewardImageUrl: nextImage}
              : m
          ),
          stampCards: prev.stampCards.map((card) =>
            card.merchantId === merchantId ? {...card, rewardLabel: cleaned} : card
          ),
          rewards: primaryRewardId
            ? prev.rewards.map((r) =>
                r.id === primaryRewardId ? {...r, title: cleaned, imageUrl: nextImage || undefined} : r
              )
            : prev.rewards,
        };
      });

      if (supabaseConnection.status === 'connected') {
        void updateCafeMerchantFieldsDb(merchantId, {
          reward_name: cleaned,
          reward_image_url: nextImage || null,
        });
      }

      notify(
        `تم تحديث مكافأة ${target.name}`,
        `المكافأة الحالية للزبائن: ${cleaned}`,
        'success'
      );
      return true;
    },
    [notify, state.merchants, supabaseConnection.status]
  );

  const updateMerchantRewardConfig = useCallback(
    (
      merchantId: string,
      config: {rewardTitle: string; rewardImageUrl: string; rewardImageIsCustom: boolean}
    ) => {
      const cleanedTitle = config.rewardTitle.trim();
      if (!cleanedTitle) {
        notify('يرجى كتابة اسم المكافأة أولاً', 'مثال: قهوة مجانية أو أركيلة مجانية', 'warning');
        return false;
      }
      const target = state.merchants.find((m) => m.id === merchantId);
      if (!target) return false;

      const cleanImage = config.rewardImageUrl.trim();
      setState((prev) => {
        const primaryRewardId = prev.rewards.find((r) => r.merchantId === merchantId)?.id;
        return {
          ...prev,
          merchants: prev.merchants.map((m) =>
            m.id === merchantId
              ? {
                  ...m,
                  rewardTitle: cleanedTitle,
                  rewardImageUrl: cleanImage,
                  rewardImageIsCustom: config.rewardImageIsCustom,
                }
              : m
          ),
          stampCards: prev.stampCards.map((card) =>
            card.merchantId === merchantId ? {...card, rewardLabel: cleanedTitle} : card
          ),
          rewards: primaryRewardId
            ? prev.rewards.map((r) =>
                r.id === primaryRewardId
                  ? {...r, title: cleanedTitle, imageUrl: cleanImage || undefined}
                  : r
              )
            : prev.rewards,
        };
      });

      if (supabaseConnection.status === 'connected') {
        void updateCafeMerchantFieldsDb(merchantId, {
          reward_name: cleanedTitle,
          reward_image_url: cleanImage || null,
        }).then(({error}) => {
          if (error) {
            notify('تعذر حفظ المكافأة حالياً', 'يرجى المحاولة مرة أخرى.', 'warning');
          }
        });
      }

      notify(
        `تم حفظ مكافأة وصورة ${target.name}`,
        `${cleanedTitle} · ظاهرة الآن للزبائن والكاشير`,
        'success'
      );
      return true;
    },
    [notify, state.merchants, supabaseConnection.status]
  );

  const addMerchantReward = useCallback(
    async (input: {
      merchantId: string;
      branchId?: string | null;
      title: string;
      description: string;
      category: RewardItem['category'];
      rewardMode?: RewardMode;
      pointsCost: number;
      stampsCost?: number;
      voucherLabel?: string;
      valueIqd: number;
      isActive?: boolean;
      isPrimary?: boolean;
      imageUrl?: string;
    }): Promise<{ok: boolean; reward?: RewardItem; error?: string}> => {
      const role = authUserProfile?.role;
      const allowed =
        !role || role === 'admin' || (role === 'owner' && authUserProfile?.cafeId === input.merchantId);
      if (!allowed) {
        const error = 'ليس لديك صلاحية إضافة مكافآت لهذا النشاط التجاري.';
        notify(error, undefined, 'warning');
        return {ok: false, error};
      }

      const merchant = state.merchants.find((m) => m.id === input.merchantId);
      const cleanedTitle = input.title.trim();
      if (!merchant) {
        const error = 'تعذر تحديد النشاط التجاري المختار. يرجى تحديث الصفحة والمحاولة مجدداً.';
        notify(error, undefined, 'warning');
        return {ok: false, error};
      }
      if (!cleanedTitle) {
        return {ok: false, error: 'يرجى إدخال اسم المكافأة.'};
      }

      const mode: RewardMode = input.rewardMode === 'voucher' ? 'voucher' : 'points';
      const normalizedPoints = normalizePositiveInt(input.pointsCost, 0);
      const normalizedStamps = normalizePositiveInt(input.stampsCost, 0);
      const rawInputValue = normalizePositiveInt(input.valueIqd, 0);
      const normalizedValue =
        rawInputValue > 0
          ? rawInputValue
          : mode === 'points' && normalizedPoints > 0
            ? normalizedPoints * POINT_VALUE_IQD
            : 0;
      const normalizedBranchId =
        typeof input.branchId === 'string' && input.branchId.trim() ? input.branchId.trim() : null;

      if (mode === 'points' && normalizedPoints < 1) {
        return {ok: false, error: 'يرجى إدخال عدد نقاط صحيح وموجب (أكبر من صفر).'};
      }
      if (mode === 'voucher' && !input.voucherLabel?.trim() && normalizedStamps < 1) {
        return {ok: false, error: 'يرجى تحديد عدد الأختام المطلوبة أو وصف القسيمة.'};
      }

      const cleanedImage =
        input.imageUrl?.trim() || getPresetImageForRewardTitle(cleanedTitle) || undefined;
      const isPrimaryFlag = input.isPrimary === true;
      const newReward: RewardItem = {
        id: `rew-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
        merchantId: merchant.id,
        businessId: merchant.id,
        branchId: normalizedBranchId,
        merchantName: merchant.name,
        title: cleanedTitle,
        description: input.description.trim(),
        category: input.category,
        rewardMode: mode,
        pointsCost: mode === 'points' ? normalizedPoints : 0,
        stampsCost: mode === 'voucher' && normalizedStamps > 0 ? normalizedStamps : undefined,
        voucherLabel: mode === 'voucher' ? input.voucherLabel?.trim() || undefined : undefined,
        valueIqd: Math.max(500, normalizedValue),
        stockLeft: 99,
        validDays: 30,
        isActive: input.isActive !== false,
        isPrimary: isPrimaryFlag ? true : undefined,
        imageUrl: cleanedImage,
      };

      const updatedCafeRewards = [
        newReward,
        ...state.rewards.filter((r) => rewardBelongsToCafe(r, merchant.id)),
      ];

      const saveResult = await saveRewardToSupabaseDb('create', newReward, updatedCafeRewards);
      if (saveResult.error) {
        notify('تعذر حفظ المكافأة', saveResult.error, 'warning');
        return {ok: false, error: saveResult.error};
      }

      const finalReward: RewardItem =
        saveResult.persistedId && saveResult.persistedId !== newReward.id
          ? {...newReward, id: saveResult.persistedId}
          : newReward;

      const finalCafeRewards = [
        finalReward,
        ...state.rewards.filter(
          (r) =>
            rewardBelongsToCafe(r, merchant.id) &&
            r.id !== newReward.id &&
            r.id !== finalReward.id
        ),
      ];
      const nextPrimarySummary = isPrimaryFlag
        ? (() => {
            const primaries = finalCafeRewards.filter((r) => r.isPrimary === true);
            return primaries.find((r) => r.isActive !== false) ?? primaries[0] ?? null;
          })()
        : null;

      if (isPrimaryFlag && nextPrimarySummary && supabaseConnection.status === 'connected') {
        void updateCafeMerchantFieldsDb(merchant.id, {
          reward_name: nextPrimarySummary.title,
          reward_image_url: nextPrimarySummary.imageUrl || null,
        });
      }

      setState((prev) => ({
        ...prev,
        merchants:
          isPrimaryFlag && nextPrimarySummary
            ? prev.merchants.map((m) =>
                m.id === merchant.id
                  ? {
                      ...m,
                      rewardTitle: nextPrimarySummary.title,
                      rewardImageUrl: nextPrimarySummary.imageUrl ?? m.rewardImageUrl,
                    }
                  : m
              )
            : prev.merchants,
        stampCards:
          isPrimaryFlag && nextPrimarySummary
            ? prev.stampCards.map((card) =>
                card.merchantId === merchant.id
                  ? {...card, rewardLabel: nextPrimarySummary.title}
                  : card
              )
            : prev.stampCards,
        rewards: [
          finalReward,
          ...prev.rewards.filter((r) => r.id !== newReward.id && r.id !== finalReward.id),
        ],
      }));

      if (saveResult.syncWarning) {
        notify('حُفظت محلياً فقط (تحتاج مزامنة قاعدة البيانات)', saveResult.syncWarning, 'warning');
      } else {
        notify(
          isPrimaryFlag ? 'تمت إضافة المكافأة الأساسية بنجاح' : 'تمت إضافة المكافأة للكتالوج بنجاح',
          `${cleanedTitle} · ${merchant.name}`,
          'success'
        );
      }
      return {ok: true, reward: finalReward};
    },
    [
      authUserProfile?.cafeId,
      authUserProfile?.role,
      notify,
      state.merchants,
      state.rewards,
      supabaseConnection.status,
    ]
  );

  const updateMerchantReward = useCallback(
    async (
      rewardId: string,
      input: {
        merchantId?: string;
        isPrimary?: boolean;
        branchId?: string | null;
        title: string;
        description: string;
        category: RewardItem['category'];
        rewardMode: RewardMode;
        pointsCost: number;
        stampsCost?: number;
        voucherLabel?: string;
        valueIqd: number;
        isActive?: boolean;
        imageUrl?: string;
      }
    ): Promise<{ok: boolean; error?: string}> => {
      const existingTarget = state.rewards.find((r) => r.id === rewardId);
      const isPrimaryGoalId = rewardId.toLowerCase().startsWith('primary-goal:');
      const inferredCafeId =
        existingTarget?.merchantId ||
        existingTarget?.businessId ||
        input.merchantId ||
        (isPrimaryGoalId ? rewardId.slice('primary-goal:'.length) : '');
      const merchant = state.merchants.find((m) => m.id === inferredCafeId);

      const wasPrimary = Boolean(existingTarget?.isPrimary || isPrimaryGoalId);
      const isPrimaryReward =
        typeof input.isPrimary === 'boolean' ? input.isPrimary : wasPrimary;

      if (!existingTarget && !(wasPrimary && merchant)) {
        return {ok: false, error: 'لم يتم العثور على المكافأة المطلوبة.'};
      }

      const targetCafeId = inferredCafeId;
      const role = authUserProfile?.role;
      const allowed =
        !role || role === 'admin' || (role === 'owner' && authUserProfile?.cafeId === targetCafeId);
      if (!allowed) {
        const error = 'ليس لديك صلاحية تعديل مكافآت هذا النشاط التجاري.';
        notify(error, undefined, 'warning');
        return {ok: false, error};
      }

      const cleanedTitle = input.title.trim();
      if (!cleanedTitle) return {ok: false, error: 'يرجى إدخال اسم المكافأة.'};

      const mode: RewardMode = input.rewardMode === 'voucher' ? 'voucher' : 'points';
      const normalizedPoints = normalizePositiveInt(input.pointsCost, 0);
      const normalizedStamps = normalizePositiveInt(input.stampsCost, 0);
      const rawInputValue = normalizePositiveInt(input.valueIqd, 0);
      const normalizedValue =
        rawInputValue > 0
          ? rawInputValue
          : mode === 'points' && normalizedPoints > 0
            ? normalizedPoints * POINT_VALUE_IQD
            : 0;
      const normalizedBranchId =
        input.branchId !== undefined
          ? typeof input.branchId === 'string' && input.branchId.trim()
            ? input.branchId.trim()
            : null
          : existingTarget?.branchId ?? null;

      if (mode === 'points' && normalizedPoints < 1) {
        return {ok: false, error: 'يرجى إدخال عدد نقاط صحيح وموجب (أكبر من صفر).'};
      }
      if (mode === 'voucher' && !input.voucherLabel?.trim() && normalizedStamps < 1) {
        return {ok: false, error: 'يرجى تحديد عدد الأختام المطلوبة أو وصف القسيمة.'};
      }

      const baseTarget: RewardItem = existingTarget ?? {
        id: rewardId,
        merchantId: targetCafeId,
        businessId: targetCafeId,
        branchId: null,
        merchantName: merchant?.name || 'نشاط تجاري شريك',
        title: merchant?.rewardTitle || cleanedTitle,
        description: '',
        category: input.category || 'أخرى',
        rewardMode: mode,
        pointsCost: VOUCHER_TARGET_POINTS,
        valueIqd: 5000,
        stockLeft: 99,
        validDays: 30,
        isActive: true,
        isPrimary: isPrimaryReward ? true : undefined,
        imageUrl: merchant?.rewardImageUrl,
      };

      const resolvedImage =
        input.imageUrl?.trim() || getPresetImageForRewardTitle(cleanedTitle) || undefined;

      const updatedReward: RewardItem = {
        ...baseTarget,
        merchantId: targetCafeId,
        businessId: targetCafeId,
        branchId: normalizedBranchId,
        title: cleanedTitle,
        description: input.description.trim(),
        category: input.category,
        rewardMode: mode,
        pointsCost: mode === 'points' ? normalizedPoints : 0,
        stampsCost: mode === 'voucher' && normalizedStamps > 0 ? normalizedStamps : undefined,
        voucherLabel: mode === 'voucher' ? input.voucherLabel?.trim() || undefined : undefined,
        valueIqd: Math.max(500, normalizedValue),
        isActive: typeof input.isActive === 'boolean' ? input.isActive : baseTarget.isActive !== false,
        isPrimary: isPrimaryReward ? true : undefined,
        imageUrl: resolvedImage,
      };

      const cafeExistingRewards = state.rewards.filter((r) =>
        rewardBelongsToCafe(r, targetCafeId)
      );
      const existsInCafeRewards = cafeExistingRewards.some((r) => r.id === rewardId);
      const updatedCafeRewards = existsInCafeRewards
        ? cafeExistingRewards.map((r) => (r.id === rewardId ? updatedReward : r))
        : [updatedReward, ...cafeExistingRewards];

      const primaryChanged = wasPrimary || isPrimaryReward;
      const nextPrimarySummary = primaryChanged
        ? (() => {
            const primaries = updatedCafeRewards.filter((r) => r.isPrimary === true);
            return primaries.find((r) => r.isActive !== false) ?? primaries[0] ?? null;
          })()
        : null;

      // Keep cafes.reward_name & reward_image_url aligned with the first active primary reward (or empty if none remain)
      let primaryFieldWarning: string | undefined;
      if (primaryChanged && supabaseConnection.status === 'connected') {
        const cafeUpdateRes = await updateCafeMerchantFieldsDb(targetCafeId, {
          reward_name: nextPrimarySummary?.title || '',
          reward_image_url: nextPrimarySummary?.imageUrl || null,
        });
        if (cafeUpdateRes.error) {
          primaryFieldWarning =
            cafeUpdateRes.error.message || 'تعذر تحديث بيانات المكافأة الأساسية في النشاط.';
        }
      }

      const saveResult = await saveRewardToSupabaseDb('update', updatedReward, updatedCafeRewards);
      if (saveResult.error && (!primaryChanged || primaryFieldWarning)) {
        notify('تعذر تحديث المكافأة', saveResult.error, 'warning');
        return {ok: false, error: saveResult.error};
      }

      setState((prev) => {
        const hasReward = prev.rewards.some((r) => r.id === rewardId);
        return {
          ...prev,
          merchants: primaryChanged
            ? prev.merchants.map((m) =>
                m.id === targetCafeId
                  ? {
                      ...m,
                      rewardTitle: nextPrimarySummary?.title || '',
                      rewardImageUrl: nextPrimarySummary?.imageUrl || undefined,
                    }
                  : m
              )
            : prev.merchants,
          stampCards: primaryChanged
            ? prev.stampCards.map((card) =>
                card.merchantId === targetCafeId
                  ? {...card, rewardLabel: nextPrimarySummary?.title || ''}
                  : card
              )
            : prev.stampCards,
          rewards: hasReward
            ? prev.rewards.map((r) => (r.id === rewardId ? updatedReward : r))
            : [updatedReward, ...prev.rewards],
        };
      });

      if (saveResult.syncWarning) {
        notify('حُفظ التعديل محلياً فقط', saveResult.syncWarning, 'warning');
      } else if (primaryFieldWarning || saveResult.error) {
        notify(
          'تم حفظ التعديل جزئياً',
          primaryFieldWarning || saveResult.error,
          'warning'
        );
      } else {
        notify(
          isPrimaryReward ? 'تم تحديث المكافأة الأساسية بنجاح' : 'تم تحديث المكافأة بنجاح',
          cleanedTitle,
          'success'
        );
      }
      return {ok: true};
    },
    [
      authUserProfile?.cafeId,
      authUserProfile?.role,
      notify,
      state.merchants,
      state.rewards,
      supabaseConnection.status,
    ]
  );

  const toggleMerchantRewardActive = useCallback(
    (rewardId: string, merchantId?: string) => {
      const existingTarget = state.rewards.find((r) => r.id === rewardId);
      const isPrimaryGoalId = rewardId.toLowerCase().startsWith('primary-goal:');
      const targetCafeId =
        existingTarget?.merchantId ||
        existingTarget?.businessId ||
        merchantId ||
        (isPrimaryGoalId ? rewardId.slice('primary-goal:'.length) : '');
      const merchant = state.merchants.find((m) => m.id === targetCafeId);

      if (!existingTarget && !(isPrimaryGoalId && merchant)) return;

      const role = authUserProfile?.role;
      const allowed =
        !role || role === 'admin' || (role === 'owner' && authUserProfile?.cafeId === targetCafeId);
      if (!allowed) {
        notify('ليس لديك صلاحية تعديل هذه المكافأة', undefined, 'warning');
        return;
      }

      const target: RewardItem = existingTarget ?? {
        id: rewardId,
        merchantId: targetCafeId,
        businessId: targetCafeId,
        branchId: null,
        merchantName: merchant?.name || 'نشاط تجاري شريك',
        title: merchant?.rewardTitle || 'المكافأة الأساسية',
        description: `مكافأتك الأساسية داخل ${merchant?.name || 'النشاط'} عند جمع ${VOUCHER_TARGET_POINTS.toLocaleString('en-US')} نقطة.`,
        category: 'أخرى',
        rewardMode: 'points',
        pointsCost: VOUCHER_TARGET_POINTS,
        valueIqd: 5000,
        stockLeft: 99,
        validDays: 30,
        isActive: true,
        isPrimary: true,
        imageUrl: merchant?.rewardImageUrl,
      };

      const isPrimaryFlag = Boolean(target.isPrimary || isPrimaryGoalId);
      const nextActive = target.isActive === false;
      const updatedReward: RewardItem = {
        ...target,
        merchantId: targetCafeId,
        businessId: targetCafeId,
        isActive: nextActive,
        isPrimary: isPrimaryFlag ? true : undefined,
      };
      const cafeExistingRewards = state.rewards.filter((r) =>
        rewardBelongsToCafe(r, targetCafeId)
      );
      const existsInCafeRewards = cafeExistingRewards.some((r) => r.id === rewardId);
      const updatedCafeRewards = existsInCafeRewards
        ? cafeExistingRewards.map((r) => (r.id === rewardId ? updatedReward : r))
        : [updatedReward, ...cafeExistingRewards];

      const nextPrimarySummary = isPrimaryFlag
        ? (() => {
            const primaries = updatedCafeRewards.filter((r) => r.isPrimary === true);
            return primaries.find((r) => r.isActive !== false) ?? primaries[0] ?? null;
          })()
        : null;

      setState((prev) => {
        const hasReward = prev.rewards.some((r) => r.id === rewardId);
        return {
          ...prev,
          merchants:
            isPrimaryFlag
              ? prev.merchants.map((m) =>
                  m.id === targetCafeId
                    ? {
                        ...m,
                        rewardTitle: nextPrimarySummary?.title || '',
                        rewardImageUrl: nextPrimarySummary?.imageUrl || undefined,
                      }
                    : m
                )
              : prev.merchants,
          rewards: hasReward
            ? prev.rewards.map((r) => (r.id === rewardId ? updatedReward : r))
            : [updatedReward, ...prev.rewards],
        };
      });

      if (isPrimaryFlag && supabaseConnection.status === 'connected') {
        void updateCafeMerchantFieldsDb(targetCafeId, {
          reward_name: nextPrimarySummary?.title || '',
          reward_image_url: nextPrimarySummary?.imageUrl || null,
        });
      }

      void saveRewardToSupabaseDb('update', updatedReward, updatedCafeRewards).then((res) => {
        if (res.error) {
          setState((prev) => ({
            ...prev,
            rewards: existsInCafeRewards
              ? prev.rewards.map((r) => (r.id === rewardId ? target : r))
              : prev.rewards.filter((r) => r.id !== rewardId),
          }));
          notify('تعذر تحديث حالة المكافأة', res.error, 'warning');
        } else {
          notify(
            nextActive ? `تم تفعيل مكافأة ${target.title}` : `تم إيقاف مكافأة ${target.title}`,
            nextActive ? 'ظاهرة الآن في محفظة الزبائن' : 'تم إخفاؤها مؤقتاً من محفظة الزبائن',
            'info'
          );
        }
      });
    },
    [
      authUserProfile?.cafeId,
      authUserProfile?.role,
      notify,
      state.merchants,
      state.rewards,
      supabaseConnection.status,
    ]
  );

  const deleteMerchantReward = useCallback(
    (rewardId: string, merchantId?: string) => {
      const existingTarget = state.rewards.find((r) => r.id === rewardId);
      const isPrimaryGoalId = rewardId.toLowerCase().startsWith('primary-goal:');
      const targetCafeId =
        existingTarget?.merchantId ||
        existingTarget?.businessId ||
        merchantId ||
        (isPrimaryGoalId ? rewardId.slice('primary-goal:'.length) : '');
      const merchant = state.merchants.find((m) => m.id === targetCafeId);

      if (!existingTarget && !(isPrimaryGoalId && merchant)) return;

      const role = authUserProfile?.role;
      const allowed =
        !role || role === 'admin' || (role === 'owner' && authUserProfile?.cafeId === targetCafeId);
      if (!allowed) {
        notify('ليس لديك صلاحية حذف هذه المكافأة', undefined, 'warning');
        return;
      }

      const targetTitle = existingTarget?.title || merchant?.rewardTitle || 'المكافأة';
      const targetWasPrimary = Boolean(existingTarget?.isPrimary || isPrimaryGoalId);
      const remainingCafeRewards = state.rewards.filter(
        (r) => rewardBelongsToCafe(r, targetCafeId) && r.id !== rewardId
      );
      const matchesLegacyCafeTitle =
        Boolean(merchant?.rewardTitle) &&
        merchant!.rewardTitle.trim().toLowerCase() === targetTitle.trim().toLowerCase();
      const shouldSyncCafePrimary = targetWasPrimary || matchesLegacyCafeTitle;
      const nextPrimarySummary = shouldSyncCafePrimary
        ? (() => {
            const primaries = remainingCafeRewards.filter((r) => r.isPrimary === true);
            return primaries.find((r) => r.isActive !== false) ?? primaries[0] ?? null;
          })()
        : null;

      const prevMerchantSnapshot = merchant ? {...merchant} : null;

      setState((prev) => ({
        ...prev,
        merchants: shouldSyncCafePrimary
          ? prev.merchants.map((m) =>
              m.id === targetCafeId
                ? {
                    ...m,
                    rewardTitle: nextPrimarySummary?.title || '',
                    rewardImageUrl: nextPrimarySummary?.imageUrl || undefined,
                  }
                : m
            )
          : prev.merchants,
        stampCards: shouldSyncCafePrimary
          ? prev.stampCards.map((card) =>
              card.merchantId === targetCafeId
                ? {...card, rewardLabel: nextPrimarySummary?.title || ''}
                : card
            )
          : prev.stampCards,
        rewards: prev.rewards.filter((r) => r.id !== rewardId),
      }));

      // Clear or advance cafes.reward_name so deleted primary rewards are NEVER recreated from the old column
      if (shouldSyncCafePrimary && supabaseConnection.status === 'connected') {
        void updateCafeMerchantFieldsDb(targetCafeId, {
          reward_name: nextPrimarySummary?.title || '',
          reward_image_url: nextPrimarySummary?.imageUrl || null,
        });
      }

      void deleteRewardFromSupabaseDb(targetCafeId, rewardId, remainingCafeRewards).then((res) => {
        if (!res.ok && res.error) {
          setState((prev) => ({
            ...prev,
            merchants:
              shouldSyncCafePrimary && prevMerchantSnapshot
                ? prev.merchants.map((m) =>
                    m.id === targetCafeId ? prevMerchantSnapshot : m
                  )
                : prev.merchants,
            rewards: existingTarget ? [existingTarget, ...prev.rewards] : prev.rewards,
          }));
          notify('تعذر حذف المكافأة', res.error, 'warning');
        } else {
          notify('تم حذف المكافأة', targetTitle, 'info');
        }
      });
    },
    [
      authUserProfile?.cafeId,
      authUserProfile?.role,
      notify,
      state.merchants,
      state.rewards,
      supabaseConnection.status,
    ]
  );

  const addMerchant = useCallback(
    (input: {
      name: string;
      ownerPhone?: string;
      ownerEmail?: string;
      category?: string;
      city: string;
      branches: number;
      branchNames?: string[];
      contactName: string;
      rewardRatePercent: number;
      planId: SubscriptionPlanId;
      logoUrl?: string | null;
      onPersisted?: (merchant: Merchant, branches: MerchantBranchRecord[]) => void;
    }): {
      ok: boolean;
      message?: string;
      createdMerchant?: Merchant;
      createdBranches?: MerchantBranchRecord[];
      persistingRemotely?: boolean;
    } => {
      const cleanedName = input.name.trim();
      const cleanedContact = input.contactName.trim();
      const normalizedPhone = (input.ownerPhone || '')
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[\s\-()]+/g, '')
        .trim();

      if (!cleanedName) {
        const message = 'يرجى إدخال اسم النشاط التجاري أولاً.';
        notify(message, undefined, 'warning');
        return {ok: false, message};
      }
      if (!cleanedContact) {
        const message = 'يرجى إدخال اسم صاحب النشاط التجاري.';
        notify(message, undefined, 'warning');
        return {ok: false, message};
      }
      if (!/^07[578][0-9]{8}$/.test(normalizedPhone)) {
        const message =
          'يرجى إدخال رقم هاتف عراقي صحيح مكون من 11 رقماً (077xxxxxxxx أو 078xxxxxxxx أو 075xxxxxxxx).';
        notify('رقم الهاتف غير صحيح', message, 'warning');
        return {ok: false, message};
      }

      const rawEmail = (input.ownerEmail || '').trim().toLowerCase();
      const resolvedOwnerEmail =
        rawEmail && rawEmail.includes('@')
          ? rawEmail
          : `owner-${normalizedPhone}@wafr.iq`;

      const selectedPlanId: SubscriptionPlanId =
        input.planId === 'free_trial' ? 'free_trial' : 'vip';
      const durationDays = selectedPlanId === 'free_trial' ? 14 : 30;
      const {date} = nowDateAndTime();
      const expiry = new Date(Date.now() + durationDays * 86400000).toISOString().slice(0, 10);
      const clampedRate = Math.min(50, Math.max(1, Math.round(input.rewardRatePercent * 10) / 10));
      const providedBranchNames = (input.branchNames || []).map((n) => n.trim());
      const branchCount = Math.max(
        1,
        providedBranchNames.length > 0
          ? providedBranchNames.length
          : Math.floor(Number(input.branches) || 1)
      );
      const normalizedBranchNames = Array.from({length: branchCount}, (_, idx) => {
        const custom = providedBranchNames[idx];
        return custom || (idx === 0 ? 'الفرع الرئيسي' : `الفرع ${idx + 1}`);
      });
      const monthlyPrice = calculateMonthlySubscriptionPrice(selectedPlanId, branchCount);
      const shortCode = `IQ${Math.floor(10 + Math.random() * 89)}`;
      const tempId = `mer-${Date.now()}`;

      const newMerchant: Merchant = {
        id: tempId,
        name: cleanedName,
        category: input.category?.trim() || 'نشاط تجاري',
        city: input.city,
        branches: branchCount,
        activeMembers: 0,
        monthlyVolumePoints: 0,
        redemptionRate: 0,
        rewardRatePercent: clampedRate,
        pointsPer1000Iqd: clampedRate,
        rewardTitle: 'قهوة مجانية ☕',
        rewardImageUrl: ASSETS.coffee,
        birthdaySettings: {...DEFAULT_BIRTHDAY_SETTINGS},
        planId: selectedPlanId,
        subscriptionEndsAt: expiry,
        status: 'نشط',
        joinedAt: date,
        contactName: cleanedContact,
        ownerName: cleanedContact,
        ownerPhone: normalizedPhone,
        logoUrl: input.logoUrl?.trim() || undefined,
        accentGradient: 'from-[#071022] via-[#122952] to-[#1D63ED]',
        shortCode,
      };
      if (newMerchant.logoUrl) {
        saveCafeLogoLocal(tempId, newMerchant.logoUrl);
      }

      const initialBranches = buildBranchRecordsForCafe(
        tempId,
        input.city,
        normalizedBranchNames,
        shortCode
      );
      saveCafeBranchesLocal(tempId, initialBranches);
      setBranchesByMerchant((prev) => ({...prev, [tempId]: initialBranches}));

      setState((prev) => ({
        ...prev,
        merchants: [newMerchant, ...prev.merchants],
      }));
      setCafesEmpty(false);

      if (supabaseConnection.status === 'connected') {
        void insertCafeRow(
          {
            name: newMerchant.name,
            owner_name: cleanedContact,
            owner_email: resolvedOwnerEmail,
            owner_phone: normalizedPhone,
            city: newMerchant.city,
            branches: branchCount,
            monthly_price_iqd: monthlyPrice,
            reward_percentage: clampedRate,
            reward_name: newMerchant.rewardTitle,
            reward_image_url: newMerchant.rewardImageUrl,
            logo_url: newMerchant.logoUrl || null,
            birthday_reward_enabled: newMerchant.birthdaySettings.enabled,
            birthday_reward_name: newMerchant.birthdaySettings.giftLabel,
            plan_name: selectedPlanId,
            subscription_ends_at: expiry,
            status: newMerchant.status,
          },
          {onDuplicate: 'append_suffix'}
        ).then(({data, error}) => {
          if (error) {
            console.error('[WAFR DB] Insert cafe failed:', error);
            notify('تعذر حفظ النشاط التجاري حالياً', 'يرجى المحاولة مرة أخرى.', 'warning');
          } else if (data) {
            const persisted = mapDbCafeToMerchant(data);
            const resolvedOwnerName = persisted.ownerName || cleanedContact;
            const migratedBranches = buildBranchRecordsForCafe(
              persisted.id,
              persisted.city || input.city,
              normalizedBranchNames,
              persisted.shortCode || shortCode
            );
            removeCafeBranchesLocal(tempId);
            void syncCafeBranchesDb(persisted.id, migratedBranches);
            setBranchesByMerchant((prev) => {
              const next = {...prev};
              delete next[tempId];
              next[persisted.id] = migratedBranches;
              return next;
            });

            const mergedMerchant: Merchant = {
              ...persisted,
              city: persisted.city || newMerchant.city,
              branches: branchCount,
              ownerName: resolvedOwnerName,
              contactName: resolvedOwnerName,
              ownerPhone: persisted.ownerPhone || normalizedPhone,
              logoUrl: persisted.logoUrl || newMerchant.logoUrl,
            };
            if (mergedMerchant.logoUrl) {
              saveCafeLogoLocal(persisted.id, mergedMerchant.logoUrl);
            }
            setState((prev) => ({
              ...prev,
              merchants: prev.merchants.map((m) => (m.id === tempId ? mergedMerchant : m)),
            }));
            input.onPersisted?.(mergedMerchant, migratedBranches);
          }
        });
      }

      const selectedPlan = getPlanById(selectedPlanId);
      const billingLabel = formatMonthlyBillingLabel(selectedPlanId, branchCount);
      notify(
        `حياك الله! انضم ${newMerchant.name} لمنصة وفر`,
        `${selectedPlan.name} (${billingLabel}) · ${branchCount} ${branchCount === 1 ? 'فرع' : 'فروع'} · نسبة المكافأة: ${clampedRate}%`,
        'success'
      );
      return {
        ok: true,
        createdMerchant: newMerchant,
        createdBranches: initialBranches,
        persistingRemotely: supabaseConnection.status === 'connected',
      };
    },
    [notify, supabaseConnection.status]
  );

  const createDemoCafeInSupabase = useCallback(async () => {
    setIsSyncingSupabase(true);
    try {
      const demoExpiry = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
      const {data, error, reusedExisting, usedEmail} = await insertCafeRow(
        {
          name: 'كافيه المنصور',
          owner_email: 'demo-mansour@wafr.iq',
          owner_phone: '07701234567',
          city: 'بغداد',
          reward_percentage: 10,
          reward_name: 'قهوة مجانية ☕',
          reward_image_url: ASSETS.coffee,
          birthday_reward_enabled: true,
          birthday_reward_name: 'قهوة مجانية ☕',
          plan_name: 'vip',
          subscription_ends_at: demoExpiry,
          status: 'نشط',
        },
        {onDuplicate: 'fetch_existing'}
      );
      if (error || !data) {
        notify(
          'تعذر إنشاء النشاط التجاري التجريبي',
          error?.message || 'تحقق من صلاحيات الإضافة ثم حاول مرة أخرى.',
          'warning'
        );
        return false;
      }
      await refreshFromSupabase();
      notify(
        reusedExisting
          ? 'تم تحميل النشاط التجاري التجريبي الموجود ✅'
          : 'تم إنشاء نشاط تجاري تجريبي بنجاح ✅',
        `كافيه المنصور (${usedEmail || 'demo-mansour@wafr.iq'}) · نسبة مكافأة 10%`,
        'success'
      );
      return true;
    } finally {
      setIsSyncingSupabase(false);
    }
  }, [notify, refreshFromSupabase]);

  const updateMerchantRules = useCallback(
    (partial: Partial<MerchantRules>) => {
      setState((prev) => ({
        ...prev,
        merchantRules: {...prev.merchantRules, ...partial},
      }));
      notify('تم حفظ إعدادات الولاء', 'التحديث تفعّل فوراً في نقطة البيع', 'info');
    },
    [notify]
  );

  const addCampaign = useCallback(
    (campaign: Omit<MerchantCampaign, 'id' | 'redemptions'>) => {
      const created: MerchantCampaign = {
        ...campaign,
        id: `cmp-${Date.now()}`,
        redemptions: 0,
      };
      setState((prev) => ({
        ...prev,
        campaigns: [created, ...prev.campaigns],
      }));
      notify('تم إطلاق الحملة بنجاح', created.title, 'success');
    },
    [notify]
  );

  const generateClaimCodes = useCallback(
    (params: {
      merchantId: string;
      count: number;
      rewardType: ClaimCodeRewardType;
      value: number;
    }) => {
      const merchant = state.merchants.find((m) => m.id === params.merchantId);
      if (!merchant || params.count <= 0) return [];

      const {date, time} = nowDateAndTime();
      const existing = new Set(state.claimCodes.map((c) => c.code.toUpperCase()));
      const prefixes = ['WFR', 'KAF'];
      const created: ClaimCode[] = [];

      for (let i = 0; i < params.count; i++) {
        let candidate = '';
        let tries = 0;
        do {
          const prefix = prefixes[i % prefixes.length];
          const num = Math.floor(1000 + Math.random() * 8999);
          candidate = `${prefix}-${num}`;
          tries++;
        } while (existing.has(candidate) && tries < 40);

        existing.add(candidate);
        created.push({
          id: `cc-${Date.now()}-${i}`,
          code: candidate,
          merchantId: merchant.id,
          merchantName: merchant.name,
          rewardType: params.rewardType,
          value: params.value,
          status: 'متاح',
          createdAt: `${date} ${time}`,
        });
      }

      setState((prev) => ({
        ...prev,
        claimCodes: [...created, ...prev.claimCodes],
      }));

      if (supabaseConnection.status === 'connected') {
        void insertClaimCodesDb(
          created.map((c) => ({
            cafe_id: merchant.id,
            code: c.code,
            reward_type: c.rewardType,
            points_value: c.value,
            is_used: false,
          }))
        ).then(({error}) => {
          if (error) {
            notify('تعذر حفظ الأكواد حالياً', 'يرجى المحاولة مرة أخرى.', 'warning');
          }
        });
      }

      const valueLabel =
        params.rewardType === 'stamp'
          ? `+${params.value} ختم`
          : `+${params.value.toLocaleString('en-US')} نقطة`;
      notify(
        `تم توليد ${created.length} كود جديد بنجاح`,
        `${merchant.name} · قيمة كل كود: ${valueLabel}`,
        'success'
      );
      return created;
    },
    [notify, state.claimCodes, state.merchants, supabaseConnection.status]
  );

  const redeemClaimCode = useCallback(
    async (rawCode: string, expectedCafeId?: string) => {
      const normalized = rawCode.trim().toUpperCase();
      if (!normalized) {
        return {
          ok: false,
          reason: 'invalid' as const,
          message: 'الكود غير صحيح، يرجى التأكد منه',
        };
      }

      const found = state.claimCodes.find((c) => c.code.toUpperCase() === normalized);
      if (!found) {
        notify('الكود غير صحيح', 'يرجى التأكد من الحروف والأرقام وإعادة المحاولة', 'warning');
        return {
          ok: false,
          reason: 'invalid' as const,
          message: 'الكود غير صحيح، يرجى التأكد منه',
        };
      }

      if (expectedCafeId && found.merchantId !== expectedCafeId) {
        const message =
          'هذا الكود خاص بنشاط تجاري آخر ولا يمكن تفعيله داخل هذا النشاط. افتح النشاط الصحيح لتفعيله.';
        notify('كود تابع لنشاط آخر', message, 'warning');
        return {
          ok: false,
          reason: 'wrong_cafe' as const,
          message,
        };
      }

      if (found.status === 'مستخدم') {
        notify('كود مستخدم مسبقاً', `تم استخدام ${found.code} من قبل`, 'warning');
        return {
          ok: false,
          reason: 'used' as const,
          message: 'عذراً، هذا الكود تم استخدامه مسبقاً',
          claimCode: found,
        };
      }

      const cafeCustomer = customerAuthProfile
        ? await ensureCustomerRecordForCafe(found.merchantId)
        : getCustomerRecordForCafe(found.merchantId) ?? activeCustomer;

      if (!cafeCustomer) {
        return {
          ok: false,
          reason: 'invalid' as const,
          message: 'يرجى تسجيل الدخول بحسابك أولاً لتفعيل الكود.',
        };
      }

      const {date, time} = nowDateAndTime();
      const usedAt = `${date} ${time}`;
      const reference = makeReference();
      const isStamp = found.rewardType === 'stamp';
      const pointsDelta = isStamp ? 25 : found.value;

      const newTx: LoyaltyTransaction = {
        id: `tx-${Date.now()}`,
        reference,
        date,
        time,
        customerId: cafeCustomer.id,
        customerName: cafeCustomer.name,
        merchantId: found.merchantId,
        merchantName: found.merchantName,
        branch: 'تفعيل كود الكاشير',
        employeeName: found.code,
        type: isStamp ? 'ختم جديد' : 'كسب نقاط',
        pointsDelta,
        stampsDelta: isStamp ? found.value : undefined,
        note: isStamp
          ? `تفعيل كود ${found.code} — إضافة ${found.value === 1 ? 'ختم' : `${found.value} أختام`}`
          : `تفعيل كود ${found.code} — إضافة ${found.value.toLocaleString('en-US')} نقطة`,
      };

      if (supabaseConnection.status === 'connected' && isValidUuid(found.merchantId)) {
        const consumed = await verifyAndConsumeClaimCodeDb(
          found.merchantId,
          found.code,
          cafeCustomer.id
        );
        if (consumed.reason === 'used') {
          notify('تنبيه: هذا الكود تم استخدامه مسبقاً', found.code, 'warning');
          void refreshFromSupabase();
          return {
            ok: false,
            reason: 'used' as const,
            message: 'عذراً، هذا الكود تم استخدامه مسبقاً',
            claimCode: found,
          };
        }
        if (consumed.reason === 'ok') {
          await Promise.all([
            updateCustomerDb(
              cafeCustomer.id,
              {
                points_balance: cafeCustomer.points + pointsDelta,
                last_visit_at: new Date().toISOString(),
              },
              found.merchantId
            ),
            insertTransactionDb({
              cafe_id: found.merchantId,
              customer_id: cafeCustomer.id,
              type: newTx.type,
              points_delta: pointsDelta,
              note: newTx.note,
            }),
          ]);
        }
      }

      setState((prev) => ({
        ...prev,
        claimCodes: prev.claimCodes.map((c) =>
          c.id === found.id
            ? {
                ...c,
                status: 'مستخدم',
                usedByCustomerId: cafeCustomer.id,
                usedByCustomerName: cafeCustomer.name,
                usedAt,
              }
            : c
        ),
        stampCards: isStamp
          ? prev.stampCards.map((card) =>
              card.merchantId === found.merchantId
                ? {
                    ...card,
                    currentStamps: Math.min(card.totalStamps, card.currentStamps + found.value),
                    lastVisit: date,
                  }
                : card
            )
          : prev.stampCards,
        customers: prev.customers.map((c) =>
          c.id === cafeCustomer.id && (!c.cafeId || c.cafeId === found.merchantId)
            ? {
                ...c,
                points: c.points + pointsDelta,
                lifetimePoints: c.lifetimePoints + pointsDelta,
                totalVisits: c.totalVisits + 1,
                totalSavedIqd: c.totalSavedIqd + pointsDelta * POINT_VALUE_IQD,
              }
            : c
        ),
        transactions: [newTx, ...prev.transactions],
      }));

      const successMessage = isStamp
        ? `مبروك! تم إضافة ${found.value === 1 ? 'ختم' : `${found.value} أختام`} لبطاقتك في ${found.merchantName} بنجاح`
        : `مبروك! تم إضافة ${found.value.toLocaleString('en-US')} نقطة لرصيدك في ${found.merchantName} بنجاح`;

      notify(successMessage, `${found.merchantName} · ${found.code}`, 'success');
      return {
        ok: true,
        message: successMessage,
        claimCode: {
          ...found,
          status: 'مستخدم' as const,
          usedByCustomerId: cafeCustomer.id,
          usedByCustomerName: cafeCustomer.name,
          usedAt,
        },
      };
    },
    [
      activeCustomer,
      customerAuthProfile,
      ensureCustomerRecordForCafe,
      getCustomerRecordForCafe,
      notify,
      refreshFromSupabase,
      state.claimCodes,
      supabaseConnection.status,
    ]
  );

  const updateCustomerBirthDate = useCallback(
    (customerId: string, day: number, month: number) => {
      const target = state.customers.find((c) => c.id === customerId);
      if (!target) return false;
      if (target.birthDateLocked) {
        notify('تم تثبيت تاريخ الميلاد مسبقاً', 'يمكن تعديل تاريخ الميلاد مرة واحدة فقط للحماية من التكرار', 'warning');
        return false;
      }
      const validDay = Math.min(31, Math.max(1, Math.round(day)));
      const validMonth = Math.min(12, Math.max(1, Math.round(month)));

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId
            ? {...c, birthDay: validDay, birthMonth: validMonth, birthDateLocked: true}
            : c
        ),
      }));
      if (supabaseConnection.status === 'connected' && isValidUuid(customerId)) {
        const birthIso = formatBirthDateIso(validDay, validMonth);
        void updateCustomerDb(customerId, {birth_date: birthIso}, target.cafeId);
      }
      notify('تم حفظ وتثبيت تاريخ الميلاد بنجاح', 'رح توصلك تهنئة وهدية خاصة بيوم ميلادك!', 'success');
      return true;
    },
    [notify, state.customers, supabaseConnection.status]
  );

  const openBirthdayGiftFromPush = useCallback(
    (merchantId: string, customerId: string) => {
      const {day, month} = getTodayMonthDay();
      setState((prev) => ({
        ...prev,
        activeCustomerId: customerId,
        customers: prev.customers.map((c) =>
          c.id === customerId ? {...c, birthDay: day, birthMonth: month} : c
        ),
      }));
      setBirthdayFocusRequest({merchantId, customerId, nonce: Date.now()});
      setPushBanner(null);
      setRoute('customer');
    },
    [setRoute]
  );

  const requestPushPermission = useCallback(async (): Promise<PushPermissionStatus> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPushPermission('unsupported');
      notify(
        'المتصفح لا يدعم إشعارات الدفع',
        'سيعمل البديل الداخلي المنزلق تلقائياً عند أعياد الميلاد',
        'info'
      );
      return 'unsupported';
    }

    if (isRunningInIframe() && getBrowserNotificationPermission() !== 'granted') {
      notify('وضع المعاينة', IFRAME_NOTIFICATIONS_NOTICE, 'info');
      return getBrowserNotificationPermission();
    }

    try {
      const permission = (await Notification.requestPermission()) as PushPermissionStatus;
      setPushPermission(permission);
      if (permission === 'granted') {
        notify('تم تفعيل إشعارات العروض وأعياد الميلاد ✅', 'ستصلك تنبيهات الهدايا مباشرة عبر المتصفح', 'success');
      } else if (permission === 'denied') {
        if (isRunningInIframe()) {
          notify('وضع المعاينة', IFRAME_NOTIFICATIONS_NOTICE, 'info');
        } else {
          notify(
            'تم رفض إذن الإشعارات من المتصفح',
            'لا تقلق! سيظهر لك شريط إشعار داخلي أنيق بديلاً عنها',
            'warning'
          );
        }
      } else {
        notify('لم يتم تفعيل الإشعارات بعد', 'يمكنك المحاولة مرة أخرى في أي وقت', 'info');
      }
      return permission;
    } catch {
      const fallback = getBrowserNotificationPermission();
      setPushPermission(fallback);
      notify(
        'تعذر طلب إذن الإشعارات حالياً',
        'سيعمل شريط الإشعار الداخلي كبديل تلقائي',
        'info'
      );
      return fallback;
    }
  }, [notify]);

  const triggerBirthdayPushNotification = useCallback(
    (merchantId: string, customerId?: string) => {
      const targetCustomer =
        state.customers.find((c) => c.id === (customerId || activeCustomer.id)) ?? activeCustomer;
      const merchant = state.merchants.find((m) => m.id === merchantId) ?? state.merchants[0];
      if (!merchant) return;

      const settings = merchant.birthdaySettings;
      const giftLabel =
        settings.rewardType === 'points'
          ? `+${settings.pointsBonus.toLocaleString('en-US')} نقطة إضافية`
          : settings.giftLabel.trim() || merchant.rewardTitle;

      const title = `كل عام وأنت بخير يا ${targetCustomer.name}! 🎉`;
      const body = `${merchant.name} يهديك ${giftLabel} بمناسبة عيد ميلادك! اضغط لاستلام قسيمتك الآن.`;
      const imageUrl = getPresetImageForRewardTitle(giftLabel) || merchant.rewardImageUrl;

      const currentPerm = getBrowserNotificationPermission();
      setPushPermission(currentPerm);

      let dispatchedNative = false;
      if (currentPerm === 'granted' && typeof window !== 'undefined' && 'Notification' in window) {
        try {
          const nativeNotif = new Notification(title, {
            body,
            icon: imageUrl || undefined,
            dir: 'rtl',
            lang: 'ar',
            tag: `wafr-bday-${merchant.id}-${targetCustomer.id}`,
          });
          nativeNotif.onclick = () => {
            try {
              window.focus();
            } catch {
              // ignore focus restrictions
            }
            openBirthdayGiftFromPush(merchant.id, targetCustomer.id);
            nativeNotif.close();
          };
          dispatchedNative = true;
          notify(
            `تم إرسال إشعار Push حقيقي لـ ${targetCustomer.name} 🎉`,
            'اضغط على الإشعار لفتح بطاقة هدية عيد الميلاد مباشرة',
            'success'
          );
        } catch {
          dispatchedNative = false;
        }
      }

      if (!dispatchedNative) {
        setPushBanner({
          id: Date.now(),
          title,
          body,
          merchantId: merchant.id,
          merchantName: merchant.name,
          customerId: targetCustomer.id,
          giftLabel,
          imageUrl,
        });
      }
    },
    [activeCustomer, notify, openBirthdayGiftFromPush, state.customers, state.merchants]
  );

  const simulateCustomerBirthdayToday = useCallback(
    (customerId: string, merchantId?: string) => {
      const target = state.customers.find((c) => c.id === customerId);
      if (!target) return;
      const {day, month} = getTodayMonthDay();

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId
            ? {
                ...c,
                birthDay: day,
                birthMonth: month,
              }
            : c
        ),
      }));
      notify(
        `تم تفعيل محاكاة عيد ميلاد ${target.name} اليوم 🎉`,
        'افتح محفظة الزبون أو قسم أعياد ميلاد اليوم لرؤية التهنئة والهدية',
        'info'
      );
      const targetMerchantId =
        merchantId || state.merchants.find((m) => m.status === 'نشط')?.id || state.merchants[0]?.id;
      if (targetMerchantId) {
        triggerBirthdayPushNotification(targetMerchantId, customerId);
      }
    },
    [notify, state.customers, state.merchants, triggerBirthdayPushNotification]
  );

  const updateMerchantBirthdaySettings = useCallback(
    (merchantId: string, partial: Partial<BirthdaySettings>) => {
      const target = state.merchants.find((m) => m.id === merchantId);
      if (!target) return;
      setState((prev) => ({
        ...prev,
        merchants: prev.merchants.map((m) =>
          m.id === merchantId
            ? {
                ...m,
                birthdaySettings: {
                  ...m.birthdaySettings,
                  ...partial,
                },
              }
            : m
        ),
      }));
      if (supabaseConnection.status === 'connected') {
        const nextSettings = {...target.birthdaySettings, ...partial};
        void updateCafeMerchantFieldsDb(merchantId, {
          birthday_reward_enabled: nextSettings.enabled,
          birthday_reward_name: nextSettings.giftLabel,
        });
      }
      notify(`تم حفظ إعدادات عيد الميلاد لـ ${target.name}`, 'التغيير تفعّل فوراً للزبائن', 'success');
    },
    [notify, state.merchants, supabaseConnection.status]
  );

  const claimBirthdayGift = useCallback(
    async (merchantId: string, customerId?: string) => {
      const targetCustomer =
        state.customers.find((c) => c.id === (customerId || activeCustomer.id)) ?? activeCustomer;
      const merchant = state.merchants.find((m) => m.id === merchantId);
      if (!merchant || !merchant.birthdaySettings.enabled) {
        return {ok: false, message: 'ميزة هدية عيد الميلاد غير مفعّلة لهذا النشاط التجاري حالياً.'};
      }
      if (!isCustomerBirthdayToday(targetCustomer)) {
        return {ok: false, message: 'تُتاح الهدية تلقائياً في يوم ميلادك فقط.'};
      }
      const {year} = getTodayMonthDay();
      if (targetCustomer.birthdayClaimedYears?.[merchantId] === year) {
        return {ok: false, message: 'تم استلام هدية عيد الميلاد لهذا العام مسبقاً من هذا النشاط التجاري.'};
      }

      const {date, time} = nowDateAndTime();
      const issuedAtIso = new Date().toISOString();
      const settings = merchant.birthdaySettings;
      const giftDisplay =
        settings.rewardType === 'points'
          ? `+${settings.pointsBonus.toLocaleString('en-US')} نقطة هدية عيد ميلاد`
          : settings.giftLabel.trim() || merchant.rewardTitle;

      if (settings.rewardType === 'points') {
        const bonus = Math.max(50, Math.round(settings.pointsBonus || 200));
        const txNote = `هدية عيد ميلاد (${year}) من ${merchant.name}: +${bonus} نقطة`;

        if (supabaseConnection.status === 'connected') {
          const cafeUuid = resolveValidCafeUuid({
            candidateId: merchant.id,
            merchantName: merchant.name,
            merchants: state.merchants,
          });
          const customerUuid = resolveValidCustomerUuid({
            candidateId: targetCustomer.id,
            customers: state.customers,
          });
          if (!cafeUuid || !customerUuid) {
            const msg = !cafeUuid
              ? 'لا يوجد نشاط تجاري مسجّل حالياً لإصدار الهدية.'
              : 'يرجى اختيار زبون مسجّل أولاً لإصدار الهدية.';
            notify('تعذر إصدار هدية عيد الميلاد', msg, 'warning');
            return {ok: false, message: msg};
          }

          const [cusRes, txRes] = await Promise.all([
            updateCustomerDb(
              customerUuid,
              {
                points_balance: targetCustomer.points + bonus,
                last_visit_at: issuedAtIso,
              },
              cafeUuid
            ),
            insertTransactionDb({
              cafe_id: cafeUuid,
              customer_id: customerUuid,
              type: 'مكافأة ترحيبية',
              points_delta: bonus,
              note: txNote,
            }),
          ]);
          if (cusRes.error || txRes.error) {
            const msg = cusRes.error?.message || txRes.error?.message || 'تعذر حفظ هدية عيد الميلاد حالياً، يرجى المحاولة مرة أخرى.';
            notify('فشل إصدار هدية عيد الميلاد', msg, 'warning');
            return {ok: false, message: msg};
          }
        }

        const newTx: LoyaltyTransaction = {
          id: `tx-${Date.now()}`,
          reference: makeReference(),
          date,
          time,
          customerId: targetCustomer.id,
          customerName: targetCustomer.name,
          merchantId: merchant.id,
          merchantName: merchant.name,
          branch: 'هدية عيد ميلاد',
          employeeName: 'النظام التلقائي',
          type: 'مكافأة ترحيبية',
          pointsDelta: bonus,
          note: txNote,
        };

        setState((prev) => ({
          ...prev,
          customers: prev.customers.map((c) =>
            c.id === targetCustomer.id
              ? {
                  ...c,
                  points: c.points + bonus,
                  lifetimePoints: c.lifetimePoints + bonus,
                  totalSavedIqd: c.totalSavedIqd + bonus * POINT_VALUE_IQD,
                  birthdayClaimedYears: {
                    ...(c.birthdayClaimedYears || {}),
                    [merchant.id]: year,
                  },
                }
              : c
          ),
          transactions: [newTx, ...prev.transactions],
        }));

        notify(
          `كل عام وأنت بخير! تم إضافة ${bonus.toLocaleString('en-US')} نقطة 🎉`,
          `هدية عيد ميلادك من ${merchant.name}`,
          'success'
        );
        return {
          ok: true,
          pointsAdded: bonus,
          message: `مبروك! تمت إضافة ${bonus.toLocaleString('en-US')} نقطة لرصيدك كهدية عيد ميلاد من ${merchant.name}.`,
        };
      }

      const code = makeVoucherCode(`${merchant.shortCode || 'WFR'}-BD`);
      const expiresAt = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      const imageUrl =
        getPresetImageForRewardTitle(giftDisplay) || merchant.rewardImageUrl || ASSETS.coffee;
      const voucherTitle = `هدية عيد ميلاد: ${giftDisplay}`;
      const txNote = `إصدار قسيمة عيد ميلاد (${year}): ${giftDisplay} (${code})`;

      let voucherId = `vch-bday-${Date.now()}`;
      let resolvedCafeId = merchant.id;
      let resolvedCustomerId = targetCustomer.id;
      if (supabaseConnection.status === 'connected') {
        const cafeUuid = resolveValidCafeUuid({
          candidateId: merchant.id,
          merchantName: merchant.name,
          merchants: state.merchants,
        });
        const customerUuid = resolveValidCustomerUuid({
          candidateId: targetCustomer.id,
          customers: state.customers,
        });
        if (!cafeUuid) {
          const msg = 'لا يوجد نشاط تجاري مسجّل حالياً لإصدار القسيمة.';
          notify('فشل إصدار قسيمة عيد الميلاد', msg, 'warning');
          return {ok: false, message: msg};
        }
        if (!customerUuid) {
          const msg = 'يرجى اختيار زبون مسجّل أولاً لإصدار القسيمة.';
          notify('فشل إصدار قسيمة عيد الميلاد', msg, 'warning');
          return {ok: false, message: msg};
        }
        resolvedCafeId = cafeUuid;
        resolvedCustomerId = customerUuid;

        const vRes = await insertVoucherDb({
          cafe_id: resolvedCafeId,
          customer_id: resolvedCustomerId,
          voucher_code: code,
          reward_name: voucherTitle,
          reward_image_url: imageUrl || null,
          voucher_type: 'birthday',
          status: 'active',
          issued_at: issuedAtIso,
          redeemed_at: null,
          points_cost: 0,
          customer_phone: targetCustomer.phone || customerAuthProfile?.phone || null,
          user_id: targetCustomer.userId || customerAuthProfile?.id || null,
        });

        if (vRes.error || !vRes.data) {
          const msg = vRes.error?.message || 'تعذر حفظ قسيمة عيد الميلاد حالياً، يرجى المحاولة مرة أخرى.';
          notify('فشل إصدار قسيمة عيد الميلاد', msg, 'warning');
          return {ok: false, message: msg};
        }
        voucherId = String(vRes.data.id);

        const txRes = await insertTransactionDb({
          cafe_id: resolvedCafeId,
          customer_id: resolvedCustomerId,
          type: 'استبدال مكافأة',
          points_delta: 0,
          note: txNote,
        });
        if (txRes.error) {
          notify('تم حفظ قسيمة عيد الميلاد مع تعذر تسجيل الحركة', 'يرجى تحديث الصفحة لاحقاً.', 'warning');
        }
      }

      const newVoucher: ActiveVoucher = {
        id: voucherId,
        rewardId: `bday-${resolvedCafeId}-${year}`,
        merchantId: resolvedCafeId,
        customerId: resolvedCustomerId,
        customerPhone: targetCustomer.phone || customerAuthProfile?.phone || undefined,
        customerEmail:
          targetCustomer.email ||
          (customerAuthProfile && !customerAuthProfile.isPhoneAliasEmail
            ? customerAuthProfile.email
            : undefined),
        userId: targetCustomer.userId || customerAuthProfile?.id || undefined,
        title: voucherTitle,
        merchantName: merchant.name,
        imageUrl,
        code,
        qrPayload: `WAFR|BIRTHDAY|${code}|${merchant.shortCode || 'WFR'}|${year}`,
        pointsUsed: 0,
        createdAt: `${date} ${time}`,
        createdAtIso: issuedAtIso,
        expiresAt,
        status: 'جاهز للاستخدام',
        lifecycleStatus: 'active',
      };

      const bdayVoucherKey = code
        ? `code:${code.trim().toUpperCase()}`
        : `id:${voucherId.trim().toLowerCase()}`;
      recentIssuedVouchersRef.current.set(bdayVoucherKey, {
        voucher: newVoucher,
        issuedAt: Date.now(),
      });
      saveActiveVoucherLocalCache(newVoucher);

      const newTx: LoyaltyTransaction = {
        id: `tx-${Date.now()}`,
        reference: makeReference(),
        date,
        time,
        customerId: targetCustomer.id,
        customerName: targetCustomer.name,
        merchantId: merchant.id,
        merchantName: merchant.name,
        branch: 'هدية عيد ميلاد',
        employeeName: 'النظام التلقائي',
        type: 'استبدال مكافأة',
        pointsDelta: 0,
        note: txNote,
      };

      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === targetCustomer.id
            ? {
                ...c,
                birthdayClaimedYears: {
                  ...(c.birthdayClaimedYears || {}),
                  [merchant.id]: year,
                },
              }
            : c
        ),
        vouchers: [
          newVoucher,
          ...prev.vouchers.filter((v) => v.code.trim().toUpperCase() !== code.trim().toUpperCase()),
        ],
        transactions: [newTx, ...prev.transactions],
      }));

      if (supabaseConnection.status === 'connected' && isValidUuid(resolvedCafeId)) {
        await refreshVouchersForCafe(resolvedCafeId, {
          knownCustomerIds: [resolvedCustomerId],
          optimisticVoucher: newVoucher,
        });
      }

      notify(
        `كل عام وأنت بخير! تم إصدار هدية عيد ميلادك 🎉`,
        `${giftDisplay} · رمز القسيمة: ${code}`,
        'success'
      );
      return {
        ok: true,
        voucher: newVoucher,
        message: `تم إصدار قسيمة عيد ميلادك بنجاح: ${giftDisplay}`,
      };
    },
    [
      activeCustomer,
      customerAuthProfile,
      notify,
      refreshVouchersForCafe,
      state.customers,
      state.merchants,
      supabaseConnection.status,
    ]
  );

  const sendBirthdayGreetingSimulation = useCallback(
    (merchantId: string, customerId: string) => {
      const merchant = state.merchants.find((m) => m.id === merchantId);
      const customer = state.customers.find((c) => c.id === customerId);
      if (!merchant || !customer) return {ok: false, formattedMessage: ''};

      const {year} = getTodayMonthDay();
      const {date, time} = nowDateAndTime();
      const key = `${merchantId}:${customerId}:${year}`;
      const formattedMessage = formatBirthdayMessage(
        merchant.birthdaySettings.messageTemplate,
        customer.name,
        merchant.name
      );

      setState((prev) => ({
        ...prev,
        birthdayGreetingsSent: {
          ...prev.birthdayGreetingsSent,
          [key]: `${date} ${time}`,
        },
      }));

      notify(
        `تمت محاكاة إرسال تهنئة واتساب إلى ${customer.name} 🎉`,
        `${customer.phone} · جاهزة للعرض والمطابقة`,
        'success'
      );
      return {ok: true, formattedMessage};
    },
    [notify, state.customers, state.merchants]
  );

  const resetDemoData = useCallback(() => {
    setState(DEFAULT_STATE);
    void refreshFromSupabase();
    notify('تمت إعادة مزامنة البيانات', 'تم تحديث البيانات المعروضة بنجاح', 'info');
  }, [notify, refreshFromSupabase]);

  return (
    <WafrContext.Provider
      value={{
        route,
        setRoute,
        authUserProfile,
        authLoading,
        authError,
        clearAuthError,
        signInWithPassword,
        completeStaffPortalLogin,
        signOut,
        customerAuthProfile,
        customerMembershipsLoading,
        customerAuthError,
        clearCustomerAuthError,
        selectedCustomerCafeId,
        setSelectedCustomerCafeId,
        selectedCustomerBranchId,
        setSelectedCustomerBranchId,
        rewardsSubView,
        setRewardsSubView,
        pendingQrCafeId,
        pendingQrBranchName,
        pendingQrConfirm,
        confirmPendingQrMismatch,
        cancelPendingQrMismatch,
        qrAlerts,
        isJoiningFromQr,
        customerSignIn,
        customerSignUp,
        customerSignOut,
        getCustomerRecordForCafe,
        ensureCustomerRecordForCafe,
        getCustomerVouchersForCafe,
        refreshVouchersForCafe,
        getCustomerTransactionsForCafe,
        getCustomerAllIds,
        customers: state.customers,
        activeCustomer,
        setActiveCustomerId,
        addCustomer,
        merchants: state.merchants,
        branchesByMerchant,
        stampCards: state.stampCards,
        rewards: state.rewards,
        vouchers: state.vouchers,
        transactions: state.transactions,
        campaigns: state.campaigns,
        merchantRules: state.merchantRules,
        claimCodes: state.claimCodes,
        birthdayGreetingsSent: state.birthdayGreetingsSent,
        supabaseConnection,
        cafesEmpty,
        isSyncingSupabase,
        rewardsRefreshing,
        lastRewardsSyncError,
        lastRewardsDiagnostics,
        refreshRewards,
        refreshFromSupabase,
        createDemoCafeInSupabase,
        toast,
        dismissToast,
        notify,
        pushPermission,
        pushBanner,
        dismissPushBanner,
        birthdayFocusRequest,
        clearBirthdayFocusRequest,
        requestPushPermission,
        sendBrowserNotification,
        sendTestBrowserNotification,
        triggerBirthdayPushNotification,
        openBirthdayGiftFromPush,
        updateCustomerBirthDate,
        simulateCustomerBirthdayToday,
        updateMerchantBirthdaySettings,
        claimBirthdayGift,
        sendBirthdayGreetingSimulation,
        grantPurchasePoints,
        grantBonusPoints,
        addStampToCard,
        claimStampCardReward,
        redeemReward,
        redeemMerchantPointsVoucher,
        verifyVoucherCode,
        generateClaimCodes,
        redeemClaimCode,
        updateMerchantStatus,
        deleteMerchant,
        updateMerchantDetails,
        updateMerchantLogo,
        updateMerchantGpsSettings,
        updateMerchantRewardRate,
        updateMerchantRewardTitle,
        updateMerchantRewardConfig,
        addMerchantReward,
        updateMerchantReward,
        toggleMerchantRewardActive,
        deleteMerchantReward,
        renewMerchantSubscription,
        addMerchant,
        updateMerchantRules,
        addCampaign,
        resetDemoData,
      }}
    >
      {children}
    </WafrContext.Provider>
  );
}

export function useWafr() {
  const ctx = useContext(WafrContext);
  if (!ctx) throw new Error('useWafr must be used within WafrProvider');
  return ctx;
}
