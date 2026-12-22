import {AlertTriangle, Clock, MapPin, ShieldAlert} from 'lucide-react';
import {QrMismatchAlert} from '../types/wafr';

interface QrMismatchAlertsPanelProps {
  alerts: QrMismatchAlert[];
  title: string;
  subtitle?: string;
  showMerchantName?: boolean;
  emptyMessage?: string;
}

function formatAlertDateTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString('ar-IQ', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function QrMismatchAlertsPanel({
  alerts,
  title,
  subtitle,
  showMerchantName = false,
  emptyMessage = 'لا توجد تنبيهات مسجّلة حتى الآن.',
}: QrMismatchAlertsPanelProps) {
  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#071022]">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{subtitle}</p>}
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-[#F4F7FB] text-xs font-bold text-[#071022] tabular-nums shrink-0">
          {alerts.length.toLocaleString('en-US')} تنبيه
        </span>
      </div>

      {alerts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] py-8 px-4 text-center text-xs text-slate-500">
          {emptyMessage}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                {showMerchantName && <th className="py-2.5 text-right font-medium">النشاط التجاري</th>}
                <th className="py-2.5 text-right font-medium">الفرع الأصلي للـ QR</th>
                <th className="py-2.5 text-right font-medium">سبب التنبيه</th>
                <th className="py-2.5 text-right font-medium">الزبون</th>
                <th className="py-2.5 text-right font-medium">الموقع / الإحداثيات</th>
                <th className="py-2.5 text-left font-medium">التاريخ والوقت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {alerts.map((alert) => {
                const hasCoords =
                  typeof alert.latitude === 'number' && typeof alert.longitude === 'number';
                return (
                  <tr key={alert.id} className="hover:bg-[#F8FAFC] transition-colors">
                    {showMerchantName && (
                      <td className="py-3 font-semibold text-[#071022] whitespace-nowrap">
                        {alert.merchantName}
                      </td>
                    )}
                    <td className="py-3">
                      <p className="font-semibold text-[#071022]">{alert.originalBranchName}</p>
                      {alert.scannedBranchParam && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          المسح من: {alert.scannedBranchParam}
                        </p>
                      )}
                    </td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>
                          {alert.reason === 'outside_gps'
                            ? 'خارج النطاق الجغرافي'
                            : 'فرع مختلف عن QR'}
                        </span>
                      </span>
                    </td>
                    <td className="py-3">
                      <p className="text-xs font-semibold text-[#071022]">
                        {alert.customerName || 'زبون مسجّل'}
                      </p>
                      {alert.customerPhone && (
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums" dir="ltr">
                          {alert.customerPhone}
                        </p>
                      )}
                    </td>
                    <td className="py-3">
                      {hasCoords ? (
                        <div className="flex items-start gap-1 text-[11px] text-slate-600">
                          <MapPin className="w-3.5 h-3.5 text-[#1D63ED] shrink-0 mt-0.5" />
                          <div>
                            <p className="font-mono tabular-nums" dir="ltr">
                              {alert.latitude!.toFixed(5)}, {alert.longitude!.toFixed(5)}
                            </p>
                            {typeof alert.distanceMeters === 'number' && (
                              <p className="text-slate-500 tabular-nums">
                                المسافة: {alert.distanceMeters.toLocaleString('en-US')} م
                              </p>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 text-left text-xs text-slate-500 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{formatAlertDateTime(alert.createdAt)}</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
