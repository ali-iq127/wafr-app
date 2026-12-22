import {AppRoute} from '../types/wafr';

export type CustomerTabId = 'wallet' | 'stamps' | 'rewards-qr' | 'history';
export type RewardsSubView = 'catalog' | 'myqr' | 'vouchers';

export interface PersistedCustomerNavState {
  activeBusinessId: string | null;
  activeBranchId: string | null;
  activeCustomerTab: CustomerTabId | null;
  rewardsView: RewardsSubView;
  updatedAt: number;
}

const NAV_STORAGE_PREFIX = 'wafr_customer_nav_v1:';
const NAV_STORAGE_LAST_KEY = `${NAV_STORAGE_PREFIX}last`;
const HASH_PREFIX = '#wafr?';

export function routeToCustomerTab(route: AppRoute): CustomerTabId | null {
  switch (route) {
    case 'customer':
      return 'wallet';
    case 'stamps':
      return 'stamps';
    case 'rewards':
      return 'rewards-qr';
    case 'transactions':
      return 'history';
    default:
      return null;
  }
}

export function customerTabToRoute(tab: CustomerTabId | null | undefined): AppRoute | null {
  switch (tab) {
    case 'wallet':
      return 'customer';
    case 'stamps':
      return 'stamps';
    case 'rewards-qr':
      return 'rewards';
    case 'history':
      return 'transactions';
    default:
      return null;
  }
}

function normalizeCustomerTab(raw?: string | null): CustomerTabId | null {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'wallet' || val === 'customer') return 'wallet';
  if (val === 'stamps') return 'stamps';
  if (val === 'rewards-qr' || val === 'rewards' || val === 'qr') return 'rewards-qr';
  if (val === 'history' || val === 'transactions') return 'history';
  return null;
}

function normalizeRewardsView(raw?: string | null): RewardsSubView {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'myqr' || val === 'vouchers' || val === 'catalog') return val;
  return 'catalog';
}

function normalizeSafeId(raw?: string | null): string | null {
  const cleaned = String(raw || '').trim();
  if (!cleaned || cleaned.length > 128) return null;
  return cleaned;
}

function getStorageKey(customerId?: string | null): string {
  const cleaned = normalizeSafeId(customerId);
  return cleaned ? `${NAV_STORAGE_PREFIX}${cleaned}` : NAV_STORAGE_LAST_KEY;
}

export function readCustomerNavFromHash(): Partial<PersistedCustomerNavState> | null {
  if (typeof window === 'undefined') return null;
  try {
    const hash = window.location.hash || '';
    if (!hash.startsWith(HASH_PREFIX)) return null;
    const params = new URLSearchParams(hash.slice(HASH_PREFIX.length));
    const tab = normalizeCustomerTab(params.get('tab'));
    const biz = normalizeSafeId(params.get('biz'));
    const branch = normalizeSafeId(params.get('branch'));
    const view = normalizeRewardsView(params.get('view'));
    if (!tab && !biz && !branch) return null;
    return {
      activeCustomerTab: tab,
      activeBusinessId: biz,
      activeBranchId: branch,
      rewardsView: view,
    };
  } catch {
    return null;
  }
}

export function readCustomerNavFromStorage(
  customerId?: string | null
): PersistedCustomerNavState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      (customerId ? window.localStorage.getItem(getStorageKey(customerId)) : null) ||
      window.localStorage.getItem(NAV_STORAGE_LAST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      activeBusinessId: normalizeSafeId(parsed.activeBusinessId as string | null),
      activeBranchId: normalizeSafeId(parsed.activeBranchId as string | null),
      activeCustomerTab: normalizeCustomerTab(parsed.activeCustomerTab as string | null),
      rewardsView: normalizeRewardsView(parsed.rewardsView as string | null),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function readInitialCustomerNav(
  customerId?: string | null
): PersistedCustomerNavState | null {
  const fromHash = readCustomerNavFromHash();
  const fromStorage = readCustomerNavFromStorage(customerId);
  if (!fromHash && !fromStorage) return null;
  return {
    activeBusinessId: fromHash?.activeBusinessId ?? fromStorage?.activeBusinessId ?? null,
    activeBranchId: fromHash?.activeBranchId ?? fromStorage?.activeBranchId ?? null,
    activeCustomerTab: fromHash?.activeCustomerTab ?? fromStorage?.activeCustomerTab ?? null,
    rewardsView: fromHash?.rewardsView ?? fromStorage?.rewardsView ?? 'catalog',
    updatedAt: fromStorage?.updatedAt ?? Date.now(),
  };
}

export function writeCustomerNavHash(state: PersistedCustomerNavState): void {
  if (typeof window === 'undefined') return;
  try {
    // Do NOT overwrite an active QR link query/hash before it is consumed
    const url = new URL(window.location.href);
    const hasPendingQrQuery =
      url.searchParams.has('cafe') ||
      url.searchParams.has('cafe_id') ||
      url.searchParams.has('cafeId');
    if (hasPendingQrQuery) return;

    if (!state.activeCustomerTab) {
      if (url.hash.startsWith(HASH_PREFIX)) {
        url.hash = '';
        window.history.replaceState({}, document.title, url.toString());
      }
      return;
    }

    const params = new URLSearchParams();
    params.set('tab', state.activeCustomerTab);
    if (state.activeBusinessId) {
      params.set('biz', state.activeBusinessId);
    }
    if (state.activeBranchId) {
      params.set('branch', state.activeBranchId);
    }
    if (state.activeCustomerTab === 'rewards-qr' && state.rewardsView !== 'catalog') {
      params.set('view', state.rewardsView);
    }

    const nextHash = `${HASH_PREFIX}${params.toString()}`;
    if (url.hash !== nextHash) {
      url.hash = nextHash;
      window.history.replaceState({}, document.title, url.toString());
    }
  } catch {
    // Ignore history API restrictions in sandboxed iframes
  }
}

export function clearCustomerNavHash(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.hash.startsWith(HASH_PREFIX)) {
      url.hash = '';
      window.history.replaceState({}, document.title, url.toString());
    }
  } catch {
    // Ignore history API restrictions
  }
}

export function saveCustomerNavState(
  state: PersistedCustomerNavState,
  customerId?: string | null
): void {
  if (typeof window === 'undefined') return;
  const serialized = JSON.stringify(state);
  try {
    if (customerId) {
      window.localStorage.setItem(getStorageKey(customerId), serialized);
    }
    window.localStorage.setItem(NAV_STORAGE_LAST_KEY, serialized);
  } catch {
    // Ignore storage quota errors
  }
  writeCustomerNavHash(state);
}

export function clearCustomerNavState(customerId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (customerId) {
      window.localStorage.removeItem(getStorageKey(customerId));
    }
    window.localStorage.removeItem(NAV_STORAGE_LAST_KEY);
  } catch {
    // Ignore storage errors
  }
  clearCustomerNavHash();
}
