import {supabase} from './supabase';

export const CUSTOMER_NOTIFICATIONS_UPDATED_EVENT = 'wafr:customer-notifications-updated';
const STORAGE_KEY = 'wafr_customer_notifications_v1';
const MAX_LOCAL_NOTIFICATIONS = 300;

export interface CustomerNotificationRecord {
  id: string;
  cafeId: string;
  cafeName?: string;
  customerId: string;
  customerName?: string;
  title: string;
  body: string;
  createdAt: string;
  isRead: boolean;
  senderName?: string;
  source: 'supabase' | 'local';
}

export const CUSTOMER_NOTIFICATIONS_SETUP_SQL = `CREATE TABLE IF NOT EXISTS public.customer_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL,
  cafe_name text,
  customer_id text NOT NULL,
  customer_name text,
  title text NOT NULL,
  body text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  sender_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_notifications_cafe_customer
  ON public.customer_notifications (cafe_id, customer_id, created_at DESC);`;

function normalizeKey(value?: string | null): string {
  return String(value || '').trim().toLowerCase();
}

function readLocalNotifications(): CustomerNotificationRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomerNotificationRecord =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as CustomerNotificationRecord).id === 'string' &&
            typeof (item as CustomerNotificationRecord).cafeId === 'string' &&
            typeof (item as CustomerNotificationRecord).customerId === 'string' &&
            typeof (item as CustomerNotificationRecord).title === 'string'
        )
    );
  } catch {
    return [];
  }
}

function writeLocalNotifications(list: CustomerNotificationRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = [...list]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, MAX_LOCAL_NOTIFICATIONS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent(CUSTOMER_NOTIFICATIONS_UPDATED_EVENT));
  } catch {
    // ignore quota errors
  }
}

function mapDbRow(row: Record<string, unknown>): CustomerNotificationRecord {
  return {
    id: String(row.id || `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    cafeId: String(row.cafe_id || ''),
    cafeName: typeof row.cafe_name === 'string' ? row.cafe_name : undefined,
    customerId: String(row.customer_id || ''),
    customerName: typeof row.customer_name === 'string' ? row.customer_name : undefined,
    title: String(row.title || 'إشعار جديد'),
    body: String(row.body || ''),
    createdAt:
      typeof row.created_at === 'string' && row.created_at
        ? row.created_at
        : new Date().toISOString(),
    isRead: Boolean(row.is_read),
    senderName: typeof row.sender_name === 'string' ? row.sender_name : undefined,
    source: 'supabase',
  };
}

function isMissingTableError(error: {code?: string; message?: string} | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('relation') && msg.includes('does not exist')
  );
}

function isValidUuid(value?: string | null): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value || '').trim()
  );
}

export interface SendCustomerNotificationsResult {
  ok: boolean;
  total: number;
  supabaseCount: number;
  localCount: number;
  storage: 'supabase' | 'local';
  warning?: string;
  batchId: string;
}

export async function sendMerchantCustomerNotifications(params: {
  cafeId: string;
  cafeName: string;
  recipients: Array<{id: string; name: string}>;
  title: string;
  body: string;
  senderName?: string;
}): Promise<SendCustomerNotificationsResult> {
  const cleanedTitle = params.title.trim();
  const cleanedBody = params.body.trim();
  const batchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();

  if (!params.cafeId || params.recipients.length === 0 || !cleanedTitle || !cleanedBody) {
    return {
      ok: false,
      total: 0,
      supabaseCount: 0,
      localCount: 0,
      storage: 'local',
      warning: 'يرجى تحديد زبون واحد على الأقل وإدخال عنوان ونص الرسالة.',
      batchId,
    };
  }

  // Deduplicate recipients by id
  const uniqueRecipientsMap = new Map<string, {id: string; name: string}>();
  params.recipients.forEach((r) => {
    const key = normalizeKey(r.id);
    if (key && !uniqueRecipientsMap.has(key)) {
      uniqueRecipientsMap.set(key, r);
    }
  });
  const recipients = Array.from(uniqueRecipientsMap.values());

  const localRecords: CustomerNotificationRecord[] = recipients.map((rec, idx) => ({
    id: `notif-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    cafeId: params.cafeId,
    cafeName: params.cafeName,
    customerId: rec.id,
    customerName: rec.name,
    title: cleanedTitle,
    body: cleanedBody,
    createdAt: nowIso,
    isRead: false,
    senderName: params.senderName,
    source: 'local',
  }));

  if (isValidUuid(params.cafeId)) {
    try {
      const rows = recipients.map((rec) => ({
        cafe_id: params.cafeId,
        cafe_name: params.cafeName,
        customer_id: rec.id,
        customer_name: rec.name,
        title: cleanedTitle,
        body: cleanedBody,
        is_read: false,
        sender_name: params.senderName || null,
      }));

      const {data, error} = await supabase
        .from('customer_notifications')
        .insert(rows)
        .select('*');

      if (!error && Array.isArray(data) && data.length > 0) {
        const remoteRecords = data.map((row) => mapDbRow(row as Record<string, unknown>));
        const existingLocal = readLocalNotifications();
        writeLocalNotifications([...remoteRecords, ...existingLocal]);
        return {
          ok: true,
          total: recipients.length,
          supabaseCount: remoteRecords.length,
          localCount: 0,
          storage: 'supabase',
          batchId,
        };
      }

      const existingLocal = readLocalNotifications();
      writeLocalNotifications([...localRecords, ...existingLocal]);
      const warning = isMissingTableError(error)
        ? 'جدول customer_notifications غير متوفر في Supabase بعد؛ تم حفظ الإشعارات محلياً لتظهر فوراً في صندوق إشعارات الزبون على هذا الجهاز.'
        : `تعذر المزامنة مع الخادم (${error?.code || 'خطأ مؤقت'})؛ تم حفظ الإشعارات محلياً كنسخة احتياطية.`;

      return {
        ok: true,
        total: recipients.length,
        supabaseCount: 0,
        localCount: localRecords.length,
        storage: 'local',
        warning,
        batchId,
      };
    } catch {
      const existingLocal = readLocalNotifications();
      writeLocalNotifications([...localRecords, ...existingLocal]);
      return {
        ok: true,
        total: recipients.length,
        supabaseCount: 0,
        localCount: localRecords.length,
        storage: 'local',
        warning: 'تعذر الاتصال بالخادم حالياً؛ تم حفظ الإشعارات محلياً لتظهر داخل الحساب.',
        batchId,
      };
    }
  }

  const existingLocal = readLocalNotifications();
  writeLocalNotifications([...localRecords, ...existingLocal]);
  return {
    ok: true,
    total: recipients.length,
    supabaseCount: 0,
    localCount: localRecords.length,
    storage: 'local',
    batchId,
  };
}

