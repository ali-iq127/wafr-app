import React, {useState} from 'react';
import {
  Award,
  Coins,
  Gift,
  Loader2,
  Pencil,
  Plus,
  Power,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import {useWafr} from '../context/WafrContext';
import {getPresetImageForRewardTitle} from '../data/demoData';
import {
  normalizeArabicDigits,
  normalizePositiveInt,
  rewardBelongsToCafe,
} from '../lib/supabaseDb';
import {Merchant, RewardItem, RewardMode} from '../types/wafr';
import {RewardImagePicker} from './RewardImagePicker';
import {SafeImage} from './SafeImage';

interface MerchantRewardsCatalogSectionProps {
  merchant: Merchant;
}

export function MerchantRewardsCatalogSection({
  merchant,
}: MerchantRewardsCatalogSectionProps) {
  const {
    rewards,
    branchesByMerchant,
    addMerchantReward,
    updateMerchantReward,
    toggleMerchantRewardActive,
    deleteMerchantReward,
  } = useWafr();

  const merchantBranches = branchesByMerchant[merchant.id] || [];
  const branchNameById = new Map(merchantBranches.map((b) => [b.id, b.name]));

  const [filterMode, setFilterMode] = useState<'الكل' | RewardMode>('الكل');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReward, setEditingReward] = useState<RewardItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RewardItem['category']>('مشروبات');
  const [rewardMode, setRewardMode] = useState<RewardMode>('points');
  const [branchId, setBranchId] = useState('');
  const [pointsCost, setPointsCost] = useState('50');
  const [voucherLabel, setVoucherLabel] = useState('');
  const [stampsCost, setStampsCost] = useState('');
  const [valueIqd, setValueIqd] = useState('5000');
  const [isActive, setIsActive] = useState(true);
  const [imageUrl, setImageUrl] = useState('');
  const [imageIsCustom, setImageIsCustom] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const merchantRewards = rewards.filter((r) => rewardBelongsToCafe(r, merchant.id));
  const filteredRewards =
    filterMode === 'الكل'
      ? merchantRewards
      : merchantRewards.filter((r) => (r.rewardMode || 'points') === filterMode);

  const pointsCount = merchantRewards.filter((r) => (r.rewardMode || 'points') === 'points').length;
  const voucherCount = merchantRewards.filter((r) => r.rewardMode === 'voucher').length;

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setCategory('مشروبات');
    setRewardMode('points');
    setBranchId('');
    setPointsCost('50');
    setVoucherLabel('');
    setStampsCost('');
    setValueIqd('5000');
    setIsActive(true);
    setImageUrl('');
    setImageIsCustom(false);
    setFormError(null);
    setEditingReward(null);
    setSubmitting(false);
  };

  const openAddModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const openEditModal = (reward: RewardItem) => {
    setEditingReward(reward);
    setTitle(reward.title);
    setDescription(reward.description || '');
    setCategory(reward.category);
    setRewardMode(reward.rewardMode || 'points');
    setBranchId(reward.branchId || '');
    setPointsCost(String(reward.pointsCost || 50));
    setVoucherLabel(reward.voucherLabel || '');
    setStampsCost(reward.stampsCost ? String(reward.stampsCost) : '');
    setValueIqd(String(reward.valueIqd || 5000));
    setIsActive(reward.isActive !== false);
    setImageUrl(reward.imageUrl || '');
    setImageIsCustom(Boolean(reward.imageUrl && reward.imageUrl.startsWith('http')));
    setFormError(null);
    setSubmitting(false);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setFormError('يرجى إدخال اسم المكافأة.');
      return;
    }

    const parsedPoints = normalizePositiveInt(pointsCost, 0);
    const parsedStamps = stampsCost.trim() ? normalizePositiveInt(stampsCost, 0) : undefined;
    const parsedValue = normalizePositiveInt(valueIqd, 5000);
    const cleanedVoucherLabel = voucherLabel.trim();

    if (rewardMode === 'points' && parsedPoints < 1) {
      setFormError('يرجى إدخال عدد نقاط صحيح وموجب (أكبر من صفر).');
      return;
    }
    if (rewardMode === 'voucher' && stampsCost.trim() && (!parsedStamps || parsedStamps < 1)) {
      setFormError('يرجى إدخال عدد أختام صحيح وموجب (أكبر من صفر).');
      return;
    }
    if (rewardMode === 'voucher' && !cleanedVoucherLabel && !parsedStamps) {
      setFormError('يرجى كتابة عدد الأختام المطلوبة أو قيمة القسيمة.');
      return;
    }

    const resolvedVoucherLabel =
      rewardMode === 'voucher'
        ? cleanedVoucherLabel || (parsedStamps ? `${parsedStamps} أختام` : 'قسيمة مكافأة')
        : undefined;

    const payload = {
      branchId: branchId.trim() || null,
      title: cleanedTitle,
      description: description.trim(),
      category,
      rewardMode,
      pointsCost: rewardMode === 'points' ? parsedPoints : 0,
      stampsCost: rewardMode === 'voucher' ? parsedStamps : undefined,
      voucherLabel: resolvedVoucherLabel,
      valueIqd: Math.max(500, parsedValue),
      isActive,
      imageUrl: imageUrl.trim() || undefined,
    };

    setSubmitting(true);
    try {
      if (editingReward) {
        const result = await updateMerchantReward(editingReward.id, payload);
        if (!result.ok) {
          setFormError(result.error || 'تعذر تحديث المكافأة حالياً. يرجى المحاولة مرة أخرى.');
          return;
        }
      } else {
        const result = await addMerchantReward({
          merchantId: merchant.id,
          ...payload,
        });
        if (!result.ok) {
          setFormError(result.error || 'تعذر إضافة المكافأة حالياً. يرجى المحاولة مرة أخرى.');
          return;
        }
      }

      resetForm();
      setModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 pt-5 border-t border-slate-100">
      {/* Sub-header & Add button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-base font-bold text-[#071022]">
            كتالوج المكافآت المتعددة ({merchant.name})
          </h4>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            أضف عدداً غير محدود من المكافآت (شاي، قهوة، أركيلة، مشروب بارد، عطر، خصم خاص...) لتظهر تلقائياً في محفظة زبائن هذا النشاط فقط.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مكافأة جديدة</span>
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F4F7FB]">
          {[
            {id: 'الكل' as const, label: `الكل (${merchantRewards.length})`},
            {id: 'points' as const, label: `مقابل نقاط (${pointsCount})`},
            {id: 'voucher' as const, label: `مقابل قسيمة / أختام (${voucherCount})`},
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                filterMode === tab.id
                  ? 'bg-white text-[#071022] shadow-xs'
                  : 'text-slate-600 hover:text-[#071022]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rewards Grid */}
      {filteredRewards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFC] py-10 px-4 text-center space-y-3">
          <Gift className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#071022]">
              لا توجد مكافآت مضافة في هذا القسم بعد
            </p>
            <p className="text-xs text-slate-500">
              اضغط «إضافة مكافأة جديدة» لإنشاء أول مكافأة مخصصة لزبائن {merchant.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#071022] hover:bg-[#0F2144] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة مكافأة</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredRewards.map((reward) => {
            const isVoucher = reward.rewardMode === 'voucher';
            const active = reward.isActive !== false;
            const costLabel = isVoucher
              ? reward.voucherLabel || (reward.stampsCost ? `${reward.stampsCost} أختام` : 'قسيمة مكافأة')
              : `${reward.pointsCost.toLocaleString('en-US')} نقطة`;

            return (
              <article
                key={reward.id}
                className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition-colors ${
                  active
                    ? 'border-slate-200 bg-white'
                    : 'border-slate-200 bg-slate-50/70 opacity-80'
                }`}
              >
                <div>
                  <div className="aspect-[16/9] w-full bg-[#071022] overflow-hidden relative">
                    <SafeImage
                      src={reward.imageUrl}
                      alt={reward.title}
                      fallbackLabel={reward.title}
                      fallbackIcon="gift"
                      className="w-full h-full object-cover"
                    />
                    <span
                      className={`absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-xs ${
                        active
                          ? 'bg-emerald-600/90 text-white'
                          : 'bg-slate-800/85 text-slate-200'
                      }`}
                    >
                      {active ? 'مفعّلة' : 'موقوفة'}
                    </span>
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#071022]/85 text-[#7EA9FB] backdrop-blur-xs inline-flex items-center gap-1">
                      {isVoucher ? (
                        <Ticket className="w-3 h-3" />
                      ) : (
                        <Coins className="w-3 h-3" />
                      )}
                      <span>{isVoucher ? 'مقابل قسيمة / أختام' : 'مقابل نقاط'}</span>
                    </span>
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h5 className="font-bold text-[#071022] text-sm leading-snug">
                        {reward.title}
                      </h5>
                      <span className="text-xs font-bold text-[#1D63ED] tabular-nums whitespace-nowrap shrink-0">
                        {costLabel}
                      </span>
                    </div>

                    {reward.description && (
                      <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                        {reward.description}
                      </p>
                    )}

                    <p className="text-[11px] text-slate-400 tabular-nums">
                      الفئة: {reward.category} ·{' '}
                      {reward.branchId
                        ? `الفرع: ${branchNameById.get(reward.branchId) || 'فرع محدد'}`
                        : 'جميع الفروع'}{' '}
                      · القيمة التقديرية: {reward.valueIqd.toLocaleString('en-US')} د.ع
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="px-4 py-3 border-t border-slate-100 bg-[#F8FAFC] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleMerchantRewardActive(reward.id)}
                    className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{active ? 'إيقاف' : 'تفعيل'}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(reward)}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#071022] text-[11px] font-semibold cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>تعديل</span>
                    </button>

                    {confirmDeleteId === reward.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            deleteMerchantReward(reward.id);
                            setConfirmDeleteId(null);
                          }}
                          className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          تأكيد
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-[11px] cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(reward.id)}
                        aria-label={`حذف ${reward.title}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Reward Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#040914]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          onClick={() => {
            setModalOpen(false);
            resetForm();
          }}
        >
          <div
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white rounded-2xl p-5 sm:p-6 shadow-2xl my-auto animate-modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <h3 className="text-lg font-bold text-[#071022]">
                  {editingReward ? 'تعديل المكافأة' : 'إضافة مكافأة جديدة'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تظهر هذه المكافأة حصراً لزبائن {merchant.name} داخل المحفظة الرقمية
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  resetForm();
                }}
                aria-label="إغلاق"
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                <div className="sm:col-span-5 aspect-[4/3] rounded-xl overflow-hidden bg-[#071022]">
                  <SafeImage
                    src={imageUrl || getPresetImageForRewardTitle(title)}
                    alt={title || 'معاينة المكافأة'}
                    fallbackLabel={title || 'معاينة المكافأة'}
                    fallbackIcon="gift"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="sm:col-span-7 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      اسم المكافأة
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => {
                        const val = e.target.value;
                        setTitle(val);
                        if (!imageIsCustom) {
                          const match = getPresetImageForRewardTitle(val);
                          if (match) setImageUrl(match);
                        }
                        if (formError) setFormError(null);
                      }}
                      placeholder="مثال: شاي، قهوة، أركيلة، مشروب بارد، عطر"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-[#071022]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      وصف مختصر (اختياري)
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="مثال: صالحة يومياً في جميع الأوقات"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-[#071022]"
                    />
                  </div>

                  {/* Reward Type Single Selector */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-600">نوع المكافأة</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRewardMode('points')}
                        className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          rewardMode === 'points'
                            ? 'bg-[#071022] border-[#071022] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>مقابل نقاط</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRewardMode('voucher')}
                        className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          rewardMode === 'voucher'
                            ? 'bg-[#1D63ED] border-[#1D63ED] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>مقابل قسيمة / أختام</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Optional Branch Link */}
              {merchantBranches.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    الفرع المرتبط بالمكافأة (اختياري)
                  </label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-[#071022]"
                  >
                    <option value="">جميع فروع {merchant.name}</option>
                    {merchantBranches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Conditional Fields Based on Reward Mode */}
              {rewardMode === 'points' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-[#F4F7FB] border border-slate-200 p-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#071022] mb-1">
                      عدد النقاط المطلوبة
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={pointsCost}
                      onChange={(e) => {
                        setPointsCost(normalizeArabicDigits(e.target.value));
                        if (formError) setFormError(null);
                      }}
                      placeholder="50"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-bold tabular-nums text-[#071022]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      الفئة
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as RewardItem['category'])}
                      className="w-full h-10 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#071022]"
                    >
                      <option value="مشروبات">مشروبات</option>
                      <option value="مأكولات">مأكولات</option>
                      <option value="خصومات">خصومات</option>
                      <option value="خدمات">خدمات</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      القيمة التقديرية (د.ع)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={valueIqd}
                      onChange={(e) => setValueIqd(normalizeArabicDigits(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs tabular-nums text-[#071022]"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-[#EEF4FF] border border-[#1D63ED]/20 p-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#071022] mb-1">
                      عدد الأختام المطلوبة أو قيمة القسيمة
                    </label>
                    <input
                      type="text"
                      value={voucherLabel}
                      onChange={(e) => {
                        setVoucherLabel(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="مثال: 6 أختام أو قسيمة خصم 5,000 د.ع"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-[#071022]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      عدد الأختام (اختياري)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={stampsCost}
                      onChange={(e) => {
                        setStampsCost(normalizeArabicDigits(e.target.value));
                        if (formError) setFormError(null);
                      }}
                      placeholder="6"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs tabular-nums text-[#071022]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      الفئة
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as RewardItem['category'])}
                      className="w-full h-10 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-[#071022]"
                    >
                      <option value="مشروبات">مشروبات</option>
                      <option value="مأكولات">مأكولات</option>
                      <option value="خصومات">خصومات</option>
                      <option value="خدمات">خدمات</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      القيمة التقديرية (د.ع)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={valueIqd}
                      onChange={(e) => setValueIqd(normalizeArabicDigits(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs tabular-nums text-[#071022]"
                    />
                  </div>
                </div>
              )}

              {/* Image Picker */}
              <div className="pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-[#071022] mb-2">صورة المكافأة (اختياري)</p>
                <RewardImagePicker
                  imageUrl={imageUrl}
                  isCustom={imageIsCustom}
                  previewTitle={title || 'المكافأة'}
                  onChange={(url, custom) => {
                    setImageUrl(url);
                    setImageIsCustom(custom);
                  }}
                  onPresetClick={(preset) => {
                    setImageUrl(preset.imageUrl);
                    setImageIsCustom(false);
                    if (!title.trim()) setTitle(preset.rewardTitle);
                  }}
                  defaultImageUrl=""
                />
              </div>

              {/* Active Toggle */}
              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-[#071022]">تفعيل المكافأة فوراً</p>
                  <p className="text-[11px] text-slate-500">
                    عند التفعيل تظهر مباشرة لزبائن {merchant.name} في محفظتهم
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-[#1D63ED]"
                />
              </label>

              {/* Submit */}
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {submitting
                      ? 'جارٍ الحفظ...'
                      : editingReward
                        ? 'حفظ التعديلات'
                        : 'إضافة المكافأة'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setModalOpen(false);
                    resetForm();
                  }}
                  className="h-11 px-5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
