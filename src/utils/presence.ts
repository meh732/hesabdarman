import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { CURRENT_APP_VERSION } from './appUpdater';
import { isRunningInAndroidApk } from './notifications';

const DEVICE_ID_KEY = 'hesabdari_anon_device_id';
const LAST_HEARTBEAT_KEY = 'hesabdari_last_hb_ts';
const HEARTBEAT_CREATED_KEY = 'hesabdari_hb_created';
const HEARTBEAT_INTERVAL_MS = 4 * 60 * 1000; // 4 minutes throttle to save quota
const ONLINE_WINDOW_MS = 5 * 60 * 1000; // active within last 5 minutes = online
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export const TELEGRAM_URL_PATTERN = /^(https:\/\/t\.me\/[a-zA-Z0-9_+/-]+)?$/;

export type ClientPlatform = 'android' | 'web' | 'pwa';

export interface CommunityConfig {
  telegramChannelUrl: string;
  telegramGroupUrl: string;
  updatedAt?: string;
}

export interface LiveUserStats {
  totalInstalls: number;
  onlineNow: number;
  activeToday: number;
  activeWeek: number;
  sampledCount: number;
  byPlatform: Record<ClientPlatform, number>;
  fetchedAt: string;
}

export function isAdminUser(user: User | null): boolean {
  if (!user) return false;
  return Boolean(user.emailVerified && user.email === ADMIN_EMAIL);
}

export function normalizeTelegramUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (/^@[a-zA-Z0-9_]{3,64}$/.test(trimmed)) {
    return `https://t.me/${trimmed.slice(1)}`;
  }
  if (/^[a-zA-Z0-9_]{3,64}$/.test(trimmed)) {
    return `https://t.me/${trimmed}`;
  }
  if (/^t\.me\/[a-zA-Z0-9_+/-]+$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  if (/^http:\/\/t\.me\//i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }
  return trimmed;
}

export function isValidTelegramUrl(url: string): boolean {
  if (url.length > 200) return false;
  return TELEGRAM_URL_PATTERN.test(url);
}

function getClientPlatform(): ClientPlatform {
  if (isRunningInAndroidApk()) return 'android';
  if (
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true)
  ) {
    return 'pwa';
  }
  return 'web';
}

