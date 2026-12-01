import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  Wallet,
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
      cardLast4: string;
      initialBalance: number;
      accentColor: string;
      senderIdentifier: string;
      smsUnit: 'rial' | 'toman';
      isCash?: boolean;
    }>
  >([]);
  const [customBankName, setCustomBankName] = useState('');
  const [customCard4, setCustomCard4] = useState('');
  const [customBalance, setCustomBalance] = useState('');
  const [customSender, setCustomSender] = useState('');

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
          cardLast4: preset.isCash ? 'نقد' : '',
          initialBalance: 0,
          accentColor: preset.accentColor,
          senderIdentifier: preset.senderIdentifier,
          smsUnit: preset.smsUnit,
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
        cardLast4: customCard4.trim(),
        initialBalance: balToman,
        accentColor: '#0D9488',
        senderIdentifier: customSender.trim(),
        smsUnit: 'rial',
      },
    ]);
    setCustomBankName('');
    setCustomCard4('');
    setCustomBalance('');
    setCustomSender('');
  };

  const updateDraftBankField = (
    id: string,
    field: 'cardLast4' | 'initialBalance',
    rawValue: string
  ) => {
    setDraftBanks((prev) =>
      prev.map((b) => {
        if (b.id !== id) return b;
        if (field === 'cardLast4') {
          return { ...b, cardLast4: toEnglishDigits(rawValue).slice(0, 4) };
        }
        const num = parseNum(rawValue, 0);
        const toman = currency === 'rial' ? Math.round(num / 10) : num;
        return { ...b, initialBalance: toman };
      })
    );
  };

  const finalizeOnboarding = (skipAll = false) => {
    const finalBanks: BankAccount[] = draftBanks.map((b) => ({
      id: b.id,
      name: b.name,
      cardLast4: b.cardLast4,
      initialBalance: b.initialBalance,
      accentColor: b.accentColor,
      isCash: b.isCash,
    }));

    const finalRules: SmsSenderRule[] = draftBanks
      .filter((b) => b.senderIdentifier.trim().length > 0)
      .map((b, idx) => ({
        id: `rule-${Date.now()}-${idx}`,
        senderIdentifier: b.senderIdentifier.trim(),
        label: `پیامک ${b.name}`,
        matchMode: 'contains',
        bankId: b.id,
        smsUnit: b.smsUnit,
        enabled: true,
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
        <div className="grid grid-cols-4 gap-2 mt-5">
          {[
            { num: 1, title: '۱. مشخصات و واحد پول' },
            { num: 2, title: '۲. بانک‌ها و صندوق' },
            { num: 3, title: '۳. نرخ طلا و دلار' },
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
                  گام دوم: انتخاب بانک‌ها و صندوق نقدی شما
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  بانک‌های مورد استفاده خود را لمس کنید تا حساب و سرشماره پیامک آن‌ها ساخته شود، یا این مرحله را رد کنید و بعداً اضافه نمایید.
                </p>
              </div>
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
                    className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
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

            {/* Selected Banks List to Enter Card Last 4 & Opening Balance */}
            {draftBanks.length > 0 && (
              <div className="space-y-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  تنظیم موجودی اولیه و ۴ رقم آخر کارت (اختیاری):
                </div>
                {draftBanks.map((b) => (
                  <div
                    key={b.id}
                    className="grid grid-cols-12 items-center gap-2 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800"
                  >
                    <div className="col-span-12 sm:col-span-4 flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: b.accentColor }}
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {b.name}
                      </span>
                    </div>
                    <div className="col-span-5 sm:col-span-3">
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
                    </div>
                    <div className="col-span-5 sm:col-span-4">
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={b.initialBalance > 0 ? String(b.initialBalance) : ''}
                        onChange={(e) =>
                          updateDraftBankField(b.id, 'initialBalance', e.target.value)
                        }
                        placeholder={`موجودی اولیه (${currency === 'rial' ? 'ریال' : 'تومان'})`}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs tabular-nums"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftBanks((prev) => prev.filter((item) => item.id !== b.id))
                        }
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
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
                className="sm:col-span-4 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                dir="ltr"
                maxLength={4}
                value={customCard4}
                onChange={(e) => setCustomCard4(e.target.value)}
                placeholder="۴ رقم آخر کارت"
                className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              />
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={customBalance}
                onChange={(e) => setCustomBalance(e.target.value)}
                placeholder="موجودی اولیه"
                className="sm:col-span-3 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              />
              <button
                type="submit"
                className="sm:col-span-3 h-10 px-3 rounded-xl border border-teal-600 text-teal-700 dark:text-teal-300 text-xs font-bold hover:bg-teal-50 dark:hover:bg-teal-950/40 flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن حساب</span>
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
