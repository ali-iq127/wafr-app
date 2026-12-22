import {
  ActiveVoucher,
  BirthdaySettings,
  BranchMetric,
  ClaimCode,
  CustomerProfile,
  LoyaltyTransaction,
  Merchant,
  MerchantCampaign,
  MerchantRules,
  RewardItem,
  StampCard,
  SubscriptionPlan,
} from '../types/wafr';

export const ASSETS = {
  hero: '/src/assets/images/hero_wafr_fintech_1797716933486.jpg',
  coffee: '/src/assets/images/merchant_coffee_roastery_1797716932405.jpg',
  bakery: '/src/assets/images/merchant_artisan_bakery_1797716933914.jpg',
  spa: '/src/assets/images/merchant_wellness_spa_1797716932385.jpg',
  shisha: '/src/assets/images/reward_shisha_lounge_1797722449557.jpg',
  discount: '/src/assets/images/reward_discount_voucher_1797722449318.jpg',
  iced: '/src/assets/images/reward_iced_drink_1797722450341.jpg',
  delivery: '/src/assets/images/reward_free_delivery_1797722451212.jpg',
};

// Fixed WAFR reward economics (Super Admin sets only rewardRatePercent per cafe)
export const POINT_VALUE_IQD = 10;
export const VOUCHER_TARGET_POINTS = 500;
export const VOUCHER_VALUE_IQD = VOUCHER_TARGET_POINTS * POINT_VALUE_IQD; // 5,000 د.ع
export const REWARD_RATE_PRESETS = [5, 8, 10, 12, 15];
export const IRAQI_GOVERNORATES = [
  'بغداد',
  'البصرة',
  'نينوى',
  'أربيل',
  'النجف',
  'كربلاء',
  'الأنبار',
  'ديالى',
  'ذي قار',
  'صلاح الدين',
  'بابل',
  'واسط',
  'ميسان',
  'الديوانية',
  'المثنى',
  'كركوك',
  'دهوك',
  'السليمانية',
];
export const REWARD_TITLE_PRESETS = [
  'قهوة مجانية ☕',
  'أركيلة مجانية 💨',
  'كيك + لاتيه مجاناً 🍰',
  'خصم 5,000 د.ع على الفاتورة 💸',
  'مشروب بارد مجاني 🥤',
  'توصيل مجاني للطلب القادم 🛵',
];

export interface RewardImagePreset {
  id: string;
  label: string;
  rewardTitle: string;
  imageUrl: string;
}

export const REWARD_IMAGE_PRESETS: RewardImagePreset[] = [
  {
    id: 'coffee',
    label: 'قهوة',
    rewardTitle: 'قهوة مجانية ☕',
    imageUrl: ASSETS.coffee,
  },
  {
    id: 'shisha',
    label: 'أركيلة',
    rewardTitle: 'أركيلة مجانية 💨',
    imageUrl: ASSETS.shisha,
  },
  {
    id: 'cake-latte',
    label: 'كيك + لاتيه',
    rewardTitle: 'كيك + لاتيه مجاناً 🍰',
    imageUrl: ASSETS.bakery,
  },
  {
    id: 'discount',
    label: 'خصم / قسيمة',
    rewardTitle: 'خصم 5,000 د.ع على الفاتورة 💸',
    imageUrl: ASSETS.discount,
  },
  {
    id: 'iced-drink',
    label: 'مشروب بارد',
    rewardTitle: 'مشروب بارد مجاني 🥤',
    imageUrl: ASSETS.iced,
  },
  {
    id: 'delivery',
    label: 'توصيل',
    rewardTitle: 'توصيل مجاني للطلب القادم 🛵',
    imageUrl: ASSETS.delivery,
  },
];

export function getPresetImageForRewardTitle(title: string): string | undefined {
  const exact = REWARD_IMAGE_PRESETS.find((p) => p.rewardTitle === title);
  if (exact) return exact.imageUrl;
  const t = title.toLowerCase();
  if (t.includes('أركيل') || t.includes('اركيل') || t.includes('نركيل')) return ASSETS.shisha;
  if (t.includes('كيك') || t.includes('حلو') || t.includes('لاتيه') || t.includes('فطور')) return ASSETS.bakery;
  if (t.includes('خصم') || t.includes('قسيمة') || t.includes('د.ع') || t.includes('فاتورة')) return ASSETS.discount;
  if (t.includes('بارد') || t.includes('عصير') || t.includes('موهيتو') || t.includes('سبانش')) return ASSETS.iced;
  if (t.includes('توصيل') || t.includes('دليفري')) return ASSETS.delivery;
  if (t.includes('قهوة') || t.includes('إسبريسو') || t.includes('كابتشينو')) return ASSETS.coffee;
  return undefined;
}

