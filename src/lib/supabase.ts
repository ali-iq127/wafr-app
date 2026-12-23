import {createClient} from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://ddpnckwcxfiytpryjryg.supabase.co';
const FALLBACK_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_gNWOwW7uQtJMBPL5MSedpw_MgIjnecp';

function cleanEnvValue(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
}

function normalizeSupabaseUrl(raw: unknown, fallback: string): string {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned || /^(undefined|null)$/i.test(cleaned) || /^YOUR_/i.test(cleaned)) return fallback;

  const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(withProtocol);
    if (!parsed.hostname) return fallback;
    // Strip accidental Supabase API subpaths (e.g. /rest/v1, /auth/v1, /storage/v1), query, and hash
    const strippedPath = parsed.pathname
      .replace(/\/+(rest|auth|storage|functions|realtime|graphql)\/v\d+.*$/i, '')
      .replace(/\/+$/, '');
    if (/(?:^|\.)supabase\.(co|in)$/i.test(parsed.hostname)) {
      return parsed.origin;
    }
    return `${parsed.origin}${strippedPath}`.replace(/\/+$/, '');
  } catch {
    return (
      withProtocol
        .replace(/[?#].*$/, '')
        .replace(/\/+(rest|auth|storage|functions|realtime|graphql)\/v\d+.*$/i, '')
        .replace(/\/+$/, '') || fallback
    );
  }
}

function normalizeSupabaseKey(raw: unknown, fallback: string): string {
  const cleaned = cleanEnvValue(raw).replace(/^Bearer\s+/i, '').trim();
  if (!cleaned || /^(undefined|null)$/i.test(cleaned) || /^YOUR_/i.test(cleaned)) return fallback;
  return cleaned;
}

export const SUPABASE_URL = normalizeSupabaseUrl(
  import.meta.env.VITE_SUPABASE_URL,
  FALLBACK_SUPABASE_URL
);

export const SUPABASE_HOST = (() => {
  try {
    return new URL(SUPABASE_URL).hostname;
  } catch {
    return SUPABASE_URL;
  }
})();

declare const __WAFR_BUILD_ID__: string | undefined;

export const WAFR_BUILD_ID: string =
  typeof __WAFR_BUILD_ID__ === 'string' && __WAFR_BUILD_ID__.trim()
    ? __WAFR_BUILD_ID__.trim()
    : 'dev-local';

export const SUPABASE_PUBLISHABLE_KEY = normalizeSupabaseKey(
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  FALLBACK_SUPABASE_PUBLISHABLE_KEY
);

function createSafeAuthStorage() {
  const memory = new Map<string, string>();
  let canUseLocalStorage = false;
  try {
    const testKey = '__wafr_auth_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    canUseLocalStorage = true;
  } catch {
    canUseLocalStorage = false;
  }

  return {
    getItem: (key: string) => {
      if (canUseLocalStorage) {
        try {
          return window.localStorage.getItem(key);
        } catch {
          return memory.get(key) ?? null;
        }
      }
      return memory.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      memory.set(key, value);
      if (canUseLocalStorage) {
        try {
          window.localStorage.setItem(key, value);
        } catch {
          // Keep session in memory fallback
        }
      }
    },
    removeItem: (key: string) => {
      memory.delete(key);
      if (canUseLocalStorage) {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Ignore removal failure
        }
      }
    },
  };
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: createSafeAuthStorage(),
  },
});

export type SupabaseConnectionState =
  | {status: 'checking'; message: string}
  | {status: 'connected'; message: string; cafesCount: number; lastCheckedAt: string}
  | {status: 'error'; code?: string; message: string; needsGrants?: boolean; lastCheckedAt: string};

export function nowTimeShort(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}
