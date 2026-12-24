import React, {useCallback, useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {Bell, CheckCheck, X} from 'lucide-react';
import {
  CUSTOMER_NOTIFICATIONS_UPDATED_EVENT,
  CustomerNotificationRecord,
  fetchCustomerNotificationsAcrossCafes,
  fetchCustomerNotificationsForCafe,
  markAllCustomerNotificationsRead,
  markCustomerNotificationRead,
} from '../lib/customerNotifications';

interface CustomerNotificationsInboxProps {
  cafeId?: string;
  customerId?: string;
  customerIds?: string[];
  tone?: 'light' | 'dark';
  label?: string;
}

function formatNotifDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ar-IQ', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CustomerNotificationsInbox({
  cafeId,
  customerId,
  customerIds,
  tone = 'light',
  label = 'الإشعارات',
}: CustomerNotificationsInboxProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CustomerNotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const idsKey = (customerIds || []).join(',');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      if (cafeId) {
        const res = await fetchCustomerNotificationsForCafe(cafeId, customerId);
        setItems(res);
      } else if (customerIds && customerIds.length > 0) {
        const res = await fetchCustomerNotificationsAcrossCafes(customerIds);
        setItems(res);
      } else {
        setItems([]);
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cafeId, customerId, idsKey]);

  useEffect(() => {
    void loadNotifications();
    const handler = () => void loadNotifications();
    window.addEventListener(CUSTOMER_NOTIFICATIONS_UPDATED_EVENT, handler);
    return () => window.removeEventListener(CUSTOMER_NOTIFICATIONS_UPDATED_EVENT, handler);
  }, [loadNotifications]);

  const unreadCount = items.filter((i) => !i.isRead).length;

  const handleMarkOne = async (item: CustomerNotificationRecord) => {
    if (item.isRead) return;
    setItems((prev) => prev.map((x) => (x.id === item.id ? {...x, isRead: true} : x)));
    await markCustomerNotificationRead(item.id);
  };

  const handleMarkAll = async () => {
    const unreadIds = items.filter((i) => !i.isRead).map((i) => i.id);
    if (unreadIds.length === 0) return;
    setItems((prev) => prev.map((x) => ({...x, isRead: true})));
    await markAllCustomerNotificationsRead(unreadIds);
  };

  const isDark = tone === 'dark';

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void loadNotifications();
        }}
        className={`relative inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          isDark
            ? 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
            : 'bg-white hover:bg-[#EEF4FF] border-slate-200 hover:border-[#1D63ED]/40 text-[#071022]'
        }`}
      >
        <Bell className={`w-4 h-4 ${isDark ? 'text-[#93C5FD]' : 'text-[#1D63ED]'}`} />
        <span>{label}</span>
        {unreadCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#040914]/65 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full max-w-md max-h-[85vh] bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-modal-enter"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-[#071022] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#93C5FD]" />
                  <h3 className="text-sm font-bold">مركز الإشعارات</h3>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-[10px] font-bold tabular-nums">
                      {unreadCount} غير مقروء
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAll()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>قراءة الكل</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                    aria-label="إغلاق"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
                {loading && items.length === 0 ? (
                  <p className="text-center text-xs text-slate-500 py-8">جارٍ تحميل الإشعارات...</p>
                ) : items.length === 0 ? (
                  <div className="text-center py-10 space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-[#F4F7FB] text-slate-400 flex items-center justify-center mx-auto">
                      <Bell className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-bold text-[#071022]">لا توجد إشعارات بعد</p>
                    <p className="text-xs text-slate-500">
                      ستظهر هنا الرسائل والعروض المرسلة لك مباشرة من الأنشطة التجارية.
                    </p>
                  </div>
                ) : (
                  items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleMarkOne(item)}
                      className={`w-full text-right p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                        item.isRead
                          ? 'bg-white border-slate-200'
                          : 'bg-[#EEF4FF]/70 border-[#1D63ED]/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {!item.isRead && (
                            <span className="w-2 h-2 rounded-full bg-[#1D63ED] shrink-0" />
                          )}
                          <p className="text-xs font-bold text-[#071022] truncate">{item.title}</p>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {formatNotifDate(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{item.body}</p>
                      {item.cafeName && (
                        <p className="text-[10px] font-semibold text-[#1D63ED]">{item.cafeName}</p>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
