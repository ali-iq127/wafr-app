import React, {useEffect, useState} from 'react';
import {Bell, Cake, Check, Gift, MessageCircle, Send, Sparkles} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {
  BIRTHDAY_GIFT_PRESETS,
  formatBirthDateLabel,
  formatBirthdayMessage,
  getTodayMonthDay,
  isCustomerBirthdayToday,
} from '../data/demoData';
import {Merchant} from '../types/wafr';

interface MerchantBirthdaySectionProps {
  merchant: Merchant;
}

export function MerchantBirthdaySection({merchant}: MerchantBirthdaySectionProps) {
  const {
    customers,
    activeCustomer,
    setActiveCustomerId,
    birthdayGreetingsSent,
    updateMerchantBirthdaySettings,
    simulateCustomerBirthdayToday,
    triggerBirthdayPushNotification,
    sendBirthdayGreetingSimulation,
    setRoute,
  } = useWafr();

  const settings = merchant.birthdaySettings;
  const {year} = getTodayMonthDay();

  const [enabledDraft, setEnabledDraft] = useState(settings.enabled);
  const [rewardTypeDraft, setRewardTypeDraft] = useState(settings.rewardType);
  const [giftLabelDraft, setGiftLabelDraft] = useState(settings.giftLabel);
  const [pointsBonusDraft, setPointsBonusDraft] = useState(String(settings.pointsBonus || 200));
  const [messageDraft, setMessageDraft] = useState(settings.messageTemplate);

  const [simCustomerId, setSimCustomerId] = useState(activeCustomer.id);
  const [previewSent, setPreviewSent] = useState<{
    customerName: string;
    phone: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    setEnabledDraft(settings.enabled);
    setRewardTypeDraft(settings.rewardType);
    setGiftLabelDraft(settings.giftLabel);
    setPointsBonusDraft(String(settings.pointsBonus || 200));
    setMessageDraft(settings.messageTemplate);
    setPreviewSent(null);
  }, [
    merchant.id,
    settings.enabled,
    settings.rewardType,
    settings.giftLabel,
    settings.pointsBonus,
    settings.messageTemplate,
  ]);

  const birthdayCustomersToday = customers.filter((c) => isCustomerBirthdayToday(c));

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const numericBonus = Math.max(50, Math.round(Number(pointsBonusDraft) || 200));
    updateMerchantBirthdaySettings(merchant.id, {
      enabled: enabledDraft,
      rewardType: rewardTypeDraft,
      giftLabel:
        rewardTypeDraft === 'points'
          ? `+${numericBonus.toLocaleString('en-US')} نقطة إضافية`
          : giftLabelDraft.trim() || 'قهوة مجانية ☕',
      pointsBonus: numericBonus,
      messageTemplate: messageDraft.trim() || settings.messageTemplate,
    });
  };

  const handleSimulateToggle = () => {
    const next = !enabledDraft;
    setEnabledDraft(next);
    updateMerchantBirthdaySettings(merchant.id, {enabled: next});
  };

  const handleSendGreeting = (customerId: string, customerName: string, phone: string) => {
    const res = sendBirthdayGreetingSimulation(merchant.id, customerId);
    if (res.ok) {
      setPreviewSent({
        customerName,
        phone,
        message: res.formattedMessage,
      });
    }
  };

  const liveFormattedPreview = formatBirthdayMessage(
    messageDraft || settings.messageTemplate,
    birthdayCustomersToday[0]?.name || activeCustomer.name,
    merchant.name
  );

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Birthday Gift Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#071022] text-white flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5 text-[#7EA9FB]" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#071022]">إعدادات هدية عيد الميلاد</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                تهنئة وهدية تلقائية تُصرف مرة واحدة بالسنة لكل زبون في {merchant.name}
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <span className="text-xs font-semibold text-[#071022]">
              {enabledDraft ? 'مفعّلة' : 'متوقفة'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabledDraft}
              onClick={handleSimulateToggle}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
                enabledDraft ? 'bg-[#1D63ED] justify-start' : 'bg-slate-200 justify-end'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
            </button>
          </label>
        </div>

        {/* Gift Type Presets */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-600">اختيار نوع الهدية:</p>
          <div className="flex flex-wrap gap-2">
            {BIRTHDAY_GIFT_PRESETS.map((preset) => {
              const active =
                rewardTypeDraft === preset.rewardType &&
                (preset.rewardType === 'points'
                  ? Number(pointsBonusDraft) === preset.pointsBonus
                  : giftLabelDraft === preset.giftLabel);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setRewardTypeDraft(preset.rewardType);
                    setGiftLabelDraft(preset.giftLabel);
                    if (preset.rewardType === 'points') {
                      setPointsBonusDraft(String(preset.pointsBonus));
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#071022] border-[#071022] text-white'
                      : 'bg-white border-slate-200 text-[#071022] hover:border-[#1D63ED] hover:bg-[#F4F7FB]'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5 text-[#7EA9FB]" />}
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Gift Label OR Bonus Points */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              صيغة الهدية
            </label>
            <select
              value={rewardTypeDraft}
              onChange={(e) => setRewardTypeDraft(e.target.value as 'voucher' | 'points')}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm"
            >
              <option value="voucher">قسيمة هدية مجانية (QR للكاشير)</option>
              <option value="points">نقاط إضافية فورية للمحفظة</option>
            </select>
          </div>

          {rewardTypeDraft === 'voucher' ? (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                اسم الهدية الظاهر للزبون
              </label>
              <input
                type="text"
                value={giftLabelDraft}
                onChange={(e) => setGiftLabelDraft(e.target.value)}
                placeholder="مثال: قهوة مجانية أو كيك + مشروب"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white text-sm"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                عدد النقاط الإضافية
              </label>
              <input
                type="number"
                min="50"
                step="50"
                value={pointsBonusDraft}
                onChange={(e) => setPointsBonusDraft(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white text-sm font-bold tabular-nums"
              />
            </div>
          )}
        </div>

        {/* Message Template */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="bday-msg-template"
              className="text-xs font-semibold text-slate-600"
            >
              نص رسالة التهنئة
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMessageDraft((prev) => `${prev} {الاسم}`)}
                className="px-2 py-0.5 rounded-md bg-[#F4F7FB] hover:bg-slate-200 text-[11px] font-medium text-[#1D63ED] cursor-pointer"
              >
                + إدراج {'{الاسم}'}
              </button>
              <button
                type="button"
                onClick={() => setMessageDraft((prev) => `${prev} {الكافيه}`)}
                className="px-2 py-0.5 rounded-md bg-[#F4F7FB] hover:bg-slate-200 text-[11px] font-medium text-[#1D63ED] cursor-pointer"
              >
                + إدراج {'{الكافيه}'}
              </button>
            </div>
          </div>

          <textarea
            id="bday-msg-template"
            rows={2}
            value={messageDraft}
            onChange={(e) => setMessageDraft(e.target.value)}
            className="w-full p-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white text-sm leading-relaxed"
          />

          <div className="rounded-xl bg-[#F4F7FB] border border-slate-200/80 p-3 text-xs text-slate-600">
            <span className="font-semibold text-[#071022]">معاينة الرسالة: </span>
            {liveFormattedPreview}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="h-11 px-6 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            حفظ إعدادات عيد الميلاد
          </button>
        </div>
      </form>

      {/* Today's Birthdays Alert + Simulator */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-[#1D63ED]" />
            <h3 className="text-base font-bold text-[#071022]">أعياد ميلاد اليوم</h3>
          </div>
          <span className="text-xs font-bold text-[#1D63ED] tabular-nums">
            {birthdayCustomersToday.length} زبائن
          </span>
        </div>

        {birthdayCustomersToday.length === 0 ? (
          <div className="rounded-xl bg-[#F8FAFC] border border-dashed border-slate-200 p-5 text-center space-y-1">
            <p className="text-sm font-semibold text-[#071022]">لا توجد أعياد ميلاد اليوم</p>
            <p className="text-xs text-slate-500">
              استخدم زر المحاكاة بالأسفل لتجربة التهنئة والهدية فوراً
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {birthdayCustomersToday.map((c) => {
              const claimed = c.birthdayClaimedYears?.[merchant.id] === year;
              const sentAt = birthdayGreetingsSent[`${merchant.id}:${c.id}:${year}`];
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#071022] truncate">{c.name}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums" dir="ltr">
                        {c.phone}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        claimed ? 'text-emerald-700' : 'text-[#1D63ED]'
                      }`}
                    >
                      {claimed ? 'تم استلام الهدية ✓' : 'لم تُستلم بعد'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSendGreeting(c.id, c.name, c.phone)}
                      className="flex-1 min-w-[160px] h-9 px-3 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {sentAt ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>أُرسلت تهنئة ({sentAt.slice(11)})</span>
                        </>
                      ) : (
                        <>
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                          <span>محاكاة إرسال عبر واتساب</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCustomerId(c.id);
                        setRoute('customer');
                      }}
                      className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#071022] cursor-pointer whitespace-nowrap"
                    >
                      فتح المحفظة
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Simulated WhatsApp Preview Box */}
        {previewSent && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-emerald-900 font-bold">
              <span className="inline-flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5" />
                <span>رسالة واتساب (محاكاة تجريبية)</span>
              </span>
              <span dir="ltr" className="font-mono text-[11px]">
                {previewSent.phone}
              </span>
            </div>
            <p className="text-emerald-800 leading-relaxed">{previewSent.message}</p>
            <p className="text-[11px] text-emerald-700 font-medium">
              الهدية المرفقة:{' '}
              {settings.rewardType === 'points'
                ? `+${settings.pointsBonus.toLocaleString('en-US')} نقطة`
                : settings.giftLabel}
            </p>
          </div>
        )}

        {/* Birthday Simulator Tool */}
        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#071022]">
            <Sparkles className="w-3.5 h-3.5 text-[#1D63ED]" />
            <span>اختبار سريع للميزة (محاكاة)</span>
          </div>
          <select
            value={simCustomerId}
            onChange={(e) => setSimCustomerId(e.target.value)}
            aria-label="اختيار زبون للمحاكاة"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-[#071022]"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {formatBirthDateLabel(c.birthDay, c.birthMonth)}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                simulateCustomerBirthdayToday(simCustomerId, merchant.id);
                setActiveCustomerId(simCustomerId);
              }}
              className="h-11 px-3 rounded-xl border border-[#1D63ED]/30 bg-[#1D63ED]/5 hover:bg-[#1D63ED]/10 text-[#1D63ED] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Cake className="w-4 h-4 shrink-0" />
              <span className="truncate">محاكاة عيد ميلاد الزبون اليوم</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCustomerId(simCustomerId);
                triggerBirthdayPushNotification(merchant.id, simCustomerId);
              }}
              className="h-11 px-3 rounded-xl bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[#7EA9FB] shrink-0" />
              <span className="truncate">إرسال إشعار Push تجريبي للزبون</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
