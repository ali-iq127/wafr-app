import {useMemo, useState} from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Coins,
  Loader2,
  LogOut,
  MapPin,
  Search,
  ShieldCheck,
  Store,
  Ticket,
  UserPlus,
  X,
} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {IRAQI_GOVERNORATES} from '../data/demoData';
import {normalizeIraqiGovernorate} from '../lib/supabaseDb';
import {SafeImage} from './SafeImage';
import {Merchant} from '../types/wafr';

function formatGovernorate(city?: string | null): string {
  const normalized = normalizeIraqiGovernorate(city);
  return normalized || '—';
}

interface CustomerBusinessesHubProps {
  onSelectBusiness: (merchant: Merchant) => void;
}

export function CustomerBusinessesHub({onSelectBusiness}: CustomerBusinessesHubProps) {
  const {
    customerAuthProfile,
    customerSignOut,
    merchants,
    getCustomerRecordForCafe,
    ensureCustomerRecordForCafe,
    getCustomerVouchersForCafe,
    customerMembershipsLoading,
    pushPermission,
    requestPushPermission,
    notify,
  } = useWafr();

  const [filter, setFilter] = useState<'all' | 'joined' | 'discover'>('all');
  const [selectedCity, setSelectedCity] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [joiningBusinessId, setJoiningBusinessId] = useState<string | null>(null);

  const handleJoinAndOpen = async (merchant: Merchant) => {
    if (joiningBusinessId) return;
    setJoiningBusinessId(merchant.id);
    try {
      const created = await ensureCustomerRecordForCafe(merchant.id);
      if (created) {
        notify(
          `تمت إضافة بطاقتك في ${merchant.name}`,
          'تم ربط البطاقة بحسابك الموحّد مع عزل نقاط هذا النشاط بالكامل',
          'success'
        );
        onSelectBusiness(merchant);
      } else {
        notify(
          `تعذرت إضافة بطاقة ${merchant.name}`,
          'يرجى المحاولة مرة أخرى.',
          'warning'
        );
      }
    } catch (err) {
      console.error('[WAFR Hub] Failed to join business:', err);
      notify(
        `تعذرت إضافة بطاقة ${merchant.name}`,
        'يرجى المحاولة مرة أخرى.',
        'warning'
      );
    } finally {
      setJoiningBusinessId(null);
    }
  };

  const activeMerchants = useMemo(
    () => merchants.filter((m) => m.status === 'نشط'),
    [merchants]
  );

  const enrichedBusinesses = useMemo(() => {
    return activeMerchants.map((merchant) => {
      const record = getCustomerRecordForCafe(merchant.id);
      const readyVouchersCount = getCustomerVouchersForCafe(merchant.id).filter(
        (v) => v.status === 'جاهز للاستخدام'
      ).length;
      return {
        merchant,
        isJoined: Boolean(record),
        points: record?.points ?? 0,
        readyVouchersCount,
      };
    });
  }, [activeMerchants, getCustomerRecordForCafe, getCustomerVouchersForCafe]);

  const joinedCount = enrichedBusinesses.filter((b) => b.isJoined).length;
  const discoverCount = enrichedBusinesses.length - joinedCount;
  const totalReadyVouchers = enrichedBusinesses.reduce((sum, b) => sum + b.readyVouchersCount, 0);

  const cityCounts = useMemo(() => {
    const counts = new Map<string, number>();
    IRAQI_GOVERNORATES.forEach((gov) => counts.set(gov, 0));
    activeMerchants.forEach((m) => {
      const gov = normalizeIraqiGovernorate(m.city);
      if (!gov) return;
      counts.set(gov, (counts.get(gov) || 0) + 1);
    });
    return counts;
  }, [activeMerchants]);

  const matchesSearch = (merchant: Merchant, q: string) => {
    if (!q) return true;
    const gov = normalizeIraqiGovernorate(merchant.city).toLowerCase();
    return (
      merchant.name.toLowerCase().includes(q) ||
      gov.includes(q) ||
      merchant.category.toLowerCase().includes(q)
    );
  };

  const matchesSelectedCity = (merchant: Merchant) => {
    if (selectedCity === 'ALL') return true;
    return normalizeIraqiGovernorate(merchant.city) === selectedCity;
  };

  // Both joined ("أنشطتي التجارية") and other businesses respect the selected governorate filter + search query
  const joinedBusinesses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedBusinesses
      .filter((item) => item.isJoined && matchesSelectedCity(item.merchant) && matchesSearch(item.merchant, q))
      .sort((a, b) => b.points - a.points);
  }, [enrichedBusinesses, search, selectedCity]);

  const otherBusinesses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedBusinesses
      .filter((item) => !item.isJoined && matchesSelectedCity(item.merchant) && matchesSearch(item.merchant, q))
      .sort((a, b) => a.merchant.name.localeCompare(b.merchant.name, 'ar'));
  }, [enrichedBusinesses, search, selectedCity]);

  const showJoinedSection =
    (filter === 'all' && (joinedBusinesses.length > 0 || selectedCity !== 'ALL')) ||
    (filter === 'joined' && (joinedBusinesses.length > 0 || selectedCity !== 'ALL'));
  const showOtherSection = filter === 'all' || filter === 'discover';
  const hasAnyVisible = showJoinedSection || (showOtherSection && otherBusinesses.length > 0);

  const renderBusinessCard = ({
    merchant,
    isJoined,
    points,
    readyVouchersCount,
  }: (typeof enrichedBusinesses)[number]) => {
    const isJoiningThis = joiningBusinessId === merchant.id;
    return (
      <article
        key={merchant.id}
        className="group text-right bg-white rounded-2xl border border-slate-200 hover:border-[#1D63ED] hover:shadow-md transition-all p-5 flex flex-col justify-between gap-4"
      >
        {/* Top row: Image, Business Name, City */}
        <div className="flex items-start gap-3.5 w-full">
          <div className="w-14 h-14 rounded-2xl overflow-hidden border border-slate-200 bg-[#071022] shrink-0">
            <SafeImage
              src={merchant.rewardImageUrl}
              alt={merchant.name}
              fallbackIcon="gift"
              compact
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-[#071022] group-hover:text-[#1D63ED] transition-colors truncate">
                {merchant.name}
              </h3>
              <span
                className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                  isJoined
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-[#F4F7FB] text-slate-600'
                }`}
              >
                {isJoined ? 'بطاقة مفعّلة' : 'غير مضاف'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-semibold text-[#071022] bg-[#F4F7FB] px-2 py-0.5 rounded-lg">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-[#1D63ED]" />
                <span>{formatGovernorate(merchant.city)}</span>
              </span>
              <span className="truncate text-slate-500">{merchant.category}</span>
            </div>
          </div>
        </div>

        {/* Isolated Balance & Ready Vouchers */}
        <div className="grid grid-cols-2 gap-2.5 w-full">
          <div className="rounded-xl bg-[#F4F7FB] px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
              <Coins className="w-3.5 h-3.5 text-[#1D63ED]" />
              <span>نقاطك هنا</span>
            </p>
            <p className="text-lg font-bold text-[#071022] tabular-nums mt-0.5">
              {points.toLocaleString('en-US')}{' '}
              <span className="text-[11px] font-normal text-slate-500">نقطة</span>
            </p>
          </div>

          <div className="rounded-xl bg-[#EEF4FF]/70 px-3.5 py-2.5">
            <p className="text-[11px] text-slate-600 inline-flex items-center gap-1">
              <Ticket className="w-3.5 h-3.5 text-[#1D63ED]" />
              <span>قسائم جاهزة</span>
            </p>
            <p className="text-lg font-bold text-[#1D63ED] tabular-nums mt-0.5">
              {readyVouchersCount}{' '}
              <span className="text-[11px] font-normal text-slate-500">
                {readyVouchersCount === 1 ? 'قسيمة' : 'قسائم'}
              </span>
            </p>
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs w-full">
          <span className="text-slate-500 truncate">
            نسبة المكافأة:{' '}
            <strong className="text-[#071022]">{merchant.rewardRatePercent}%</strong>
          </span>

          {isJoined ? (
            <button
              type="button"
              onClick={() => onSelectBusiness(merchant)}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#071022] hover:bg-[#12264d] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>فتح المحفظة</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isJoiningThis || Boolean(joiningBusinessId)}
              onClick={() => void handleJoinAndOpen(merchant)}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              {isJoiningThis ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>جارٍ الإضافة...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>انضمام / إضافة بطاقة</span>
                </>
              )}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Unified Customer Header */}
      <section className="rounded-3xl bg-gradient-to-br from-[#060E1F] via-[#0C1F45] to-[#1D4ED8] text-white p-6 sm:p-8 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-200">
              <ShieldCheck className="w-4 h-4 text-[#93C5FD]" />
              <span>حساب الزبون الموحّد</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold leading-snug truncate">
              بطاقاتي والأنشطة التجارية
            </h2>
            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
              أهلاً بك يا <strong>{customerAuthProfile?.fullName || 'زبون وفر'}</strong>
              {customerAuthProfile?.displayIdentifier ? (
                <>
                  {' '}
                  · <span dir="ltr" className="font-mono text-blue-100">{customerAuthProfile.displayIdentifier}</span>
                </>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void customerSignOut()}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 gap-3 mt-6 pt-6 border-t border-white/15">
          <div className="rounded-2xl bg-white/10 p-3.5 sm:p-4">
            <p className="text-[11px] sm:text-xs text-blue-100/80">الأنشطة المتاحة</p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1">
              {activeMerchants.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5 sm:p-4">
            <p className="text-[11px] sm:text-xs text-blue-100/80">أنشطتي التجارية</p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1">{joinedCount}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3.5 sm:p-4">
            <p className="text-[11px] sm:text-xs text-blue-100/80">قسائم جاهزة</p>
            <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1 text-[#93C5FD]">
              {totalReadyVouchers}
            </p>
          </div>
        </div>
      </section>

      {/* Isolation Info & Notifications Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 px-5 py-4 flex items-start gap-3">
          <span className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#1D63ED] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4.5 h-4.5" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#071022]">
              نقاطك ومكافآتك معزولة تماماً لكل نشاط تجاري
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              اضغط على أي نشاط تجاري لفتح محفظته الخاصة ورؤية نقاطه، أختامه، مكافآته، قسائمه، وسجل
              عملياته بشكل مستقل.
            </p>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                pushPermission === 'granted'
                  ? 'bg-emerald-50 text-emerald-700'
                  : pushPermission === 'denied'
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-[#F4F7FB] text-[#1D63ED]'
              }`}
            >
              {pushPermission === 'denied' ? (
                <BellOff className="w-4 h-4" />
              ) : (
                <Bell className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#071022] truncate">إشعارات العروض</p>
              <p className="text-[11px] text-slate-500 truncate">
                {pushPermission === 'granted'
                  ? 'مفعّلة الآن'
                  : pushPermission === 'denied'
                    ? 'مرفوضة من المتصفح'
                    : 'غير مفعّلة بعد'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void requestPushPermission()}
            disabled={pushPermission === 'granted' || pushPermission === 'unsupported'}
            className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              pushPermission === 'granted'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                : pushPermission === 'unsupported'
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-[#1D63ED] hover:bg-[#2E73F7] text-white cursor-pointer'
            }`}
          >
            {pushPermission === 'granted' ? 'مفعّلة' : 'تفعيل'}
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200 w-fit">
          {[
            {id: 'all' as const, label: `الكل (${activeMerchants.length})`},
            {id: 'joined' as const, label: `أنشطتي التجارية (${joinedCount})`},
            {id: 'discover' as const, label: `أنشطة أخرى (${discoverCount})`},
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[#071022] text-white'
                  : 'text-slate-600 hover:text-[#071022]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم النشاط التجاري أو المحافظة..."
            className="w-full h-11 pr-10 pl-4 rounded-xl bg-white border border-slate-200 focus:border-[#1D63ED] focus:outline-none text-xs"
          />
        </div>
      </div>

      {/* Iraq 18-Governorates Filter Bar */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#EEF4FF] text-[#1D63ED] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-bold text-[#071022]">فلترة حسب المحافظة</h3>
              <p className="text-[11px] text-slate-500 truncate">
                {selectedCity === 'ALL'
                  ? `عرض الأنشطة من جميع المحافظات (${activeMerchants.length})`
                  : `المحافظة المختارة: ${selectedCity} · يعرض الأنشطة في هذه المحافظة فقط`}
              </p>
            </div>
          </div>

          {selectedCity !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedCity('ALL')}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>مسح الفلترة</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCity('ALL')}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              selectedCity === 'ALL'
                ? 'bg-[#071022] border-[#071022] text-white'
                : 'bg-[#F8FAFC] hover:bg-[#EEF4FF] border-slate-200 text-[#071022]'
            }`}
          >
            <span>الكل / بدون فلترة</span>
            <span
              className={`text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                selectedCity === 'ALL'
                  ? 'bg-white/15 text-white'
                  : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {activeMerchants.length}
            </span>
          </button>

          {IRAQI_GOVERNORATES.map((gov) => {
            const count = cityCounts.get(gov) || 0;
            const isSelected = selectedCity === gov;
            const isEmpty = count === 0;
            return (
              <button
                key={gov}
                type="button"
                disabled={isEmpty && !isSelected}
                onClick={() => setSelectedCity(gov)}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#1D63ED] border-[#1D63ED] text-white font-bold cursor-pointer'
                    : isEmpty
                      ? 'bg-slate-50 border-slate-100 text-slate-400 cursor-not-allowed opacity-75'
                      : 'bg-white hover:bg-[#EEF4FF] hover:border-[#1D63ED]/40 border-slate-200 text-[#071022] cursor-pointer'
                }`}
              >
                <span>{gov}</span>
                <span
                  className={`text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : isEmpty
                        ? 'bg-slate-100 text-slate-400'
                        : 'bg-[#EEF4FF] text-[#1D63ED]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Businesses Sections */}
      {!hasAnyVisible ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <Store className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-[#071022]">
            {customerMembershipsLoading && filter === 'joined'
              ? 'جارٍ استرجاع أنشطتك التجارية...'
              : selectedCity !== 'ALL' && filter !== 'joined'
                ? `لا توجد أنشطة تجارية متاحة في محافظة ${selectedCity} حالياً`
                : 'لا توجد أنشطة تجارية مطابقة'}
          </p>
          <p className="text-xs text-slate-500">
            {customerMembershipsLoading && filter === 'joined'
              ? 'لحظات ونعرض لك جميع بطاقاتك المفعّلة وأرصدة نقاطك.'
              : filter === 'joined' && joinedCount === 0
                ? 'لم تنضم إلى أي نشاط تجاري بعد. يمكنك تصفح الأنشطة المتاحة وإضافة بطاقتك بضغطة واحدة.'
                : selectedCity !== 'ALL'
                  ? 'اضغط «مسح الفلترة» لعرض الأنشطة التجارية من جميع المحافظات.'
                  : 'جرّب تغيير عبارة البحث أو التبديل إلى تبويب «الكل».'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {selectedCity !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedCity('ALL')}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>مسح الفلترة</span>
              </button>
            )}
            {filter === 'joined' && joinedCount === 0 && activeMerchants.length > 0 && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <span>تصفح الأنشطة المتاحة ({activeMerchants.length})</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {showJoinedSection && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#071022]">أنشطتي التجارية</h3>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full tabular-nums">
                  {joinedBusinesses.length}{' '}
                  {joinedBusinesses.length === 1 ? 'بطاقة مفعّلة' : 'بطاقات مفعّلة'}
                </span>
              </div>
              {joinedBusinesses.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-8 text-center space-y-2.5">
                  <p className="text-xs sm:text-sm font-semibold text-[#071022]">
                    لا توجد بطاقات مفعّلة في هذه المحافظة
                  </p>
                  {selectedCity !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCity('ALL')}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#1D63ED] text-xs font-bold transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>مسح الفلترة</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {joinedBusinesses.map(renderBusinessCard)}
                </div>
              )}
            </section>
          )}

          {showOtherSection && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#071022]">
                  {showJoinedSection && filter === 'all'
                    ? selectedCity === 'ALL'
                      ? 'أنشطة أخرى متاحة'
                      : `أنشطة أخرى متاحة في ${selectedCity}`
                    : selectedCity === 'ALL'
                      ? 'الأنشطة التجارية المتاحة'
                      : `الأنشطة التجارية في ${selectedCity}`}
                </h3>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {otherBusinesses.length} نشاط
                </span>
              </div>

              {otherBusinesses.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-8 text-center space-y-2.5">
                  <p className="text-xs sm:text-sm font-semibold text-[#071022]">
                    {selectedCity !== 'ALL'
                      ? `لا توجد أنشطة أخرى متاحة في ${selectedCity} حالياً`
                      : 'لا توجد أنشطة أخرى مطابقة للبحث'}
                  </p>
                  {selectedCity !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCity('ALL')}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#EEF4FF] hover:bg-[#DCE8FF] text-[#1D63ED] text-xs font-bold transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>مسح الفلترة</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {otherBusinesses.map(renderBusinessCard)}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
