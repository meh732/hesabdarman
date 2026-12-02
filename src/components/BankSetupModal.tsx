import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  CreditCard,
  Inbox,
  MessageSquareText,
  Sparkles,
  User,
  Wand2,
  X,
} from 'lucide-react';
import { POPULAR_BANK_PRESETS } from '../data/defaults';
import type {
  BankAccount,
  DisplayCurrency,
  SmsPermissionStatus,
  SmsSenderRule,
} from '../types';
import { formatCurrency, toEnglishDigits, toPersianDigits } from '../utils/jalali';
import { isRunningInAndroidApk, registerChildBackHandler } from '../utils/notifications';
import {
  discoverBanksAndAccountsFromSmsList,
  extractSmsPatternSuggestion,
  IRANIAN_BANKS_CATALOG,
  type DiscoveredSenderBankGroup,
  type RawInboxSmsItem,
} from '../utils/smsParser';

const BANK_COLORS = ['#0D9488', '#0284C7', '#DC2626', '#D97706', '#4F46E5', '#0F172A'];

export interface BankSetupSavePayload {
  bankId?: string; // present when editing existing bank
  name: string;
  accountHolderName?: string;
  cardLast4: string;
  accountNumber?: string;
  initialBalance: number; // Toman
  accentColor: string;
  isCash?: boolean;
  smsUnit: 'rial' | 'toman';
  senderIdentifier: string;
  depositKeywords: string[];
  withdrawalKeywords: string[];
  smsPatternHint?: string;
}

interface BankSetupModalProps {
  open: boolean;
  editingBank?: BankAccount | null;
  existingRules?: SmsSenderRule[];
  allBanks: BankAccount[];
  displayCurrency: DisplayCurrency;
  smsPermission: SmsPermissionStatus;
  appInstallTimestamp?: number;
  onRequestSmsPermission: () => void;
  onOpenFullSmsDiscovery?: () => void;
  onSaveBank: (payload: BankSetupSavePayload) => void;
  onClose: () => void;
}