export const ARABIC_MONTHS = [
  {value: 1, label: 'كانون الثاني (1)'},
  {value: 2, label: 'شباط (2)'},
  {value: 3, label: 'آذار (3)'},
  {value: 4, label: 'نيسان (4)'},
  {value: 5, label: 'أيار (5)'},
  {value: 6, label: 'حزيران (6)'},
  {value: 7, label: 'تموز (7)'},
  {value: 8, label: 'آب (8)'},
  {value: 9, label: 'أيلول (9)'},
  {value: 10, label: 'تشرين الأول (10)'},
  {value: 11, label: 'تشرين الثاني (11)'},
  {value: 12, label: 'كانون الأول (12)'},
];

export const BIRTHDAY_GIFT_PRESETS: Array<{
  id: string;
  label: string;
  rewardType: BirthdaySettings['rewardType'];
  giftLabel: string;
  pointsBonus: number;
}> = [
  {
    id: 'bday-coffee',
    label: 'قهوة مجانية ☕',
    rewardType: 'voucher',
    giftLabel: 'قهوة مجانية ☕',
    pointsBonus: 0,
  },
  {
    id: 'bday-cake',
    label: 'قطعة كيك مجانية 🍰',
    rewardType: 'voucher',
    giftLabel: 'قطعة كيك مجانية 🍰',
    pointsBonus: 0,
  },
  {
    id: 'bday-discount',
    label: 'خصم 5,000 د.ع 💸',
    rewardType: 'voucher',
    giftLabel: 'خصم 5,000 د.ع',
    pointsBonus: 0,
  },
  {
    id: 'bday-points',
    label: '+200 نقطة هدية',
    rewardType: 'points',
    giftLabel: '+200 نقطة إضافية',
    pointsBonus: 200,
  },
];

export const DEFAULT_BIRTHDAY_SETTINGS: BirthdaySettings = {
  enabled: true,
  rewardType: 'voucher',
  giftLabel: 'قهوة مجانية ☕',
  pointsBonus: 200,
  messageTemplate:
    'كل عام وأنت بخير يا {الاسم}! 🎉 {الكافيه} يهنئك بعيد ميلادك ويتمنى لك سنة مليئة بالسعادة، وبهاي المناسبة جهّزنالك هدية خاصة.',
};

export function getTodayMonthDay() {
  const now = new Date();
  return {
    day: now.getDate(),
    month: now.getMonth() + 1,
    year: now.getFullYear(),
  };
}

export function isCustomerBirthdayToday(
  customer: Pick<CustomerProfile, 'birthDay' | 'birthMonth'>
): boolean {
  if (!customer.birthDay || !customer.birthMonth) return false;
  const {day, month} = getTodayMonthDay();
  return customer.birthDay === day && customer.birthMonth === month;
}

export function formatBirthDateLabel(day?: number, month?: number): string {
  if (!day || !month) return 'غير محدد';
  const monthObj = ARABIC_MONTHS.find((m) => m.value === month);
  const shortName = monthObj ? monthObj.label.split(' (')[0] : String(month);
  return `${day} ${shortName}`;
}

export function formatBirthdayMessage(
  template: string,
  customerName: string,
  merchantName: string
): string {
  return template
    .replaceAll('{الاسم}', customerName)
    .replaceAll('[اسم الزبون]', customerName)
    .replaceAll('{الكافيه}', merchantName)
    .replaceAll('[اسم الكافيه]', merchantName);
}

export function calculatePointsFromBill(amountIqd: number, rewardRatePercent: number): number {
  if (amountIqd <= 0 || rewardRatePercent <= 0) return 0;
  // Reward value = amountIqd * (rate / 100); each point = 10 د.ع => points = amountIqd * rate / 1000
  return Math.max(1, Math.round((amountIqd * rewardRatePercent) / 1000));
}

export function calculatePointsValueIqd(points: number): number {
  return points * POINT_VALUE_IQD;
}

export function calculateSpendForPointsIqd(pointsNeeded: number, rewardRatePercent: number): number {
  if (pointsNeeded <= 0 || rewardRatePercent <= 0) return 0;
  return Math.ceil((pointsNeeded * 1000) / rewardRatePercent);
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'free_trial',
    name: 'الباقة المجانية التجريبية (14 يوماً)',
    priceIqd: 0,
    billingLabel: 'مجاناً',
    maxBranches: 'مدة 14 يوماً',
    description: 'تجربة كاملة لجميع مزايا المنصة لمدة 14 يوماً مجاناً.',
    features: [
      'بطاقة أختام رقمية ورمز QR فوري',
      'لوحة تحكم للنشاط التجاري والكاشير',
      'إدارة العملاء وقسائم المكافآت',
      'الترقية السريعة إلى باقة VIP في أي وقت',
    ],
  },
  {
    id: 'vip',
    name: 'باقة VIP',
    priceIqd: 75000,
    billingLabel: '75,000 د.ع / شهرياً',
    maxBranches: '75,000 للفرع الأول + 25,000 لكل فرع إضافي',
    description: 'باقة شاملة لجميع الأنشطة التجارية: 75,000 د.ع للفرع الأول + 25,000 د.ع شهرياً لكل فرع إضافي.',
    features: [
      'بطاقة أختام رقمية ورمز QR فوري بلا قيود',
      'نظام النقاط والمستويات (فضي، ذهبي، بلاتيني)',
      'لوحة تحكم كاملة للنشاط التجاري والموظفين',
      'إحصائيات متقدمة وتجديد سهل عبر زين كاش وكي كارد',
    ],
  },
];

