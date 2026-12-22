import {createClient} from '@supabase/supabase-js';

function cleanEnvValue(raw: unknown, fallback: string): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
  return cleaned || fallback;
}

export const SUPABASE_URL = cleanEnvValue(
  import.meta.env.VITE_SUPABASE_URL,
  'https://ddpnckwcxfiytpryjryg.supabase.co'
).replace(/\/+$/, '');

export const SUPABASE_PUBLISHABLE_KEY = cleanEnvValue(
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  'sb_publishable_gNWOwW7uQtJMBPL5MSedpw_MgIjnecp'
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
