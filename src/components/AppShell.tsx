import React, {useEffect, useRef, useState} from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  CreditCard,
  Gift,
  Home,
  Info,
  LogIn,
  LogOut,
  Menu,
  QrCode,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Store,
  Wallet,
  X,
  AlertTriangle,
  Bell,
} from 'lucide-react';
import {AppRoute} from '../types/wafr';
import {useWafr} from '../context/WafrContext';
import {BrandMark} from './BrandMark';
import {SafeImage} from './SafeImage';
import {QrMismatchConfirmModal} from './QrMismatchConfirmModal';
import {NotificationToggleCard} from './NotificationToggleCard';

interface NavItem {
  id: AppRoute;
  label: string;
  shortLabel: string;
  group: 'portals' | 'features';
  icon: React.ComponentType<{className?: string; strokeWidth?: number}>;
}

export const APP_NAV_ITEMS: NavItem[] = [
  {id: 'customer', label: 'المحفظة والعميل', shortLabel: 'المحفظة', group: 'portals', icon: Wallet},
  {id: 'merchant', label: 'لوحة التاجر', shortLabel: 'التاجر', group: 'portals', icon: Store},
  {id: 'employee', label: 'بوابة الموظف', shortLabel: 'الموظف', group: 'portals', icon: ScanLine},
  {id: 'admin', label: 'إدارة المنصة', shortLabel: 'الإدارة', group: 'portals', icon: ShieldCheck},
  {id: 'stamps', label: 'النقاط والأختام', shortLabel: 'الأختام', group: 'features', icon: Award},
  {id: 'rewards', label: 'المكافآت و QR', shortLabel: 'QR', group: 'features', icon: Gift},
  {id: 'transactions', label: 'سجل العمليات', shortLabel: 'السجل', group: 'features', icon: Clock},
];

const ROUTE_TITLES: Record<AppRoute, string> = {
  landing: 'الرئيسية',
  customer: 'محفظة العميل الرقمية',
  merchant: 'لوحة تحكم التاجر',
  employee: 'بوابة الموظف ونقاط البيع',
  admin: 'إدارة المنصة والشركاء',
  stamps: 'نظام النقاط والأختام',
  rewards: 'المكافآت ورمز QR',
  transactions: 'سجل العمليات والمعاملات',
};