export function formatIraqWhatsApp(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
  if (!digits || digits.length < 7) return '';

  let normalized = digits;
  if (normalized.startsWith('00964')) {
    normalized = normalized.slice(2);
  } else if (normalized.startsWith('0')) {
    normalized = `964${normalized.slice(1)}`;
  } else if (!normalized.startsWith('964')) {
    normalized = `964${normalized}`;
  }

  // Iraqi numbers in international format: 964 + 10 digits (e.g. 9647701234567)
  if (!/^964\d{9,11}$/.test(normalized)) return '';
  return normalized;
}

export function formatIraqWhatsAppPhone(rawPhone?: string | null): string | null {
  const formatted = formatIraqWhatsApp(rawPhone);
  return formatted || null;
}

export async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for sandboxed iframes where Clipboard API is restricted
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function getSubscriptionDaysRemaining(subscriptionEndsAt?: string | null): number {
  if (!subscriptionEndsAt) return 999;
  const datePart = subscriptionEndsAt.slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return 999;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const endUtc = Date.UTC(y, m - 1, d);
  return Math.round((endUtc - todayUtc) / 86400000);
}

const _today = getTodayMonthDay();

export const INITIAL_CUSTOMERS: CustomerProfile[] = [
  {
    id: 'cust-1',
    name: 'علي حسين',
    phone: '07704829104',
    email: 'ali.hussein@example.iq',
    memberCode: 'WFR-8841-9203',
    tier: 'بلاتيني',
    points: 2840,
    lifetimePoints: 14650,
    totalVisits: 46,
    totalSavedIqd: 68500,
    joinedAt: '2025-02-14',
    favoriteBranch: 'فرع المنصور - بغداد',
    birthDay: 14,
    birthMonth: 5,
    birthDateLocked: false,
    birthdayClaimedYears: {},
  },
  {
    id: 'cust-2',
    name: 'زهراء جاسم',
    phone: '07817316420',
    email: 'zahraa.jassim@example.iq',
    memberCode: 'WFR-5519-4012',
    tier: 'ذهبي',
    points: 1420,
    lifetimePoints: 6820,
    totalVisits: 24,
    totalSavedIqd: 34000,
    joinedAt: '2025-06-03',
    favoriteBranch: 'فرع الكرادة - بغداد',
    birthDay: _today.day,
    birthMonth: _today.month,
    birthDateLocked: true,
    birthdayClaimedYears: {},
  },
  {
    id: 'cust-3',
    name: 'مصطفى كريم',
    phone: '07509182736',
    email: 'mustafa.kareem@example.iq',
    memberCode: 'WFR-3108-7745',
    tier: 'فضي',
    points: 680,
    lifetimePoints: 2150,
    totalVisits: 11,
    totalSavedIqd: 12000,
    joinedAt: '2026-01-19',
    favoriteBranch: 'فرع القلعة - أربيل',
    birthDay: 22,
    birthMonth: 8,
    birthDateLocked: false,
    birthdayClaimedYears: {},
  },
  {
    id: 'cust-4',
    name: 'سجاد علاء',
    phone: '07712049811',
    email: 'sajjad.alaa@example.iq',
    memberCode: 'WFR-9024-1187',
    tier: 'بلاتيني',
    points: 4120,
    lifetimePoints: 19300,
    totalVisits: 63,
    totalSavedIqd: 95000,
    joinedAt: '2024-11-28',
    favoriteBranch: 'فرع كورنيش شط العرب - البصرة',
    birthDay: 3,
    birthMonth: 11,
    birthDateLocked: true,
    birthdayClaimedYears: {},
  },
  {
    id: 'cust-5',
    name: 'مريم عباس',
    phone: '07808431205',
    email: 'maryam.abbas@example.iq',
    memberCode: 'WFR-6402-5591',
    tier: 'ذهبي',
    points: 1950,
    lifetimePoints: 8400,
    totalVisits: 31,
    totalSavedIqd: 41500,
    joinedAt: '2025-04-11',
    favoriteBranch: 'فرع الفرات - النجف',
    birthDay: 19,
    birthMonth: 2,
    birthDateLocked: false,
    birthdayClaimedYears: {},
  },
];

