import React, { useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Coins,
  Download,
  Globe,
  Moon,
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
import { toEnglishDigits } from '../utils/jalali';
import {
  getBrowserNotificationPermission,
  isRunningInAndroidApk,
} from '../utils/notifications';
import { AppUpdateCard } from './AppUpdateCard';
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
  const [showQuietErp, setShowQuietErp] = useState(false);
  const [erpCompany, setErpCompany] = useState(data.profile.businessName || '');
  const [erpPhone, setErpPhone] = useState(data.profile.phone || '');
  const [erpNote, setErpNote] = useState('');
  const [erpSent, setErpSent] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const notifPerm = getBrowserNotificationPermission();
  const isNativeApk = isRunningInAndroidApk();

  const handleRatesSave = (e: React.FormEvent) => {
    e.preventDefault();
    const usd = Number(toEnglishDigits(usdRateInput).replace(/[^0-9]/g, '')) || data.assetRates.usdToman;
    const gold =
      Number(toEnglishDigits(goldRateInput).replace(/[^0-9]/g, '')) || data.assetRates.gold18kToman;
    onSaveAssetRates({
      ...data.assetRates,
      usdToman: Math.max(1000, usd),
      gold18kToman: Math.max(10000, gold),
      updatedAt: new Date().toISOString().slice(0, 10),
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
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5"
        >
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              مشخصات کاربر و کسب‌وکار
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">نام و نام خانوادگی</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثلاً علی رضایی"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">نام فروشگاه / کاسبی</label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="مثلاً موبایل پارس"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[160px]">
              <label className="block text-xs text-slate-500 mb-1">شماره تماس</label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0912..."
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
            >
              ذخیره مشخصات
            </button>
          </div>
          {profileSavedMsg && (
            <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">{profileSavedMsg}</p>
          )}
        </form>

        {/* Phone Notifications for Document Recording */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                نوتیفیکیشن گوشی جهت ثبت سند
              </h3>
            </div>
            <span className="text-xs text-slate-500">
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
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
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
                className="h-10 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
              >
                فعال‌سازی مجوز نوتیف
              </button>
            )}
            <button
              type="button"
              onClick={onTestNotification}
              className={`h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 ${
                notifPerm === 'granted' ? 'col-span-2' : ''
              }`}
            >
              ارسال نوتیف آزمایشی ثبت سند
            </button>
          </div>
        </section>

        {/* General & Permissions */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            تنظیمات عمومی و مجوز پیامک
          </h3>

          <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>دسترسی خواندن پیامک (READ_SMS)</span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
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
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              تغییر مجوز
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                واحد نمایش مبالغ
              </div>
              <div className="text-xs text-slate-500 mt-0.5">تبدیل خودکار پیامک‌های ریالی</div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => onChangeCurrency('toman')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold ${
                  displayCurrency === 'toman'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                تومان
              </button>
              <button
                type="button"
                onClick={() => onChangeCurrency('rial')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold ${
                  displayCurrency === 'rial'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                ریال
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 py-2">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">ظاهر برنامه</div>
              <div className="text-xs text-slate-500 mt-0.5">حالت روشن یا تاریک</div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  theme === 'light' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                روشن
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  theme === 'dark' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500'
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
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Coins className="w-4 h-4 text-teal-600 dark:text-teal-400" />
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
                      updatedAt: new Date().toISOString().slice(0, 10),
                    });
                    setRatesSavedMsg(`نرخ زنده از alanchand.com بروز شد (${res.whenLabel})`);
                  } else {
                    setRatesSavedMsg('عدم دسترسی موقت به alanchand.com؛ اینترنت را بررسی کنید.');
                  }
                } finally {
                  setSyncingAlanchand(false);
                }
              }}
              className="h-8 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 text-[11px] font-bold flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3 h-3 ${syncingAlanchand ? 'animate-spin' : ''}`} />
              <span>{syncingAlanchand ? 'در حال دریافت...' : 'دریافت زنده'}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">هر دلار آمریکا (تومان)</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={usdRateInput}
                onChange={(e) => setUsdRateInput(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">هر گرم طلای ۱۸ عیار (تومان)</label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={goldRateInput}
                onChange={(e) => setGoldRateInput(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold tabular-nums"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            {ratesSavedMsg ? (
              <span className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                {ratesSavedMsg}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                همگام با alanchand.com + قابل ویرایش آفلاین
              </span>
            )}
            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 shrink-0"
            >
              ذخیره نرخ‌ها
            </button>
          </div>
        </form>

        {/* iPhone Automation & Smart Clipboard */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              اتوماسیون پیامک آیفون (iOS Shortcuts) و کلیپ‌بورد
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            برای کاربران آیفون بدون نیاز به دسترسی پیامک، با میانبر اپل یا کپی کردن پیامک بانکی تراکنش را در یک لحظه ثبت کنید.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenIosGuide}
              className="h-10 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-bold hover:bg-slate-800"
            >
              راهنمای ۳ مرحله‌ای آیفون
            </button>
            <button
              type="button"
              onClick={onReadClipboardSms}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ClipboardPaste className="w-4 h-4 text-teal-600" />
              <span>خواندن از کلیپ‌بورد</span>
            </button>
          </div>
        </section>
      </div>

      {/* Right Column: GitHub Auto-Update, Standalone/Site Connection, Backup, Categories */}
      <div className="lg:col-span-6 space-y-5">
        <AppUpdateCard
          githubRepo={data.connection.githubRepo || DEFAULT_GITHUB_REPO}
          onChangeGithubRepo={(repo) =>
            onSaveConnection({ ...data.connection, githubRepo: repo })
          }
        />

        {/* Future Site & Ads Connection Config */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                حالت اجرا و اتصال آینده به سایت / تبلیغات
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              {isNativeApk ? 'اپ اندروید' : 'وب / PWA'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() =>
                onSaveConnection({ ...data.connection, mode: 'standalone' })
              }
              className={`h-9 rounded-lg text-xs font-semibold ${
                data.connection.mode === 'standalone'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              مستقل و آفلاین (فعلی)
            </button>
            <button
              type="button"
              onClick={() =>
                onSaveConnection({ ...data.connection, mode: 'connected' })
              }
              className={`h-9 rounded-lg text-xs font-semibold ${
                data.connection.mode === 'connected'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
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
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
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
                className="h-9 px-4 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold"
              >
                ذخیره آدرس سرور
              </button>
            </div>
          )}
        </section>

        {/* PWA Install & Backup */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              نصب PWA و بکاپ‌گیری اطلاعات
            </h3>
          </div>
          <PWAInstallButton />
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                onDownloadBackup();
                setBackupMessage('فایل پشتیبان با موفقیت دانلود شد.');
              }}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-4 h-4 text-teal-600" />
              <span>دانلود بکاپ (JSON)</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Upload className="w-4 h-4 text-teal-600" />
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
            <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">{backupMessage}</p>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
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
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 font-medium hover:underline"
                  >
                    بارگذاری داده‌های نمونه آزمایشی
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 bg-rose-50 dark:bg-rose-950/40 p-3 rounded-xl">
                <span className="text-xs text-rose-800 dark:text-rose-200">
                  مطمئن هستید؟ تمام اطلاعات فعلی پاک شده و تنظیمات اولیه خام باز می‌شود.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="h-8 px-3 rounded-lg bg-white dark:bg-slate-800 text-xs"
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
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            مدیریت موضوعات (بابت‌های درآمد و هزینه)
          </h3>

          <form onSubmit={handleAddCat} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="نام موضوع جدید (مثلاً شهریه کلاس)"
              className="flex-1 min-w-[160px] h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              required
            />
            <select
              value={newCatType}
              onChange={(e) => setNewCatType(e.target.value as typeof newCatType)}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
            >
              <option value="expense">هزینه</option>
              <option value="income">درآمد</option>
              <option value="both">هر دو</option>
            </select>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>افزودن</span>
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[300px] overflow-y-auto">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">{cat.name}</span>
                  <span className="text-slate-400 mr-2">
                    ({cat.type === 'income' ? 'درآمد' : cat.type === 'expense' ? 'هزینه' : 'هر دو'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteCategory(cat.id)}
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="حذف دسته"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Whisper-Quiet Optional ERP Link (Only Expands When Explicitly Clicked) */}
        <div className="rounded-2xl border border-slate-200/70 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/50 px-4 py-3 space-y-3">
          <button
            type="button"
            onClick={() => setShowQuietErp((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <span>نسخه سازمانی و انبار جامع شرکتی (ERP) — اطلاعات بیشتر</span>
            {showQuietErp ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>

          {showQuietErp && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                در صورت نیاز به نرم‌افزار جامع چندکاربره حسابداری، انبار، خزانه‌داری و سامانه مودیان برای شرکت خود، شماره تماس را بگذارید تا دمو اختصاصی هماهنگ شود.
              </p>

              {erpSent ? (
                <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-teal-400 font-semibold">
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
                    className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={erpPhone}
                    onChange={(e) => setErpPhone(e.target.value)}
                    placeholder="0912... (شماره تماس)"
                    className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                    required
                  />
                  <input
                    type="text"
                    value={erpNote}
                    onChange={(e) => setErpNote(e.target.value)}
                    placeholder="نیاز اصلی (مثلاً انبار، تولید، خزانه)"
                    className="sm:col-span-2 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      className="h-9 px-4 rounded-xl bg-slate-800 dark:bg-teal-600 text-white text-xs font-semibold hover:bg-slate-900 flex items-center gap-1.5"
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
