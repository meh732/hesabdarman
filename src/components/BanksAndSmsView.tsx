import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Ban,
  Building2,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  MessageSquarePlus,
  Plus,
  ScanSearch,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Wallet,
} from 'lucide-react';
import { POPULAR_BANK_PRESETS } from '../data/defaults';
import type {
  BankAccount,
  DisplayCurrency,
  IgnoredSmsRule,
  SmsPermissionStatus,
  SmsSenderRule,
  Transaction,
  TransactionCategory,
} from '../types';
import { formatCurrency, formatJalaliDateTime, toPersianDigits } from '../utils/jalali';
import { registerChildBackHandler } from '../utils/notifications';
import { getBankDistinctAccounts, normalizeAccountToken } from '../utils/smsParser';

interface BanksAndSmsViewProps {
  banks: BankAccount[];
  selectedBankId: string;
  onSelectBank: (bankId: string) => void;
  transactions: Transaction[];
  categories: TransactionCategory[];
  senderRules: SmsSenderRule[];
  displayCurrency: DisplayCurrency;
  smsPermission: SmsPermissionStatus;
  getBankBalance: (bankId: string) => number;
  onAddBank: (bank: Omit<BankAccount, 'id'>, defaultSenders?: string[]) => void;
  onDeleteBank: (bankId: string) => void;
  onAddSubAccount: (bankId: string, accountNumber: string, monitored: boolean) => void;
  onToggleSubAccountMonitoring: (bankId: string, accountNumber: string) => void;
  onAddSenderRule: (rule: Omit<SmsSenderRule, 'id'>) => void;
  onToggleSenderRule: (ruleId: string) => void;
  onDeleteSenderRule: (ruleId: string) => void;
  onOpenCategorize: (tx: Transaction) => void;
  onDeleteTransaction: (txId: string) => void;
  onOpenSmsImport: () => void;
  onOpenSmsDiscovery: () => void;
  onOpenManualTx: () => void;
  onOpenBankTransfer?: () => void;
  onRequestSmsPermission: () => void;
  onOpenBankStatement: (
    bank: BankAccount,
    txList: Transaction[],
    accountNumber?: string
  ) => void;
  onOpenAddBank?: () => void;
  onEditBank?: (bank: BankAccount) => void;
  ignoredSmsRules?: IgnoredSmsRule[];
  onAddIgnoredSmsRule?: (rule: Omit<IgnoredSmsRule, 'id' | 'createdAt'>) => void;
  onDeleteIgnoredSmsRule?: (ruleId: string) => void;
}

const BANK_COLORS = ['#0D9488', '#0284C7', '#DC2626', '#D97706', '#4F46E5', '#0F172A'];