export const INITIAL_MERCHANTS: Merchant[] = [
  {
    id: 'mer-1',
    name: 'كافيه المنصور',
    category: 'قهوة مختصة وحلويات',
    city: 'بغداد',
    branches: 3,
    activeMembers: 14800,
    monthlyVolumePoints: 342000,
    redemptionRate: 94,
    rewardRatePercent: 10,
    pointsPer1000Iqd: 10,
    rewardTitle: 'قهوة مجانية ☕',
    rewardImageUrl: ASSETS.coffee,
    birthdaySettings: {
      ...DEFAULT_BIRTHDAY_SETTINGS,
      giftLabel: 'قهوة مجانية ☕',
    },
    planId: 'vip',
    subscriptionEndsAt: '2027-01-18',
    status: 'نشط',
    joinedAt: '2024-08-10',
    contactName: 'حيدر العبيدي',
    ownerPhone: '07701234567',
    imageUrl: ASSETS.coffee,
    accentGradient: 'from-[#071022] via-[#0F244A] to-[#1D4ED8]',
    shortCode: 'MNS',
  },
  {
    id: 'mer-2',
    name: 'كافيه القلعة',
    category: 'كافيه ومخبوزات',
    city: 'أربيل',
    branches: 1,
    activeMembers: 6250,
    monthlyVolumePoints: 148500,
    redemptionRate: 90,
    rewardRatePercent: 8,
    pointsPer1000Iqd: 8,
    rewardTitle: 'كيك + لاتيه مجاناً 🍰',
    rewardImageUrl: ASSETS.bakery,
    birthdaySettings: {
      ...DEFAULT_BIRTHDAY_SETTINGS,
      giftLabel: 'قطعة كيك مجانية 🍰',
    },
    planId: 'free_trial',
    subscriptionEndsAt: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    status: 'نشط',
    joinedAt: '2024-10-22',
    contactName: 'كاروان محمد',
    ownerPhone: '07501234567',
    imageUrl: ASSETS.bakery,
    accentGradient: 'from-[#0A1428] via-[#13294B] to-[#1E40AF]',
    shortCode: 'QLA',
  },
  {
    id: 'mer-3',
    name: 'كافيه كورنيش شط العرب',
    category: 'كافيه ولاونج بحري',
    city: 'البصرة',
    branches: 5,
    activeMembers: 22400,
    monthlyVolumePoints: 518000,
    redemptionRate: 92,
    rewardRatePercent: 12,
    pointsPer1000Iqd: 12,
    rewardTitle: 'خصم 5,000 د.ع على الفاتورة 💸',
    rewardImageUrl: ASSETS.discount,
    birthdaySettings: {
      ...DEFAULT_BIRTHDAY_SETTINGS,
      giftLabel: 'خصم 5,000 د.ع',
    },
    planId: 'vip',
    subscriptionEndsAt: '2027-02-10',
    status: 'نشط',
    joinedAt: '2025-01-15',
    contactName: 'أحمد البصري',
    ownerPhone: '07801234567',
    imageUrl: ASSETS.spa,
    accentGradient: 'from-[#050C1A] via-[#10264C] to-[#2563EB]',
    shortCode: 'BSR',
  },
  {
    id: 'mer-4',
    name: 'كافيه الفرات',
    category: 'كافيه عائلي',
    city: 'النجف',
    branches: 1,
    activeMembers: 5400,
    monthlyVolumePoints: 112000,
    redemptionRate: 88,
    rewardRatePercent: 10,
    pointsPer1000Iqd: 10,
    rewardTitle: 'مشروب بارد مجاني 🥤',
    rewardImageUrl: ASSETS.iced,
    birthdaySettings: {
      ...DEFAULT_BIRTHDAY_SETTINGS,
      rewardType: 'points',
      giftLabel: '+200 نقطة إضافية',
      pointsBonus: 200,
    },
    planId: 'free_trial',
    subscriptionEndsAt: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    status: 'نشط',
    joinedAt: '2025-03-04',
    contactName: 'مهدي الحسناوي',
    ownerPhone: '07814445566',
    imageUrl: ASSETS.coffee,
    accentGradient: 'from-[#071022] via-[#162C54] to-[#0284C7]',
    shortCode: 'FRT',
  },
  {
    id: 'mer-5',
    name: 'كافيه دجلة',
    category: 'قهوة مختصة',
    city: 'بغداد',
    branches: 2,
    activeMembers: 1920,
    monthlyVolumePoints: 41000,
    redemptionRate: 78,
    rewardRatePercent: 10,
    pointsPer1000Iqd: 10,
    rewardTitle: 'قهوة مجانية ☕',
    rewardImageUrl: ASSETS.coffee,
    birthdaySettings: {
      ...DEFAULT_BIRTHDAY_SETTINGS,
    },
    planId: 'free_trial',
    subscriptionEndsAt: '2027-01-05',
    status: 'قيد المراجعة',
    joinedAt: '2026-12-10',
    contactName: 'كرار الجبوري',
    ownerPhone: '07719998877',
    accentGradient: 'from-[#0B162C] via-[#183059] to-[#3B82F6]',
    shortCode: 'DJL',
  },
  {
    id: 'mer-6',
    name: 'كافيه النخيل',
    category: 'كافيه وحلويات شرقية',
    city: 'كربلاء',
    branches: 1,
    activeMembers: 3150,
    monthlyVolumePoints: 64000,
    redemptionRate: 81,
    rewardRatePercent: 5,
    pointsPer1000Iqd: 5,
    rewardTitle: 'توصيل مجاني للطلب القادم 🛵',
    rewardImageUrl: ASSETS.delivery,
    birthdaySettings: {
      ...DEFAULT_BIRTHDAY_SETTINGS,
      enabled: false,
    },
    planId: 'vip',
    subscriptionEndsAt: '2026-12-14',
    status: 'منتهي الاشتراك',
    joinedAt: '2025-07-02',
    contactName: 'حسن الساعدي',
    ownerPhone: '07807654321',
    accentGradient: 'from-[#0A1324] via-[#172844] to-[#1E3A8A]',
    shortCode: 'NKH',
  },
];

