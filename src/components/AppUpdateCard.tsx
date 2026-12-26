import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  GitBranch,
  RefreshCw,
  Star,
} from 'lucide-react';
import {
  checkGithubAppUpdate,
  DEFAULT_GITHUB_REPO,
  fetchGithubInstallStats,
  getInstalledAppVersion,
  startApkUpdateInstall,
  type GithubInstallStats,
  type GithubUpdateCheckResult,
} from '../utils/appUpdater';
import { isRunningInAndroidApk, registerChildBackHandler } from '../utils/notifications';

interface AppUpdateCardProps {
  githubRepo: string;
  showDevTools?: boolean;
  onVersionTap?: () => void;
  onChangeGithubRepo?: (repo: string) => void;
}

export const AppUpdateCard: React.FC<AppUpdateCardProps> = ({
  githubRepo,
  showDevTools = false,
  onVersionTap,
  onChangeGithubRepo,
}) => {
  const [repoInput, setRepoInput] = useState(githubRepo || DEFAULT_GITHUB_REPO);
  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<GithubUpdateCheckResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [downloadProgress, setDownloadProgress] = useState<{
    status: string;
    pct: number;
    message: string;
  } | null>(null);
  const [installStats, setInstallStats] = useState<GithubInstallStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState('');

  const installed = getInstalledAppVersion();
  const isNative = isRunningInAndroidApk();

  const loadGithubStats = useCallback(async (slug: string) => {
    setLoadingStats(true);
    setStatsError('');
    try {
      const { stats, error } = await fetchGithubInstallStats(slug);
      if (stats) {
        setInstallStats(stats);
      } else {
        setStatsError(error || 'دریافت آمار گیت‌هاب ممکن نشد.');
      }
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (!showDevTools) return;
    void loadGithubStats(githubRepo || DEFAULT_GITHUB_REPO);
  }, [githubRepo, showDevTools, loadGithubStats]);

  useEffect(() => {
    window.onAndroidUpdateProgress = (status, pct, message) => {
      setDownloadProgress({ status, pct, message });
      if (status === 'error' || status === 'installing') {
        setStatusMsg(message);
      }
    };
    return () => {
      delete window.onAndroidUpdateProgress;
    };
  }, []);

  const handleCheckUpdate = async () => {
    setChecking(true);
    setStatusMsg('');
    if (onChangeGithubRepo && repoInput.trim() !== githubRepo) {
      onChangeGithubRepo(repoInput.trim() || DEFAULT_GITHUB_REPO);
    }
    try {
      const { result, error } = await checkGithubAppUpdate(repoInput.trim() || DEFAULT_GITHUB_REPO);
      if (result) {
        setUpdateInfo(result);
        setStatusMsg(
          result.hasUpdate
            ? `نسخه جدید ${result.latestVersion} روی گیت‌هاب آماده است!`
            : `برنامه به‌روز است (نسخه ${result.currentVersion}).`
        );
      } else {
        setStatusMsg(error || 'بروزرسانی جدیدی یافت نشد.');
      }
      if (showDevTools) {
        await loadGithubStats(repoInput.trim() || DEFAULT_GITHUB_REPO);
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDownloadAndInstall = () => {
    if (!updateInfo) return;
    const res = startApkUpdateInstall(updateInfo);
    setStatusMsg(res.message);
  };

  return (
    <section className="glass-card rounded-3xl p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            بروزرسانی خودکار برنامه از گیت‌هاب
          </h3>
        </div>
        <button
          type="button"
          dir="ltr"
          onClick={onVersionTap}
          className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 select-none"
        >
          v{installed.versionName}
        </button>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        نسخه‌های جدید APK و وب به صورت خودکار از مخزن گیت‌هاب بررسی، دانلود و برای نصب به شما اعلام می‌شوند.
      </p>

      <div className="rounded-2xl glass-subtle border-teal-500/25 p-3 text-[11px] text-teal-900 dark:text-teal-200 leading-relaxed">
        <strong>امضای یکپارچه و بروزرسانی امن:</strong> تمام نسخه‌های جدید از این پس با گواهی امضای ثابت ساخته می‌شوند تا بروزرسانی مستقیم روی نسخه قبلی نصب شود. اگر قبلاً یکی از نسخه‌های آزمایشی قدیمی روی گوشی نصب داشتید، فقط برای این یک‌بار بعد از گرفتن{' '}
        <strong>پشتیبان (JSON)</strong> نسخه قدیمی را حذف و نسخه جدید را نصب کنید. فایل بروزرسانی از طریق مدیریت دانلود سیستم دریافت می‌شود و پس از پایان دانلود با لمس آن در نوار اعلان نصب می‌گردد.
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          dir="ltr"
          value={repoInput}
          onChange={(e) => setRepoInput(e.target.value)}
          placeholder="owner/repo (مثلاً meh732/hesabdarman)"
          className="flex-1 min-w-[180px] h-10 px-3 rounded-xl glass-input text-xs font-mono text-slate-900 dark:text-white"
        />
        <button
          type="button"
          disabled={checking}
          onClick={() => void handleCheckUpdate()}
          className="h-10 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold hover:opacity-95 disabled:opacity-60 flex items-center gap-1.5 transition-opacity"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'در حال بررسی...' : 'بررسی نسخه جدید'}</span>
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl glass-subtle px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {downloadProgress && downloadProgress.status === 'downloading' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
            <span>{downloadProgress.message}</span>
            <span className="tabular-nums font-bold">{downloadProgress.pct}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-teal-600 dark:bg-[#b4f434] transition-all duration-200"
              style={{ width: `${downloadProgress.pct}%` }}
            />
          </div>
        </div>
      )}

      {updateInfo && updateInfo.hasUpdate && (
        <div className="rounded-2xl glass-subtle border-teal-500/30 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-teal-900 dark:text-[#b4f434]">
              <Download className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
              <span>{updateInfo.releaseTitle}</span>
            </div>
            <span dir="ltr" className="text-[11px] font-mono font-bold text-teal-700 dark:text-teal-300">
              {updateInfo.tagName}
            </span>
          </div>
          {updateInfo.releaseNotes && (
            <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
              {updateInfo.releaseNotes}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownloadAndInstall}
              className="h-10 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold hover:opacity-95 flex items-center gap-1.5 transition-opacity"
            >
              <Download className="w-4 h-4" />
              <span>
                {isNative && updateInfo.apkDownloadUrl
                  ? 'دانلود و نصب خودکار APK'
                  : updateInfo.apkDownloadUrl
                  ? 'دانلود فایل نصبی اندروید (APK)'
                  : 'مشاهده نسخه جدید در گیت‌هاب'}
              </span>
            </button>

            <a
              href={updateInfo.releaseHtmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-3 rounded-xl glass-subtle text-xs font-bold text-teal-800 dark:text-teal-200 flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>گیت‌هاب</span>
            </a>
          </div>
        </div>
      )}

      {/* GitHub Release Download & Usage Stats (Developer Mode only) */}
      {showDevTools && (
      <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
            <h4 className="text-xs font-extrabold text-slate-900 dark:text-white">
              آمار نصب و دانلود از گیت‌هاب
            </h4>
          </div>
          <button
            type="button"
            disabled={loadingStats}
            onClick={() => void loadGithubStats(repoInput.trim() || DEFAULT_GITHUB_REPO)}
            className="h-8 px-2.5 rounded-lg glass-subtle text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1 disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${loadingStats ? 'animate-spin' : ''}`} />
            <span>بروزرسانی آمار</span>
          </button>
        </div>

        {statsError && !installStats && (
          <div className="rounded-xl glass-subtle px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
            {statsError}
          </div>
        )}

        {installStats && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl glass-subtle p-2.5 text-center">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">کل دانلود APK</p>
                <p className="text-base font-extrabold tabular-nums text-teal-700 dark:text-[#b4f434] mt-0.5">
                  {installStats.totalApkDownloads.toLocaleString('fa-IR')}
                </p>
              </div>
              <div className="rounded-xl glass-subtle p-2.5 text-center">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  آخرین نسخه
                  {installStats.latestReleaseTag ? ` (${installStats.latestReleaseTag})` : ''}
                </p>
                <p className="text-base font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {installStats.latestReleaseDownloads.toLocaleString('fa-IR')}
                </p>
              </div>
              <div className="rounded-xl glass-subtle p-2.5 text-center">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">تعداد ریلیزها</p>
                <p className="text-base font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {installStats.releaseCount.toLocaleString('fa-IR')}
                </p>
              </div>
              <div className="rounded-xl glass-subtle p-2.5 text-center">
                <p className="text-[10px] text-slate-500 dark:text-slate-400 inline-flex items-center justify-center gap-0.5">
                  <Star className="w-3 h-3 text-amber-500" />
                  <span>ستاره گیت‌هاب</span>
                </p>
                <p className="text-base font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {installStats.stars.toLocaleString('fa-IR')}
                </p>
              </div>
            </div>

            {installStats.releases.length > 0 && (
              <div className="rounded-xl glass-subtle p-2.5 space-y-1.5">
                <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 px-1">
                  دانلود فایل APK به تفکیک نسخه:
                </p>
                <div className="divide-y divide-slate-900/10 dark:divide-white/10">
                  {installStats.releases.map((rel) => (
                    <div
                      key={rel.tagName}
                      className="flex items-center justify-between gap-2 py-1.5 px-1 text-[11px]"
                    >
                      <span dir="ltr" className="font-mono font-bold text-slate-800 dark:text-slate-200 truncate">
                        {rel.tagName}
                      </span>
                      <span className="tabular-nums font-bold text-teal-700 dark:text-[#b4f434] shrink-0">
                        {rel.apkDownloads.toLocaleString('fa-IR')} دانلود
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
              این آمار مستقیماً از API رسمی گیت‌هاب دریافت می‌شود و تعداد دانلود فایل‌های APK را نشان می‌دهد (آمار آنلاین لحظه‌ای در پنل مدیریت Firebase قرار دارد).
            </p>
          </div>
        )}
      </div>
      )}
    </section>
  );
};

interface GithubUpdatePromptModalProps {
  update: GithubUpdateCheckResult | null;
  onDismiss: () => void;
}

export const GithubUpdatePromptModal: React.FC<GithubUpdatePromptModalProps> = ({
  update,
  onDismiss,
}) => {
  const [progress, setProgress] = useState<{
    status: string;
    pct: number;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!update) return;
    return registerChildBackHandler(() => {
      onDismiss();
      return true;
    });
  }, [update, onDismiss]);

  useEffect(() => {
    if (!update) return;
    window.onAndroidUpdateProgress = (status, pct, message) => {
      setProgress({ status, pct, message });
    };
    return () => {
      delete window.onAndroidUpdateProgress;
    };
  }, [update]);

  if (!update) return null;

  const isNative = isRunningInAndroidApk();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onDismiss}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl glass-modal p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 flex items-center justify-center shrink-0">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              نسخه جدید برنامه منتشر شد!
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5" dir="ltr">
              v{update.currentVersion} → v{update.latestVersion}
            </p>
          </div>
        </div>

        <div className="rounded-2xl glass-subtle p-3.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
          {update.releaseNotes || 'امکانات جدید، رفع اشکالات و بهبود سرعت در گیت‌هاب منتشر شده است.'}
        </div>

        {progress && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-teal-700 dark:text-[#b4f434] font-semibold">
              <span>{progress.message}</span>
              {progress.pct > 0 && <span className="tabular-nums">{progress.pct}%</span>}
            </div>
            <div className="h-2 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-teal-600 dark:bg-[#b4f434] transition-all duration-200"
                style={{ width: `${progress.pct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onDismiss}
            className="h-11 px-4 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10"
          >
            بعداً
          </button>
          <button
            type="button"
            onClick={() => {
              const res = startApkUpdateInstall(update);
              setProgress({ status: 'downloading', pct: 10, message: res.message });
            }}
            className="h-11 px-5 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold hover:opacity-95 flex items-center gap-1.5 transition-opacity"
          >
            <Download className="w-4 h-4" />
            <span>
              {isNative && update.apkDownloadUrl
                ? 'دانلود و نصب خودکار'
                : 'دانلود نسخه جدید'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