export const BanksAndSmsView: React.FC<BanksAndSmsViewProps> = ({
  banks,
  selectedBankId,
  onSelectBank,
  transactions,
  categories,
  senderRules,
  displayCurrency,
  smsPermission,
  getBankBalance,
  onAddBank,
  onDeleteBank,
  onAddSubAccount,
  onToggleSubAccountMonitoring,
  onAddSenderRule,
  onToggleSenderRule,
  onDeleteSenderRule,
  onOpenCategorize,
  onDeleteTransaction,
  onOpenSmsImport,
  onOpenSmsDiscovery,
  onOpenManualTx,
  onOpenBankTransfer,
  onRequestSmsPermission,
  onOpenBankStatement,
  onOpenAddBank,
  onEditBank,
  ignoredSmsRules = [],
  onAddIgnoredSmsRule,
  onDeleteIgnoredSmsRule,
}) => {
  const [subTab, setSubTab] = useState<'ledger' | 'senders'>('ledger');
  const [newIgnorePattern, setNewIgnorePattern] = useState('');
  const [newIgnoreTarget, setNewIgnoreTarget] = useState<'text' | 'sender' | 'any'>('text');
  const [txFilter, setTxFilter] = useState<'all' | 'deposit' | 'withdrawal' | 'pending'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddBank, setShowAddBank] = useState(banks.length === 0);
  const [newSubAccountInput, setNewSubAccountInput] = useState('');
  const [selectedSubAccount, setSelectedSubAccount] = useState<string>('all');

  useEffect(() => {
    setSelectedSubAccount('all');
  }, [selectedBankId]);

  useEffect(() => {
    return registerChildBackHandler(() => {
      if (showAddBank && banks.length > 0) {
        setShowAddBank(false);
        return true;
      }
      if (subTab === 'senders') {
        setSubTab('ledger');
        return true;
      }
      return false;
    });
  }, [showAddBank, banks.length, subTab]);

  const [newBankName, setNewBankName] = useState('');
  const [newAccountHolderName, setNewAccountHolderName] = useState('');
  const [newCardLast4, setNewCardLast4] = useState('');
  const [newInitialBalance, setNewInitialBalance] = useState('');
  const [newBankColor, setNewBankColor] = useState(BANK_COLORS[0]);

  const [senderIdentifier, setSenderIdentifier] = useState('');
  const [senderLabel, setSenderLabel] = useState('');
  const [matchMode, setMatchMode] = useState<'contains' | 'exact'>('contains');
  const [ruleBankId, setRuleBankId] = useState(banks[0]?.id || '');
  const [smsUnit, setSmsUnit] = useState<'rial' | 'toman'>('rial');

  const activeBank = banks.find((b) => b.id === selectedBankId) || banks[0];

  const activeBankAccounts = useMemo(
    () => getBankDistinctAccounts(activeBank),
    [activeBank]
  );

  const subAccountStats = useMemo(() => {
    if (!activeBank) return [];
    const allForBank = transactions.filter((t) => t.bankId === activeBank.id);
    return activeBankAccounts.map((acc) => {
      const norm = normalizeAccountToken(acc.accountNumber);
      const txs = allForBank.filter(
        (t) => t.accountNumber && normalizeAccountToken(t.accountNumber) === norm
      );
      const deposits = txs.filter((t) => t.type === 'deposit').reduce((s, t) => s + t.amount, 0);
      const withdrawals = txs
        .filter((t) => t.type === 'withdrawal')
        .reduce((s, t) => s + t.amount, 0);
      return {
        ...acc,
        count: txs.length,
        deposits,
        withdrawals,
        net: deposits - withdrawals,
      };
    });
  }, [activeBank, activeBankAccounts, transactions]);

  const bankTransactions = useMemo(() => {
    if (!activeBank) return [];
    const normFilter =
      selectedSubAccount !== 'all' ? normalizeAccountToken(selectedSubAccount) : '';
    return transactions
      .filter((t) => t.bankId === activeBank.id)
      .filter((t) => {
        if (!normFilter) return true;
        return Boolean(t.accountNumber && normalizeAccountToken(t.accountNumber) === normFilter);
      })
      .filter((t) => {
        if (txFilter === 'deposit') return t.type === 'deposit';
        if (txFilter === 'withdrawal') return t.type === 'withdrawal';
        if (txFilter === 'pending') return t.categoryId === null;
        return true;
      })
      .filter((t) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.trim().toLowerCase();
        const catName = categories.find((c) => c.id === t.categoryId)?.name || '';
        return (
          t.note.toLowerCase().includes(q) ||
          catName.toLowerCase().includes(q) ||
          (t.smsSender || '').toLowerCase().includes(q) ||
          (t.accountNumber || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [activeBank, transactions, selectedSubAccount, txFilter, searchQuery, categories]);

  const bankStats = useMemo(() => {
    if (!activeBank) return { deposits: 0, withdrawals: 0, balance: 0 };
    const normFilter =
      selectedSubAccount !== 'all' ? normalizeAccountToken(selectedSubAccount) : '';
    const allForBank = transactions
      .filter((t) => t.bankId === activeBank.id)
      .filter((t) =>
        normFilter
          ? Boolean(t.accountNumber && normalizeAccountToken(t.accountNumber) === normFilter)
          : true
      );
    const deposits = allForBank
      .filter((t) => t.type === 'deposit')
      .reduce((s, t) => s + t.amount, 0);
    const withdrawals = allForBank
      .filter((t) => t.type === 'withdrawal')
      .reduce((s, t) => s + t.amount, 0);
    return {
      deposits,
      withdrawals,
      balance: normFilter ? deposits - withdrawals : getBankBalance(activeBank.id),
    };
  }, [activeBank, transactions, selectedSubAccount, getBankBalance]);

  const handleCreateBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBankName.trim()) return;
    const rawBal = Number(newInitialBalance.replace(/[^0-9]/g, '')) || 0;
    const initialToman = displayCurrency === 'rial' ? Math.round(rawBal / 10) : rawBal;
    const matchedPreset = POPULAR_BANK_PRESETS.find((p) => p.name === newBankName.trim());
    onAddBank(
      {
        name: newBankName.trim(),
        cardLast4: newCardLast4.trim(),
        accountHolderName: newAccountHolderName.trim() || undefined,
        initialBalance: initialToman,
        accentColor: newBankColor,
        isCash: matchedPreset?.isCash,
      },
      matchedPreset?.senderIdentifier ? [matchedPreset.senderIdentifier] : undefined
    );
    setNewBankName('');
    setNewAccountHolderName('');
    setNewCardLast4('');
    setNewInitialBalance('');
    setShowAddBank(false);
  };

  const handleCreateSenderRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderIdentifier.trim() || !ruleBankId) return;
    onAddSenderRule({
      senderIdentifier: senderIdentifier.trim(),
      label: senderLabel.trim() || senderIdentifier.trim(),
      matchMode,
      bankId: ruleBankId,
      smsUnit,
      enabled: true,
    });
    setSenderIdentifier('');
    setSenderLabel('');
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 glass-card rounded-2xl">
          <button
            type="button"
            onClick={() => setSubTab('ledger')}
            className={`h-9 px-4 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              subTab === 'ledger'
                ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            گردش واریز و برداشت بانک‌ها
          </button>
          <button
            type="button"
            onClick={() => setSubTab('senders')}
            className={`h-9 px-4 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              subTab === 'senders'
                ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            فرستنده‌های پیامک ({toPersianDigits(senderRules.length)})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenSmsDiscovery}
            className="h-10 px-4 rounded-2xl glass-card text-slate-800 dark:text-white text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap"
          >
            <ScanSearch className="w-4 h-4 text-amber-500 dark:text-[#b4f434]" />
            <span>اسکن هوشمند بانک‌ها و شماره‌حساب‌ها</span>
          </button>

          <button
            type="button"
            onClick={onOpenSmsImport}
            className="h-10 px-4 rounded-2xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>خواندن پیامک بانکی</span>
          </button>
        </div>
      </div>

      {subTab === 'ledger' ? (
        <div className="space-y-5">
          {/* Swipeable Fintech Bank Selector Carousel */}
          <div className="flex items-stretch gap-3 overflow-x-auto pb-1 snap-x snap-mandatory no-scrollbar -mx-2 px-2 sm:-mx-4 sm:px-4 lg:mx-0 lg:px-0">
            {banks.map((bank) => {
              const active = bank.id === activeBank?.id;
              return (
                <button
                  key={bank.id}
                  type="button"
                  onClick={() => onSelectBank(bank.id)}
                  className={`snap-start min-w-[196px] p-4 rounded-3xl text-right transition-all shrink-0 active:scale-[0.98] ${
                    active
                      ? 'glass-panel ring-1 ring-teal-500/70 dark:ring-[#b4f434]/70 bg-teal-500/10 dark:bg-[#b4f434]/10 shadow-md'
                      : 'glass-card hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
                      style={{ backgroundColor: bank.accentColor }}
                    >
                      {bank.isCash ? (
                        <Wallet className="w-4 h-4" />
                      ) : (
                        <Building2 className="w-4 h-4" />
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-1" dir="ltr">
                      {!bank.isCash && <CreditCard className="w-3 h-3" />}
                      {bank.cardLast4 ? `•••• ${bank.cardLast4}` : 'حساب'}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-3">
                    {bank.name}
                  </div>
                  {bank.accountHolderName && (
                    <div className="text-[10px] text-teal-700 dark:text-[#b4f434] font-semibold truncate mt-0.5">
                      به نام: {bank.accountHolderName}
                    </div>
                  )}
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                    {formatCurrency(getBankBalance(bank.id), displayCurrency)}
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => (onOpenAddBank ? onOpenAddBank() : setShowAddBank(!showAddBank))}
              className="snap-start min-w-[140px] p-4 rounded-3xl border border-dashed border-slate-400/50 dark:border-white/25 glass-subtle text-slate-700 dark:text-slate-200 hover:border-teal-500 dark:hover:border-[#b4f434] hover:text-teal-700 dark:hover:text-[#b4f434] flex flex-col items-center justify-center gap-2 text-xs font-bold shrink-0 transition-colors"
            >
              <Plus className="w-5 h-5" />
              <span>افزودن بانک</span>
            </button>
          </div>

          {showAddBank && (
            <form
              onSubmit={handleCreateBank}
              className="rounded-3xl glass-panel p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  تعریف حساب بانکی یا صندوق نقدی جدید
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  انتخاب سریع بانک‌های پرتکرار یا ثبت دلخواه:
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {POPULAR_BANK_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      setNewBankName(preset.name);
                      setNewBankColor(preset.accentColor);
                    }}
                    className={`h-8 px-3 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      newBankName === preset.name
                        ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                        : 'glass-subtle text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10'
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={newBankName}
                  onChange={(e) => setNewBankName(e.target.value)}
                  placeholder="نام بانک (مثلاً بانک صادرات)"
                  className="h-11 px-3.5 rounded-2xl glass-input text-sm text-slate-900 dark:text-white"
                  required
                />
                <input
                  type="text"
                  value={newAccountHolderName}
                  onChange={(e) => setNewAccountHolderName(e.target.value)}
                  placeholder="نام صاحب حساب (مثلاً علی رضایی)"
                  className="h-11 px-3.5 rounded-2xl glass-input text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  dir="ltr"
                  maxLength={4}
                  value={newCardLast4}
                  onChange={(e) => setNewCardLast4(e.target.value)}
                  placeholder="۴ رقم آخر کارت (اختیاری)"
                  className="h-11 px-3.5 rounded-2xl glass-input text-sm tabular-nums text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={newInitialBalance}
                  onChange={(e) => setNewInitialBalance(e.target.value)}
                  placeholder={`موجودی اولیه (${displayCurrency === 'rial' ? 'ریال' : 'تومان'})`}
                  className="h-11 px-3.5 rounded-2xl glass-input text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">رنگ کارت:</span>
                  {BANK_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewBankColor(c)}
                      className={`w-7 h-7 rounded-xl transition-transform ${
                        newBankColor === c ? 'ring-2 ring-offset-2 ring-teal-600 dark:ring-[#b4f434] scale-105' : ''
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label="انتخاب رنگ"
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddBank(false)}
                    className="h-10 px-4 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="h-10 px-5 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95"
                  >
                    ذخیره بانک
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Selected Bank Ledger Card */}
          {activeBank && (
            <div className="rounded-3xl glass-card overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-900/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: activeBank.accentColor }}
                  >
                    {activeBank.isCash ? (
                      <Wallet className="w-5 h-5" />
                    ) : (
                      <Building2 className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {activeBank.name}
                      </h3>
                      {activeBank.accountHolderName && (
                        <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-2 py-0.5 rounded-lg">
                          صاحب حساب: {activeBank.accountHolderName}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      موجودی فعلی:{' '}
                      <strong className="text-slate-900 dark:text-white tabular-nums">
                        {formatCurrency(bankStats.balance, displayCurrency)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">کل واریزها</span>
                    <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      + {formatCurrency(bankStats.deposits, displayCurrency)}
                    </span>
                  </div>
                  <div className="h-7 w-px bg-slate-900/10 dark:bg-white/10" />
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">کل برداشت‌ها</span>
                    <span className="font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
                      − {formatCurrency(bankStats.withdrawals, displayCurrency)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenBankStatement(
                        activeBank,
                        bankTransactions,
                        selectedSubAccount !== 'all' ? selectedSubAccount : undefined
                      )
                    }
                    className="h-9 px-3.5 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>
                      {selectedSubAccount !== 'all'
                        ? 'صورت‌حساب این شماره حساب'
                        : 'خروجی پی‌دی‌اف و ارسال'}
                    </span>
                  </button>

                  {onEditBank && (
                    <button
                      type="button"
                      onClick={() => onEditBank(activeBank)}
                      className="h-9 px-3 rounded-xl glass-subtle text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434]" />
                      <span>ویرایش / سرشماره</span>
                    </button>
                  )}

                  {banks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteBank(activeBank.id)}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-500/10"
                      title="حذف این بانک"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Per-Account Monitoring Section (e.g. monitor 2 of 3 accounts of Refah Bank and ignore 1) */}
              {!activeBank.isCash && (
                <div className="px-4 sm:px-5 py-3.5 bg-slate-900/[0.025] dark:bg-white/[0.03] border-b border-slate-900/10 dark:border-white/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-teal-600" />
                      <span>شماره‌حساب‌های متصل و وضعیت پایش پیامک</span>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newSubAccountInput.trim()) return;
                        onAddSubAccount(activeBank.id, newSubAccountInput.trim(), true);
                        setNewSubAccountInput('');
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        dir="ltr"
                        value={newSubAccountInput}
                        onChange={(e) => setNewSubAccountInput(e.target.value)}
                        placeholder="افزودن شماره حساب..."
                        className="h-8 w-40 px-2.5 rounded-lg glass-input text-[11px] font-mono text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="h-8 px-2.5 rounded-lg bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-[11px] font-extrabold"
                      >
                        + افزودن
                      </button>
                    </form>
                  </div>

                  {subAccountStats.length >= 2 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        تفکیک گردش و صورت‌حساب بر اساس شماره حساب:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedSubAccount('all')}
                          className={`h-8 px-3 rounded-xl text-[11px] font-bold transition-all ${
                            selectedSubAccount === 'all'
                              ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                              : 'glass-subtle text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          همه حساب‌ها ({toPersianDigits(subAccountStats.length)})
                        </button>
                        {subAccountStats.map((acc) => {
                          const active = selectedSubAccount === acc.accountNumber;
                          return (
                            <button
                              key={acc.accountNumber}
                              type="button"
                              onClick={() =>
                                setSelectedSubAccount(active ? 'all' : acc.accountNumber)
                              }
                              className={`min-h-[32px] px-3 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-all border ${
                                active
                                  ? 'bg-teal-600 dark:bg-[#b4f434] border-transparent text-white dark:text-slate-950 shadow-xs'
                                  : 'glass-subtle border-slate-900/10 dark:border-white/10 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <span dir="ltr" className="font-mono">
                                {acc.accountNumber}
                              </span>
                              <span className="opacity-75 text-[10px]">
                                ({toPersianDigits(acc.count)})
                              </span>
                              <span className="opacity-80 text-[10px] tabular-nums">
                                {acc.net >= 0 ? '+' : '−'} {formatCurrency(Math.abs(acc.net), displayCurrency)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activeBank.subAccounts && activeBank.subAccounts.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {activeBank.subAccounts.map((sub) => (
                        <button
                          key={sub.accountNumber}
                          type="button"
                          onClick={() =>
                            onToggleSubAccountMonitoring(activeBank.id, sub.accountNumber)
                          }
                          className={`h-8 px-3 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                            sub.monitored
                              ? 'border-teal-500/50 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                              : 'border-rose-400/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                          }`}
                          title="برای تغییر وضعیت پایش این شماره حساب کلیک کنید"
                        >
                          <span dir="ltr" className="font-mono">
                            {toPersianDigits(sub.accountNumber)}
                          </span>
                          <span className="text-[10px] opacity-80">·</span>
                          {sub.monitored ? (
                            <span className="flex items-center gap-1 text-teal-700 dark:text-teal-300">
                              <Eye className="w-3 h-3" />
                              پایش فعال
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-rose-700 dark:text-rose-300">
                              <EyeOff className="w-3 h-3" />
                              عدم پایش
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      با «اسکن هوشمند بانک‌ها و شماره‌حساب‌ها» یا افزودن شماره حساب در کادر بالا، می‌توانید پایش پیامک را برای هر شماره حساب این بانک جداگانه فعال یا متوقف کنید.
                    </p>
                  )}
                </div>
              )}

              {/* Filter & Search Bar */}
              <div className="p-3.5 sm:px-5 bg-slate-900/[0.02] dark:bg-white/[0.025] border-b border-slate-900/10 dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {[
                    { id: 'all', label: 'همه' },
                    { id: 'deposit', label: 'واریزها' },
                    { id: 'withdrawal', label: 'برداشت‌ها' },
                    { id: 'pending', label: 'تعیین‌نشده' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTxFilter(tab.id as typeof txFilter)}
                      className={`h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                        txFilter === tab.id
                          ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-52">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="جستجو در شرح یا دسته..."
                      className="w-full h-9 pr-9 pl-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenBankTransfer && banks.length >= 2 && (
                      <button
                        type="button"
                        onClick={onOpenBankTransfer}
                        className="h-9 px-3 rounded-xl border border-teal-500/35 bg-teal-500/10 text-xs font-bold text-teal-700 dark:text-[#b4f434] hover:bg-teal-500/20 whitespace-nowrap flex items-center gap-1"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>انتقال بین بانک‌ها</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenManualTx}
                      className="h-9 px-3.5 rounded-xl glass-subtle text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap"
                    >
                      + ثبت تراکنش
                    </button>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-slate-900/10 dark:divide-white/10">
                {bankTransactions.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    هیچ تراکنشی در این فیلتر یافت نشد.
                  </div>
                ) : (
                  bankTransactions.map((tx) => {
                    const isDeposit = tx.type === 'deposit';
                    const isPending = tx.categoryId === null;
                    const catName =
                      categories.find((c) => c.id === tx.categoryId)?.name || 'تعیین‌نشده';
                    return (
                      <div
                        key={tx.id}
                        className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.025] dark:hover:bg-white/[0.04] transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                              isDeposit
                                ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400'
                                : 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {isDeposit ? (
                              <ArrowDownLeft className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`text-sm font-bold truncate ${
                                  isPending
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {isPending ? 'در انتظار تعیین بابت' : catName}
                              </span>
                              {(tx.isInternalTransfer || tx.categoryId === 'cat-transfer') && (
                                <span className="px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[10px] font-bold text-teal-700 dark:text-teal-300 shrink-0">
                                  انتقال داخلی
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {tx.partyName && !(tx.note || '').includes(tx.partyName) && (
                                <span className="font-bold text-teal-700 dark:text-teal-400 ml-1">
                                  {tx.partyName} ·
                                </span>
                              )}
                              {tx.note || (tx.source === 'sms' ? 'پیامک بانکی' : 'ثبت دستی')}
                              {tx.smsSender ? ` · ${tx.smsSender}` : ''}
                              {tx.accountNumber ? ` · حساب ${toPersianDigits(tx.accountNumber)}` : ''} ·{' '}
                              {formatJalaliDateTime(tx.date)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-sm font-extrabold tabular-nums ${
                              isDeposit
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {isDeposit ? '+' : '−'} {formatCurrency(tx.amount, displayCurrency)}
                          </span>

                          <button
                            type="button"
                            onClick={() => onOpenCategorize(tx)}
                            className={`h-9 px-3 rounded-xl text-xs font-bold transition-colors flex items-center gap-1 ${
                              isPending
                                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                : 'glass-subtle text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10'
                            }`}
                          >
                            <Tag className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">
                              {isPending ? 'تعیین بابت' : 'ویرایش'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-500/10"
                            title="حذف تراکنش"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Sms Sender Rules Manager */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-3xl glass-card p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    وضعیت مجوز خواندن پیامک
                  </h3>
                </div>
                <span
                  className={`text-xs font-bold ${
                    smsPermission === 'granted'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {smsPermission === 'granted'
                    ? 'مجوز فعال'
                    : smsPermission === 'denied'
                    ? 'رد شده'
                    : 'نیاز به تایید'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-3.5">
                علاوه بر پیامک بانک‌های سنتی، نوتیفیکیشن اپلیکیشن‌های بلوبانک، ویپاد، بام و همراه‌بانک‌ها نیز خوانده می‌شود و پیامک‌های رمز پویا و کد تایید انتقال وجه خودکار حذف می‌شوند.
              </p>
              <button
                type="button"
                onClick={onRequestSmsPermission}
                className="w-full h-11 rounded-2xl glass-subtle text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10"
              >
                {smsPermission === 'granted' ? 'مدیریت مجوز پیامک' : 'درخواست اجازه دسترسی پیامک'}
              </button>
            </div>

            <form
              onSubmit={handleCreateSenderRule}
              className="rounded-3xl glass-card p-5 space-y-3.5"
            >
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                افزودن شماره یا نام ارسال‌کننده خاص
              </h3>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  شماره یا نام دقیق فرستنده پیامک
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={senderIdentifier}
                  onChange={(e) => setSenderIdentifier(e.target.value)}
                  placeholder="مثلاً BankMellat یا +983000700"
                  className="w-full h-11 px-3.5 rounded-2xl glass-input text-sm text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  عنوان نمایشی (اختیاری)
                </label>
                <input
                  type="text"
                  value={senderLabel}
                  onChange={(e) => setSenderLabel(e.target.value)}
                  placeholder="مثلاً پیامک کارت حقوق ملت"
                  className="w-full h-11 px-3.5 rounded-2xl glass-input text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    متصل به بانک
                  </label>
                  <select
                    value={ruleBankId}
                    onChange={(e) => setRuleBankId(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl glass-input text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    {banks.map((b) => (
                      <option key={b.id} value={b.id} className="dark:bg-slate-900">
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    واحد مبلغ در پیامک
                  </label>
                  <select
                    value={smsUnit}
                    onChange={(e) => setSmsUnit(e.target.value as 'rial' | 'toman')}
                    className="w-full h-10 px-2.5 rounded-xl glass-input text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="rial" className="dark:bg-slate-900">ریال (تبدیل به تومان)</option>
                    <option value="toman" className="dark:bg-slate-900">تومان</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  روش تطبیق نام/شماره
                </label>
                <select
                  value={matchMode}
                  onChange={(e) => setMatchMode(e.target.value as 'contains' | 'exact')}
                  className="w-full h-10 px-2.5 rounded-xl glass-input text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="contains" className="dark:bg-slate-900">شامل این عبارت باشد</option>
                  <option value="exact" className="dark:bg-slate-900">دقیقاً برابر باشد</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-2xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 active:scale-[0.98] transition-all"
              >
                ثبت فرستنده مجاز
              </button>
            </form>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-3xl glass-card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  لیست ارسال‌کننده‌های مجاز پیامک
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {toPersianDigits(senderRules.length)} قانون ثبت‌شده
                </span>
              </div>

              <div className="divide-y divide-slate-900/10 dark:divide-white/10">
                {senderRules.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    هنوز شماره یا نام ارسال‌کننده‌ای تعریف نشده است.
                  </div>
                ) : (
                  senderRules.map((rule) => {
                    const bank = banks.find((b) => b.id === rule.bankId);
                    return (
                      <div
                        key={rule.id}
                        className="px-5 py-4 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              dir="ltr"
                              className="text-sm font-extrabold text-slate-900 dark:text-white font-mono"
                            >
                              {rule.senderIdentifier}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              · {rule.label}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            بانک: {bank?.name || 'نامشخص'} · واحد:{' '}
                            {rule.smsUnit === 'rial' ? 'ریال' : 'تومان'} ·{' '}
                            {rule.matchMode === 'exact' ? 'تطبیق دقیق' : 'تطبیق جزئی'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={rule.enabled}
                            onClick={() => onToggleSenderRule(rule.id)}
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                              rule.enabled ? 'bg-teal-600 dark:bg-[#b4f434]' : 'bg-slate-300 dark:bg-white/20'
                            }`}
                            title={rule.enabled ? 'فعال' : 'غیرفعال'}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                rule.enabled ? '-translate-x-6' : '-translate-x-1'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSenderRule(rule.id)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-500/10"
                            title="حذف فرستنده"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {onAddIgnoredSmsRule && (
            <div className="lg:col-span-12 rounded-3xl glass-card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ban className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    نادیده‌گرفتن پیامک‌ها و نوتیف‌های غیربانکی (سازمانی، تبلیغاتی، ...)
                  </h3>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {toPersianDigits(ignoredSmsRules.length)} فیلتر فعال
                </span>
              </div>

              <div className="p-5 space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = newIgnorePattern.trim();
                    if (clean.length < 2) return;
                    onAddIgnoredSmsRule({ pattern: clean, target: newIgnoreTarget });
                    setNewIgnorePattern('');
                  }}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
                >
                  <input
                    type="text"
                    value={newIgnorePattern}
                    onChange={(e) => setNewIgnorePattern(e.target.value)}
                    placeholder="عبارت یا فرمت (مثلاً: دستور پرداخت جدید، درخواست‌کننده، ذینفع:)"
                    className="sm:col-span-6 h-10 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={newIgnoreTarget}
                    onChange={(e) => setNewIgnoreTarget(e.target.value as 'text' | 'sender' | 'any')}
                    className="sm:col-span-3 h-10 px-2.5 rounded-xl glass-input text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    <option value="text" className="dark:bg-slate-900">بر اساس متن / فرمت</option>
                    <option value="sender" className="dark:bg-slate-900">بر اساس فرستنده</option>
                    <option value="any" className="dark:bg-slate-900">فرستنده یا متن</option>
                  </select>
                  <button
                    type="submit"
                    disabled={newIgnorePattern.trim().length < 2}
                    className="sm:col-span-3 h-10 rounded-xl bg-amber-600 text-white text-xs font-extrabold disabled:opacity-40 hover:opacity-95"
                  >
                    افزودن به لیست نادیده‌گیری
                  </button>
                </form>

                {ignoredSmsRules.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    هنوز قانون دلخواهی ثبت نشده است. همچنین هنگام دسته‌بندی هر پیامک، می‌توانید روی دکمه «این پیام بانکی نیست / نادیده بگیر» بزنید.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-900/10 dark:divide-white/10 rounded-2xl glass-subtle overflow-hidden">
                    {ignoredSmsRules.map((rule) => (
                      <div
                        key={rule.id}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {rule.pattern}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {rule.target === 'sender'
                              ? 'فیلتر روی نام فرستنده'
                              : rule.target === 'text'
                              ? 'فیلتر روی متن و فرمت پیام'
                              : 'فیلتر روی فرستنده و متن'}
                          </div>
                        </div>
                        {onDeleteIgnoredSmsRule && (
                          <button
                            type="button"
                            onClick={() => onDeleteIgnoredSmsRule(rule.id)}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 shrink-0"
                            title="حذف فیلتر"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