export const INITIAL_STAMP_CARDS: StampCard[] = [
  {
    id: 'stp-1',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    title: 'بطاقة القهوة اليومية',
    rewardLabel: 'قهوة مجانية',
    currentStamps: 7,
    totalStamps: 8,
    expiresAt: '2027-06-30',
    lastVisit: '2026-12-18',
    unitLabel: 'أكواب',
    themeVariant: 'navy',
  },
  {
    id: 'stp-2',
    merchantId: 'mer-2',
    merchantName: 'كافيه القلعة',
    title: 'بطاقة الفطور والمخبوزات',
    rewardLabel: 'قطعة كيك + لاتيه مجاناً',
    currentStamps: 4,
    totalStamps: 6,
    expiresAt: '2027-05-15',
    lastVisit: '2026-12-15',
    unitLabel: 'زيارات',
    themeVariant: 'cobalt',
  },
  {
    id: 'stp-3',
    merchantId: 'mer-3',
    merchantName: 'كافيه كورنيش شط العرب',
    title: 'بطاقة جلسات الكورنيش',
    rewardLabel: 'خصم 5,000 د.ع على الطلب القادم',
    currentStamps: 5,
    totalStamps: 5,
    expiresAt: '2027-08-01',
    lastVisit: '2026-12-12',
    unitLabel: 'طلبات',
    themeVariant: 'midnight',
  },
  {
    id: 'stp-4',
    merchantId: 'mer-4',
    merchantName: 'كافيه الفرات',
    title: 'بطاقة الضيافة المسائية',
    rewardLabel: 'مشروبين باردين بسعر واحد',
    currentStamps: 3,
    totalStamps: 8,
    expiresAt: '2027-04-20',
    lastVisit: '2026-12-09',
    unitLabel: 'زيارات',
    themeVariant: 'slate',
  },
];

export const INITIAL_REWARDS: RewardItem[] = [
  {
    id: 'rew-1',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    title: 'قهوة مجانية',
    description: 'اختر أي مشروب قهوة حار أو بارد (أمريكانو، لاتيه، سبانش لاتيه أو V60) في جميع فروع بغداد.',
    category: 'مشروبات',
    pointsCost: 250,
    valueIqd: 5000,
    stockLeft: 48,
    validDays: 14,
    imageUrl: ASSETS.coffee,
  },
  {
    id: 'rew-2',
    merchantId: 'mer-2',
    merchantName: 'كافيه القلعة',
    title: 'قطعة كيك + لاتيه مجاناً',
    description: 'وجبة ضيافة كاملة تجمع قطعة كيك طازجة من اختيارك مع كوب لاتيه ساخن أو بارد.',
    category: 'مأكولات',
    pointsCost: 420,
    valueIqd: 9500,
    stockLeft: 26,
    validDays: 21,
    imageUrl: ASSETS.bakery,
  },
  {
    id: 'rew-3',
    merchantId: 'mer-3',
    merchantName: 'كافيه كورنيش شط العرب',
    title: 'خصم 5,000 د.ع على الطلب القادم',
    description: 'خصم مباشر يُطبّق فوراً على فاتورتك عند إظهار رمز QR للكاشير.',
    category: 'خصومات',
    pointsCost: 300,
    valueIqd: 5000,
    stockLeft: 120,
    validDays: 30,
    imageUrl: ASSETS.spa,
  },
  {
    id: 'rew-4',
    merchantId: 'mer-4',
    merchantName: 'كافيه الفرات',
    title: 'خصم 10,000 د.ع للجلسات العائلية',
    description: 'صالح للطلبات التي تتجاوز 25,000 د.ع في صالة كافيه الفرات بالنجف.',
    category: 'خصومات',
    pointsCost: 500,
    valueIqd: 10000,
    stockLeft: 64,
    validDays: 30,
  },
  {
    id: 'rew-5',
    merchantId: 'mer-3',
    merchantName: 'كافيه كورنيش شط العرب',
    title: 'ضيافة فطور لشخصين على الكورنيش',
    description: 'تشكيلة فطور صباحية متكاملة مع مشروبين ساخنين في فروع البصرة.',
    category: 'خدمات',
    pointsCost: 950,
    valueIqd: 22000,
    stockLeft: 18,
    validDays: 30,
    imageUrl: ASSETS.spa,
  },
  {
    id: 'rew-6',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    title: 'كيس بن مختص محمص 250 غرام',
    description: 'حبوب قهوة مختصة محمصة يومياً مع خيار الطحن حسب طريقتك المفضلة.',
    category: 'مشروبات',
    pointsCost: 700,
    valueIqd: 15000,
    stockLeft: 32,
    validDays: 20,
    imageUrl: ASSETS.coffee,
  },
];

