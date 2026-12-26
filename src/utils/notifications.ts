export interface AndroidBridgeInterface {
  isNativeAndroid?: () => boolean;
  hasSmsPermission?: () => boolean;
  requestSmsPermission?: () => void;
  setAppInstallTimestamp?: (tsMs: number) => void;
  requestNotificationPermission?: () => void;
  showNotification?: (title: string, body: string) => void;
  scheduleDailyReminder?: (hour: number, minute: number, enabled: boolean) => void;
  consumePendingSms?: () => string;
  readRecentBankSmsInbox?: (limit: number) => string;
  setConnectionConfig?: (mode: string, siteUrl: string, adsEnabled: boolean) => void;
  saveFileToDownloads?: (fileName: string, content: string, mimeType: string) => boolean;
  saveBase64FileToDownloads?: (fileName: string, base64Data: string, mimeType: string) => boolean;
  shareBase64File?: (
    fileName: string,
    base64Data: string,
    mimeType: string,
    caption: string
  ) => boolean;
  printCurrentPage?: (jobName: string) => void;
  fetchAlanchandLive?: () => string;
  getAppVersionInfo?: () => string;
  fetchGithubLatestRelease?: (repoSlug: string) => string;
  fetchGithubRepoStats?: (repoSlug: string) => string;
  downloadAndInstallApk?: (apkUrl: string, fileName: string) => boolean;
  saveAutoBackup?: (jsonContent: string) => boolean;
  checkAndRestoreLatestBackup?: () => string;
  startNativeVoiceRecognition?: () => boolean;
}

declare global {
  interface Window {
    AndroidBridge?: AndroidBridgeInterface;
    onAndroidSmsReceived?: (sender: string, body: string) => void;
    onAndroidSmsPermissionChanged?: (granted: boolean) => void;
    onAndroidUpdateProgress?: (status: string, pct: number, message: string) => void;
    onAndroidVoiceResult?: (transcript: string) => void;
    onAndroidVoiceError?: (errorMessage: string) => void;
    handleAndroidBack?: () => 'handled' | 'exit' | 'unhandled';
    __hesabdariChildBackHandlers?: Array<() => boolean>;
  }
}

export function registerChildBackHandler(handler: () => boolean): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!window.__hesabdariChildBackHandlers) {
    window.__hesabdariChildBackHandlers = [];
  }
  window.__hesabdariChildBackHandlers.push(handler);
  return () => {
    if (!window.__hesabdariChildBackHandlers) return;
    window.__hesabdariChildBackHandlers = window.__hesabdariChildBackHandlers.filter(
      (h) => h !== handler
    );
  };
}

export function runChildBackHandlers(): boolean {
  if (typeof window === 'undefined' || !window.__hesabdariChildBackHandlers?.length) {
    return false;
  }
  const handlers = [...window.__hesabdariChildBackHandlers];
  for (let i = handlers.length - 1; i >= 0; i--) {
    if (handlers[i]()) {
      return true;
    }
  }
  return false;
}

export function isRunningInAndroidApk(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.AndroidBridge?.isNativeAndroid?.()) return true;
  if (Boolean(window.AndroidBridge)) return true;
  if (window.location.hostname === 'appassets.androidplatform.net') return true;
  if (typeof navigator !== 'undefined' && /; wv\)/i.test(navigator.userAgent)) return true;
  return false;
}

export function downloadTextFile(fileName: string, content: string, mimeType: string): boolean {
  if (isRunningInAndroidApk() && window.AndroidBridge?.saveFileToDownloads) {
    try {
      return window.AndroidBridge.saveFileToDownloads(fileName, content, mimeType);
    } catch {
      // Fallback to browser download
    }
  }

  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getBrowserNotificationPermission(): NotificationPermissionState {
  if (isRunningInAndroidApk()) return 'granted';
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestAppNotificationPermission(): Promise<NotificationPermissionState> {
  if (isRunningInAndroidApk()) {
    window.AndroidBridge?.requestNotificationPermission?.();
    return 'granted';
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return Notification.permission;
  }
}

export async function sendAppNotification(title: string, body: string): Promise<boolean> {
  if (isRunningInAndroidApk() && window.AndroidBridge?.showNotification) {
    window.AndroidBridge.showNotification(title, body);
    return true;
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: './pwa-192x192.png',
          badge: './pwa-192x192.png',
          dir: 'rtl',
          lang: 'fa',
          tag: 'hesabdari-doc-reminder',
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: './pwa-192x192.png',
      dir: 'rtl',
      lang: 'fa',
    });
    return true;
  } catch {
    return false;
  }
}