function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'web_ssr_placeholder';
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(12);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const id = `dev_${hex}`.slice(0, 64);
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`.slice(0, 64);
  }
}

/**
 * Sends a lightweight anonymous presence heartbeat (zero personal or financial data).
 * Throttled to once every 4 minutes per device to stay well within Firestore free-tier quota.
 */
export async function sendPresenceHeartbeat(force = false): Promise<void> {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const now = Date.now();
  try {
    const lastTs = Number(localStorage.getItem(LAST_HEARTBEAT_KEY) || '0');
    if (!force && now - lastTs < HEARTBEAT_INTERVAL_MS) return;
    localStorage.setItem(LAST_HEARTBEAT_KEY, String(now));
  } catch {
    // Ignore storage errors
  }

  const deviceId = getOrCreateDeviceId();
  const platform = getClientPlatform();
  const appVersion = CURRENT_APP_VERSION.slice(0, 32);
  const path = `app_presence/${deviceId}`;
  const ref = doc(db, 'app_presence', deviceId);

  const alreadyCreated = (() => {
    try {
      return localStorage.getItem(HEARTBEAT_CREATED_KEY) === '1';
    } catch {
      return false;
    }
  })();

  if (alreadyCreated) {
    try {
      await updateDoc(ref, {
        platform,
        appVersion,
        lastSeenAt: serverTimestamp(),
      });
      return;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'not-found') {
        try {
          localStorage.removeItem(HEARTBEAT_CREATED_KEY);
        } catch {
          // ignore
        }
      } else {
        // Silent in background for offline/transient failures
        return;
      }
    }
  }

  try {
    await setDoc(ref, {
      deviceId,
      platform,
      appVersion,
      firstSeenAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
    try {
      localStorage.setItem(HEARTBEAT_CREATED_KEY, '1');
    } catch {
      // ignore
    }
  } catch (err) {
    const code = (err as { code?: string })?.code;
    // If doc already exists (e.g. localStorage cleared or reinstall), update instead
    if (code === 'permission-denied') {
      try {
        await updateDoc(ref, {
          platform,
          appVersion,
          lastSeenAt: serverTimestamp(),
        });
        try {
          localStorage.setItem(HEARTBEAT_CREATED_KEY, '1');
        } catch {
          // ignore
        }
      } catch {
        // Stay silent so offline accounting UX is never disrupted
        void path;
      }
    }
  }
}

export async function fetchCommunityConfig(): Promise<CommunityConfig | null> {
  const path = 'app_config/community';
  try {
    const snap = await getDoc(doc(db, 'app_config', 'community'));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      telegramChannelUrl?: string;
      telegramGroupUrl?: string;
      updatedAt?: Timestamp;
    };
    return {
      telegramChannelUrl:
        typeof data.telegramChannelUrl === 'string' && isValidTelegramUrl(data.telegramChannelUrl)
          ? data.telegramChannelUrl
          : '',
      telegramGroupUrl:
        typeof data.telegramGroupUrl === 'string' && isValidTelegramUrl(data.telegramGroupUrl)
          ? data.telegramGroupUrl
          : '',
      updatedAt: data.updatedAt?.toDate?.().toISOString(),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('offline') || (err as { code?: string })?.code === 'unavailable') {
      return null;
    }
    if ((err as { code?: string })?.code === 'permission-denied') {
      handleFirestoreError(err, OperationType.GET, path);
    }
    return null;
  }
}

export async function saveCommunityConfig(
  telegramChannelInput: string,
  telegramGroupInput: string
): Promise<CommunityConfig> {
  const user = auth.currentUser;
  if (!isAdminUser(user) || !user) {
    throw new Error('فقط حساب مدیر مجاز به ویرایش لینک‌های عمومی است.');
  }

  const telegramChannelUrl = normalizeTelegramUrl(telegramChannelInput);
  const telegramGroupUrl = normalizeTelegramUrl(telegramGroupInput);

  if (!isValidTelegramUrl(telegramChannelUrl)) {
    throw new Error('لینک کانال تلگرام معتبر نیست (مثال: https://t.me/your_channel).');
  }
  if (!isValidTelegramUrl(telegramGroupUrl)) {
    throw new Error('لینک گروه تلگرام معتبر نیست (مثال: https://t.me/your_group).');
  }

  const path = 'app_config/community';
  const ref = doc(db, 'app_config', 'community');
  try {
    await setDoc(ref, {
      telegramChannelUrl,
      telegramGroupUrl,
      updatedAt: serverTimestamp(),
      updatedBy: user.uid,
    });
    return {
      telegramChannelUrl,
      telegramGroupUrl,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchAdminLiveStats(): Promise<LiveUserStats> {
  const user = auth.currentUser;
  if (!isAdminUser(user)) {
    throw new Error('دسترسی به آمار آنلاین فقط برای مدیر برنامه مجاز است.');
  }

  const colPath = 'app_presence';
  try {
    const colRef = collection(db, colPath);
    const [countSnap, recentSnap] = await Promise.all([
      getCountFromServer(colRef),
      getDocs(query(colRef, orderBy('lastSeenAt', 'desc'), limit(1000))),
    ]);

    const nowMs = Date.now();
    let onlineNow = 0;
    let activeToday = 0;
    let activeWeek = 0;
    const byPlatform: Record<ClientPlatform, number> = {
      android: 0,
      web: 0,
      pwa: 0,
    };

    recentSnap.forEach((d) => {
      const data = d.data() as { lastSeenAt?: Timestamp; platform?: string };
      const lastMs = data.lastSeenAt?.toMillis?.() ?? 0;
      const diff = nowMs - lastMs;
      if (lastMs > 0) {
        if (diff <= ONLINE_WINDOW_MS) onlineNow += 1;
        if (diff <= DAY_MS) activeToday += 1;
        if (diff <= WEEK_MS) activeWeek += 1;
      }
      if (data.platform === 'android' || data.platform === 'web' || data.platform === 'pwa') {
        byPlatform[data.platform] += 1;
      }
    });

    const totalInstalls = Math.max(countSnap.data().count, recentSnap.size);

    return {
      totalInstalls,
      onlineNow,
      activeToday,
      activeWeek,
      sampledCount: recentSnap.size,
      byPlatform,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}