export const INITIAL_VOUCHERS: ActiveVoucher[] = [
  {
    id: 'vch-1',
    rewardId: 'rew-1',
    merchantId: 'mer-1',
    title: 'قهوة مجانية ☕',
    merchantName: 'كافيه المنصور',
    imageUrl: ASSETS.coffee,
    code: 'WFR-7724-MNS',
    qrPayload: 'WAFR|VOUCHER|WFR-7724-MNS|MNS|250',
    pointsUsed: 250,
    createdAt: '2026-12-18 19:20',
    expiresAt: '2027-01-01',
    status: 'جاهز للاستخدام',
  },
  {
    id: 'vch-2',
    rewardId: 'rew-3',
    merchantId: 'mer-3',
    title: 'خصم 5,000 د.ع على الفاتورة 💸',
    merchantName: 'كافيه كورنيش شط العرب',
    imageUrl: ASSETS.discount,
    code: 'WFR-3190-BSR',
    qrPayload: 'WAFR|VOUCHER|WFR-3190-BSR|BSR|300',
    pointsUsed: 300,
    createdAt: '2026-12-14 14:05',
    expiresAt: '2027-01-13',
    status: 'جاهز للاستخدام',
  },
];

export const INITIAL_TRANSACTIONS: LoyaltyTransaction[] = [
  {
    id: 'tx-101',
    reference: 'WFR-98421',
    date: '2026-12-19',
    time: '12:42',
    customerId: 'cust-1',
    customerName: 'علي حسين',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    branch: 'فرع المنصور - بغداد',
    employeeName: 'محمد طارق',
    type: 'كسب نقاط',
    amountIqd: 12000,
    pointsDelta: 180,
    stampsDelta: 1,
    note: 'سبانش لاتيه بارد مع قطعة تشيز كيك',
  },
  {
    id: 'tx-102',
    reference: 'WFR-98418',
    date: '2026-12-18',
    time: '19:20',
    customerId: 'cust-1',
    customerName: 'علي حسين',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    branch: 'فرع الكرادة - بغداد',
    employeeName: 'أمير قاسم',
    type: 'استبدال مكافأة',
    pointsDelta: -250,
    note: 'إصدار قسيمة: قهوة مجانية',
  },
  {
    id: 'tx-103',
    reference: 'WFR-98409',
    date: '2026-12-17',
    time: '09:15',
    customerId: 'cust-2',
    customerName: 'زهراء جاسم',
    merchantId: 'mer-2',
    merchantName: 'كافيه القلعة',
    branch: 'فرع إمباير - أربيل',
    employeeName: 'ديلان آزاد',
    type: 'ختم جديد',
    amountIqd: 9500,
    pointsDelta: 114,
    stampsDelta: 1,
    note: 'طلب صباحي: كرواسون + لاتيه',
  },
  {
    id: 'tx-104',
    reference: 'WFR-98395',
    date: '2026-12-15',
    time: '21:04',
    customerId: 'cust-4',
    customerName: 'سجاد علاء',
    merchantId: 'mer-3',
    merchantName: 'كافيه كورنيش شط العرب',
    branch: 'فرع العشار - البصرة',
    employeeName: 'كاظم نوري',
    type: 'كسب نقاط',
    amountIqd: 28000,
    pointsDelta: 560,
    stampsDelta: 1,
    note: 'جلسة مسائية وطلبات ضيافة',
  },
  {
    id: 'tx-105',
    reference: 'WFR-98380',
    date: '2026-12-14',
    time: '14:05',
    customerId: 'cust-1',
    customerName: 'علي حسين',
    merchantId: 'mer-3',
    merchantName: 'كافيه كورنيش شط العرب',
    branch: 'فرع الجزائر - البصرة',
    employeeName: 'كاظم نوري',
    type: 'استبدال مكافأة',
    pointsDelta: -300,
    note: 'إصدار قسيمة: خصم 5,000 د.ع على الطلب القادم',
  },
  {
    id: 'tx-106',
    reference: 'WFR-98366',
    date: '2026-12-12',
    time: '17:50',
    customerId: 'cust-1',
    customerName: 'علي حسين',
    merchantId: 'mer-2',
    merchantName: 'كافيه القلعة',
    branch: 'فرع إمباير - أربيل',
    employeeName: 'ديلان آزاد',
    type: 'كسب نقاط',
    amountIqd: 18500,
    pointsDelta: 222,
    stampsDelta: 1,
    note: 'طلب كيك ومشروبات باردة',
  },
  {
    id: 'tx-107',
    reference: 'WFR-98341',
    date: '2026-12-10',
    time: '11:30',
    customerId: 'cust-3',
    customerName: 'مصطفى كريم',
    merchantId: 'mer-4',
    merchantName: 'كافيه الفرات',
    branch: 'فرع الروان - النجف',
    employeeName: 'حسين علي',
    type: 'مكافأة ترحيبية',
    pointsDelta: 200,
    note: 'أهلاً بك في عائلة وفر — تفعيل بطاقة الولاء',
  },
  {
    id: 'tx-108',
    reference: 'WFR-98319',
    date: '2026-12-08',
    time: '16:12',
    customerId: 'cust-5',
    customerName: 'مريم عباس',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    branch: 'فرع المنصور - بغداد',
    employeeName: 'محمد طارق',
    type: 'كسب نقاط',
    amountIqd: 15000,
    pointsDelta: 225,
    stampsDelta: 1,
    note: 'قهوة مختصة وحلويات',
  },
  {
    id: 'tx-109',
    reference: 'WFR-98290',
    date: '2026-12-05',
    time: '20:45',
    customerId: 'cust-1',
    customerName: 'علي حسين',
    merchantId: 'mer-4',
    merchantName: 'كافيه الفرات',
    branch: 'فرع الروان - النجف',
    employeeName: 'حسين علي',
    type: 'كسب نقاط',
    amountIqd: 22000,
    pointsDelta: 220,
    stampsDelta: 1,
    note: 'سهرة عائلية ومشروبات',
  },
  {
    id: 'tx-110',
    reference: 'WFR-98272',
    date: '2026-12-02',
    time: '08:25',
    customerId: 'cust-2',
    customerName: 'زهراء جاسم',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    branch: 'فرع الكرادة - بغداد',
    employeeName: 'أمير قاسم',
    type: 'تعديل يدوي',
    pointsDelta: 150,
    note: 'نقاط تقديرية لزبونة مميزة',
  },
];

