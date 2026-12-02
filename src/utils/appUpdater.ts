import { isRunningInAndroidApk } from './notifications';

export const DEFAULT_GITHUB_REPO = 'meh732/hesabdarman';
export const CURRENT_APP_VERSION = '1.3.0';
export const CURRENT_APP_VERSION_CODE = 4;

export interface GithubUpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseTitle: string;
  releaseNotes: string;
  publishedAt?: string;
  apkDownloadUrl?: string;
  apkFileName?: string;
  releaseHtmlUrl: string;
  source: 'github_release' | 'github_package_json';
  checkedAt: string;
}

/**
 * Normalizes a tag or version like "v1.3.0-build.5" or "1.3.1" into numeric segments.
 */
function parseVersionParts(versionStr: string): number[] {
  const clean = versionStr.replace(/^v/i, '').trim();
  const mainPart = clean.split(/[-+]/)[0] || '0';
  const buildMatch = clean.match(/build\.(\d+)/i);
  const parts = mainPart.split('.').map((p) => Number(p.replace(/[^0-9]/g, '')) || 0);
  while (parts.length < 3) parts.push(0);
  if (buildMatch?.[1]) {
    parts.push(Number(buildMatch[1]) || 0);
  }
  return parts;
}

export function compareVersions(a: string, b: string): number {
  const pa = parseVersionParts(a);
  const pb = parseVersionParts(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function getInstalledAppVersion(): { versionName: string; versionCode: number } {
  if (isRunningInAndroidApk() && window.AndroidBridge?.getAppVersionInfo) {
    try {
      const raw = window.AndroidBridge.getAppVersionInfo();
      const parsed = JSON.parse(raw) as { versionName?: string; versionCode?: number };
      if (parsed?.versionName) {
        return {
          versionName: parsed.versionName,
          versionCode: Number(parsed.versionCode) || CURRENT_APP_VERSION_CODE,
        };
      }
    } catch {
      // Fallback
    }
  }
  return {
    versionName: CURRENT_APP_VERSION,
    versionCode: CURRENT_APP_VERSION_CODE,
  };
}

interface GithubReleaseAssetJson {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GithubReleaseApiJson {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  assets?: GithubReleaseAssetJson[];
}

export async function checkGithubAppUpdate(
  repoSlugInput?: string
): Promise<{ result: GithubUpdateCheckResult | null; error?: string }> {
  const repoSlug = (repoSlugInput || DEFAULT_GITHUB_REPO)
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\/+$/, '');

  if (!repoSlug || !repoSlug.includes('/')) {
    return { result: null, error: 'آدرس مخزن گیت‌هاب معتبر نیست.' };
  }

  const installed = getInstalledAppVersion();
  const checkedAt = new Date().toISOString();

  // 1. Try native bridge or direct fetch against GitHub Releases API
  let releaseRaw = '';
  if (isRunningInAndroidApk() && window.AndroidBridge?.fetchGithubLatestRelease) {
    try {
      releaseRaw = window.AndroidBridge.fetchGithubLatestRelease(repoSlug) || '';
    } catch {
      releaseRaw = '';
    }
  }

  if (!releaseRaw) {
    try {
      const resp = await fetch(`https://api.github.com/repos/${repoSlug}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });
      if (resp.ok) {
        releaseRaw = await resp.text();
      } else {
        const listResp = await fetch(
          `https://api.github.com/repos/${repoSlug}/releases?per_page=1`,
          {
            headers: { Accept: 'application/vnd.github+json' },
            cache: 'no-store',
          }
        );
        if (listResp.ok) {
          const list = (await listResp.json()) as GithubReleaseApiJson[];
          if (Array.isArray(list) && list[0]?.tag_name) {
            releaseRaw = JSON.stringify(list[0]);
          }
        }
      }
    } catch {
      // Fall through to package.json fallback
    }
  }

  if (releaseRaw) {
    try {
      const rel = JSON.parse(releaseRaw) as GithubReleaseApiJson;
      if (rel?.tag_name) {
        const latestVersion = rel.tag_name.replace(/^v/i, '');
        const apkAsset = rel.assets?.find((a) =>
          (a.name || '').toLowerCase().endsWith('.apk')
        );
        const hasUpdate = compareVersions(latestVersion, installed.versionName) > 0;
        return {
          result: {
            hasUpdate,
            currentVersion: installed.versionName,
            latestVersion,
            tagName: rel.tag_name,
            releaseTitle: rel.name || `نسخه ${latestVersion}`,
            releaseNotes: rel.body || 'بهبود عملکرد و بروزرسانی سیستم',
            publishedAt: rel.published_at,
            apkDownloadUrl: apkAsset?.browser_download_url,
            apkFileName: apkAsset?.name || `hesabdari-kochak-man-${latestVersion}.apk`,
            releaseHtmlUrl:
              rel.html_url || `https://github.com/${repoSlug}/releases/latest`,
            source: 'github_release',
            checkedAt,
          },
        };
      }
    } catch {
      // Continue to package.json check
    }
  }

  // 2. Fallback: read package.json on main branch in case no formal Release tag is published yet
  try {
    const pkgResp = await fetch(
      `https://raw.githubusercontent.com/${repoSlug}/main/package.json?_=${Date.now()}`,
      { cache: 'no-store' }
    );
    if (pkgResp.ok) {
      const pkg = (await pkgResp.json()) as { version?: string };
      const remoteVer = (pkg.version || '').trim();
      if (remoteVer && remoteVer !== '0.0.0') {
        const hasUpdate = compareVersions(remoteVer, installed.versionName) > 0;
        return {
          result: {
            hasUpdate,
            currentVersion: installed.versionName,
            latestVersion: remoteVer,
            tagName: `v${remoteVer}`,
            releaseTitle: `نسخه ${remoteVer}`,
            releaseNotes: 'نسخه جدید روی مخزن گیت‌هاب منتشر شده است.',
            releaseHtmlUrl: `https://github.com/${repoSlug}/releases`,
            source: 'github_package_json',
            checkedAt,
          },
        };
      }
    }
  } catch {
    // Ignore network error
  }

  return {
    result: null,
    error: 'امکان بررسی نسخه جدید از گیت‌هاب وجود نداشت؛ اتصال اینترنت را بررسی کنید.',
  };
}

export function startApkUpdateInstall(update: GithubUpdateCheckResult): {
  started: boolean;
  message: string;
} {
  const targetUrl = update.apkDownloadUrl || update.releaseHtmlUrl;
  const fileName =
    update.apkFileName || `hesabdari-kochak-man-${update.latestVersion}.apk`;

  if (
    isRunningInAndroidApk() &&
    update.apkDownloadUrl &&
    window.AndroidBridge?.downloadAndInstallApk
  ) {
    const ok = window.AndroidBridge.downloadAndInstallApk(update.apkDownloadUrl, fileName);
    if (ok) {
      return {
        started: true,
        message: 'دانلود نسخه جدید در مدیریت دانلود گوشی آغاز شد؛ پس از پایان روی فایل در نوار اعلان بزنید.',
      };
    }
  }

  // Browser / PWA or fallback when only release page is available
  try {
    const a = document.createElement('a');
    a.href = targetUrl;
    if (update.apkDownloadUrl) {
      a.download = fileName;
    } else {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return {
      started: true,
      message: update.apkDownloadUrl
        ? 'دانلود فایل نصبی APK از گیت‌هاب آغاز شد.'
        : 'صفحه انتشار گیت‌هاب باز شد.',
    };
  } catch {
    return {
      started: false,
      message: 'خطا در شروع دانلود نسخه جدید.',
    };
  }
}