export async function fetchCustomerNotificationsForCafe(
  cafeId: string,
  customerId?: string
): Promise<CustomerNotificationRecord[]> {
  const targetCafe = normalizeKey(cafeId);
  const targetCustomer = normalizeKey(customerId);
  const byId = new Map<string, CustomerNotificationRecord>();

  if (isValidUuid(cafeId)) {
    try {
      let query = supabase
        .from('customer_notifications')
        .select('*')
        .eq('cafe_id', cafeId)
        .order('created_at', {ascending: false})
        .limit(100);
      if (customerId && customerId.trim()) {
        query = query.eq('customer_id', customerId.trim());
      }
      const {data, error} = await query;
      if (!error && Array.isArray(data)) {
        data.forEach((row) => {
          const mapped = mapDbRow(row as Record<string, unknown>);
          byId.set(mapped.id, mapped);
        });
      }
    } catch {
      // fall through to local cache
    }
  }

  readLocalNotifications().forEach((rec) => {
    if (normalizeKey(rec.cafeId) !== targetCafe) return;
    if (targetCustomer && normalizeKey(rec.customerId) !== targetCustomer) return;
    if (!byId.has(rec.id)) {
      byId.set(rec.id, rec);
    }
  });

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function fetchCustomerNotificationsAcrossCafes(
  customerIds: string[]
): Promise<CustomerNotificationRecord[]> {
  const normalizedIds = new Set(customerIds.map((id) => normalizeKey(id)).filter(Boolean));
  if (normalizedIds.size === 0) return [];
  const rawIds = Array.from(new Set(customerIds.map((id) => id.trim()).filter(Boolean)));
  const byId = new Map<string, CustomerNotificationRecord>();

  try {
    const {data, error} = await supabase
      .from('customer_notifications')
      .select('*')
      .in('customer_id', rawIds)
      .order('created_at', {ascending: false})
      .limit(100);
    if (!error && Array.isArray(data)) {
      data.forEach((row) => {
        const mapped = mapDbRow(row as Record<string, unknown>);
        byId.set(mapped.id, mapped);
      });
    }
  } catch {
    // fall through to local cache
  }

  readLocalNotifications().forEach((rec) => {
    if (!normalizedIds.has(normalizeKey(rec.customerId))) return;
    if (!byId.has(rec.id)) {
      byId.set(rec.id, rec);
    }
  });

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function markCustomerNotificationRead(
  notificationId: string
): Promise<void> {
  const local = readLocalNotifications();
  const next = local.map((rec) =>
    rec.id === notificationId ? {...rec, isRead: true} : rec
  );
  writeLocalNotifications(next);

  if (isValidUuid(notificationId)) {
    try {
      await supabase
        .from('customer_notifications')
        .update({is_read: true})
        .eq('id', notificationId);
    } catch {
      // ignore network errors
    }
  }
}

export async function markAllCustomerNotificationsRead(
  ids: string[]
): Promise<void> {
  const idSet = new Set(ids);
  if (idSet.size === 0) return;

  const local = readLocalNotifications();
  const next = local.map((rec) => (idSet.has(rec.id) ? {...rec, isRead: true} : rec));
  writeLocalNotifications(next);

  const uuidIds = ids.filter((id) => isValidUuid(id));
  if (uuidIds.length > 0) {
    try {
      await supabase
        .from('customer_notifications')
        .update({is_read: true})
        .in('id', uuidIds);
    } catch {
      // ignore network errors
    }
  }
}
