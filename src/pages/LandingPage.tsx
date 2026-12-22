import React, {useState} from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Menu,
  QrCode,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import {BrandMark} from '../components/BrandMark';
import {SafeImage} from '../components/SafeImage';
import {ASSETS, SUBSCRIPTION_PLANS} from '../data/demoData';
import {useWafr} from '../context/WafrContext';
import {AppRoute} from '../types/wafr';

const PORTAL_CARDS: {
  route: AppRoute;
  index: string;
  title: string;
  desc: string;
  action: string;
  icon: React.ComponentType<{className?: string; strokeWidth?: number}>;
}[] = [
  {
    route: 'customer',
    index: '01',
    title: 'محفظة العميل',
    desc: 'بطاقة ولاء رقمية موحّدة مع رصيد النقاط، الأختام، ورمز QR فوري للاستبدال عند الدفع.',
    action: 'استعراض المحفظة',
    icon: Wallet,
  },
  {
    route: 'merchant',
    index: '02',
    title: 'دخول الإدارة والأعمال',
    desc: 'بوابة محمية لأصحاب الأنشطة التجارية والموظفين والمدير العام لإدارة الولاء والفروع.',
    action: 'تسجيل الدخول',
    icon: ShieldCheck,
  },
];

const CASE_STUDIES = [
  {
    name: 'كافيه المنصور',
    city: 'بغداد · 3 فروع · باقة برو',
    metric: '+42% تكرار الزيارات خلال 90 يوماً',
    summary:
      'استبدال الكارت الورقي ببطاقة أختام رقمية سريعة رفع عودة الزبائن اليوميين وخفّض وقت المسح عند الكاشير.',
    image: ASSETS.coffee,
  },
  {
    name: 'كافيه القلعة',
    city: 'أربيل · فرع واحد · الباقة الأساسية',
    metric: '+31% زيادة في طلبات الصباح',
    summary:
      'ربط حملة الختم الإضافي للقهوة والكيك قبل الظهر حوّل الزبائن العابرين إلى مشتركين دائمين في المحفظة.',
    image: ASSETS.bakery,
  },
  {
    name: 'كافيه كورنيش شط العرب',
    city: 'البصرة · 5 فروع · باقة VIP',
    metric: '92% معدل استبدال المكافآت',
    summary:
      'استخدام النقاط المتدرجة وقسائم خصم 5,000 د.ع عزّز مبيعات المساء والطلبات العائلية عبر جميع الفروع.',
    image: ASSETS.spa,
  },
];

