import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Inbox,
  MessageSquareText,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  User,
  UserCheck,
  Wallet,
  Wand2,
} from 'lucide-react';
import { DEFAULT_PORTFOLIO_RATES, POPULAR_BANK_PRESETS } from '../data/defaults';
import type {
  BankAccount,
  DisplayCurrency,
  PortfolioRates,
  ReminderSettings,
  SmsSenderRule,
  ThemeMode,
  UserProfile,
} from '../types';
import { fetchLiveRatesFromAlanchand } from '../utils/alanchandRates';
import { formatCurrency, toEnglishDigits, toPersianDigits } from '../utils/jalali';
import { isRunningInAndroidApk } from '../utils/notifications';
import {
  discoverBanksAndAccountsFromSmsList,
  extractSmsPatternSuggestion,
  type RawInboxSmsItem,
} from '../utils/smsParser';

export interface OnboardingCompletePayload {
  profile: UserProfile;
  displayCurrency: DisplayCurrency;
  theme: ThemeMode;
  banks: BankAccount[];
  senderRules: SmsSenderRule[];
  portfolioRates: PortfolioRates;
  reminders: ReminderSettings;
  requestSmsPermission: boolean;
  requestNotificationPermission: boolean;
}

interface OnboardingWizardProps {
  initialCurrency: DisplayCurrency;
  initialTheme: ThemeMode;
  initialRates: PortfolioRates;
  initialReminders: ReminderSettings;
  onChangeThemePreview: (theme: ThemeMode) => void;
  onComplete: (payload: OnboardingCompletePayload) => void;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  initialCurrency,
  initialTheme,
  initialRates,
  initialReminders,
  onChangeThemePreview,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Profile & Currency/Theme
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState<DisplayCurrency>(initialCurrency);
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);

  // Step 2: Banks & Cash Wallets
  const [draftBanks, setDraftBanks] = useState<
    Array<{
      id: string;
      name: string;
      accountHolderName: string;
      accountNumber: string;
      cardLast4: string;
      initialBalance: number;
      accentColor: string;
      senderIdentifier: string;
      smsUnit: 'rial' | 'toman';
      depositKeywordsText: string;
      withdrawalKeywordsText: string;
      smsPatternHint?: string;
      isCash?: boolean;
    }>
  >([]);
  const [customBankName, setCustomBankName] = useState('');
  const [customHolderName, setCustomHolderName] = useState('');
  const [customCard4, setCustomCard4] = useState('');
  const [customBalance, setCustomBalance] = useState('');
  const [customSender, setCustomSender] = useState('');
  const [showSampleSmsExtractor, setShowSampleSmsExtractor] = useState(false);
  const [sampleSender, setSampleSender] = useState('');
  const [sampleSmsText, setSampleSmsText] = useState('');
  const [step2Status, setStep2Status] = useState<string | null>(null);

  // Step 3: Gold & Currency Reference Rates (synced with alanchand.com)
  const [gold18kInput, setGold18kInput] = useState(String(initialRates.gold18k));
  const [meltedInput, setMeltedInput] = useState(String(initialRates.gold_melted));
  const [emamiInput, setEmamiInput] = useState(String(initialRates.coin_emami));
  const [halfInput, setHalfInput] = useState(String(initialRates.coin_half));
  const [quarterInput, setQuarterInput] = useState(String(initialRates.coin_quarter));
  const [gramCoinInput, setGramCoinInput] = useState(String(initialRates.coin_gram));
  const [usdInput, setUsdInput] = useState(String(initialRates.usd));
  const [syncingAlanchand, setSyncingAlanchand] = useState(false);
  const [alanchandStatus, setAlanchandStatus] = useState<string>('');
  const [mesghalPreview, setMesghalPreview] = useState<number>(0);

  const syncFromAlanchand = useCallback(async () => {
    setSyncingAlanchand(true);
    try {
      const res = await fetchLiveRatesFromAlanchand();
      if (res) {
        setGold18kInput(String(res.rates.gold18k));
        setMeltedInput(String(res.rates.gold_melted));
        setEmamiInput(String(res.rates.coin_emami));
        setHalfInput(String(res.rates.coin_half));
        setQuarterInput(String(res.rates.coin_quarter));
        setGramCoinInput(String(res.rates.coin_gram));
        setUsdInput(String(res.rates.usd));
        setMesghalPreview(res.mesghalToman);
        setAlanchandStatus(`نرخ لحظه‌ای از alanchand.com (${res.whenLabel})`);
      } else {
        setAlanchandStatus('عدم دسترسی موقت؛ نرخ‌های پیش‌فرض بارگذاری شد.');
      }
    } finally {
      setSyncingAlanchand(false);
    }
  }, []);

  useEffect(() => {
    void syncFromAlanchand();
  }, [syncFromAlanchand]);

  // Step 4: Reminders & Permissions
  const [reminderEnabled, setReminderEnabled] = useState(initialReminders.enabled);
  const [reminderTime, setReminderTime] = useState(initialReminders.time || '21:00');
  const [notifyOnObligations, setNotifyOnObligations] = useState(
    initialReminders.notifyOnObligations !== false
  );
  const [notifyOnSms, setNotifyOnSms] = useState(initialReminders.notifyOnSms);
  const [wantSmsPerm, setWantSmsPerm] = useState(true);

  const parseNum = (val: string, fallback = 0): number => {
    const clean = Number(toEnglishDigits(val).replace(/[^0-9]/g, ''));
    return Number.isFinite(clean) && clean > 0 ? clean : fallback;
  };

  const togglePresetBank = (presetId: string) => {
    const preset = POPULAR_BANK_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const exists = draftBanks.some((b) => b.name === preset.name);
    if (exists) {
      setDraftBanks((prev) => prev.filter((b) => b.name !== preset.name));
    } else {
      setDraftBanks((prev) => [
        ...prev,
        {
          id: `bank-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: preset.name,
          accountHolderName: fullName.trim(),
          accountNumber: '',
          cardLast4: preset.isCash ? 'نقد' : '',
          initialBalance: 0,
          accentColor: preset.accentColor,
          senderIdentifier: preset.senderIdentifier,
          smsUnit: preset.smsUnit,
          depositKeywordsText: 'واریز، بستانکار، افزایش، برگشت',
          withdrawalKeywordsText: 'برداشت، خرید، انتقال از، کسر',
          isCash: preset.isCash,
        },
      ]);
    }
  };

  const handleAddCustomBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customBankName.trim()) return;
    const rawBal = parseNum(customBalance, 0);
    const balToman = currency === 'rial' ? Math.round(rawBal / 10) : rawBal;
    setDraftBanks((prev) => [
      ...prev,
      {
        id: `bank-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: customBankName.trim(),
        accountHolderName: customHolderName.trim() || fullName.trim(),
        accountNumber: '',
        cardLast4: toEnglishDigits(customCard4).trim().slice(0, 4),
        initialBalance: balToman,
        accentColor: '#0D9488',
        senderIdentifier: toEnglishDigits(customSender).trim(),
        smsUnit: 'rial',
        depositKeywordsText: 'واریز، بستانکار، افزایش، برگشت',
        withdrawalKeywordsText: 'برداشت، خرید، انتقال از، کسر',
      },
    ]);
    setCustomBankName('');
    setCustomHolderName('');
    setCustomCard4('');
    setCustomBalance('');
    setCustomSender('');
  };

  const handleStep2AutoDetectFromSms = () => {
    const isNative = isRunningInAndroidApk();
    if (!isNative || !window.AndroidBridge?.readRecentBankSmsInbox) {
      setShowSampleSmsExtractor(true);
      setStep2Status(
        'برای تشخیص خودکار سرشماره و الگو، یک پیامک نمونه از بانک خود را در کادر زیر بچسبانید (در اپ اندروید پیامک‌ها مستقیم اسکن می‌شوند).'
      );
      return;
    }
    if (!window.AndroidBridge.hasSmsPermission?.()) {
      window.AndroidBridge.requestSmsPermission?.();
      setStep2Status('پس از روشن کردن دسترسی اعلان‌های بانکی در تنظیمات گوشی، دوباره این دکمه را بزنید.');
      return;
    }
    try {
      const rawJson = window.AndroidBridge.readRecentBankSmsInbox(250);
      const msgs = JSON.parse(rawJson) as RawInboxSmsItem[];
      const res = discoverBanksAndAccountsFromSmsList(Array.isArray(msgs) ? msgs : [], [], []);
      if (res.groups.length === 0) {
        setShowSampleSmsExtractor(true);
        setStep2Status('هنوز اعلان بانکی جدیدی از زمان نصب ثبت نشده؛ یک پیامک نمونه از بانک را بچسبانید یا بانک را انتخاب کنید.');
        return;
      }
      setDraftBanks((prev) => {
        const next = [...prev];
        res.groups.forEach((g, idx) => {
          const firstAcc = g.accounts.find((a) => !a.accountNumber.includes('بدون شماره'));
          const digits = firstAcc?.accountNumber.replace(/\D/g, '') || '';
          const exists = next.some(
            (b) =>
              b.name === g.detectedBankName ||
              (b.senderIdentifier &&
                b.senderIdentifier.toLowerCase().includes(g.senderIdentifier.toLowerCase()))
          );
          if (!exists) {
            next.push({
              id: `bank-${Date.now()}-${idx}`,
              name: g.detectedBankName,
              accountHolderName: fullName.trim(),
              accountNumber: firstAcc?.accountNumber || '',
              cardLast4: digits.length >= 4 ? digits.slice(-4) : '',
              initialBalance: 0,
              accentColor: g.accentColor,
              senderIdentifier: g.senderIdentifier,
              smsUnit: g.detectedUnit,
              depositKeywordsText: 'واریز، بستانکار، افزایش، برگشت',
              withdrawalKeywordsText: 'برداشت، خرید، انتقال از، کسر',
              smsPatternHint: g.messages[0]?.body,
            });
          }
        });
        return next;
      });
      setStep2Status(
        `${toPersianDigits(res.groups.length)} بانک و سرشماره حدودی از اعلان‌های بانکی شناسایی و به لیست زیر اضافه شد؛ می‌توانید اصلاح کنید.`
      );
    } catch {
      setStep2Status('خطا در خواندن اعلان‌های بانکی گوشی.');
    }
  };

  const handleExtractFromSampleSms = () => {
    if (!sampleSmsText.trim()) return;
    const s = extractSmsPatternSuggestion(sampleSmsText, sampleSender);
    const targetName = s.bankName || 'بانک جدید';
    setDraftBanks((prev) => [
      ...prev,
      {
        id: `bank-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: targetName,
        accountHolderName: fullName.trim(),
        accountNumber: s.accountNumber,
        cardLast4: s.cardLast4,
        initialBalance: 0,
        accentColor: s.accentColor,
        senderIdentifier: s.senderIdentifier,
        smsUnit: s.smsUnit,
        depositKeywordsText: s.depositKeywordsText,
        withdrawalKeywordsText: s.withdrawalKeywordsText,
        smsPatternHint: sampleSmsText.trim(),
      },
    ]);
    setStep2Status(
      `الگوی «${targetName}»${s.senderIdentifier ? ` (سرشماره ${s.senderIdentifier})` : ''} به لیست زیر اضافه شد و قابل ویرایش است.`
    );
    setSampleSender('');
    setSampleSmsText('');
  };

  const updateDraftBankField = (
    id: string,
    field:
      | 'name'
      | 'accountHolderName'
      | 'accountNumber'
      | 'cardLast4'
      | 'initialBalance'
      | 'senderIdentifier'
      | 'smsUnit'
      | 'depositKeywordsText'
      | 'withdrawalKeywordsText',
    rawValue: string
  ) => {
    setDraftBanks((prev) =>
      prev.map((b) => {
        if (b.id !== id) return b;
        if (field === 'cardLast4') {
          return { ...b, cardLast4: toEnglishDigits(rawValue).slice(0, 4) };
        }
        if (field === 'initialBalance') {
          const num = parseNum(rawValue, 0);
          const toman = currency === 'rial' ? Math.round(num / 10) : num;
          return { ...b, initialBalance: toman };
        }
        if (field === 'smsUnit') {
          return { ...b, smsUnit: rawValue === 'toman' ? 'toman' : 'rial' };
        }
        if (field === 'senderIdentifier' || field === 'accountNumber') {
          return { ...b, [field]: toEnglishDigits(rawValue) };
        }
        return { ...b, [field]: rawValue };
      })
    );
  };

  const finalizeOnboarding = (skipAll = false) => {
    const parseKw = (txt: string) =>
      txt
        .split(/[,،;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

    const finalBanks: BankAccount[] = draftBanks.map((b) => ({
      id: b.id,
      name: b.name.trim() || 'بانک',
      accountHolderName: b.accountHolderName.trim() || undefined,
      accountNumber: b.accountNumber.trim() || undefined,
      cardLast4: b.cardLast4,
      initialBalance: b.initialBalance,
      accentColor: b.accentColor,
      isCash: b.isCash,
      smsUnit: b.smsUnit,
      smsPatternHint: b.smsPatternHint,
    }));

    const finalRules: SmsSenderRule[] = draftBanks
      .filter((b) => !b.isCash && b.senderIdentifier.trim().length > 0)
      .map((b, idx) => ({
        id: `rule-${Date.now()}-${idx}`,
        senderIdentifier: b.senderIdentifier.trim(),
        label: `پیامک ${b.name}`,
        matchMode: 'contains',
        bankId: b.id,
        smsUnit: b.smsUnit,
        enabled: true,
        depositKeywords: parseKw(b.depositKeywordsText),
        withdrawalKeywords: parseKw(b.withdrawalKeywordsText),
      }));

    const finalRates: PortfolioRates = {
      ...DEFAULT_PORTFOLIO_RATES,
      gold18k: parseNum(gold18kInput, DEFAULT_PORTFOLIO_RATES.gold18k),
      gold_melted: parseNum(meltedInput, DEFAULT_PORTFOLIO_RATES.gold_melted),
      coin_emami: parseNum(emamiInput, DEFAULT_PORTFOLIO_RATES.coin_emami),
      coin_half: parseNum(halfInput, DEFAULT_PORTFOLIO_RATES.coin_half),
      coin_quarter: parseNum(quarterInput, DEFAULT_PORTFOLIO_RATES.coin_quarter),
      coin_gram: parseNum(gramCoinInput, DEFAULT_PORTFOLIO_RATES.coin_gram),
      usd: parseNum(usdInput, DEFAULT_PORTFOLIO_RATES.usd),
    };

    onComplete({
      profile: {
        fullName: fullName.trim() || 'کاربر من',
        businessName: businessName.trim(),
        phone: phone.trim(),
        completed: true,
      },
      displayCurrency: currency,
      theme,
      banks: finalBanks,
      senderRules: finalRules,
      portfolioRates: finalRates,
      reminders: {
        enabled: skipAll ? false : reminderEnabled,
        time: reminderTime || '21:00',
        notifyOnSms: skipAll ? false : notifyOnSms,
        notifyOnObligations: skipAll ? true : notifyOnObligations,
      },
      requestSmsPermission: !skipAll && wantSmsPerm,
      requestNotificationPermission: !skipAll && (reminderEnabled || notifyOnObligations),
    });
  };

  return (
    <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.12)] overflow-hidden">
      {/* Top Banner */}
      <div className="bg-gradient-to-l from-emerald-950 via-teal-900 to-slate-900 text-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="./pwa-192x192.png"
              alt="حسابداری کوچک من"
              className="w-12 h-12 rounded-2xl shadow-lg ring-2 ring-white/15 shrink-0"
            />
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 bg-white/10 px-2.5 py-0.5 rounded-lg mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>راه‌اندازی اولیه (دیتابیس خام و آماده)</span>
              </div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                خوش آمدید به «حسابداری کوچک من»
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => finalizeOnboarding(true)}
            className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors whitespace-nowrap"
          >
            رد کردن همه و شروع سریع
          </button>
        </div>

        {/* Step Indicator Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 mt-4">
          {[
            { num: 1, title: '۱. مشخصات و واحد' },
            { num: 2, title: '۲. بانک و سرشماره' },
            { num: 3, title: '۳. نرخ طلا و ارز' },
            { num: 4, title: '۴. یادآور و پیامک' },
          ].map((item) => {
            const active = step === item.num;
            const done = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => setStep(item.num as 1 | 2 | 3 | 4)}
                className={`h-9 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-all truncate ${
                  active
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : done
                    ? 'bg-teal-500/30 text-teal-100'
                    : 'bg-white/10 text-slate-300 hover:bg-white/15'
                }`}
              >
                {done && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{item.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  گام اول: مشخصات شما و واحد نمایش پول (اختیاری)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  این نام در بالای فاکتورهای فروش، صورت‌حساب مشتریان و خروجی PDF درج می‌شود. می‌توانید الان تنظیم کنید یا رد کنید.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  نام و نام خانوادگی
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثلاً علی رضایی"
                  className="w-full h-11 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  نام فروشگاه / شرکت (اختیاری)
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="مثلاً بازرگانی پارس"
                  className="w-full h-11 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  شماره همراه (اختیاری)
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0912..."
                  className="w-full h-11 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    واحد نمایش مبالغ
                  </div>
                  <div className="text-[11px] text-slate-500">تبدیل خودکار پیامک‌های ریالی</div>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setCurrency('toman')}
                    className={`h-8 px-3 rounded-lg text-xs font-bold ${
                      currency === 'toman'
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    تومان
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('rial')}
                    className={`h-8 px-3 rounded-lg text-xs font-bold ${
                      currency === 'rial'
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    ریال
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">پوسته برنامه</div>
                  <div className="text-[11px] text-slate-500">حالت روز یا شب</div>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setTheme('light');
                      onChangeThemePreview('light');
                    }}
                    className={`h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1 ${
                      theme === 'light'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>روشن</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTheme('dark');
                      onChangeThemePreview('dark');
                    }}
                    className={`h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1 ${
                      theme === 'dark'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>تاریک</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  گام دوم: تعریف بانک‌ها، سرشماره پیامک و الگو
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  همین الان بانک، سرشماره پیامک و صاحب حساب را ثبت کنید یا با اسکن پیامک‌ها خودکار تشخیص دهید و اصلاح کنید.
                </p>
              </div>
            </div>

            {/* Auto-Detect & Sample SMS Pattern Helper Bar */}
            <div className="rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/70 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleStep2AutoDetectFromSms}
                  className="h-9 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Inbox className="w-3.5 h-3.5" />
                  <span>تشخیص خودکار از پیامک گوشی</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSampleSmsExtractor((v) => !v)}
                  className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>تشخیص سرشماره و الگو از پیامک نمونه</span>
                </button>
              </div>

              {step2Status && (
                <div className="text-[11px] font-semibold text-teal-900 dark:text-teal-200">
                  {step2Status}
                </div>
              )}

              {showSampleSmsExtractor && (
                <div className="space-y-2 pt-2 border-t border-teal-200/70 dark:border-teal-800/60">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={sampleSender}
                      onChange={(e) => setSampleSender(e.target.value)}
                      placeholder="سرشماره پیامک (اختیاری)"
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleExtractFromSampleSms}
                      className="sm:col-span-2 h-9 px-3 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <MessageSquareText className="w-3.5 h-3.5" />
                      <span>افزودن خودکار بانک و الگوی پیامک زیر به لیست</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={sampleSmsText}
                    onChange={(e) => setSampleSmsText(e.target.value)}
                    placeholder="متن یک پیامک بانکی را بچسبانید تا بانک، سرشماره، شماره حساب و الگو حدودی تشخیص داده شود..."
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs leading-relaxed"
                  />
                </div>
              )}
            </div>

            {/* Quick Toggle Chips for Popular Iranian Banks */}
            <div className="flex flex-wrap gap-2">
              {POPULAR_BANK_PRESETS.map((preset) => {
                const selected = draftBanks.some((b) => b.name === preset.name);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => togglePresetBank(preset.id)}
                    className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                      selected
                        ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-teal-500'
                    }`}
                  >
                    {preset.isCash ? (
                      <Wallet className="w-3.5 h-3.5" />
                    ) : (
                      <Building2 className="w-3.5 h-3.5" />
                    )}
                    <span>{preset.name}</span>
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>

            {/* Selected Banks List: Editable Holder Name, Sender Headcode, Unit, Account, Balance & Pattern */}
            {draftBanks.length > 0 && (
              <div className="space-y-3 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3 sm:p-3.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  اصلاح مشخصات، صاحب حساب، سرشماره و الگوی پیامک بانک‌های انتخاب‌شده:
                </div>
                {draftBanks.map((b) => {
                  const shownBal =
                    b.initialBalance > 0
                      ? currency === 'rial'
                        ? b.initialBalance * 10
                        : b.initialBalance
                      : 0;
                  return (
                    <div
                      key={b.id}
                      className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: b.accentColor }}
                          />
                          <input
                            type="text"
                            value={b.name}
                            onChange={(e) => updateDraftBankField(b.id, 'name', e.target.value)}
                            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBanks((prev) => prev.filter((item) => item.id !== b.id))
                          }
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        <div className="relative">
                          <input
                            type="text"
                            value={b.accountHolderName}
                            onChange={(e) =>
                              updateDraftBankField(b.id, 'accountHolderName', e.target.value)
                            }
                            placeholder="نام صاحب حساب"
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                          />
                          <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                        </div>

                        {!b.isCash && (
                          <input
                            type="text"
                            dir="ltr"
                            value={b.senderIdentifier}
                            onChange={(e) =>
                              updateDraftBankField(b.id, 'senderIdentifier', e.target.value)
                            }
                            placeholder="سرشماره پیامک (مثلاً RefahBank)"
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
                          />
                        )}

                        <input
                          type="text"
                          dir="ltr"
                          maxLength={4}
                          disabled={b.isCash}
                          value={b.isCash ? 'نقد' : b.cardLast4}
                          onChange={(e) => updateDraftBankField(b.id, 'cardLast4', e.target.value)}
                          placeholder="۴ رقم آخر کارت"
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums text-center"
                        />

                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={shownBal > 0 ? String(shownBal) : ''}
                          onChange={(e) =>
                            updateDraftBankField(b.id, 'initialBalance', e.target.value)
                          }
                          placeholder={`موجودی اولیه (${currency === 'rial' ? 'ریال' : 'تومان'})`}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums"
                        />
                      </div>

                      {!b.isCash && (
                        <details className="text-[11px]">
                          <summary className="cursor-pointer font-bold text-teal-700 dark:text-teal-400">
                            تنظیمات شماره حساب، واحد پیامک ({b.smsUnit === 'rial' ? 'ریال' : 'تومان'}) و الگو
                          </summary>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                            <input
                              type="text"
                              dir="ltr"
                              value={b.accountNumber}
                              onChange={(e) =>
                                updateDraftBankField(b.id, 'accountNumber', e.target.value)
                              }
                              placeholder="شماره‌حساب (اختیاری)"
                              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono"
                            />
                            <select
                              value={b.smsUnit}
                              onChange={(e) =>
                                updateDraftBankField(b.id, 'smsUnit', e.target.value)
                              }
                              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-bold"
                            >
                              <option value="rial">واحد پیامک: ریال</option>
                              <option value="toman">واحد پیامک: تومان</option>
                            </select>
                            <input
                              type="text"
                              value={b.depositKeywordsText}
                              onChange={(e) =>
                                updateDraftBankField(b.id, 'depositKeywordsText', e.target.value)
                              }
                              placeholder="کلیدواژه واریز"
                              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px]"
                            />
                            <input
                              type="text"
                              value={b.withdrawalKeywordsText}
                              onChange={(e) =>
                                updateDraftBankField(b.id, 'withdrawalKeywordsText', e.target.value)
                              }
                              placeholder="کلیدواژه برداشت"
                              className="sm:col-span-3 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px]"
                            />
                          </div>
                        </details>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add Custom Bank Row */}
            <form
              onSubmit={handleAddCustomBank}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1"
            >
              <input
                type="text"
                value={customBankName}
                onChange={(e) => setCustomBankName(e.target.value)}
                placeholder="نام بانک دلخواه دیگر..."
                className="sm:col-span-3 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                value={customHolderName}
                onChange={(e) => setCustomHolderName(e.target.value)}
                placeholder="نام صاحب حساب"
                className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                dir="ltr"
                value={customSender}
                onChange={(e) => setCustomSender(e.target.value)}
                placeholder="سرشماره پیامک"
                className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
              />
              <input
                type="text"
                dir="ltr"
                maxLength={4}
                value={customCard4}
                onChange={(e) => setCustomCard4(e.target.value)}
                placeholder="۴ رقم کارت"
                className="sm:col-span-1 h-10 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums text-center"
              />
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={customBalance}
                onChange={(e) => setCustomBalance(e.target.value)}
                placeholder="موجودی اولیه"
                className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              />
              <button
                type="submit"
                className="sm:col-span-2 h-10 px-3 rounded-xl border border-teal-600 text-teal-700 dark:text-teal-300 text-xs font-bold hover:bg-teal-50 dark:hover:bg-teal-950/40 flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن</span>
              </button>
            </form>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    گام سوم: نرخ روز طلا، سکه و دلار (متصل به alanchand.com)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    نرخ‌های زیر به صورت خودکار و مستقیم از سایت <strong className="text-teal-700 dark:text-teal-300">alanchand.com</strong> دریافت شده‌اند و هر زمان قابل بروزرسانی هستند.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void syncFromAlanchand()}
                disabled={syncingAlanchand}
                className="h-9 px-3.5 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 disabled:opacity-60 flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingAlanchand ? 'animate-spin' : ''}`} />
                <span>{syncingAlanchand ? 'در حال دریافت...' : 'بروزرسانی از الان‌چند'}</span>
              </button>
            </div>

            {alanchandStatus && (
              <div className="rounded-2xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70 px-3.5 py-2 text-xs text-teal-800 dark:text-teal-200 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{alanchandStatus}</span>
                {mesghalPreview > 0 && (
                  <span className="tabular-nums text-[11px]">
                    مظنه مثقال طلا: <strong>{formatCurrency(mesghalPreview, 'toman')}</strong>
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  هر گرم طلای ۱۸ عیار (تومان)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={gold18kInput}
                  onChange={(e) => setGold18kInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold tabular-nums"
                />
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatCurrency(parseNum(gold18kInput, 0), 'toman')}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  هر گرم طلای آب‌شده (تومان)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={meltedInput}
                  onChange={(e) => setMeltedInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold tabular-nums"
                />
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatCurrency(parseNum(meltedInput, 0), 'toman')}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-500 mb-1">هر دلار آمریکا (تومان)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={usdInput}
                  onChange={(e) => setUsdInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold tabular-nums"
                />
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatCurrency(parseNum(usdInput, 0), 'toman')}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-500 mb-1">سکه تمام امامی (تومان)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={emamiInput}
                  onChange={(e) => setEmamiInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold tabular-nums"
                />
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatCurrency(parseNum(emamiInput, 0), 'toman')}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-500 mb-1">نیم‌سکه (تومان)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={halfInput}
                  onChange={(e) => setHalfInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold tabular-nums"
                />
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatCurrency(parseNum(halfInput, 0), 'toman')}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-500 mb-1">ربع سکه (تومان)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={quarterInput}
                  onChange={(e) => setQuarterInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold tabular-nums"
                />
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {formatCurrency(parseNum(quarterInput, 0), 'toman')}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  گام چهارم: یادآورها، هشدار سررسید تسهیلات/ال‌سی و پیامک بانکی
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  تنظیم کنید کدام اعلان‌ها و دسترسی‌ها برای شما فعال باشد.
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 text-xs">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  یادآور شبانه ثبت هزینه‌ها و اسناد روزانه
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    dir="ltr"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                  />
                  <input
                    type="checkbox"
                    checked={reminderEnabled}
                    onChange={(e) => setReminderEnabled(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-teal-600"
                  />
                </div>
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  نوتیفیکیشن هشدار ۳ روز قبل از سررسید چک صیادی، اقساط تسهیلات و ال‌سی (LC)
                </span>
                <input
                  type="checkbox"
                  checked={notifyOnObligations}
                  onChange={(e) => setNotifyOnObligations(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-teal-600"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  اعلان فوری هنگام دریافت پیامک واریز و برداشت بانکی
                </span>
                <input
                  type="checkbox"
                  checked={notifyOnSms}
                  onChange={(e) => setNotifyOnSms(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-teal-600"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <span className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  <ShieldCheck className="w-4 h-4 text-teal-600" />
                  <span>درخواست مجوز پیامک‌خوان خودکار بانکی (مخصوص اندروید)</span>
                </span>
                <input
                  type="checkbox"
                  checked={wantSmsPerm}
                  onChange={(e) => setWantSmsPerm(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-teal-600"
                />
              </label>
            </div>
          </div>
        )}

        {/* Navigation Footer: Configure / Next OR Skip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
                className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
              >
                <ChevronRight className="w-4 h-4" />
                <span>مرحله قبل</span>
              </button>
            ) : (
              <span className="text-xs text-slate-400">
                گام {toPersianDigits(step)} از {toPersianDigits(4)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 4 ? (
              <>
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4)}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  رد کردن این مرحله
                </button>
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4)}
                  className="h-10 px-5 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 flex items-center gap-1"
                >
                  <span>تایید و مرحله بعد</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => finalizeOnboarding(true)}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  رد کردن و ورود
                </button>
                <button
                  type="button"
                  onClick={() => finalizeOnboarding(false)}
                  className="h-10 px-6 rounded-xl bg-teal-600 text-white text-xs font-extrabold hover:bg-teal-700 shadow-[0_6px_18px_-6px_rgba(13,148,136,0.55)] flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>ذخیره تنظیمات و شروع کار</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