export const BankSetupModal: React.FC<BankSetupModalProps> = ({
  open,
  editingBank,
  existingRules = [],
  allBanks,
  displayCurrency,
  smsPermission,
  appInstallTimestamp,
  onRequestSmsPermission,
  onOpenFullSmsDiscovery,
  onSaveBank,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [senderIdentifier, setSenderIdentifier] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  const [initialBalanceInput, setInitialBalanceInput] = useState('');
  const [accentColor, setAccentColor] = useState(BANK_COLORS[0]);
  const [isCash, setIsCash] = useState(false);
  const [smsUnit, setSmsUnit] = useState<'rial' | 'toman'>('rial');
  const [depositKeywordsText, setDepositKeywordsText] = useState('واریز، بستانکار، افزایش، برگشت');
  const [withdrawalKeywordsText, setWithdrawalKeywordsText] = useState('برداشت، خرید، انتقال از، کسر');

  // Sample SMS pattern guesser
  const [showPatternExtractor, setShowPatternExtractor] = useState(false);
  const [sampleSender, setSampleSender] = useState('');
  const [sampleSmsText, setSampleSmsText] = useState('');
  const [guessStatus, setGuessStatus] = useState<string | null>(null);

  // Quick inbox auto-detect inside modal
  const [detectedInboxGroups, setDetectedInboxGroups] = useState<DiscoveredSenderBankGroup[]>([]);
  const [inboxStatus, setInboxStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    return registerChildBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setGuessStatus(null);
    setInboxStatus(null);
    setDetectedInboxGroups([]);
    setShowPatternExtractor(false);

    if (editingBank) {
      const bankRules = existingRules.filter((r) => r.bankId === editingBank.id);
      const joinedSenders = bankRules
        .map((r) => r.senderIdentifier)
        .filter(Boolean)
        .join('، ');
      const firstRule = bankRules[0];

      setName(editingBank.name);
      setAccountHolderName(editingBank.accountHolderName || '');
      setSenderIdentifier(joinedSenders);
      setAccountNumber(editingBank.accountNumber || '');
      setCardLast4(editingBank.cardLast4 || '');
      const shownBal =
        displayCurrency === 'rial'
          ? editingBank.initialBalance * 10
          : editingBank.initialBalance;
      setInitialBalanceInput(shownBal > 0 ? String(shownBal) : '');
      setAccentColor(editingBank.accentColor || BANK_COLORS[0]);
      setIsCash(Boolean(editingBank.isCash));
      setSmsUnit(firstRule?.smsUnit || editingBank.smsUnit || 'rial');
      setDepositKeywordsText(
        firstRule?.depositKeywords?.length
          ? firstRule.depositKeywords.join('، ')
          : 'واریز، بستانکار، افزایش، برگشت'
      );
      setWithdrawalKeywordsText(
        firstRule?.withdrawalKeywords?.length
          ? firstRule.withdrawalKeywords.join('، ')
          : 'برداشت، خرید، انتقال از، کسر'
      );
      setSampleSmsText(editingBank.smsPatternHint || '');
    } else {
      setName('');
      setAccountHolderName('');
      setSenderIdentifier('');
      setAccountNumber('');
      setCardLast4('');
      setInitialBalanceInput('');
      setAccentColor(BANK_COLORS[0]);
      setIsCash(false);
      setSmsUnit('rial');
      setDepositKeywordsText('واریز، بستانکار، افزایش، برگشت');
      setWithdrawalKeywordsText('برداشت، خرید، انتقال از، کسر');
      setSampleSender('');
      setSampleSmsText('');
    }
  }, [open, editingBank, existingRules, displayCurrency]);

  if (!open) return null;

  const isNative = isRunningInAndroidApk();

  const applyPreset = (presetId: string) => {
    const preset = POPULAR_BANK_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setName(preset.name);
    setAccentColor(preset.accentColor);
    setIsCash(Boolean(preset.isCash));
    setSmsUnit(preset.smsUnit);
    if (preset.isCash) {
      setSenderIdentifier('');
      setCardLast4('نقد');
    } else {
      const cat = IRANIAN_BANKS_CATALOG.find(
        (c) => c.name === preset.name || preset.name.includes(c.name.replace('بانک', '').trim())
      );
      const patterns = cat?.senderPatterns?.slice(0, 3) || [preset.senderIdentifier];
      setSenderIdentifier(patterns.filter(Boolean).join('، '));
    }
  };

  const handleGuessFromSample = () => {
    if (!sampleSmsText.trim()) return;
    const suggestion = extractSmsPatternSuggestion(sampleSmsText, sampleSender);
    if (suggestion.bankName && !name.trim()) setName(suggestion.bankName);
    else if (suggestion.bankName) setName(suggestion.bankName);

    if (suggestion.senderIdentifier) setSenderIdentifier(suggestion.senderIdentifier);
    if (suggestion.accountNumber) setAccountNumber(suggestion.accountNumber);
    if (suggestion.cardLast4 && !cardLast4) setCardLast4(suggestion.cardLast4);
    setSmsUnit(suggestion.smsUnit);
    setAccentColor(suggestion.accentColor);
    setDepositKeywordsText(suggestion.depositKeywordsText);
    setWithdrawalKeywordsText(suggestion.withdrawalKeywordsText);

    setGuessStatus(
      `الگو حدودی تشخیص داده شد: ${suggestion.bankName || 'بانک'} · نوع: ${
        suggestion.detectedType === 'deposit' ? 'واریز' : 'برداشت'
      }${
        suggestion.amountToman > 0
          ? ` · مبلغ: ${formatCurrency(suggestion.amountToman, displayCurrency)}`
          : ''
      }. می‌توانید موارد زیر را اصلاح کنید.`
    );
  };

  const handleScanInboxForBanks = () => {
    if (!isNative || !window.AndroidBridge?.readRecentBankSmsInbox) {
      setShowPatternExtractor(true);
      setInboxStatus(
        'در نسخه وب امکان خواندن مستقیم پیامک گوشی نیست؛ یک پیامک نمونه از بانک خود را در کادر زیر بچسبانید تا سرشماره و الگو خودکار تشخیص داده شود.'
      );
      return;
    }
    if (!window.AndroidBridge.hasSmsPermission?.()) {
      onRequestSmsPermission();
      return;
    }
    try {
      const rawJson = window.AndroidBridge.readRecentBankSmsInbox(250);
      const msgs = JSON.parse(rawJson) as RawInboxSmsItem[];
      const res = discoverBanksAndAccountsFromSmsList(
        Array.isArray(msgs) ? msgs : [],
        allBanks,
        existingRules,
        appInstallTimestamp
      );
      setDetectedInboxGroups(res.groups);
      if (res.groups.length === 0) {
        setInboxStatus('اعلان بانکی جدیدی از زمان نصب ثبت نشده؛ یک پیامک نمونه را دستی بچسبانید یا با Share بفرستید.');
        setShowPatternExtractor(true);
      } else {
        setInboxStatus(
          `${toPersianDigits(res.groups.length)} بانک از اعلان‌های بانکی تشخیص داده شد — روی هر بانک بزنید تا فرم پر شود و اصلاح کنید.`
        );
      }
    } catch {
      setInboxStatus('خطا در بررسی اعلان‌های بانکی.');
    }
  };

  const fillFromDetectedGroup = (g: DiscoveredSenderBankGroup) => {
    setName(g.detectedBankName);
    setSenderIdentifier(g.senderIdentifier);
    setAccentColor(g.accentColor);
    setSmsUnit(g.detectedUnit);
    setIsCash(false);
    const firstAcc = g.accounts.find((a) => !a.accountNumber.includes('بدون شماره'));
    if (firstAcc) {
      setAccountNumber(firstAcc.accountNumber);
      const digits = firstAcc.accountNumber.replace(/\D/g, '');
      if (digits.length >= 4) setCardLast4(digits.slice(-4));
    }
    if (g.messages[0]?.body) {
      setSampleSmsText(g.messages[0].body);
    }
    setGuessStatus(`اطلاعات «${g.detectedBankName}» و سرشماره ${g.senderIdentifier} پر شد؛ در صورت نیاز اصلاح و ذخیره کنید.`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const rawBal = Number(toEnglishDigits(initialBalanceInput).replace(/[^0-9]/g, '')) || 0;
    const balToman = displayCurrency === 'rial' ? Math.round(rawBal / 10) : rawBal;

    const parseKwList = (txt: string) =>
      txt
        .split(/[,،;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

    onSaveBank({
      bankId: editingBank?.id,
      name: name.trim(),
      accountHolderName: accountHolderName.trim() || undefined,
      cardLast4: toEnglishDigits(cardLast4).trim(),
      accountNumber: toEnglishDigits(accountNumber).trim() || undefined,
      initialBalance: balToman,
      accentColor,
      isCash,
      smsUnit,
      senderIdentifier: toEnglishDigits(senderIdentifier).trim(),
      depositKeywords: parseKwList(depositKeywordsText),
      withdrawalKeywords: parseKwList(withdrawalKeywordsText),
      smsPatternHint: sampleSmsText.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto overflow-x-hidden rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-600" />
              <span>
                {editingBank
                  ? `ویرایش بانک، سرشماره و الگوی پیامک`
                  : 'تعریف بانک، سرشماره و الگوی پیامک'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              بانک و سرشماره‌اش را ثبت کنید یا با اسکن/نمونه پیامک خودکار تشخیص دهید و اصلاح کنید
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-2xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Auto-detect Bar from SMS */}
        <div className="rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/70 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleScanInboxForBanks}
              className="h-9 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>
                {isNative && smsPermission !== 'granted'
                  ? 'دسترسی پیامک و تشخیص بانک‌ها'
                  : 'تشخیص خودکار از پیامک‌ها'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowPatternExtractor((v) => !v)}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200 text-xs font-bold flex items-center gap-1.5"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>چسباندن پیامک نمونه (استخراج الگو)</span>
            </button>

            {onOpenFullSmsDiscovery && !editingBank && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullSmsDiscovery();
                }}
                className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>اسکن گروهی همه بانک‌ها</span>
              </button>
            )}
          </div>

          {inboxStatus && (
            <div className="text-[11px] font-semibold text-teal-900 dark:text-teal-200">
              {inboxStatus}
            </div>
          )}

          {detectedInboxGroups.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {detectedInboxGroups.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => fillFromDetectedGroup(g)}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:border-teal-600 flex items-center gap-1.5"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: g.accentColor }}
                  />
                  <span>{g.detectedBankName}</span>
                  <span dir="ltr" className="text-[10px] text-slate-400 font-mono">
                    ({g.senderIdentifier})
                  </span>
                </button>
              ))}
            </div>
          )}

          {showPatternExtractor && (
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
                  onClick={handleGuessFromSample}
                  className="sm:col-span-2 h-9 px-3 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  <span>تشخیص حدودی بانک، سرشماره و الگو از پیامک زیر</span>
                </button>
              </div>
              <textarea
                rows={3}
                value={sampleSmsText}
                onChange={(e) => setSampleSmsText(e.target.value)}
                placeholder="متن یک پیامک بانکی را اینجا بچسبانید (مثلاً: بانک رفاه کارگران / واریز به حساب ... / مبلغ ... ریال)"
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs leading-relaxed"
              />
            </div>
          )}

          {guessStatus && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 px-3 py-2 text-[11px] font-semibold text-teal-800 dark:text-teal-200">
              {guessStatus}
            </div>
          )}
        </div>

        {/* Popular Bank Presets */}
        {!editingBank && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              انتخاب سریع بانک‌های رایج (همراه با سرشماره پیش‌فرض):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {POPULAR_BANK_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold transition-all flex items-center gap-1.5 ${
                    name === preset.name
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: preset.accentColor }}
                  />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Editable Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                نام بانک یا صندوق *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثلاً بانک رفاه کارگران"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold"
                required
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                نام صاحب حساب
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  placeholder="مثلاً علی رضایی یا حساب شرکت"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Sender Headcode & Account Number */}
          {!isCash && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3 space-y-2.5">
              <div className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-teal-600" />
                <span>تنظیمات سرشماره پیامک و شماره‌حساب (قابل اصلاح)</span>
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                  سرشماره / شناسه فرستنده پیامک (برای چند سرشماره با ویرگول جدا کنید)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={senderIdentifier}
                  onChange={(e) => setSenderIdentifier(e.target.value)}
                  placeholder="RefahBank, 983000700, 3000700"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-1">
                  <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                    ۴ رقم آخر کارت
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={4}
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value)}
                    placeholder="4821"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums text-center"
                  />
                </div>

                <div className="sm:col-span-1">
                  <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                    شماره‌حساب (اختیاری)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="0104589214002"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                  />
                </div>

                <div className="sm:col-span-1">
                  <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                    واحد مبالغ در پیامک
                  </label>
                  <select
                    value={smsUnit}
                    onChange={(e) => setSmsUnit(e.target.value as 'rial' | 'toman')}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                  >
                    <option value="rial">ریال (پیش‌فرض بانک‌ها)</option>
                    <option value="toman">تومان</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-emerald-700 dark:text-emerald-400 font-bold mb-1">
                    کلیدواژه تشخیص واریز (الگو)
                  </label>
                  <input
                    type="text"
                    value={depositKeywordsText}
                    onChange={(e) => setDepositKeywordsText(e.target.value)}
                    placeholder="واریز، بستانکار، افزایش"
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-rose-700 dark:text-rose-400 font-bold mb-1">
                    کلیدواژه تشخیص برداشت (الگو)
                  </label>
                  <input
                    type="text"
                    value={withdrawalKeywordsText}
                    onChange={(e) => setWithdrawalKeywordsText(e.target.value)}
                    placeholder="برداشت، خرید، انتقال از"
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                موجودی اولیه ({displayCurrency === 'rial' ? 'ریال' : 'تومان'})
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={initialBalanceInput}
                onChange={(e) => setInitialBalanceInput(e.target.value)}
                placeholder="0"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60">
              <span className="text-xs text-slate-500">رنگ کارت:</span>
              <div className="flex items-center gap-1.5">
                {BANK_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAccentColor(c)}
                    className={`w-6 h-6 rounded-lg transition-transform ${
                      accentColor === c ? 'ring-2 ring-offset-1 ring-teal-600 scale-110' : ''
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label="انتخاب رنگ"
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm"
            >
              <Check className="w-4 h-4" />
              <span>{editingBank ? 'ذخیره تغییرات بانک' : 'ثبت بانک و الگوی پیامک'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