export function LandingPage() {
  const {setRoute, notify} = useWafr();
  const [menuOpen, setMenuOpen] = useState(false);

  const [contactName, setContactName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !businessName.trim()) {
      setFormError('الرجاء إدخال الاسم واسم النشاط التجاري.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setFormError('الرجاء إدخال رقم هاتف عراقي صحيح (مثال: 07701234567).');
      return;
    }
    setFormError('');
    setSubmitted(true);
    notify('حياك الله! تم تسجيل طلب العرض التجريبي', 'فريقنا يتواصل وياك بأقرب وقت', 'success');
  };

  return (
    <div className="min-h-screen bg-white text-[#071022]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 bg-[#060E1F]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark ONLY */}
          <BrandMark tone="light" onClick={() => setRoute('landing')} />

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a
              href="#capabilities"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              المزايا
            </a>
            <a
              href="#portals"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              البوابات
            </a>
            <a
              href="#partners"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              الشركاء
            </a>
            <a
              href="#pricing"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              الباقات
            </a>
            <a
              href="#contact"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              التواصل
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setRoute('customer')}
              className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              افتح المنصة
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/15 text-white cursor-pointer"
              aria-label="القائمة"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu dropdown */}
        {menuOpen && (
          <div className="md:hidden bg-[#060E1F] border-b border-white/10 px-4 py-4 space-y-2">
            {[
              {label: 'المزايا', href: '#capabilities'},
              {label: 'البوابات', href: '#portals'},
              {label: 'الشركاء', href: '#partners'},
              {label: 'التواصل', href: '#contact'},
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="block py-2.5 text-sm font-medium text-slate-200 hover:text-white border-b border-white/5"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setRoute('customer');
              }}
              className="w-full mt-2 py-3 rounded-lg bg-[#1D63ED] text-white text-sm font-semibold cursor-pointer"
            >
              افتح المنصة
            </button>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative bg-[#060E1F] text-white overflow-hidden">
        <div className="absolute inset-0">
          <SafeImage
            src={ASSETS.hero}
            alt="بطاقات عضوية رقمية باللون الكحلي والأزرق"
            className="w-full h-full object-cover object-left opacity-80"
          />
          <div
            className="absolute inset-0 bg-gradient-to-l from-[#060E1F] via-[#060E1F]/90 to-[#060E1F]/35"
            aria-hidden="true"
          />
        </div>

        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 lg:pt-24 lg:pb-28">
          <div className="max-w-2xl">
            <h1 className="text-[clamp(2.15rem,4.5vw,3.75rem)] font-bold leading-[1.15] tracking-tight text-white balance-text">
              نظام الولاء والمكافآت الرقمية لكافيهات ومطاعم العراق
            </h1>
            <p className="mt-6 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              منصة واحدة تجمع المحفظة الرقمية، بطاقات الأختام، نقاط البيع للكاشير، وتقارير
              الفروع بأسعار شهرية مناسبة بالدينار العراقي وتجديد مرن عبر زين كاش وكي كارد.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setRoute('customer')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-sm sm:text-base font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>تجربة المحفظة الرقمية</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRoute('merchant')}
                className="inline-flex items-center gap-2 px-5 py-3.5 text-sm sm:text-base font-medium text-white/90 hover:text-white underline underline-offset-8 decoration-white/30 hover:decoration-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>تسجيل دخول الأعمال والإدارة</span>
              </button>
            </div>
          </div>
        </div>

        {/* Full-width 4-column quantified metrics strip below hero */}
        <div className="relative border-t border-white/10 bg-[#040914]/70 backdrop-blur-xs">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-7 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            {[
              {value: '53,900+', label: 'زبون نشط في بغداد والمحافظات'},
              {value: '112', label: 'كافيه ومطعم شريك على المنصة'},
              {value: '92%', label: 'متوسط معدل استبدال المكافآت'},
              {value: '38%', label: 'زيادة تكرار الزيارات خلال 90 يوماً'},
            ].map((stat) => (
              <div key={stat.label} className="space-y-1">
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums tracking-tight">
                  {stat.value}
                </p>
                <p className="text-xs sm:text-sm text-slate-300">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Grid */}
      <section id="capabilities" className="py-20 lg:py-28 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold text-[#071022] tracking-tight balance-text">
              كل ما تحتاجه لتشغيل برنامج ولاء تجاري متكامل
            </h2>
            <p className="mt-4 text-base text-slate-600 leading-relaxed">
              من لحظة مسح رمز العميل عند الكاشير وحتى قراءة تقارير الاحتفاظ الشهرية للإدارة العليا.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Marquee Card (col-span-2) */}
            <div className="md:col-span-2 rounded-2xl bg-[#071022] text-white p-7 sm:p-9 flex flex-col justify-between min-h-[280px]">
              <div className="flex items-start justify-between gap-6">
                <div className="max-w-md">
                  <p className="text-xs text-[#7EA9FB] font-medium mb-3">01. المحفظة ورمز QR</p>
                  <h3 className="text-2xl font-bold leading-snug">
                    بطاقة عضوية رقمية واحدة لكل متاجرك المفضلة
                  </h3>
                  <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                    استبدل البطاقات الورقية بمحفظة فورية تعرض النقاط، مستوى العضوية، ورمز QR
                    متجدد جاهز للمسح في أقل من ثانيتين.
                  </p>
                </div>
                <div className="hidden sm:flex w-16 h-16 rounded-xl bg-white/10 items-center justify-center shrink-0">
                  <QrCode className="w-8 h-8 text-[#7EA9FB]" strokeWidth={1.6} />
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 text-xs text-slate-300 tabular-nums">
                  <span>استجابة فورية</span>
                  <span aria-hidden="true">·</span>
                  <span>متوافقة مع الجوال</span>
                  <span aria-hidden="true">·</span>
                  <span>قسائم مشفرة</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRoute('rewards')}
                  className="text-sm font-semibold text-white hover:text-[#7EA9FB] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>عرض شاشة QR</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Card 2 */}
            <div className="rounded-2xl border border-slate-200 bg-[#F4F7FB] p-7 sm:p-8 flex flex-col justify-between min-h-[280px]">
              <div>
                <p className="text-xs text-[#1D63ED] font-medium mb-3">02. النقاط والأختام</p>
                <h3 className="text-xl font-bold text-[#071022] leading-snug">
                  مرونة كاملة بين نظام النقاط أو بطاقات الأختام
                </h3>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                  اضبط مضاعفات الفئات (فضي، ذهبي، بلاتيني) أو أطلق بطاقة أختام للمشروبات والخدمات
                  اليومية بضغطة واحدة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoute('stamps')}
                className="mt-6 text-sm font-semibold text-[#071022] hover:text-[#1D63ED] inline-flex items-center gap-1.5 transition-colors cursor-pointer w-fit"
              >
                <span>تجربة الأختام</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Card 3 */}
            <div className="rounded-2xl border border-slate-200 bg-white p-7 sm:p-8 flex flex-col justify-between min-h-[250px]">
              <div>
                <p className="text-xs text-[#1D63ED] font-medium mb-3">03. تشغيل نقطة البيع</p>
                <h3 className="text-xl font-bold text-[#071022] leading-snug">
                  بوابة موظفين مصممة للسرعة في ساعات الذروة
                </h3>
                <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                  ابحث عن العميل برقم الجوال أو امسح رمزه لإضافة الفاتورة والنقاط والختم أو صرف
                  قسيمة المكافأة فوراً.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoute('merchant')}
                className="mt-6 text-sm font-semibold text-[#071022] hover:text-[#1D63ED] inline-flex items-center gap-1.5 transition-colors cursor-pointer w-fit"
              >
                <span>تسجيل دخول الأعمال</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Card 4 (col-span-2) */}
            <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-white p-7 sm:p-9 flex flex-col justify-between min-h-[250px]">
              <div className="flex items-start justify-between gap-6">
                <div className="max-w-lg">
                  <p className="text-xs text-[#1D63ED] font-medium mb-3">04. الرقابة والتقارير</p>
                  <h3 className="text-2xl font-bold text-[#071022] leading-snug">
                    سجل معاملات شفاف ومؤشرات نمو واضحة لكل فرع
                  </h3>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                    تابع كل عملية كسب أو استبدال مع المرجع والموظف والفرع، وصدّر التقارير بصيغة CSV
                    أو اعتمد شركاء جدد من لوحة الإدارة المركزية.
                  </p>
                </div>
                <div className="hidden sm:flex w-14 h-14 rounded-xl bg-[#F4F7FB] items-center justify-center shrink-0">
                  <Award className="w-7 h-7 text-[#1D63ED]" strokeWidth={1.6} />
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-6">
                <button
                  type="button"
                  onClick={() => setRoute('transactions')}
                  className="text-sm font-semibold text-[#071022] hover:text-[#1D63ED] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>سجل العمليات</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRoute('merchant')}
                  className="text-sm font-semibold text-[#071022] hover:text-[#1D63ED] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>تسجيل الدخول للإدارة</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Portals Hub */}
      <section id="portals" className="py-20 bg-[#F4F7FB] border-y border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div>
              <h2 className="text-3xl font-bold text-[#071022] tracking-tight">
                استكشف جميع بوابات النظام مباشرة
              </h2>
              <p className="mt-3 text-base text-slate-600 max-w-2xl">
                نموذج تفاعلي مترابط بالكامل: أي نقطة أو ختم تضيفه من بوابة الموظف يظهر فوراً في
                محفظة العميل وسجل العمليات.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 max-w-3xl gap-5">
            {PORTAL_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.route}
                  type="button"
                  onClick={() => setRoute(card.route)}
                  className="group text-right rounded-2xl bg-white border border-slate-200 hover:border-[#1D63ED] p-6 flex flex-col justify-between transition-colors cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between mb-5">
                      <span className="w-11 h-11 rounded-xl bg-[#F4F7FB] group-hover:bg-[#1D63ED] text-[#071022] group-hover:text-white flex items-center justify-center transition-colors">
                        <Icon className="w-5 h-5" strokeWidth={1.8} />
                      </span>
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        {card.index}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[#071022]">{card.title}</h3>
                    <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">{card.desc}</p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-slate-100 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D63ED]">
                    <span>{card.action}</span>
                    <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Case Studies / Partners Proof */}
      <section id="partners" className="py-20 lg:py-24 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="text-3xl font-bold text-[#071022] tracking-tight">
              نتائج حقيقية مع علامات تجارية رائدة
            </h2>
            <p className="mt-3 text-base text-slate-600">
              أثر قابل للقياس في تكرار الزيارات ومتوسط قيمة الفاتورة عبر قطاعات الضيافة والعناية.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {CASE_STUDIES.map((cs) => (
              <article
                key={cs.name}
                className="rounded-2xl border border-slate-200 overflow-hidden bg-white flex flex-col"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  <SafeImage
                    src={cs.image}
                    alt={cs.name}
                    fallbackLabel={cs.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col">
                  <p className="text-xs text-slate-500">{cs.city}</p>
                  <h3 className="mt-1.5 text-xl font-bold text-[#071022]">{cs.name}</h3>
                  <p className="mt-2 text-sm font-semibold text-[#1D63ED] tabular-nums">
                    {cs.metric}
                  </p>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed flex-1">
                    {cs.summary}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Iraqi SaaS Subscription Pricing Section */}
      <section id="pricing" className="py-20 bg-[#F4F7FB] border-t border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="text-3xl font-bold text-[#071022] tracking-tight">
              باقات اشتراك شهرية واضحة بالدينار العراقي
            </h2>
            <p className="mt-3 text-base text-slate-600">
              اختر الباقة المناسبة لعدد فروع النشاط التجاري، مع تجديد سهل عبر زين كاش أو كي كارد.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 max-w-4xl gap-6">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const featured = plan.id === 'vip';
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-7 flex flex-col justify-between border ${
                    featured
                      ? 'bg-[#071022] text-white border-[#071022]'
                      : 'bg-white text-[#071022] border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-bold">{plan.name}</h3>
                      <span
                        className={`text-xs font-medium ${
                          featured ? 'text-[#7EA9FB]' : 'text-slate-500'
                        }`}
                      >
                        {plan.maxBranches}
                      </span>
                    </div>
                    <p
                      className={`mt-2 text-sm ${
                        featured ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {plan.description}
                    </p>
                    <p className="mt-6 text-3xl font-bold tabular-nums">
                      {plan.priceIqd === 0 ? (
                        <>
                          مجاناً{' '}
                          <span className="text-sm font-normal text-slate-500">
                            لمدة 14 يوماً
                          </span>
                        </>
                      ) : (
                        <>
                          {plan.priceIqd.toLocaleString('en-US')}{' '}
                          <span
                            className={`text-sm font-normal ${
                              featured ? 'text-blue-200' : 'text-slate-500'
                            }`}
                          >
                            د.ع / شهرياً
                          </span>
                        </>
                      )}
                    </p>

                    <ul
                      className={`mt-6 pt-6 border-t space-y-2.5 text-sm ${
                        featured
                          ? 'border-white/15 text-slate-200'
                          : 'border-slate-100 text-slate-600'
                      }`}
                    >
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2">
                          <CheckCircle2
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              featured ? 'text-[#7EA9FB]' : 'text-[#1D63ED]'
                            }`}
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => setRoute('merchant')}
                    className={`mt-8 w-full h-11 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      featured
                        ? 'bg-[#1D63ED] hover:bg-[#2E73F7] text-white'
                        : 'bg-[#071022] hover:bg-[#0F2144] text-white'
                    }`}
                  >
                    تجربة لوحة النشاط التجاري
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Demo Inquiry Form */}
      <section id="contact" className="py-20 bg-[#071022] text-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-6">
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight leading-snug balance-text">
                أطلق برنامج الولاء الخاص بمتجرك خلال أيام
              </h2>
              <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-lg">
                احصل على جولة عملية تغطي تصميم بطاقات الأختام، قواعد النقاط، وربط حسابات الموظفين
                لكل فرع.
              </p>
              <div className="mt-8 space-y-3 text-sm text-slate-300">
                <p>إعداد مرن لعدد غير محدود من الفروع والموظفين</p>
                <p>تقارير شهرية قابلة للتصدير ومتابعة مباشرة</p>
                <p>تجربة عربية متكاملة متوافقة مع الهواتف والأجهزة اللوحية</p>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl bg-white text-[#071022] p-6 sm:p-8">
              {submitted ? (
                <div className="py-8 text-center space-y-4">
                  <CheckCircle2 className="w-12 h-12 text-[#1D63ED] mx-auto" strokeWidth={1.6} />
                  <h3 className="text-xl font-bold">تم استلام طلبك بنجاح</h3>
                  <p className="text-sm text-slate-600 max-w-sm mx-auto leading-relaxed">
                    شكراً {contactName}. تم تسجيل بيانات {businessName}، ويمكنك الآن استكشاف جميع
                    لوحات التحكم التفاعلية مباشرة.
                  </p>
                  <div className="pt-2 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setRoute('merchant')}
                      className="px-5 py-2.5 rounded-lg bg-[#1D63ED] text-white text-sm font-semibold cursor-pointer"
                    >
                      الدخول للوحة التاجر
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setContactName('');
                        setBusinessName('');
                        setPhone('');
                      }}
                      className="px-5 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 cursor-pointer"
                    >
                      إرسال طلب آخر
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  <h3 className="text-lg font-bold mb-1">احجز عرضاً توضيحياً</h3>
                  <div>
                    <label htmlFor="lead-name" className="block text-xs font-medium text-slate-600 mb-1.5">
                      الاسم الكامل
                    </label>
                    <input
                      id="lead-name"
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="مثال: علي حسين"
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm focus:border-[#1D63ED] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-business" className="block text-xs font-medium text-slate-600 mb-1.5">
                      اسم الكافيه أو النشاط التجاري
                    </label>
                    <input
                      id="lead-business"
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="مثال: كافيه المنصور - بغداد"
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm focus:border-[#1D63ED] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-phone" className="block text-xs font-medium text-slate-600 mb-1.5">
                      رقم الهاتف العراقي
                    </label>
                    <input
                      id="lead-phone"
                      type="tel"
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0770 123 4567"
                      className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-right tabular-nums focus:border-[#1D63ED] focus:outline-none"
                    />
                  </div>

                  {formError && (
                    <p className="text-xs font-medium text-rose-600" role="alert">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full h-12 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    إرسال طلب العرض التجريبي
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#040914] text-slate-400 border-t border-white/10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <BrandMark tone="light" onClick={() => setRoute('landing')} />

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs">
            <button
              type="button"
              onClick={() => setRoute('customer')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              المحفظة
            </button>
            <button
              type="button"
              onClick={() => setRoute('merchant')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              دخول الأعمال والإدارة
            </button>
          </div>

          <p className="text-xs text-slate-500">© 2026 WAFR | وفر. جميع الحقوق محفوظة.</p>
        </div>
      </footer>
    </div>
  );
}