export const INITIAL_CAMPAIGNS: MerchantCampaign[] = [
  {
    id: 'cmp-1',
    title: 'نقاط مضاعفة في عطلة نهاية الأسبوع',
    type: 'مضاعفة نقاط',
    multiplier: '2× نقاط',
    audience: 'جميع الزبائن النشطين',
    status: 'نشط',
    redemptions: 842,
    endDate: '2027-01-15',
  },
  {
    id: 'cmp-2',
    title: 'ختم إضافي لقهوة الصباح قبل 11 ص',
    type: 'ختم إضافي',
    multiplier: '+1 ختم صباحي',
    audience: 'أعضاء المستوى الذهبي والبلاتيني',
    status: 'نشط',
    redemptions: 419,
    endDate: '2027-01-31',
  },
  {
    id: 'cmp-3',
    title: 'عرض بداية السنة الجديدة في بغداد',
    type: 'قسيمة موسمية',
    multiplier: '300 نقطة هدية',
    audience: 'الزبائن الجدد',
    status: 'مجدول',
    redemptions: 0,
    endDate: '2027-02-10',
  },
];

export const INITIAL_MERCHANT_RULES: MerchantRules = {
  pointsPer1000Iqd: 15,
  doublePointsWeekend: true,
  stampSystemEnabled: true,
  welcomeBonusPoints: 200,
  minRedeemPoints: 250,
  autoTierUpgrade: true,
};

export const BRANCH_METRICS: BranchMetric[] = [
  {
    id: 'br-1',
    name: 'فرع المنصور',
    city: 'بغداد',
    visitsToday: 186,
    pointsIssued: 14820,
    redemptions: 34,
    manager: 'محمد طارق',
  },
  {
    id: 'br-2',
    name: 'فرع الكرادة',
    city: 'بغداد',
    visitsToday: 142,
    pointsIssued: 11290,
    redemptions: 27,
    manager: 'أمير قاسم',
  },
  {
    id: 'br-3',
    name: 'فرع إمباير',
    city: 'أربيل',
    visitsToday: 118,
    pointsIssued: 9450,
    redemptions: 21,
    manager: 'ديلان آزاد',
  },
  {
    id: 'br-4',
    name: 'فرع العشار',
    city: 'البصرة',
    visitsToday: 164,
    pointsIssued: 12960,
    redemptions: 29,
    manager: 'كاظم نوري',
  },
];

export const MERCHANT_DAILY_SERIES = [
  {label: 'السبت', issued: 12400, redeemed: 4200},
  {label: 'الأحد', issued: 10800, redeemed: 3800},
  {label: 'الإثنين', issued: 13200, redeemed: 4900},
  {label: 'الثلاثاء', issued: 15600, redeemed: 6100},
  {label: 'الأربعاء', issued: 17400, redeemed: 7200},
  {label: 'الخميس', issued: 21800, redeemed: 9400},
  {label: 'الجمعة', issued: 19500, redeemed: 8600},
];

