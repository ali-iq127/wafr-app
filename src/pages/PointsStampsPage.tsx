import {useState} from 'react';
import {ArrowRight, Check, Gift, Lock, Plus, Store} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {CustomerAuthView} from '../components/CustomerAuthView';
import {VoucherQrModal} from '../components/VoucherQrModal';
import {ActiveVoucher} from '../types/wafr';
import {
  POINT_VALUE_IQD,
  TIER_BENEFITS,
  VOUCHER_TARGET_POINTS,
  VOUCHER_VALUE_IQD,
  calculatePointsFromBill,
  calculatePointsValueIqd,
} from '../data/demoData';

export function PointsStampsPage() {
  const {
    customerAuthProfile,
    selectedCustomerCafeId,
    setSelectedCustomerCafeId,
    getCustomerRecordForCafe,
    merchants,
    stampCards,
    addStampToCard,
    claimStampCardReward,
    setRoute,
    notify,
  } = useWafr();
  const [issuedVoucher, setIssuedVoucher] = useState<ActiveVoucher | null>(null);

  const [activeTab, setActiveTab] = useState<'stamps' | 'tiers'>('stamps');
  const [monthlySpend, setMonthlySpend] = useState(150000);

  if (!customerAuthProfile) {
    return <CustomerAuthView />;
  }

  const selectedCafe = selectedCustomerCafeId
    ? merchants.find((m) => m.id === selectedCustomerCafeId) ?? null
    : null;

  if (!selectedCafe) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-4 max-w-lg mx-auto my-6">
        <span className="w-14 h-14 rounded-2xl bg-[#EEF4FF] text-[#1D63ED] flex items-center justify-center mx-auto">
          <Store className="w-7 h-7" />
        </span>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-[#071022]">اختر نشاطاً تجارياً أولاً</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            يرجى اختيار النشاط التجاري من قائمة «بطاقاتي والأنشطة التجارية» لعرض نقاطه وأختامه
            بشكل مستقل.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRoute('customer')}
          className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-bold cursor-pointer transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة لقائمة الأنشطة التجارية</span>
        </button>
      </div>
    );
  }

  const cafeCustomer = getCustomerRecordForCafe(selectedCafe.id);
  const cafePoints = cafeCustomer?.points ?? 0;
  const cafeTier = cafeCustomer?.tier || 'فضي';
  const cafeStampCards = stampCards.filter((card) => card.merchantId === selectedCafe.id);

  const activeRate = selectedCafe.rewardRatePercent ?? 10;
  const estPointsMonthly = calculatePointsFromBill(monthlySpend, activeRate);
  const estRewardsValue = calculatePointsValueIqd(estPointsMonthly);
  const estVouchersCount = Math.floor(estPointsMonthly / VOUCHER_TARGET_POINTS);

  const cardGradients: Record<string, string> = {
    navy: 'from-[#071022] via-[#0F244A] to-[#1D4ED8]',
    cobalt: 'from-[#0B1C3D] via-[#133372] to-[#2563EB]',
    midnight: 'from-[#040914] via-[#0D1B38] to-[#1E40AF]',
    slate: 'from-[#0A1529] via-[#162C54] to-[#0284C7]',
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => {
          setSelectedCustomerCafeId(null);
          setRoute('customer');
        }}
        className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white hover:bg-[#EEF4FF] border border-slate-200 hover:border-[#1D63ED]/40 text-[#071022] hover:text-[#1D63ED] text-xs font-bold transition-colors cursor-pointer"
      >
        <ArrowRight className="w-4 h-4" />
        <span>العودة لقائمة الأنشطة التجارية</span>
      </button>

      {/* Header & View Switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#071022]">
            النقاط والأختام — {selectedCafe.name}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            رصيدك في هذا النشاط فقط: {cafePoints.toLocaleString('en-US')} نقطة · المستوى {cafeTier}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('stamps')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'stamps' ? 'bg-[#071022] text-white' : 'text-slate-600 hover:text-[#071022]'
            }`}
          >
            بطاقات الأختام
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tiers')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'tiers' ? 'bg-[#071022] text-white' : 'text-slate-600 hover:text-[#071022]'
            }`}
          >
            النقاط والمستويات
          </button>
        </div>
      </div>

      {activeTab === 'stamps' ? (
        cafeStampCards.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            لا توجد بطاقات أختام مفعّلة حالياً في {selectedCafe.name}.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {cafeStampCards.map((card) => {
            const complete = card.currentStamps >= card.totalStamps;
            const remaining = Math.max(0, card.totalStamps - card.currentStamps);
            return (
              <div
                key={card.id}
                className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col justify-between"
              >
                {/* Card Header in deep navy/cobalt gradient */}
                <div
                  className={`p-6 text-white bg-gradient-to-br ${
                    cardGradients[card.themeVariant] || cardGradients.navy
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-blue-200">{card.merchantName}</p>
                      <h3 className="text-xl font-bold mt-1">{card.title}</h3>
                    </div>
                    <div className="text-left shrink-0">
                      <p className="text-2xl font-bold tabular-nums">
                        {card.currentStamps}/{card.totalStamps}
                      </p>
                      <p className="text-[11px] text-blue-200">{card.unitLabel}</p>
                    </div>
                  </div>

                  {/* Interactive Stamp Slots */}
                  <div className="mt-6 grid grid-cols-4 sm:grid-cols-5 gap-2.5">
                    {Array.from({length: card.totalStamps}).map((_, idx) => {
                      const filled = idx < card.currentStamps;
                      return (
                        <div
                          key={idx}
                          className={`aspect-square rounded-xl flex items-center justify-center border transition-colors ${
                            filled
                              ? 'bg-white text-[#071022] border-white'
                              : 'bg-white/10 text-white/40 border-white/20 border-dashed'
                          }`}
                        >
                          {filled ? (
                            <Check className="w-5 h-5" strokeWidth={2.6} />
                          ) : (
                            <span className="text-xs font-mono tabular-nums">{idx + 1}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Card Footer & Action */}
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white">
                  <div>
                    <p className="text-sm font-bold text-[#071022]">{card.rewardLabel}</p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {complete
                        ? 'مكتملة وجاهزة للاستبدال الفوري'
                        : `متبقٍ ${remaining} ${card.unitLabel} · صالحة حتى ${card.expiresAt}`}
                    </p>
                  </div>

                  {complete ? (
                    <button
                      type="button"
                      onClick={() => {
                        void claimStampCardReward(card.id).then((voucher) => {
                          if (voucher) setIssuedVoucher(voucher);
                        });
                      }}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Gift className="w-4 h-4" />
                      <span>إصدار قسيمة المكافأة</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => addStampToCard(card.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة ختم تجريبي</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )
      ) : (
        <div className="space-y-6">
          {/* Tiers Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {TIER_BENEFITS.map((tier) => {
              const isCurrent = cafeTier === tier.tier;
              return (
                <div
                  key={tier.tier}
                  className={`rounded-2xl p-6 flex flex-col justify-between border ${
                    isCurrent
                      ? 'bg-[#071022] text-white border-[#071022]'
                      : 'bg-white text-[#071022] border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-bold">المستوى {tier.tier}</h3>
                      {isCurrent && (
                        <span className="text-xs font-semibold text-[#7EA9FB]">مستواك الحالي</span>
                      )}
                    </div>
                    <p
                      className={`text-xs mt-1 tabular-nums ${
                        isCurrent ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {tier.range}
                    </p>
                    <p className="text-3xl font-bold tabular-nums mt-5">
                      {tier.multiplier}{' '}
                      <span
                        className={`text-xs font-normal ${
                          isCurrent ? 'text-blue-200' : 'text-slate-500'
                        }`}
                      >
                        مضاعف النقاط
                      </span>
                    </p>

                    <ul
                      className={`mt-6 pt-5 border-t space-y-2.5 text-sm ${
                        isCurrent ? 'border-white/15 text-slate-200' : 'border-slate-100 text-slate-600'
                      }`}
                    >
                      {tier.perks.map((perk) => (
                        <li key={perk} className="flex items-start gap-2">
                          <Check
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              isCurrent ? 'text-[#7EA9FB]' : 'text-[#1D63ED]'
                            }`}
                          />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Points Simulator */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg font-bold text-[#071022]">حاسبة كسب النقاط الشهرية</h3>
                  {selectedCafe && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 tabular-nums">
                      <Lock className="w-3.5 h-3.5 text-[#1D63ED]" />
                      نسبة المكافأة المعتمدة: {activeRate}%
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600 tabular-nums">
                  حرّك المؤشر لتقدير النقاط وقيمة المكافآت الشهرية وفق المعادلة الثابتة: كل نقطة ={' '}
                  {POINT_VALUE_IQD.toLocaleString('en-US')} د.ع، وكل{' '}
                  {VOUCHER_TARGET_POINTS.toLocaleString('en-US')} نقطة = قسيمة{' '}
                  {VOUCHER_VALUE_IQD.toLocaleString('en-US')} د.ع.
                </p>

                <div className="rounded-xl bg-[#F4F7FB] border border-slate-200 px-4 py-3 text-xs text-slate-600">
                  الحاسبة مضبوطة حالياً على نسبة مكافأة{' '}
                  <strong className="text-[#071022]">{selectedCafe.name}</strong> ({activeRate}%).
                </div>

                <div className="pt-2">
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="text-slate-500">الصرف الشهري في النشاط التجاري</span>
                    <span className="font-bold text-[#071022] tabular-nums">
                      {monthlySpend.toLocaleString('en-US')} د.ع
                    </span>
                  </div>
                  <input
                    type="range"
                    min="25000"
                    max="500000"
                    step="25000"
                    value={monthlySpend}
                    onChange={(e) => setMonthlySpend(Number(e.target.value))}
                    className="w-full accent-[#1D63ED] cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-slate-400 tabular-nums mt-1">
                    <span>25,000 د.ع</span>
                    <span>250,000 د.ع</span>
                    <span>500,000 د.ع</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 grid grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#F4F7FB] p-5">
                  <p className="text-xs text-slate-500">النقاط التقديرية شهرياً</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#071022] tabular-nums mt-2">
                    {estPointsMonthly.toLocaleString('en-US')}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    بنسبة مكافأة {activeRate}%
                  </p>
                </div>
                <div className="rounded-xl bg-[#071022] text-white p-5">
                  <p className="text-xs text-blue-200">قيمة المكافآت المقابلة</p>
                  <p className="text-xl sm:text-2xl font-bold tabular-nums mt-2">
                    {estRewardsValue.toLocaleString('en-US')}
                    <span className="text-xs font-normal text-blue-200 mr-1">د.ع</span>
                  </p>
                  <p className="text-[11px] text-slate-300 mt-1 tabular-nums">
                    تعادل {estVouchersCount.toLocaleString('en-US')} قسيمة (5,000 د.ع)
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Voucher QR Modal (portal rendered above bottom navigation) */}
      <VoucherQrModal
        voucher={issuedVoucher}
        onClose={() => setIssuedVoucher(null)}
        onCopy={(code) => {
          void navigator.clipboard?.writeText(code).catch(() => undefined);
          notify('تم نسخ رمز القسيمة', code, 'info');
        }}
      />
    </div>
  );
}
