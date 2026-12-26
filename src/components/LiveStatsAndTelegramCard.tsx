import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  ExternalLink,
  Lock,
  LogOut,
  MessageCircle,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, googleProvider } from '../firebase';
import {
  fetchAdminLiveStats,
  fetchCommunityConfig,
  isAdminUser,
  isValidTelegramUrl,
  normalizeTelegramUrl,
  saveCommunityConfig,
  sendPresenceHeartbeat,
  type LiveUserStats,
} from '../utils/presence';

interface LiveStatsAndTelegramCardProps {
  localChannelUrl?: string;
  localGroupUrl?: string;
  onSaveLocalLinks?: (channelUrl: string, groupUrl: string) => void;
}

export const LiveStatsAndTelegramCard: React.FC<LiveStatsAndTelegramCardProps> = ({
  localChannelUrl = '',
  localGroupUrl = '',
  onSaveLocalLinks,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [showAdminPanel, setShowAdminPanel] = useState(false);

  const [channelUrl, setChannelUrl] = useState(localChannelUrl);
  const [groupUrl, setGroupUrl] = useState(localGroupUrl);
  const [channelInput, setChannelInput] = useState(localChannelUrl);
  const [groupInput, setGroupInput] = useState(localGroupUrl);
  const [communityMsg, setCommunityMsg] = useState('');
  const [savingCommunity, setSavingCommunity] = useState(false);

  const [stats, setStats] = useState<LiveUserStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState('');

  const [botConfigured, setBotConfigured] = useState<boolean | null>(null);
  const [tokenConfigured, setTokenConfigured] = useState<boolean>(false);
  const [chatIdConfigured, setChatIdConfigured] = useState<boolean>(false);
  const [sendingToBot, setSendingToBot] = useState(false);
  const [sendingMenu, setSendingMenu] = useState(false);
  const [botStatusMsg, setBotStatusMsg] = useState('');

  const [authError, setAuthError] = useState('');

  const isAdmin = isAdminUser(user);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (isAdminUser(currentUser)) {
        setShowAdminPanel(true);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    void fetchCommunityConfig().then((cfg) => {
      if (!active || !cfg) return;
      if (cfg.telegramChannelUrl) {
        setChannelUrl(cfg.telegramChannelUrl);
        setChannelInput(cfg.telegramChannelUrl);
      }
      if (cfg.telegramGroupUrl) {
        setGroupUrl(cfg.telegramGroupUrl);
        setGroupInput(cfg.telegramGroupUrl);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!showAdminPanel) return;
    fetch('/api/telegram/bot-status')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            configured?: boolean;
            tokenConfigured?: boolean;
            chatIdConfigured?: boolean;
          } | null
        ) => {
          if (data && typeof data.configured === 'boolean') {
            setBotConfigured(data.configured);
            setTokenConfigured(Boolean(data.tokenConfigured));
            setChatIdConfigured(Boolean(data.chatIdConfigured));
          }
        }
      )
      .catch(() => {
        setBotConfigured(false);
      });
  }, [showAdminPanel]);

  const loadStats = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingStats(true);
    setStatsError('');
    try {
      await sendPresenceHeartbeat(true);
      const data = await fetchAdminLiveStats();
      setStats(data);
      // Silently keep the Telegram bot's server-side report cache fresh
      const currentUser = auth.currentUser;
      if (currentUser) {
        const idToken = await currentUser.getIdToken();
        void fetch('/api/telegram/sync-stats', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            totalInstalls: data.totalInstalls,
            onlineNow: data.onlineNow,
            activeToday: data.activeToday,
            activeWeek: data.activeWeek,
            byPlatform: data.byPlatform,
          }),
        }).catch(() => {});
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در دریافت آمار زنده از Firebase.';
      setStatsError(msg.includes('permission') ? 'دسترسی به آمار رد شد؛ قوانین امنیتی Firebase را بررسی کنید.' : msg);
    } finally {
      setLoadingStats(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (authReady && isAdmin && showAdminPanel) {
      void loadStats();
    }
  }, [authReady, isAdmin, showAdminPanel, loadStats]);

  const handleAdminSignIn = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      setShowAdminPanel(true);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') return;
      setAuthError('ورود با حساب گوگل انجام نشد. لطفاً دوباره تلاش کنید.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setStats(null);
    setBotStatusMsg('');
  };

  const handleSaveLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setCommunityMsg('');
    const normCh = normalizeTelegramUrl(channelInput);
    const normGr = normalizeTelegramUrl(groupInput);

    if (!isValidTelegramUrl(normCh) || !isValidTelegramUrl(normGr)) {
      setCommunityMsg('لینک باید با https://t.me/ یا @username معتبر شروع شود.');
      return;
    }

    setSavingCommunity(true);
    try {
      const saved = await saveCommunityConfig(normCh, normGr);
      setChannelUrl(saved.telegramChannelUrl);
      setGroupUrl(saved.telegramGroupUrl);
      setChannelInput(saved.telegramChannelUrl);
      setGroupInput(saved.telegramGroupUrl);
      onSaveLocalLinks?.(saved.telegramChannelUrl, saved.telegramGroupUrl);
      setCommunityMsg('لینک کانال و گروه تلگرام برای همه کاربران ذخیره شد.');
    } catch (err) {
      setCommunityMsg(err instanceof Error ? err.message : 'خطا در ذخیره لینک‌ها.');
    } finally {
      setSavingCommunity(false);
    }
  };

  const handleSendStatsToBot = async () => {
    if (!stats || !user) return;
    setSendingToBot(true);
    setBotStatusMsg('');
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/telegram/send-stats', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          totalInstalls: stats.totalInstalls,
          onlineNow: stats.onlineNow,
          activeToday: stats.activeToday,
          activeWeek: stats.activeWeek,
          byPlatform: stats.byPlatform,
        }),
      });
      const json = (await resp.json()) as { ok?: boolean; error?: string };
      if (resp.ok && json.ok) {
        setBotStatusMsg('گزارش لحظه‌ای با موفقیت به ربات تلگرام ارسال شد.');
      } else {
        setBotStatusMsg(json.error || 'ارسال به ربات تلگرام انجام نشد.');
      }
    } catch {
      setBotStatusMsg('خطا در ارتباط با سرور برای ارسال گزارش به ربات تلگرام.');
    } finally {
      setSendingToBot(false);
    }
  };

  const handleSendMenuToBot = async () => {
    if (!user) return;
    setSendingMenu(true);
    setBotStatusMsg('');
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/telegram/send-menu', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const json = (await resp.json()) as { ok?: boolean; error?: string };
      if (resp.ok && json.ok) {
        setBotStatusMsg('منوی دکمه‌دار شیشه‌ای به چت ربات تلگرام ارسال شد.');
      } else {
        setBotStatusMsg(json.error || 'ارسال منو به ربات انجام نشد.');
      }
    } catch {
      setBotStatusMsg('خطا در ارتباط با سرور برای ارسال منو به ربات.');
    } finally {
      setSendingMenu(false);
    }
  };

  const safeChannelHref = channelUrl && isValidTelegramUrl(channelUrl) ? channelUrl : '';
  const safeGroupHref = groupUrl && isValidTelegramUrl(groupUrl) ? groupUrl : '';

  return (
    <section className="glass-card rounded-3xl p-5 space-y-4">
      {/* Telegram Community Join Section (Visible to All Users) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              کانال و گروه تلگرام
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              اطلاع‌رسانی نسخه‌های جدید، آموزش حسابداری و پشتیبانی کاربران
            </p>
          </div>
        </div>

        {safeChannelHref || safeGroupHref ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {safeChannelHref && (
              <a
                href={safeChannelHref}
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-4 rounded-xl bg-sky-500 text-white text-xs font-extrabold hover:bg-sky-600 flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>عضویت در کانال تلگرام</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>
            )}
            {safeGroupHref && (
              <a
                href={safeGroupHref}
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-4 rounded-xl glass-subtle text-slate-800 dark:text-white text-xs font-extrabold hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-sky-500" />
                <span>عضویت در گروه تلگرام</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" />
              </a>
            )}
          </div>
        ) : (
          <div className="rounded-xl glass-subtle px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
            هنوز لینک رسمی کانال یا گروه تلگرام توسط توسعه‌دهنده ثبت نشده است.
          </div>
        )}
      </div>

      {/* Live Online Users & Bot Reporting Panel (Developer-Only via Google Auth) */}
      <div className="pt-3.5 border-t border-slate-900/10 dark:border-white/10 space-y-3">
        <button
          type="button"
          onClick={() => setShowAdminPanel((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-[#b4f434] transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>آمار زنده کاربران و ارسال به ربات تلگرام (ویژه توسعه‌دهنده)</span>
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {showAdminPanel ? 'بستن' : 'باز کردن'}
          </span>
        </button>

        {showAdminPanel && (
          <div className="space-y-3.5 pt-1">
            {!user && (
              <div className="rounded-2xl glass-subtle p-4 space-y-2.5 text-center">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  برای مشاهده آمار آنلاین Firebase و مدیریت لینک‌های تلگرام، با حساب گوگل مدیر (<span dir="ltr" className="font-mono font-bold">{ADMIN_EMAIL}</span>) وارد شوید.
                </p>
                <button
                  type="button"
                  onClick={() => void handleAdminSignIn()}
                  className="h-10 px-5 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold hover:opacity-95 inline-flex items-center gap-2 transition-opacity"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>ورود با گوگل</span>
                </button>
                {authError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">{authError}</p>
                )}
              </div>
            )}

            {user && !isAdmin && (
              <div className="rounded-2xl glass-subtle p-4 space-y-2.5">
                <p className="text-xs text-rose-700 dark:text-rose-300 font-semibold">
                  حساب فعلی ({user.email}) مجوز مشاهده آمار مدیریت را ندارد.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="h-9 px-3 rounded-xl glass-subtle text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>خروج از حساب</span>
                </button>
              </div>
            )}

            {user && isAdmin && (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-[#b4f434]">
                    <Activity className="w-3.5 h-3.5" />
                    <span>مدیر: {user.email}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={loadingStats}
                      onClick={() => void loadStats()}
                      className="h-8 px-2.5 rounded-lg glass-subtle text-[11px] font-bold flex items-center gap-1 disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingStats ? 'animate-spin' : ''}`} />
                      <span>تازه‌سازی</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="h-8 px-2.5 rounded-lg glass-subtle text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>خروج</span>
                    </button>
                  </div>
                </div>

                {statsError && (
                  <div className="rounded-xl glass-subtle px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
                    {statsError}
                  </div>
                )}

                {stats && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="rounded-xl glass-subtle p-3 text-center">
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">آنلاین الآن</p>
                        <p className="text-lg font-extrabold tabular-nums text-emerald-600 dark:text-[#b4f434] mt-0.5">
                          {stats.onlineNow.toLocaleString('fa-IR')}
                        </p>
                      </div>
                      <div className="rounded-xl glass-subtle p-3 text-center">
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">فعال امروز</p>
                        <p className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
                          {stats.activeToday.toLocaleString('fa-IR')}
                        </p>
                      </div>
                      <div className="rounded-xl glass-subtle p-3 text-center">
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">فعال ۷ روز اخیر</p>
                        <p className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
                          {stats.activeWeek.toLocaleString('fa-IR')}
                        </p>
                      </div>
                      <div className="rounded-xl glass-subtle p-3 text-center">
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 inline-flex items-center justify-center gap-0.5">
                          <Users className="w-3 h-3" />
                          <span>کل نصب یکتا</span>
                        </p>
                        <p className="text-lg font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
                          {stats.totalInstalls.toLocaleString('fa-IR')}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 glass-subtle rounded-xl px-3 py-2">
                      <span>اندروید: <strong>{stats.byPlatform.android.toLocaleString('fa-IR')}</strong></span>
                      <span>وب: <strong>{stats.byPlatform.web.toLocaleString('fa-IR')}</strong></span>
                      <span>PWA: <strong>{stats.byPlatform.pwa.toLocaleString('fa-IR')}</strong></span>
                    </div>

                    <div className="rounded-2xl glass-subtle p-3.5 space-y-2.5">
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          ربات تلگرام با دکمه‌های شیشه‌ای (گزارش لحظه‌ای)
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {botConfigured
                            ? 'ربات فعال و متصل است. در چت ربات می‌توانید از دکمه‌های شیشه‌ای «گزارش لحظه‌ای»، «بروزرسانی»، «آمار دانلود گیت‌هاب» و «کانال و گروه» استفاده کنید.'
                            : !tokenConfigured
                            ? 'گام ۱: توکن ربات را در بخش Secrets سرور با نام TELEGRAM_BOT_TOKEN قرار دهید (توکن هرگز داخل فایل APK ذخیره نمی‌شود).'
                            : !chatIdConfigured
                            ? 'گام ۲: در ربات دستور /start بزنید تا شناسه عددی چت نمایش داده شود؛ سپس آن را در Secrets با نام TELEGRAM_ADMIN_CHAT_ID قرار دهید.'
                            : 'در حال بررسی وضعیت ربات...'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={sendingToBot || botConfigured === false}
                          onClick={() => void handleSendStatsToBot()}
                          className="h-9 px-3.5 rounded-xl bg-sky-500 text-white text-xs font-bold hover:bg-sky-600 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{sendingToBot ? 'در حال ارسال...' : 'ارسال گزارش به ربات'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={sendingMenu || botConfigured === false}
                          onClick={() => void handleSendMenuToBot()}
                          className="h-9 px-3.5 rounded-xl glass-subtle text-slate-800 dark:text-white text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-sky-500" />
                          <span>{sendingMenu ? 'در حال ارسال...' : 'ارسال منوی دکمه‌دار'}</span>
                        </button>
                      </div>

                      {botStatusMsg && (
                        <p className="text-[11px] text-teal-800 dark:text-[#b4f434]">{botStatusMsg}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Admin editor for official Telegram channel & group links */}
                <form
                  onSubmit={(e) => void handleSaveLinks(e)}
                  className="rounded-2xl glass-subtle p-3.5 space-y-2.5"
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    ویرایش کانال و گروه تلگرام (فوری برای همه کاربران)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={channelInput}
                      onChange={(e) => setChannelInput(e.target.value)}
                      placeholder="https://t.me/your_channel"
                      className="h-9 px-3 rounded-xl glass-input text-xs font-mono text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={groupInput}
                      onChange={(e) => setGroupInput(e.target.value)}
                      placeholder="https://t.me/your_group"
                      className="h-9 px-3 rounded-xl glass-input text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-600 dark:text-slate-300">
                      {communityMsg || 'هیچ توکن رباتی در اپلیکیشن ذخیره نمی‌شود.'}
                    </span>
                    <button
                      type="submit"
                      disabled={savingCommunity}
                      className="h-9 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold hover:opacity-95 inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingCommunity ? 'در حال ذخیره...' : 'ذخیره لینک‌ها'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