export const ADMIN_MONTHLY_SERIES = [
  {label: 'تموز', transactions: 28400, merchants: 42, revenueIqd: 1850000},
  {label: 'آب', transactions: 31900, merchants: 54, revenueIqd: 2350000},
  {label: 'أيلول', transactions: 36200, merchants: 68, revenueIqd: 2980000},
  {label: 'تشرين 1', transactions: 41800, merchants: 83, revenueIqd: 3640000},
  {label: 'تشرين 2', transactions: 47500, merchants: 96, revenueIqd: 4290000},
  {label: 'كانون 1', transactions: 54200, merchants: 112, revenueIqd: 4950000},
];

export const TIER_BENEFITS = [
  {
    tier: 'فضي' as const,
    range: '0 - 2,999 نقطة',
    multiplier: '1.0×',
    perks: ['كسب النقاط والأختام في كل الأنشطة التجارية الشريكة', 'بطاقة محفظة رقمية ورمز QR فوري', 'عروض أسبوعية مختارة'],
  },
  {
    tier: 'ذهبي' as const,
    range: '3,000 - 9,999 نقطة',
    multiplier: '1.25×',
    perks: ['أولوية في عروض الأنشطة التجارية والمكافآت المحدودة', 'نقاط هدية في ذكرى انضمامك', 'تمديد صلاحية القسائم 15 يوماً إضافية'],
  },
  {
    tier: 'بلاتيني' as const,
    range: '10,000+ نقطة',
    multiplier: '1.5×',
    perks: ['مضاعفة النقاط في عطلة نهاية الأسبوع', 'أولوية الحجز بالجلسات المميزة', 'دعوات خاصة لإطلاق المشروبات الجديدة'],
  },
];

export const INITIAL_CLAIM_CODES: ClaimCode[] = [
  {
    id: 'cc-1',
    code: 'WFR-4821',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    rewardType: 'stamp',
    value: 1,
    status: 'متاح',
    createdAt: '2026-12-19 10:15',
  },
  {
    id: 'cc-2',
    code: 'KAF-9034',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    rewardType: 'points',
    value: 100,
    status: 'متاح',
    createdAt: '2026-12-19 10:15',
  },
  {
    id: 'cc-3',
    code: 'WFR-6150',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    rewardType: 'stamp',
    value: 1,
    status: 'متاح',
    createdAt: '2026-12-19 10:15',
  },
  {
    id: 'cc-4',
    code: 'KAF-7412',
    merchantId: 'mer-1',
    merchantName: 'كافيه المنصور',
    rewardType: 'points',
    value: 150,
    status: 'مستخدم',
    createdAt: '2026-12-18 16:40',
    usedByCustomerId: 'cust-1',
    usedByCustomerName: 'علي حسين',
    usedAt: '2026-12-18 18:12',
  },
  {
    id: 'cc-5',
    code: 'WFR-3309',
    merchantId: 'mer-2',
    merchantName: 'كافيه القلعة',
    rewardType: 'stamp',
    value: 1,
    status: 'مستخدم',
    createdAt: '2026-12-17 09:00',
    usedByCustomerId: 'cust-2',
    usedByCustomerName: 'زهراء جاسم',
    usedAt: '2026-12-17 11:25',
  },
  {
    id: 'cc-6',
    code: 'KAF-5528',
    merchantId: 'mer-2',
    merchantName: 'كافيه القلعة',
    rewardType: 'points',
    value: 100,
    status: 'متاح',
    createdAt: '2026-12-19 08:30',
  },
  {
    id: 'cc-7',
    code: 'WFR-8196',
    merchantId: 'mer-3',
    merchantName: 'كافيه كورنيش شط العرب',
    rewardType: 'points',
    value: 200,
    status: 'متاح',
    createdAt: '2026-12-19 09:45',
  },
];

export function formatIqd(amount: number): string {
  return `${amount.toLocaleString('en-US')} د.ع`;
}

export const VIP_BASE_PRICE_IQD = 75000;
export const VIP_EXTRA_BRANCH_PRICE_IQD = 25000;

export function calculateMonthlySubscriptionPrice(
  planId: Merchant['planId'],
  branchesCount?: number
): number {
  if (planId !== 'vip') return 0;
  const count = Math.max(1, Math.floor(Number(branchesCount) || 1));
  return VIP_BASE_PRICE_IQD + (count - 1) * VIP_EXTRA_BRANCH_PRICE_IQD;
}

export function formatMonthlyBillingLabel(
  planId: Merchant['planId'],
  branchesCount?: number
): string {
  if (planId !== 'vip') return 'مجاناً';
  const total = calculateMonthlySubscriptionPrice('vip', branchesCount);
  return `${total.toLocaleString('en-US')} د.ع / شهرياً`;
}

export function getPlanById(planId: Merchant['planId']): SubscriptionPlan {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId) ?? SUBSCRIPTION_PLANS[0];
}
