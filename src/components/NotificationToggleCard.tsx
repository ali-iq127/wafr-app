import React, {useMemo, useState} from 'react';
import {Bell, BellOff, BellRing, Send} from 'lucide-react';
import {
  IFRAME_NOTIFICATIONS_NOTICE,
  isRunningInIframe,
  useWafr,
} from '../context/WafrContext';

interface NotificationToggleCardProps {
  tone?: 'dark' | 'light';
}

export function NotificationToggleCard({tone = 'dark'}: NotificationToggleCardProps) {
  const {pushPermission, requestPushPermission, sendTestBrowserNotification} = useWafr();
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isDark = tone === 'dark';
  const inIframe = useMemo(() => isRunningInIframe(), []);
  const showIframeNotice = inIframe && pushPermission !== 'granted';

  const statusMeta =
    pushPermission === 'granted'
      ? {
          label: 'مفعّل',
          badgeClass: isDark
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200',
        }
      : showIframeNotice
        ? {
            label: 'في المعاينة',
            badgeClass: isDark
              ? 'bg-amber-500/15 text-amber-200 border-amber-400/25'
              : 'bg-amber-50 text-amber-800 border-amber-200',
          }
        : pushPermission === 'denied'
          ? {
              label: 'محظور',
              badgeClass: isDark
                ? 'bg-rose-500/20 text-rose-300 border-rose-400/30'
                : 'bg-rose-50 text-rose-700 border-rose-200',
            }
          : pushPermission === 'unsupported'
            ? {
                label: 'غير مدعوم',
                badgeClass: isDark
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/30'
                  : 'bg-amber-50 text-amber-800 border-amber-200',
              }
            : {
                label: 'غير مفعّل',
                badgeClass: isDark
                  ? 'bg-white/10 text-slate-300 border-white/15'
                  : 'bg-slate-100 text-slate-600 border-slate-200',
              };

  const handleEnable = async () => {
    if (busy || pushPermission === 'unsupported' || showIframeNotice) return;
    setTestFeedback(null);
    setBusy(true);
    try {
      await requestPushPermission();
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = () => {
    const res = sendTestBrowserNotification();
    setTestFeedback(res.message);
    window.setTimeout(() => setTestFeedback(null), 4000);
  };

  return (
    <div
      className={`rounded-xl p-2.5 space-y-2 border ${
        isDark
          ? 'bg-white/[0.04] border-white/10 text-white'
          : 'bg-white border-slate-200 text-[#071022]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {showIframeNotice ? (
            <Bell className={`w-4 h-4 shrink-0 ${isDark ? 'text-amber-300' : 'text-amber-600'}`} />
          ) : pushPermission === 'denied' ? (
            <BellOff className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-300' : 'text-rose-600'}`} />
          ) : pushPermission === 'granted' ? (
            <BellRing className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-300' : 'text-emerald-600'}`} />
          ) : (
            <Bell className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#7EA9FB]' : 'text-[#1D63ED]'}`} />
          )}
          <span className="text-[11px] font-semibold truncate">تفعيل الإشعارات</span>
        </div>

        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${statusMeta.badgeClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      {pushPermission === 'granted' ? (
        <button
          type="button"
          onClick={handleSendTest}
          className={`w-full h-8 px-2.5 rounded-lg inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
            isDark
              ? 'bg-white/10 hover:bg-white/15 text-emerald-200'
              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
          }`}
        >
          <Send className="w-3 h-3" />
          <span>إرسال إشعار تجريبي</span>
        </button>
      ) : showIframeNotice ? (
        <p
          className={`text-[10px] leading-relaxed rounded-lg px-2 py-1.5 border ${
            isDark
              ? 'bg-amber-500/10 border-amber-400/20 text-amber-100/90'
              : 'bg-amber-50 border-amber-200/80 text-amber-900'
          }`}
        >
          {IFRAME_NOTIFICATIONS_NOTICE}
        </p>
      ) : pushPermission === 'denied' ? (
        <p className={`text-[10px] leading-relaxed ${isDark ? 'text-rose-200/90' : 'text-rose-700'}`}>
          الإشعارات محظورة من المتصفح. افتح أيقونة القفل بجانب رابط الموقع واسمح بالإشعارات ثم أعد تحميل الصفحة.
        </p>
      ) : pushPermission === 'unsupported' ? (
        <p className={`text-[10px] leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-500'}`}>
          هذا المتصفح لا يدعم إشعارات سطح المكتب.
        </p>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleEnable()}
          className="w-full h-8 px-2.5 rounded-lg bg-[#1D63ED] hover:bg-[#2E73F7] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Bell className="w-3 h-3" />
          <span>{busy ? 'جارٍ الطلب...' : 'تفعيل الإشعارات'}</span>
        </button>
      )}

      {testFeedback && (
        <p className={`text-[10px] text-center ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
          {testFeedback}
        </p>
      )}
    </div>
  );
}
