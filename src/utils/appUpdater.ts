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
  download_count?: number;
}

interface GithubReleaseApiJson {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  prerelease?: boolean;
  draft?: boolean;
  assets?: GithubReleaseAssetJson[];
}

interface GithubRepoApiJson {
  stargazers_count?: number;
  forks_count?: number;
  open_issues_count?: number;
}

export interface GithubReleaseDownloadStat {
  tagName: string;
  title: string;
  publishedAt?: string;
  apkDownloads: number;
  assetName?: string;
  htmlUrl: string;
}

export interface GithubInstallStats {
  repoSlug: string;
  totalApkDownloads: number;
  latestReleaseDownloads: number;
  latestReleaseTag: string | null;
  releaseCount: number;
  stars: number;
  forks: number;
  releases: GithubReleaseDownloadStat[];
  fetchedAt: string;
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

function normalizeRepoSlug(repoSlugInput?: string): string {
  return (repoSlugInput || DEFAULT_GITHUB_REPO)
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
}

function isValidRepoSlug(slug: string): boolean {
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(slug);
}

/**
 * Fetches real APK download counts across GitHub Releases along with repo stars/forks.
 * Note: GitHub API reports asset download counts, not silent active-device pings.
 */
export async function fetchGithubInstallStats(
  repoSlugInput?: string
): Promise<{ stats: GithubInstallStats | null; error?: string }> {
  const repoSlug = normalizeRepoSlug(repoSlugInput);
  if (!isValidRepoSlug(repoSlug)) {
    return { stats: null, error: 'آدرس مخزن گیت‌هاب معتبر نیست.' };
  }

  let repoJson: GithubRepoApiJson | null = null;
  let releasesJson: GithubReleaseApiJson[] | null = null;

  // 1. Prefer native Android bridge when running inside APK
  if (isRunningInAndroidApk() && window.AndroidBridge?.fetchGithubRepoStats) {
    try {
      const raw = window.AndroidBridge.fetchGithubRepoStats(repoSlug);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          repo?: GithubRepoApiJson;
          releases?: GithubReleaseApiJson[];
        };
        if (parsed.repo && typeof parsed.repo === 'object') {
          repoJson = parsed.repo;
        }
        if (Array.isArray(parsed.releases)) {
          releasesJson = parsed.releases;
        }
      }
    } catch {
      // Fallback to browser fetch below
    }
  }

  // 2. Browser / PWA fetch fallback
  if (!repoJson && !releasesJson) {
    try {
      const [repoResp, relResp] = await Promise.all([
        fetch(`https://api.github.com/repos/${repoSlug}`, {
          headers: { Accept: 'application/vnd.github+json' },
          cache: 'no-store',
        }),
        fetch(`https://api.github.com/repos/${repoSlug}/releases?per_page=100`, {
          headers: { Accept: 'application/vnd.github+json' },
          cache: 'no-store',
        }),
      ]);

      if (repoResp.ok) {
        repoJson = (await repoResp.json()) as GithubRepoApiJson;
      }
      if (relResp.ok) {
        const data = await relResp.json();
        if (Array.isArray(data)) {
          releasesJson = data as GithubReleaseApiJson[];
        }
      } else if (relResp.status === 403 || repoResp.status === 403) {
        return {
          stats: null,
          error: 'محدودیت موقت درخواست گیت‌هاب (Rate Limit)؛ چند دقیقه دیگر دوباره تلاش کنید.',
        };
      }
    } catch {
      return {
        stats: null,
        error: 'امکان دریافت آمار دانلود از گیت‌هاب نبود؛ اتصال اینترنت را بررسی کنید.',
      };
    }
  }

  if (!repoJson && !releasesJson) {
    return {
      stats: null,
      error: 'پاسخی از گیت‌هاب دریافت نشد.',
    };
  }

  const publishedReleases = (releasesJson || []).filter((r) => !r.draft && Boolean(r.tag_name));
  const releaseStats: GithubReleaseDownloadStat[] = publishedReleases.map((rel) => {
    const apkAssets = (rel.assets || []).filter((a) =>
      (a.name || '').toLowerCase().endsWith('.apk')
    );
    const apkDownloads = apkAssets.reduce(
      (sum, a) => sum + (Number(a.download_count) || 0),
      0
    );
    return {
      tagName: rel.tag_name || '',
      title: rel.name || rel.tag_name || '',
      publishedAt: rel.published_at,
      apkDownloads,
      assetName: apkAssets[0]?.name,
      htmlUrl: rel.html_url || `https://github.com/${repoSlug}/releases`,
    };
  });

  const totalApkDownloads = releaseStats.reduce((sum, r) => sum + r.apkDownloads, 0);
  const latest = releaseStats[0] || null;

  return {
    stats: {
      repoSlug,
      totalApkDownloads,
      latestReleaseDownloads: latest ? latest.apkDownloads : 0,
      latestReleaseTag: latest ? latest.tagName : null,
      releaseCount: releaseStats.length,
      stars: Number(repoJson?.stargazers_count) || 0,
      forks: Number(repoJson?.forks_count) || 0,
      releases: releaseStats.slice(0, 6),
      fetchedAt: new Date().toISOString(),
    },
  };
}