export function AppShell({children}: {children: React.ReactNode}) {
  const {
    route,
    setRoute,
    authUserProfile,
    customerAuthProfile,
    selectedCustomerCafeId,
    setSelectedCustomerCafeId,
    signOut,
    customerSignOut,
    activeCustomer,
    merchants,
    toast,
    dismissToast,
    pushBanner,
    dismissPushBanner,
    openBirthdayGiftFromPush,
    resetDemoData,
  } = useWafr();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSwipingUp, setIsSwipingUp] = useState(false);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartAtHandleRef = useRef(false);
  const drawerScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const closeDrawer = () => setMobileMenuOpen(false);
    window.addEventListener('wafr:qr-modal-open', closeDrawer);
    return () => window.removeEventListener('wafr:qr-modal-open', closeDrawer);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleDrawerTouchStart = (e: React.TouchEvent<HTMLDivElement>, fromHandle = false) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
    touchStartAtHandleRef.current = fromHandle;
    setIsSwipingUp(false);
  };

  const handleDrawerTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const currentY = e.touches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = currentY - touchStartYRef.current;
    const el = drawerScrollRef.current;
    const atBottom = el ? el.scrollTop + el.clientHeight >= el.scrollHeight - 4 : true;
    if (deltaY < -14 && (touchStartAtHandleRef.current || atBottom)) {
      setIsSwipingUp(true);
    } else if (deltaY > 6) {
      setIsSwipingUp(false);
    }
  };

  const handleDrawerTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = endY - touchStartYRef.current;
    const el = drawerScrollRef.current;
    const atBottom = el ? el.scrollTop + el.clientHeight >= el.scrollHeight - 4 : true;
    if (deltaY < -48 && (touchStartAtHandleRef.current || atBottom)) {
      setMobileMenuOpen(false);
    }
    touchStartYRef.current = null;
    touchStartAtHandleRef.current = false;
    setIsSwipingUp(false);
  };

  const selectedBusinessName = selectedCustomerCafeId
    ? merchants.find((m) => m.id === selectedCustomerCafeId)?.name
    : undefined;

  const role = authUserProfile?.role;
  const isStaffOrOwner = role === 'owner' || role === 'staff';
  const isAdmin = role === 'admin';

  // Strictly scope navigation items to the user's real role (no public role switcher)
  const visibleNavItems = APP_NAV_ITEMS.filter((item) => {
    if (isAdmin) {
      return (
        item.id === 'admin' ||
        item.id === 'merchant' ||
        item.id === 'employee' ||
        item.id === 'transactions'
      );
    }
    if (role === 'owner') {
      return item.id === 'merchant' || item.id === 'transactions';
    }
    if (role === 'staff') {
      return item.id === 'employee';
    }
    // Unauthenticated public visitor: customer-facing wallet & features only
    return (
      item.id === 'customer' ||
      item.id === 'stamps' ||
      item.id === 'rewards' ||
      item.id === 'transactions'
    );
  });

  const portals = visibleNavItems.filter((i) => i.group === 'portals');
  const features = visibleNavItems.filter((i) => i.group === 'features');

  const mobileTabs: NavItem[] = isAdmin || isStaffOrOwner
    ? visibleNavItems.slice(0, 4)
    : [
        APP_NAV_ITEMS[0], // customer
        APP_NAV_ITEMS[4], // stamps
        APP_NAV_ITEMS[5], // rewards
        APP_NAV_ITEMS[6], // transactions
      ];

  const roleLabel =
    role === 'admin'
      ? 'المدير العام'
      : role === 'owner'
        ? 'صاحب النشاط التجاري'
        : role === 'staff'
          ? 'موظف / كاشير'
          : '';

  const handleNavigate = (target: AppRoute) => {
    setRoute(target);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#0A162E] flex">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-[#071022] text-white sticky top-0 h-screen border-l border-white/10">
        <div className="h-16 px-6 flex items-center justify-between border-b border-white/10">
          <BrandMark tone="light" onClick={() => handleNavigate('landing')} />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="التنقل الرئيسي">
          {portals.length > 0 && (
            <div>
              <p className="px-3 mb-2 text-[11px] font-medium text-slate-400">
                {authUserProfile ? 'لوحة العمل' : 'المحفظة'}
              </p>
              <ul className="space-y-1">
                {portals.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#1D63ED] text-white'
                            : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {features.length > 0 && (
            <div>
              <p className="px-3 mb-2 text-[11px] font-medium text-slate-400">الأنظمة والأدوات</p>
              <ul className="space-y-1">
                {features.map((item) => {
                  const Icon = item.icon;
                  const active = route === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#1D63ED] text-white'
                            : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.8} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </nav>

        {/* Quiet sidebar footer actions */}
        <div className="p-3 border-t border-white/10 space-y-1.5">
          {authUserProfile && (
            <div className="px-3 py-2 rounded-lg bg-white/[0.05] mb-1">
              <p className="text-[11px] font-semibold text-white truncate">
                {authUserProfile.fullName || roleLabel}
              </p>
              {authUserProfile.email && (
                <p className="text-[11px] text-slate-400 truncate" dir="ltr">
                  {authUserProfile.email}
                </p>
              )}
              <p className="text-[10px] text-[#7EA9FB] mt-0.5">{roleLabel}</p>
            </div>
          )}

          {!authUserProfile && customerAuthProfile && (
            <div className="px-3 py-2 rounded-lg bg-white/[0.05] mb-1">
              <p className="text-[11px] font-semibold text-white truncate">
                {customerAuthProfile.fullName}
              </p>
              <p className="text-[11px] text-slate-400 truncate" dir="ltr">
                {customerAuthProfile.displayIdentifier}
              </p>
              <p className="text-[10px] text-[#7EA9FB] mt-0.5">حساب الزبون الموحّد</p>
            </div>
          )}

          <NotificationToggleCard tone="dark" />

          <button
            type="button"
            onClick={() => handleNavigate('landing')}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4 shrink-0" strokeWidth={1.7} />
            <span>العودة للصفحة التعريفية</span>
          </button>

          {authUserProfile ? (
            <>
              {isAdmin && (
                <button
                  type="button"
                  onClick={resetDemoData}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                  <span>تحديث البيانات</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                <span>تسجيل الخروج</span>
              </button>
            </>
          ) : customerAuthProfile ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomerCafeId(null);
                  handleNavigate('customer');
                }}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Store className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span>الأنشطة التجارية</span>
              </button>
              <button
                type="button"
                onClick={() => void customerSignOut()}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                <span>تسجيل الخروج</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleNavigate('merchant')}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-semibold text-[#7EA9FB] hover:text-white hover:bg-[#1D63ED]/25 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4 shrink-0" strokeWidth={1.8} />
              <span>دخول الإدارة والأعمال</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact sticky header (56px height) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden shrink-0">
              <BrandMark tone="dark" onClick={() => handleNavigate('landing')} />
            </div>
            <div className="hidden lg:flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400">مساحة العمل</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-[#071022] truncate">{ROUTE_TITLES[route]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!authUserProfile && customerAuthProfile ? (
              <>
                {selectedCustomerCafeId ? (
                  <button
                    type="button"
                    onClick={() => handleNavigate('rewards')}
                    className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200/70 text-[#071022] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-[#1D63ED]" strokeWidth={2} />
                    {selectedBusinessName && (
                      <span className="text-slate-500 max-w-[110px] truncate">
                        {selectedBusinessName}:
                      </span>
                    )}
                    <span className="tabular-nums font-semibold">
                      {activeCustomer.points.toLocaleString('en-US')}
                    </span>
                    <span className="text-slate-500">نقطة</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNavigate('customer')}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200/70 text-[#071022] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Store className="w-3.5 h-3.5 text-[#1D63ED]" strokeWidth={2} />
                    <span>بطاقاتي والأنشطة التجارية</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void customerSignOut()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-[#071022] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" strokeWidth={2} />
                  <span className="hidden sm:inline">تسجيل الخروج</span>
                </button>
              </>
            ) : !authUserProfile ? (
              <button
                type="button"
                onClick={() => handleNavigate('customer')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <QrCode className="w-3.5 h-3.5" strokeWidth={2} />
                <span>دخول المحفظة</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-[#071022] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={2} />
                <span>تسجيل الخروج</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-[#071022] hover:bg-slate-100 cursor-pointer shrink-0"
              aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" strokeWidth={1.8} />
              ) : (
                <Menu className="w-5 h-5" strokeWidth={1.8} />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable page body */}
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-7 pb-[calc(8.5rem+env(safe-area-inset-bottom))] lg:pb-10">
          <div key={route} className="animate-page-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (lifted above bottom-right floating host badges with safe-area support) */}
      <nav
        className="lg:hidden fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] inset-x-3 z-30 h-14 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-lg shadow-[#071022]/10 grid grid-cols-5 items-center overflow-hidden"
        aria-label="شريط التنقل السفلي"
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center h-full gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                active ? 'text-[#1D63ED]' : 'text-slate-500 hover:text-[#071022]'
              }`}
            >
              <Icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.2 : 1.7} />
              <span className="truncate max-w-[64px]">{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center h-full gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
            route === 'merchant' || route === 'employee' || route === 'admin'
              ? 'text-[#1D63ED]'
              : 'text-slate-500 hover:text-[#071022]'
          }`}
        >
          <Menu className="w-[19px] h-[19px]" strokeWidth={1.7} />
          <span>القائمة</span>
        </button>
      </nav>

      {/* Mobile Navigation Top Drawer (slides down from top on open, slides up on close) */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-250 ease-out ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!mobileMenuOpen}
      >
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-[#040914]/60 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        />

        {/* Top Drawer Panel */}
        <div
          ref={drawerScrollRef}
          role="dialog"
          aria-modal="true"
          aria-label="قائمة التنقل"
          onTouchStart={(e) => handleDrawerTouchStart(e, false)}
          onTouchMove={handleDrawerTouchMove}
          onTouchEnd={handleDrawerTouchEnd}
          onTouchCancel={() => {
            touchStartYRef.current = null;
            setIsSwipingUp(false);
          }}
          className={`relative top-0 inset-x-0 w-full bg-[#071022] text-white rounded-b-2xl shadow-2xl border-b border-white/10 max-h-[82dvh] overflow-y-auto px-5 pt-4 pb-3 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
            mobileMenuOpen
              ? isSwipingUp
                ? '-translate-y-4'
                : 'translate-y-0'
              : '-translate-y-full'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Drawer Header: WAFR | وفر logo + Close (X) */}
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-white/10">
            <BrandMark tone="light" onClick={() => handleNavigate('landing')} />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
              aria-label="إغلاق القائمة"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-4">
            {portals.length > 0 && (
              <div>
                <p className="text-[11px] text-slate-400 mb-2 px-1">
                  {authUserProfile ? 'لوحة العمل' : 'المحفظة'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {portals.map((item) => {
                    const Icon = item.icon;
                    const active = route === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`flex items-center gap-2.5 p-3 rounded-xl text-sm font-medium text-right transition-colors cursor-pointer min-h-[48px] ${
                          active
                            ? 'bg-[#1D63ED] text-white'
                            : 'bg-white/[0.06] hover:bg-white/[0.1] text-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {features.length > 0 && (
              <div>
                <p className="text-[11px] text-slate-400 mb-2 px-1">الأنظمة والأدوات</p>
                <div className="space-y-1.5">
                  {features.map((item) => {
                    const Icon = item.icon;
                    const active = route === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`w-full flex items-center gap-3 p-3 rounded-xl text-sm font-medium transition-colors cursor-pointer min-h-[46px] ${
                          active
                            ? 'bg-[#1D63ED] text-white'
                            : 'bg-white/[0.04] hover:bg-white/[0.09] text-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Drawer Footer: Home & Logout neatly inside top drawer */}
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              {(authUserProfile || customerAuthProfile) && (
                <div className="px-3 py-2 rounded-xl bg-white/[0.05] flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-white truncate">
                    {authUserProfile
                      ? authUserProfile.fullName || roleLabel
                      : customerAuthProfile?.fullName}
                  </span>
                  <span className="text-[#7EA9FB] shrink-0">
                    {authUserProfile ? roleLabel : 'حساب الزبون الموحّد'}
                  </span>
                </div>
              )}

              <NotificationToggleCard tone="dark" />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleNavigate('landing')}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors cursor-pointer min-h-[44px]"
                >
                  <Home className="w-4 h-4 shrink-0" />
                  <span>الصفحة الرئيسية</span>
                </button>
                {authUserProfile ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void signOut();
                    }}
                    className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/20 text-xs font-semibold text-rose-200 transition-colors cursor-pointer min-h-[44px]"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>تسجيل الخروج</span>
                  </button>
                ) : customerAuthProfile ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void customerSignOut();
                    }}
                    className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/20 text-xs font-semibold text-rose-200 transition-colors cursor-pointer min-h-[44px]"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>تسجيل الخروج</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNavigate('merchant')}
                    className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-[#1D63ED]/25 hover:bg-[#1D63ED]/35 text-xs font-semibold text-blue-200 transition-colors cursor-pointer min-h-[44px]"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>دخول الأعمال</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Bottom swipe-up handle */}
          <div
            className="pt-3 pb-1 flex items-center justify-center cursor-grab active:cursor-grabbing"
            onTouchStart={(e) => {
              e.stopPropagation();
              handleDrawerTouchStart(e, true);
            }}
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          >
            <div className="w-11 h-1.5 bg-white/25 rounded-full" />
          </div>
        </div>
      </div>

      {/* Floating Mobile-Style Push Notification Banner (Fallback / Preview) */}
      {pushBanner && (
        <div
          className="fixed top-3 sm:top-5 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[440px] z-[60] animate-push-banner no-print"
          role="alertdialog"
          aria-live="assertive"
          aria-label={pushBanner.title}
        >
          <div className="rounded-2xl bg-[#071022]/95 backdrop-blur-xl text-white border border-white/20 shadow-2xl p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-12 h-12 rounded-xl overflow-hidden border border-white/20 bg-[#0F244A] shrink-0">
                <SafeImage
                  src={pushBanner.imageUrl}
                  alt={pushBanner.giftLabel}
                  fallbackIcon="gift"
                  compact
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#7EA9FB]">
                    <Bell className="w-3.5 h-3.5" />
                    <span>WAFR | وفر</span>
                  </span>
                  <span className="text-slate-400">الآن</span>
                </div>
                <p className="text-sm font-bold leading-snug">{pushBanner.title}</p>
                <p className="text-xs text-slate-200 leading-relaxed">{pushBanner.body}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  openBirthdayGiftFromPush(pushBanner.merchantId, pushBanner.customerId)
                }
                className="flex-1 h-9 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#071022] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Gift className="w-3.5 h-3.5" />
                <span>استلام الهدية</span>
              </button>
              <button
                type="button"
                onClick={dismissPushBanner}
                className="h-9 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          className="fixed bottom-[calc(8.25rem+env(safe-area-inset-bottom))] lg:bottom-6 left-4 right-4 sm:left-6 sm:right-auto sm:w-96 z-50 animate-modal-enter"
          role="status"
          aria-live="polite"
        >
          <div className="bg-[#071022] text-white rounded-xl p-4 shadow-xl border border-white/15 flex items-start gap-3">
            {toast.tone === 'success' && (
              <CheckCircle2 className="w-5 h-5 text-[#5B92FA] shrink-0 mt-0.5" />
            )}
            {toast.tone === 'info' && <Info className="w-5 h-5 text-[#5B92FA] shrink-0 mt-0.5" />}
            {toast.tone === 'warning' && (
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold leading-snug">{toast.title}</p>
              {toast.detail && (
                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{toast.detail}</p>
              )}
            </div>
            <button
              type="button"
              onClick={dismissToast}
              className="text-slate-400 hover:text-white cursor-pointer shrink-0"
              aria-label="إغلاق التنبيه"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
      <QrMismatchConfirmModal />
    </div>
  );
}
