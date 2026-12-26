import React, { useRef, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Code2,
  Coins,
  Copy,
  Download,
  Globe,
  Moon,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type {
  AppData,
  AssetRates,
  ConnectionSettings,
  DisplayCurrency,
  ErpLeadRequest,
  PortfolioRates,
  ReminderSettings,
  SmsPermissionStatus,
  ThemeMode,
  TransactionCategory,
  UserProfile,
} from '../types';
import { fetchLiveRatesFromAlanchand } from '../utils/alanchandRates';
import { DEFAULT_GITHUB_REPO } from '../utils/appUpdater';
import { getLocalDateYmd, toEnglishDigits } from '../utils/jalali';
import {
  getBrowserNotificationPermission,
  isRunningInAndroidApk,
} from '../utils/notifications';
import { AppUpdateCard } from './AppUpdateCard';
import { LiveStatsAndTelegramCard } from './LiveStatsAndTelegramCard';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  data: AppData;
  smsPermission: SmsPermissionStatus;
  displayCurrency: DisplayCurrency;
  theme: ThemeMode;
  categories: TransactionCategory[];
  onSaveProfile: (profile: UserProfile) => void;
  onSaveReminders: (reminders: ReminderSettings) => void;
  onSaveConnection: (connection: ConnectionSettings) => void;
  onSaveAssetRates: (rates: AssetRates) => void;
  onSyncPortfolioRates?: (rates: PortfolioRates) => void;
  onOpenIosGuide: () => void;
  onReadClipboardSms: () => void;
  onSubmitErpLead: (lead: Omit<ErpLeadRequest, 'id' | 'createdAt'>) => void;
  onTestNotification: () => void;
  onRequestNotificationPermission: () => void;
  onRequestSmsPermission: () => void;
  onChangeCurrency: (currency: DisplayCurrency) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onAddCategory: (cat: Omit<TransactionCategory, 'id'>) => void;
  onDeleteCategory: (catId: string) => void;
  onDownloadBackup: () => void;
  onImportBackup: (data: AppData) => void;
  onResetDefaults: () => void;
  onLoadSampleData?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  data,
  smsPermission,
  displayCurrency,
  theme,
  categories,
  onSaveProfile,
  onSaveReminders,
  onSaveConnection,
  onSaveAssetRates,
  onSyncPortfolioRates,
  onOpenIosGuide,
  onReadClipboardSms,
  onSubmitErpLead,
  onTestNotification,
  onRequestNotificationPermission,
  onRequestSmsPermission,
  onChangeCurrency,
  onChangeTheme,
  onAddCategory,
  onDeleteCategory,
  onDownloadBackup,
  onImportBackup,
  onResetDefaults,
  onLoadSampleData,
}) => {
  const [fullName, setFullName] = useState(data.profile.fullName);
  const [businessName, setBusinessName] = useState(data.profile.businessName);
  const [phone, setPhone] = useState(data.profile.phone);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  const [usdRateInput, setUsdRateInput] = useState(String(data.assetRates.usdToman));
  const [goldRateInput, setGoldRateInput] = useState(String(data.assetRates.gold18kToman));
  const [ratesSavedMsg, setRatesSavedMsg] = useState('');
  const [syncingAlanchand, setSyncingAlanchand] = useState(false);

  const [siteUrl, setSiteUrl] = useState(data.connection.siteUrl);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'expense' | 'income' | 'both'>('expense');
  const [confirmReset, setConfirmReset] = useState(false);
  const [backupMessage, setBackupMessage] = useState('');
  const [devPhoneCopied, setDevPhoneCopied] = useState(false);
  const [devModeUnlocked, setDevModeUnlocked] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return false;
      const params = new URLSearchParams(window.location.search);
      if (params.get('admin') === '1' || window.location.hash === '#admin') {
        sessionStorage.setItem('hesabdari_dev_mode', '1');
        return true;
      }
      return sessionStorage.getItem('hesabdari_dev_mode') === '1';
    } catch {
      return false;
    }
  });
  const devTapCountRef = useRef(0);
  const devTapTimerRef = useRef<number | null>(null);
  const [showQuietErp, setShowQuietErp] = useState(false);
  const [erpCompany, setErpCompany] = useState(data.profile.businessName || '');
  const [erpPhone, setErpPhone] = useState(data.profile.phone || '');
  const [erpNote, setErpNote] = useState('');
  const [erpSent, setErpSent] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const notifPerm = getBrowserNotificationPermission();
  const isNativeApk = isRunningInAndroidApk();

  const handleVersionTap = () => {
    if (devTapTimerRef.current) window.clearTimeout(devTapTimerRef.current);
    devTapCountRef.current += 1;
    if (devTapCountRef.current >= 7) {
      devTapCountRef.current = 0;
      setDevModeUnlocked((prev) => {
        const next = !prev;
        try {
          if (next) sessionStorage.setItem('hesabdari_dev_mode', '1');
          else sessionStorage.removeItem('hesabdari_dev_mode');
        } catch {
          // ignore
        }
        return next;
      });
      return;
    }
    devTapTimerRef.current = window.setTimeout(() => {
      devTapCountRef.current = 0;
    }, 1800);
  };

  const handleRatesSave = (e: React.FormEvent) => {
    e.preventDefault();
    const usd = Number(toEnglishDigits(usdRateInput).replace(/[^0-9]/g, '')) || data.assetRates.usdToman;
    const gold =
      Number(toEnglishDigits(goldRateInput).replace(/[^0-9]/g, '')) || data.assetRates.gold18kToman;
    onSaveAssetRates({
      ...data.assetRates,
      usdToman: Math.max(1000, usd),
      gold18kToman: Math.max(10000, gold),
      updatedAt: getLocalDateYmd(),
    });
    setRatesSavedMsg('نرخ مرجع دلار و طلای ۱۸ عیار بروزرسانی شد.');
    setTimeout(() => setRatesSavedMsg(''), 3000);
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      fullName: fullName.trim(),
      businessName: businessName.trim(),
      phone: phone.trim(),
      completed: Boolean(fullName.trim()),
    });
    setProfileSavedMsg('مشخصات با موفقیت ذخیره شد.');
    setTimeout(() => setProfileSavedMsg(''), 3000);
  };

  const handleAddCat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    onAddCategory({ name: newCatName.trim(), type: newCatType });
    setNewCatName('');
  };

  const handleUploadBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppData;
        if (parsed && Array.isArray(parsed.banks) && Array.isArray(parsed.transactions)) {
          onImportBackup(parsed);
          setBackupMessage('اطلاعات پشتیبان با موفقیت بازیابی شد.');
        } else {
          setBackupMessage('ساختار فایل پشتیبان معتبر نیست.');
        }
      } catch {
        setBackupMessage('خطا در خواندن فایل JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-6 space-y-5">
        {/* User Profile & Business Info */}
        <form
          onSubmit={handleProfileSave}
          className="rounded-3xl glass-card p-5 space-y-3.5"
        >
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              مشخصات کاربر و کسب‌وکار
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">نام و نام خانوادگی</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثلاً علی رضایی"
                className="w-full h-10 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">نام فروشگاه / کاسبی</label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="مثلاً موبایل پارس"
                className="w-full h-10 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[160px]">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">شماره تماس</label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0912..."
                className="w-full h-10 px-3 rounded-xl glass-input text-xs tabular-nums text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95"
            >
              ذخیره مشخصات
            </button>
          </div>
          {profileSavedMsg && (
            <p className="text-xs text-teal-700 dark:text-[#b4f434] font-medium">{profileSavedMsg}</p>
          )}
        </form>

        {/* Phone Notifications for Document Recording */}
        <section className="rounded-3xl glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                نوتیفیکیشن گوشی جهت ثبت سند
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {notifPerm === 'granted' ? 'فعال' : notifPerm === 'denied' ? 'مسدود' : 'نیاز به تایید'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">
                یادآور روزانه ثبت اسناد و هزینه‌ها
              </span>
              <input
                type="checkbox"
                checked={data.reminders.enabled}
                onChange={(e) =>
                  onSaveReminders({ ...data.reminders, enabled: e.target.checked })
                }
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>

            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-700 dark:text-slate-300">ساعت یادآوری روزانه روی گوشی</span>
              <input
                type="time"
                dir="ltr"
                value={data.reminders.time}
                onChange={(e) =>
                  onSaveReminders({ ...data.reminders, time: e.target.value })
                }
                className="h-9 px-2.5 rounded-lg glass-input text-xs tabular-nums text-slate-900 dark:text-white"
              />
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">
                ارسال نوتیف هنگام دریافت پیامک بانکی جدید
              </span>
              <input
                type="checkbox"
                checked={data.reminders.notifyOnSms}
                onChange={(e) =>
                  onSaveReminders({ ...data.reminders, notifyOnSms: e.target.checked })
                }
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">
                یادآور سررسید چک صیادی، اقساط تسهیلات و ال‌سی (۳ روز قبل)
              </span>
              <input
                type="checkbox"
                checked={data.reminders.notifyOnObligations !== false}
                onChange={(e) =>
                  onSaveReminders({
                    ...data.reminders,
                    notifyOnObligations: e.target.checked,
                  })
                }
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            {notifPerm !== 'granted' && (
              <button
                type="button"
                onClick={onRequestNotificationPermission}
                className="h-10 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95"
              >
                فعال‌سازی مجوز نوتیف
              </button>
            )}
            <button
              type="button"
              onClick={onTestNotification}
              className={`h-10 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 ${
                notifPerm === 'granted' ? 'col-span-2' : ''
              }`}
            >
              ارسال نوتیف آزمایشی ثبت سند
            </button>
          </div>
        </section>

        {/* General & Permissions */}
        <section className="rounded-3xl glass-card p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            تنظیمات عمومی و مجوز پیامک
          </h3>

          <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-900/10 dark:border-white/10">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
                <span>دسترسی اعلان‌های بانکی (Notification Access)</span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                وضعیت:{' '}
                {smsPermission === 'granted'
                  ? 'اجازه داده شده'
                  : smsPermission === 'denied'
                  ? 'رد شده'
                  : 'در انتظار تایید'}
              </div>
            </div>
            <button
              type="button"
              onClick={onRequestSmsPermission}
              className="h-9 px-3.5 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap"
            >
              تغییر مجوز
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-900/10 dark:border-white/10">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                واحد نمایش مبالغ
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">تبدیل خودکار پیامک‌های ریالی</div>
            </div>
            <div className="flex items-center gap-1 p-1 glass-subtle rounded-xl">
              <button
                type="button"
                onClick={() => onChangeCurrency('toman')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold ${
                  displayCurrency === 'toman'
                    ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 font-extrabold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                تومان
              </button>
              <button
                type="button"
                onClick={() => onChangeCurrency('rial')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold ${
                  displayCurrency === 'rial'
                    ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 font-extrabold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ریال
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 py-2">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">ظاهر برنامه (شیشه‌ای)</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">حالت روشن یا تاریک دودی</div>
            </div>
            <div className="flex items-center gap-1 p-1 glass-subtle rounded-xl">
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  theme === 'light'
                    ? 'bg-teal-600 text-white font-extrabold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                روشن
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  theme === 'dark'
                    ? 'bg-[#b4f434] text-slate-950 font-extrabold'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                تاریک
              </button>
            </div>
          </div>
        </section>

        {/* Gold & USD Reference Rates */}
        <form
          onSubmit={handleRatesSave}
          className="glass-card rounded-3xl p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Coins className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                نرخ مرجع طلا و دلار (alanchand.com)
              </h3>
            </div>
            <button
              type="button"
              disabled={syncingAlanchand}
              onClick={async () => {
                setSyncingAlanchand(true);
                setRatesSavedMsg('');
                try {
                  const res = await fetchLiveRatesFromAlanchand();
                  if (res) {
                    setUsdRateInput(String(res.rates.usd));
                    setGoldRateInput(String(res.rates.gold18k));
                    onSyncPortfolioRates?.(res.rates);
                    onSaveAssetRates({
                      ...data.assetRates,
                      usdToman: res.rates.usd,
                      gold18kToman: res.rates.gold18k,
                      updatedAt: getLocalDateYmd(),
                    });
                    setRatesSavedMsg(`نرخ زنده از alanchand.com بروز شد (${res.whenLabel})`);
                  } else {
                    setRatesSavedMsg('عدم دسترسی موقت به alanchand.com؛ اینترنت را بررسی کنید.');
                  }
                } finally {
                  setSyncingAlanchand(false);
                }
              }}
              className="h-8 px-3 rounded-xl glass-subtle text-teal-700 dark:text-[#b4f434] text-[11px] font-bold flex items-center gap-1.5 hover:bg-white/60 dark:hover:bg-white/10 transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${syncingAlanchand ? 'animate-spin' : ''}`} />
              <span>{syncingAlanchand ? 'در حال دریافت...' : 'دریافت زنده'}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">هر دلار آمریکا (تومان)</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={usdRateInput}
                onChange={(e) => setUsdRateInput(e.target.value)}
                className="w-full h-10 px-3 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">هر گرم طلای ۱۸ عیار (تومان)</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={goldRateInput}
                onChange={(e) => setGoldRateInput(e.target.value)}
                className="w-full h-10 px-3 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            {ratesSavedMsg ? (
              <span className="text-xs text-teal-700 dark:text-[#b4f434] font-medium">
                {ratesSavedMsg}
              </span>
            ) : (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                همگام با alanchand.com + قابل ویرایش آفلاین
              </span>
            )}
            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold hover:opacity-90 shrink-0 transition-opacity"
            >
              ذخیره نرخ‌ها
            </button>
          </div>
        </form>

        {/* iPhone Automation & Smart Clipboard */}
        <section className="glass-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              اتوماسیون پیامک آیفون (iOS Shortcuts) و کلیپ‌بورد
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            برای کاربران آیفون بدون نیاز به دسترسی پیامک، با میانبر اپل یا کپی کردن پیامک بانکی تراکنش را در یک لحظه ثبت کنید.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenIosGuide}
              className="h-10 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold hover:opacity-90 transition-opacity"
            >
              راهنمای ۳ مرحله‌ای آیفون
            </button>
            <button
              type="button"
              onClick={onReadClipboardSms}
              className="h-10 rounded-xl glass-subtle text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/60 dark:hover:bg-white/10 transition-colors"
            >
              <ClipboardPaste className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
              <span>خواندن از کلیپ‌بورد</span>
            </button>
          </div>
        </section>
      </div>

      {/* Right Column: GitHub Auto-Update, Standalone/Site Connection, Backup, Categories */}
      <div className="lg:col-span-6 space-y-5">
        <AppUpdateCard
          githubRepo={data.connection.githubRepo || DEFAULT_GITHUB_REPO}
          showDevTools={devModeUnlocked}
          onVersionTap={handleVersionTap}
          onChangeGithubRepo={(repo) =>
            onSaveConnection({ ...data.connection, githubRepo: repo })
          }
        />

        <LiveStatsAndTelegramCard
          showDevTools={devModeUnlocked}
          autoOpenAdmin={devModeUnlocked}
          localChannelUrl={data.connection.telegramChannelUrl}
          localGroupUrl={data.connection.telegramGroupUrl}
          onSaveLocalLinks={(telegramChannelUrl, telegramGroupUrl) =>
            onSaveConnection({
              ...data.connection,
              telegramChannelUrl,
              telegramGroupUrl,
            })
          }
        />

        {/* Future Site & Ads Connection Config */}
        <section className="glass-card rounded-3xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                حالت اجرا و اتصال آینده به سایت / تبلیغات
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isNativeApk ? 'اپ اندروید' : 'وب / PWA'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 glass-subtle rounded-xl">
            <button
              type="button"
              onClick={() =>
                onSaveConnection({ ...data.connection, mode: 'standalone' })
              }
              className={`h-9 rounded-lg text-xs font-semibold transition-all ${
                data.connection.mode === 'standalone'
                  ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 font-extrabold shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              مستقل و آفلاین (فعلی)
            </button>
            <button
              type="button"
              onClick={() =>
                onSaveConnection({ ...data.connection, mode: 'connected' })
              }
              className={`h-9 rounded-lg text-xs font-semibold transition-all ${
                data.connection.mode === 'connected'
                  ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 font-extrabold shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              متصل به سایت
            </button>
          </div>

          {data.connection.mode === 'connected' && (
            <div className="space-y-2.5 pt-1">
              <input
                type="url"
                dir="ltr"
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                placeholder="https://your-domain.com"
                className="w-full h-10 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
              />
              <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <span>نمایش جایگاه تبلیغات در نسخه متصل</span>
                <input
                  type="checkbox"
                  checked={data.connection.adsEnabled}
                  onChange={(e) =>
                    onSaveConnection({
                      ...data.connection,
                      siteUrl: siteUrl.trim(),
                      adsEnabled: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  onSaveConnection({ ...data.connection, siteUrl: siteUrl.trim() })
                }
                className="h-9 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold"
              >
                ذخیره آدرس سرور
              </button>
            </div>
          )}
        </section>

        {/* PWA Install & Backup */}
        <section className="glass-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isNativeApk ? 'بکاپ‌گیری و بازیابی اطلاعات' : 'نصب PWA و بکاپ‌گیری اطلاعات'}
            </h3>
          </div>
          {!isNativeApk && <PWAInstallButton />}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                onDownloadBackup();
                setBackupMessage('فایل پشتیبان با موفقیت دانلود شد.');
              }}
              className="h-10 rounded-xl glass-subtle text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white/60 dark:hover:bg-white/10 transition-colors"
            >
              <Download className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
              <span>دانلود بکاپ (JSON)</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 rounded-xl glass-subtle text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white/60 dark:hover:bg-white/10 transition-colors"
            >
              <Upload className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
              <span>بازیابی بکاپ</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleUploadBackup}
              className="hidden"
            />
          </div>
          {backupMessage && (
            <p className="text-xs text-teal-700 dark:text-[#b4f434] font-medium">{backupMessage}</p>
          )}

          <div className="pt-2.5 border-t border-slate-900/10 dark:border-white/10 space-y-2.5">
            {!confirmReset ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="text-xs text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1.5 hover:underline"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>پاک‌سازی کامل دیتابیس و شروع از صفر (خام)</span>
                </button>

                {onLoadSampleData && (
                  <button
                    type="button"
                    onClick={() => {
                      onLoadSampleData();
                      setBackupMessage('داده‌های نمونه آزمایشی بارگذاری شد.');
                    }}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-[#b4f434] font-medium hover:underline"
                  >
                    بارگذاری داده‌های نمونه آزمایشی
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 bg-rose-500/15 border border-rose-500/30 p-3 rounded-xl">
                <span className="text-xs text-rose-800 dark:text-rose-200">
                  مطمئن هستید؟ تمام اطلاعات فعلی پاک شده و تنظیمات اولیه خام باز می‌شود.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="h-8 px-3 rounded-lg glass-subtle text-xs text-slate-800 dark:text-slate-200"
                  >
                    لغو
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDefaults();
                      setConfirmReset(false);
                    }}
                    className="h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                  >
                    بله، پاک‌سازی کامل
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Categories Manager */}
        <section className="glass-card rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            مدیریت موضوعات (بابت‌های درآمد و هزینه)
          </h3>

          <form onSubmit={handleAddCat} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="نام موضوع جدید (مثلاً شهریه کلاس)"
              className="flex-1 min-w-[160px] h-10 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
              required
            />
            <select
              value={newCatType}
              onChange={(e) => setNewCatType(e.target.value as typeof newCatType)}
              className="h-10 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="expense" className="dark:bg-slate-900">هزینه</option>
              <option value="income" className="dark:bg-slate-900">درآمد</option>
              <option value="both" className="dark:bg-slate-900">هر دو</option>
            </select>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold hover:opacity-90 flex items-center gap-1 transition-opacity"
            >
              <Plus className="w-4 h-4" />
              <span>افزودن</span>
            </button>
          </form>

          <div className="divide-y divide-slate-900/10 dark:divide-white/10 max-h-[300px] overflow-y-auto">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">{cat.name}</span>
                  <span className="text-slate-500 dark:text-slate-400 mr-2">
                    ({cat.type === 'income' ? 'درآمد' : cat.type === 'expense' ? 'هزینه' : 'هر دو'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteCategory(cat.id)}
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/15 transition-colors"
                  title="حذف دسته"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Developer Info & Customization Contact */}
        <section className="glass-card rounded-3xl p-5 space-y-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-teal-600/15 dark:bg-[#b4f434]/15 text-teal-700 dark:text-[#b4f434] flex items-center justify-center shrink-0">
              <Code2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                توسعه‌دهنده و سفارش اختصاصی
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                حیدری · طراحی و توسعه حسابداری کوچک من
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            جهت سفارشی‌سازی برنامه متناسب با کسب‌وکار شما، افزودن امکانات اختصاصی، مشاوره راه‌اندازی حسابداری و پشتیبانی، می‌توانید مستقیماً تماس بگیرید یا پیام ارسال کنید.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl glass-subtle p-3.5">
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
              <span className="text-xs text-slate-600 dark:text-slate-300">شماره تماس حیدری:</span>
              <span
                dir="ltr"
                className="text-sm font-extrabold font-mono tabular-nums text-slate-900 dark:text-white"
              >
                09193351365
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const num = '09193351365';
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(num);
                  }
                  setDevPhoneCopied(true);
                  window.setTimeout(() => setDevPhoneCopied(false), 2000);
                }}
                className="h-9 px-3 rounded-xl glass-subtle text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 transition-colors"
              >
                {devPhoneCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-[#b4f434]" />
                    <span>کپی شد</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>کپی شماره</span>
                  </>
                )}
              </button>

              <a
                href="tel:09193351365"
                className="h-9 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold hover:opacity-95 flex items-center gap-1.5 transition-opacity"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>تماس مستقیم</span>
              </a>
            </div>
          </div>
        </section>

        {/* Whisper-Quiet Optional ERP Link (Only Expands When Explicitly Clicked) */}
        <div className="glass-subtle rounded-2xl px-4 py-3 space-y-3">
          <button
            type="button"
            onClick={() => setShowQuietErp((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <span>نسخه سازمانی و انبار جامع شرکتی (ERP) — اطلاعات بیشتر</span>
            {showQuietErp ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>

          {showQuietErp && (
            <div className="pt-2.5 border-t border-slate-900/10 dark:border-white/10 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                در صورت نیاز به نرم‌افزار جامع چندکاربره حسابداری، انبار، خزانه‌داری و سامانه مودیان برای شرکت خود، شماره تماس را بگذارید تا دمو اختصاصی هماهنگ شود.
              </p>

              {erpSent ? (
                <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-[#b4f434] font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>درخواست شما ثبت شد.</span>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!erpPhone.trim()) return;
                    onSubmitErpLead({
                      companyName: erpCompany.trim() || data.profile.businessName || 'کسب‌وکار',
                      contactName: data.profile.fullName || 'کاربر اپ',
                      phone: erpPhone.trim(),
                      teamSize: 'توافقی',
                      focusArea: erpNote.trim() || 'حسابداری و انبار جامع (ERP)',
                    });
                    setErpSent(true);
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                >
                  <input
                    type="text"
                    value={erpCompany}
                    onChange={(e) => setErpCompany(e.target.value)}
                    placeholder="نام مجموعه (اختیاری)"
                    className="h-9 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={erpPhone}
                    onChange={(e) => setErpPhone(e.target.value)}
                    placeholder="0912... (شماره تماس)"
                    className="h-9 px-3 rounded-xl glass-input text-xs tabular-nums text-slate-900 dark:text-white"
                    required
                  />
                  <input
                    type="text"
                    value={erpNote}
                    onChange={(e) => setErpNote(e.target.value)}
                    placeholder="نیاز اصلی (مثلاً انبار، تولید، خزانه)"
                    className="sm:col-span-2 h-9 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
                  />
                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      className="h-9 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold hover:opacity-90 flex items-center gap-1.5 transition-opacity"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>ثبت درخواست دمو</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
