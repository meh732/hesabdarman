import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Building2,
  CalendarClock,
  Camera,
  Check,
  ChevronLeft,
  Coins,
  CreditCard,
  Download,
  Edit3,
  Eye,
  EyeOff,
  MessageSquarePlus,
  Mic,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Wallet,
} from 'lucide-react';
import type {
  AssetRates,
  BalanceDisplayUnit,
  BankAccount,
  DisplayCurrency,
  FinancialObligation,
  NavTab,
  PortfolioRates,
  PortfolioTrade,
  ReminderSettings,
  SmsPermissionStatus,
  ThemeMode,
  Transaction,
  TransactionCategory,
  TransactionScope,
  UserProfile,
} from '../types';
import {
  isAssetConversionTx,
  isInternalTransferTx,
  isPartySettlementTx,
  isPnlTransaction,
} from '../utils/accounting';
import {
  formatCurrency,
  formatJalaliDate,
  formatJalaliDateTime,
  getCurrentJalali,
  getLocalDateYmd,
  isoToJalali,
  JALALI_MONTHS,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/jalali';
import { computePortfolioSummary } from '../utils/portfolioMath';
import { OnboardingWizard, type OnboardingCompletePayload } from './OnboardingWizard';

interface DashboardViewProps {
  profile: UserProfile;
  banks: BankAccount[];
  transactions: Transaction[];
  categories: TransactionCategory[];
  obligations: FinancialObligation[];
  portfolioTrades: PortfolioTrade[];
  portfolioRates: PortfolioRates;
  assetRates: AssetRates;
  reminders: ReminderSettings;
  theme: ThemeMode;
  displayCurrency: DisplayCurrency;
  smsPermission: SmsPermissionStatus;
  getBankBalance: (bankId: string) => number;
  onCompleteOnboarding: (payload: OnboardingCompletePayload) => void;
  onChangeThemePreview: (theme: ThemeMode) => void;
  onUpdateAssetRates: (rates: AssetRates) => void;
  onSyncLiveRates?: () => Promise<boolean>;
  onDownloadBackup: () => void;
  onQuickCategorize: (txId: string, categoryId: string) => void;
  onOpenCategorize: (tx: Transaction) => void;
  onOpenSmsImport: () => void;
  onOpenSmsDiscovery?: () => void;
  onOpenAddBank?: () => void;
  onEditBank?: (bank: BankAccount) => void;
  onOpenManualTx: () => void;
  onOpenBankTransfer?: () => void;
  onOpenVoiceModal: () => void;
  onOpenReceiptModal: () => void;
  onOpenAccountantModal: () => void;
  onOpenIosGuide: () => void;
  onOpenGoldPortfolio: () => void;
  onSettleObligation: (obligationId: string, logBankTransaction: boolean) => void;
  onRequestSmsPermission: () => void;
  onDeleteTransaction?: (txId: string) => void;
  onOpenDocuments?: () => void;
  onNavigate: (tab: NavTab, bankId?: string) => void;
}

function getDaysUntil(isoDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  banks,
  transactions,
  categories,
  obligations,
  portfolioTrades,
  portfolioRates,
  assetRates,
  reminders,
  theme,
  displayCurrency,
  smsPermission,
  getBankBalance,
  onCompleteOnboarding,
  onChangeThemePreview,
  onUpdateAssetRates,
  onSyncLiveRates,
  onDownloadBackup,
  onQuickCategorize,
  onOpenCategorize,
  onOpenSmsImport,
  onOpenSmsDiscovery,
  onOpenAddBank,
  onEditBank,
  onOpenManualTx,
  onOpenBankTransfer,
  onOpenVoiceModal,
  onOpenReceiptModal,
  onOpenAccountantModal,
  onOpenIosGuide,
  onOpenGoldPortfolio,
  onSettleObligation,
  onRequestSmsPermission,
  onDeleteTransaction,
  onOpenDocuments,
  onNavigate,
}) => {
  const [hideBalances, setHideBalances] = useState(false);

  const [scopeFilter, setScopeFilter] = useState<'all' | TransactionScope>('all');
  const [editingRates, setEditingRates] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [usdInput, setUsdInput] = useState(String(assetRates.usdToman));
  const [goldInput, setGoldInput] = useState(String(assetRates.gold18kToman));

  const totalBalance = banks.reduce((sum, b) => sum + getBankBalance(b.id), 0);
  const currentJ = getCurrentJalali();
  const todayFormatted = toPersianDigits(
    `${currentJ.jd} ${JALALI_MONTHS[currentJ.jm - 1]} ${currentJ.jy}`
  );

  const todayIsoDate = getLocalDateYmd();
  const yesterdayIsoDate = getLocalDateYmd(-1);

  const scopedTransactions = useMemo(() => {
    if (scopeFilter === 'all') return transactions;
    return transactions.filter((t) => (t.scope || 'personal') === scopeFilter);
  }, [transactions, scopeFilter]);

  const todayDeposits = scopedTransactions
    .filter(
      (t) => t.date.slice(0, 10) === todayIsoDate && t.type === 'deposit' && isPnlTransaction(t)
    )
    .reduce((sum, t) => sum + t.amount, 0);
  const todayWithdrawals = scopedTransactions
    .filter(
      (t) =>
        t.date.slice(0, 10) === todayIsoDate && t.type === 'withdrawal' && isPnlTransaction(t)
    )
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyTransactions = scopedTransactions.filter((t) => {
    if (!isPnlTransaction(t)) return false;
    const j = isoToJalali(t.date);
    return j.jy === currentJ.jy && j.jm === currentJ.jm;
  });
  const monthIncome = monthlyTransactions
    .filter((t) => t.type === 'deposit')
    .reduce((s, t) => s + t.amount, 0);
  const monthExpense = monthlyTransactions
    .filter((t) => t.type === 'withdrawal')
    .reduce((s, t) => s + t.amount, 0);
  const monthTotalFlow = monthIncome + monthExpense;
  const incomeSharePct = monthTotalFlow > 0 ? Math.round((monthIncome / monthTotalFlow) * 100) : 50;

  const unreimbursedPetty = useMemo(() => {
    const items = transactions.filter(
      (t) =>
        t.scope === 'company' &&
        t.type === 'withdrawal' &&
        !t.reimbursed &&
        !isInternalTransferTx(t) &&
        !isPartySettlementTx(t)
    );
    return {
      count: items.length,
      total: items.reduce((s, t) => s + t.amount, 0),
    };
  }, [transactions]);

  const urgentObligations = useMemo(() => {
    return obligations
      .filter((o) => o.status === 'upcoming' && getDaysUntil(o.dueDate) <= 3)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [obligations]);

  const portfolioSummary = useMemo(
    () => computePortfolioSummary(portfolioTrades, portfolioRates),
    [portfolioTrades, portfolioRates]
  );

  const pendingTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.categoryId === null)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions]
  );

  const groupedRecent = useMemo(() => {
    const sorted = [...scopedTransactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);
    const groups: { key: string; label: string; items: Transaction[] }[] = [];
    for (const tx of sorted) {
      const dateKey = tx.date.slice(0, 10);
      let label = formatJalaliDate(tx.date);
      if (dateKey === todayIsoDate) label = 'امروز';
      else if (dateKey === yesterdayIsoDate) label = 'دیروز';
      const existing = groups.find((g) => g.key === dateKey);
      if (existing) existing.items.push(tx);
      else groups.push({ key: dateKey, label, items: [tx] });
    }
    return groups;
  }, [scopedTransactions, todayIsoDate, yesterdayIsoDate]);

  const getCategoryName = (catId: string | null) => {
    if (!catId) return 'منتظر تعیین بابت';
    return categories.find((c) => c.id === catId)?.name || 'سایر';
  };

  const formatMaybeHidden = (amount: number) => {
    if (hideBalances) return '••••••••';
    return formatCurrency(amount, displayCurrency);
  };

  const formatHeroAssetBalance = () => {
    if (hideBalances) return '••••••••';
    if (assetRates.displayUnit === 'usd') {
      const rate = Math.max(1, assetRates.usdToman);
      const usd = totalBalance / rate;
      return `${toPersianDigits(usd.toLocaleString('en-US', { maximumFractionDigits: 1 }))} دلار`;
    }
    if (assetRates.displayUnit === 'gold') {
      const rate = Math.max(1, assetRates.gold18kToman);
      const grams = totalBalance / rate;
      return `${toPersianDigits(grams.toLocaleString('en-US', { maximumFractionDigits: 2 }))} گرم طلای ۱۸ عیار`;
    }
    return formatCurrency(totalBalance, displayCurrency);
  };

  const handleSaveRates = (e: React.FormEvent) => {
    e.preventDefault();
    const newUsd = Number(toEnglishDigits(usdInput).replace(/[^0-9]/g, '')) || assetRates.usdToman;
    const newGold =
      Number(toEnglishDigits(goldInput).replace(/[^0-9]/g, '')) || assetRates.gold18kToman;
    onUpdateAssetRates({
      ...assetRates,
      usdToman: Math.max(1000, newUsd),
      gold18kToman: Math.max(10000, newGold),
      updatedAt: todayIsoDate,
    });
    setEditingRates(false);
  };

  const handleUnitChange = (unit: BalanceDisplayUnit) => {
    onUpdateAssetRates({ ...assetRates, displayUnit: unit });
  };

  if (!profile.completed) {
    return (
      <OnboardingWizard
        initialCurrency={displayCurrency}
        initialTheme={theme}
        initialRates={portfolioRates}
        initialReminders={reminders}
        onChangeThemePreview={onChangeThemePreview}
        onComplete={onCompleteOnboarding}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Compact Greeting Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
            سلام، {profile.fullName || 'کاربر عزیز'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
            <span>{todayFormatted}</span>
            {profile.businessName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{profile.businessName}</span>
              </>
            )}
          </div>
        </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Personal vs Company Scope Switcher */}
            <div className="flex items-center gap-1 p-1 glass-card rounded-2xl">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'personal', label: 'شخصی' },
                  { id: 'company', label: 'شرکتی' },
                ] as { id: 'all' | TransactionScope; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScopeFilter(item.id)}
                  className={`h-8 px-3 rounded-xl text-xs font-bold transition-all ${
                    scopeFilter === item.id
                      ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {onOpenBankTransfer && banks.length >= 2 && (
              <button
                type="button"
                onClick={onOpenBankTransfer}
                className="hidden sm:flex h-10 px-3.5 rounded-2xl glass-card text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434]" />
                <span>انتقال بین بانک‌ها</span>
              </button>
            )}

            <button
              type="button"
              onClick={onDownloadBackup}
              className="hidden md:flex h-10 px-3.5 rounded-2xl glass-card text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434]" />
              <span>بکاپ فوری</span>
            </button>
          </div>
        </div>

      {/* Hero Balance Card (with Inflation Gold/USD Switcher) + Today Pulse & Smart Entry Tiles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 relative overflow-hidden rounded-[28px] glass-panel p-6 flex flex-col justify-between min-h-[236px]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -left-16 w-64 h-64 rounded-full bg-teal-400/25 dark:bg-[#b4f434]/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -right-12 w-56 h-56 rounded-full bg-amber-400/25 dark:bg-amber-500/20 blur-3xl"
          />

          <div className="relative z-10 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-slate-600 dark:text-slate-300/80 font-medium">
                  موجودی کل دارایی (ارزش واقعی در تورم)
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums tracking-tight mt-1.5">
                  {formatHeroAssetBalance()}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setHideBalances((v) => !v)}
                className="min-h-[40px] min-w-[40px] rounded-2xl glass-subtle hover:bg-black/5 dark:hover:bg-white/15 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors"
                aria-label={hideBalances ? 'نمایش مبالغ' : 'مخفی کردن مبالغ'}
              >
                {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* 1-Tap Inflation Unit Switcher (Toman | USD | Gold 18k) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-subtle">
                {(
                  [
                    { id: 'toman', label: 'تومان' },
                    { id: 'usd', label: 'دلار' },
                    { id: 'gold', label: 'طلای ۱۸ عیار' },
                  ] as { id: BalanceDisplayUnit; label: string }[]
                ).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleUnitChange(u.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition-all ${
                      assetRates.displayUnit === u.id
                        ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2.5">
                {onSyncLiveRates && (
                  <button
                    type="button"
                    disabled={syncingLive}
                    onClick={async () => {
                      setSyncingLive(true);
                      try {
                        await onSyncLiveRates();
                      } finally {
                        setSyncingLive(false);
                      }
                    }}
                    className="text-[11px] font-bold text-teal-700 dark:text-[#b4f434] hover:opacity-80 flex items-center gap-1 transition-opacity disabled:opacity-50"
                    title="بروزرسانی نرخ زنده دلار و طلا از alanchand.com"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncingLive ? 'animate-spin' : ''}`} />
                    <span>زنده</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setUsdInput(String(assetRates.usdToman));
                    setGoldInput(String(assetRates.gold18kToman));
                    setEditingRates((v) => !v);
                  }}
                  className="text-[11px] text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-[#b4f434] flex items-center gap-1 transition-colors"
                >
                  <Edit3 className="w-3 h-3" />
                  <span className="tabular-nums">
                    {assetRates.displayUnit === 'gold'
                      ? `طلا: ${toPersianDigits(assetRates.gold18kToman.toLocaleString('en-US'))}`
                      : `دلار: ${toPersianDigits(assetRates.usdToman.toLocaleString('en-US'))}`}
                  </span>
                </button>
              </div>
            </div>

            {/* Inline Quick Rate Editor */}
            {editingRates && (
              <form
                onSubmit={handleSaveRates}
                className="grid grid-cols-12 gap-2 pt-2 border-t border-slate-900/10 dark:border-white/10"
              >
                <div className="col-span-5">
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">دلار (تومان)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={usdInput}
                    onChange={(e) => setUsdInput(e.target.value)}
                    className="w-full h-8 px-2 rounded-lg glass-input text-xs tabular-nums text-slate-900 dark:text-white"
                  />
                </div>
                <div className="col-span-5">
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">طلای ۱۸ (تومان)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={goldInput}
                    onChange={(e) => setGoldInput(e.target.value)}
                    className="w-full h-8 px-2 rounded-lg glass-input text-xs tabular-nums text-slate-900 dark:text-white"
                  />
                </div>
                <div className="col-span-2 flex items-end">
                  <button
                    type="submit"
                    className="w-full h-8 rounded-lg bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 flex items-center justify-center hover:opacity-95"
                    title="ذخیره نرخ‌ها"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Monthly Cashflow Ratio Bar */}
          <div className="relative z-10 mt-5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300/80">
                گردش {JALALI_MONTHS[currentJ.jm - 1]}
                {scopeFilter === 'personal'
                  ? ' (شخصی)'
                  : scopeFilter === 'company'
                  ? ' (شرکتی)'
                  : ''}
              </span>
              <span className="tabular-nums font-bold text-slate-900 dark:text-slate-100">
                تراز: {formatMaybeHidden(monthIncome - monthExpense)}
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden flex">
              <div
                className="h-full bg-teal-500 dark:bg-[#b4f434] transition-all duration-300"
                style={{ width: `${incomeSharePct}%` }}
              />
              <div
                className="h-full bg-rose-500/85 dark:bg-rose-400/90 transition-all duration-300"
                style={{ width: `${100 - incomeSharePct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-[#b4f434] flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">درآمد ماه</div>
                  <div className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-[#b4f434] tabular-nums truncate">
                    {formatMaybeHidden(monthIncome)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">هزینه ماه</div>
                  <div className="text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-300 tabular-nums truncate">
                    {formatMaybeHidden(monthExpense)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Today's Pulse + 4 Tactile Smart Entry Buttons */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-4">
          <div className="rounded-[28px] glass-card p-5">
            <div className="flex items-center justify-between mb-3.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white">عملکرد امروز</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">{todayFormatted}</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">واریزی امروز</div>
                <div className="text-base sm:text-lg font-extrabold text-emerald-700 dark:text-[#b4f434] tabular-nums mt-1">
                  + {formatMaybeHidden(todayDeposits)}
                </div>
              </div>
              <div className="border-r border-slate-900/10 dark:border-white/10 pr-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">برداشت امروز</div>
                <div className="text-base sm:text-lg font-extrabold text-rose-700 dark:text-rose-300 tabular-nums mt-1">
                  − {formatMaybeHidden(todayWithdrawals)}
                </div>
              </div>
            </div>
          </div>

          {/* 4 Tactile Glass Smart Entry Tiles: Voice, Receipt, SMS, Manual */}
          <div className="grid grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={onOpenVoiceModal}
              className="min-h-[80px] p-2.5 rounded-2xl bg-teal-600 dark:bg-gradient-to-br dark:from-[#c4f946] dark:to-[#84cc16] text-white dark:text-slate-950 hover:opacity-95 active:scale-[0.97] transition-all flex flex-col items-center justify-center gap-1.5 shadow-[0_10px_24px_-6px_rgba(163,230,53,0.45)]"
            >
              <Mic className="w-5 h-5" />
              <span className="text-[11px] font-extrabold whitespace-nowrap">ثبت صوتی</span>
            </button>
            <button
              type="button"
              onClick={onOpenReceiptModal}
              className="min-h-[80px] p-2.5 rounded-2xl glass-card text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.97] transition-all flex flex-col items-center justify-center gap-1.5"
            >
              <Camera className="w-5 h-5 text-teal-600 dark:text-[#b4f434]" />
              <span className="text-[11px] font-bold whitespace-nowrap">اسکن رسید</span>
            </button>
            <button
              type="button"
              onClick={onOpenSmsImport}
              className="min-h-[80px] p-2.5 rounded-2xl glass-card text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.97] transition-all flex flex-col items-center justify-center gap-1.5"
            >
              <MessageSquarePlus className="w-5 h-5 text-teal-600 dark:text-[#b4f434]" />
              <span className="text-[11px] font-bold whitespace-nowrap">پیامک بانک</span>
            </button>
            <button
              type="button"
              onClick={onOpenManualTx}
              className="min-h-[80px] p-2.5 rounded-2xl glass-card text-slate-800 dark:text-slate-100 hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.97] transition-all flex flex-col items-center justify-center gap-1.5"
            >
              <Plus className="w-5 h-5 text-teal-600 dark:text-[#b4f434]" />
              <span className="text-[11px] font-bold whitespace-nowrap">ثبت دستی</span>
            </button>
          </div>
        </div>
      </div>

      {/* CEO Petty Cash Reconciliation & Upcoming Sayadi Check Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {unreimbursedPetty.total > 0 && (
          <div className="rounded-[26px] glass-card p-4 sm:px-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-teal-500/15 dark:bg-[#b4f434]/15 text-teal-700 dark:text-[#b4f434] flex items-center justify-center shrink-0">
                <Briefcase className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  تنخواه شرکتی تسویه‌نشده ({toPersianDigits(unreimbursedPetty.count)} سند)
                </div>
                <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {formatMaybeHidden(unreimbursedPetty.total)}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAccountantModal}
              className="h-9 px-3.5 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              ارسال برای حسابدار
            </button>
          </div>
        )}

        {urgentObligations.length > 0 && (
          <div className="rounded-[26px] glass-card border-amber-400/35 p-4 sm:px-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  سررسید نزدیک: {urgentObligations[0].title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {formatMaybeHidden(urgentObligations[0].amount)} ·{' '}
                  {formatJalaliDate(urgentObligations[0].dueDate)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onSettleObligation(urgentObligations[0].id, true)}
                className="h-9 px-3 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-bold hover:opacity-95 whitespace-nowrap"
              >
                پاس شد
              </button>
              <button
                type="button"
                onClick={() => onNavigate('obligations')}
                className="h-9 px-2.5 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                همه
              </button>
            </div>
          </div>
        )}

        {portfolioSummary.totalCurrentValue > 0 && (
          <button
            type="button"
            onClick={onOpenGoldPortfolio}
            className="rounded-[26px] glass-card p-4 sm:px-5 flex items-center justify-between gap-3 text-right hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.99] transition-all"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Coins className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  پرتفوی طلا، سکه و دلار ({toPersianDigits(portfolioSummary.activeHoldings.length)}{' '}
                  دارایی)
                </div>
                <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5 flex flex-wrap items-center gap-x-2">
                  <span>{formatMaybeHidden(portfolioSummary.totalCurrentValue)}</span>
                  <span
                    className={`text-xs font-bold ${
                      portfolioSummary.totalUnrealizedPnl >= 0
                        ? 'text-emerald-700 dark:text-[#b4f434]'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    ({portfolioSummary.totalUnrealizedPnlPct >= 0 ? '+' : ''}
                    {toPersianDigits(portfolioSummary.totalUnrealizedPnlPct)}٪)
                  </span>
                </div>
              </div>
            </div>
            <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        )}
      </div>

      {/* SMS Permission Soft Prompt + iOS Shortcut Option */}
      {smsPermission !== 'granted' && (
        <div className="rounded-[26px] glass-card border-teal-500/25 dark:border-[#b4f434]/25 p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              ثبت خودکار پیامک و نوتیف بانکی (اندروید و آیفون)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              در اندروید با مجوز پیامک/اعلان و در آیفون با میانبر Apple Shortcuts، تراکنش‌ها خودکار ثبت می‌شوند.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenIosGuide}
              className="h-10 px-3.5 rounded-2xl glass-subtle text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Smartphone className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434]" />
              <span>راهنمای آیفون</span>
            </button>
            <button
              type="button"
              onClick={onRequestSmsPermission}
              className="h-10 px-4 rounded-2xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              مجوز اندروید
            </button>
          </div>
        </div>
      )}

      {/* One-Tap Inline Categorization Queue ("تعیین بابت چی بوده") */}
      <AnimatePresence initial={false}>
        {pendingTransactions.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  منتظر تعیین «بابت چی بوده» ({toPersianDigits(pendingTransactions.length)})
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  با یک لمس دسته‌بندی کنید یا پیامک‌های نامربوط را حذف کنید
                </span>
              </div>
              {onDeleteTransaction && pendingTransactions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    pendingTransactions.forEach((tx) => onDeleteTransaction(tx.id));
                  }}
                  className="h-8 px-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف همه ثبت‌نشده‌ها</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pendingTransactions.map((tx) => {
                const bank = banks.find((b) => b.id === tx.bankId);
                const isDeposit = tx.type === 'deposit';
                const quickCats = categories
                  .filter(
                    (c) =>
                      c.type === (isDeposit ? 'income' : 'expense') || c.type === 'both'
                  )
                  .slice(0, 4);

                return (
                  <motion.div
                    key={tx.id}
                    layout
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.18 }}
                    className="rounded-[26px] glass-card border-amber-400/35 p-4 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                            isDeposit
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#b4f434]'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {isDeposit ? (
                            <ArrowDownLeft className="w-5 h-5" />
                          ) : (
                            <ArrowUpRight className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {isDeposit ? 'واریز' : 'برداشت'} {formatMaybeHidden(tx.amount)}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {bank?.name || 'بانک'} ·{' '}
                            <span dir="ltr">{tx.smsSender || 'پیامک'}</span> ·{' '}
                            {formatJalaliDateTime(tx.date)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onDeleteTransaction && (
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            className="min-h-[36px] min-w-[36px] rounded-xl glass-subtle text-rose-500 hover:text-rose-700 hover:bg-rose-500/10 flex items-center justify-center shrink-0 transition-colors"
                            title="حذف و رد این پیامک (ثبت نشود)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenCategorize(tx)}
                          className="min-h-[36px] min-w-[36px] rounded-xl glass-subtle text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-[#b4f434] flex items-center justify-center shrink-0 transition-colors"
                          title="انتخاب همه دسته‌ها، شخصی/شرکتی و یادداشت"
                        >
                          <SlidersHorizontal className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {quickCats.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => onQuickCategorize(tx.id, cat.id)}
                          className="h-9 px-3 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-teal-600 dark:hover:bg-[#b4f434] hover:text-white dark:hover:text-slate-950 active:scale-[0.96] transition-all whitespace-nowrap"
                        >
                          {cat.name}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => onOpenCategorize(tx)}
                        className="h-9 px-3 rounded-xl text-xs font-semibold text-teal-700 dark:text-[#b4f434] hover:bg-black/5 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
                      >
                        شخصی / شرکتی / یادداشت…
                      </button>
                      {onDeleteTransaction && (
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          className="h-9 px-2.5 rounded-xl bg-rose-500/10 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 active:scale-[0.96] transition-all whitespace-nowrap flex items-center gap-1 mr-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف و رد</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Swipeable Modern Bank Cards Carousel */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            کارت‌ها و حساب‌های من
          </h2>
          <div className="flex items-center gap-2.5">
            {onOpenAddBank && (
              <button
                type="button"
                onClick={onOpenAddBank}
                className="h-7 px-2.5 rounded-xl glass-subtle text-[11px] font-bold text-teal-700 dark:text-[#b4f434] hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>بانک و سرشماره</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('banks')}
              className="text-xs font-semibold text-teal-600 dark:text-[#b4f434] hover:underline flex items-center gap-0.5"
            >
              <span>مدیریت همه</span>
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {banks.length === 0 ? (
          <div className="rounded-[26px] glass-card border-dashed p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                هنوز حساب بانکی یا صندوق نقدی ثبت نشده است
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                همین‌جا بانک، نام صاحب حساب و سرشماره پیامک را تعریف کنید یا از پیامک‌ها خودکار تشخیص دهید.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenSmsDiscovery && (
                <button
                  type="button"
                  onClick={onOpenSmsDiscovery}
                  className="h-10 px-3.5 rounded-2xl glass-subtle text-slate-800 dark:text-white text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>تشخیص خودکار از پیامک</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => (onOpenAddBank ? onOpenAddBank() : onNavigate('banks'))}
                className="h-10 px-4 rounded-2xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>تعریف بانک و سرشماره</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-stretch gap-3 overflow-x-auto pb-2 snap-x snap-mandatory no-scrollbar -mx-2 px-2 sm:-mx-4 sm:px-4 lg:mx-0 lg:px-0">
            {banks.map((bank) => {
              const balance = getBankBalance(bank.id);
              const bankPending = transactions.filter(
                (t) => t.bankId === bank.id && t.categoryId === null
              ).length;
              return (
                <div
                  key={bank.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onNavigate('banks', bank.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onNavigate('banks', bank.id);
                    }
                  }}
                  className="snap-start min-w-[224px] sm:min-w-[240px] rounded-[26px] glass-card p-4 text-right flex flex-col justify-between gap-3.5 hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all shrink-0 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-sm"
                        style={{ backgroundColor: bank.accentColor }}
                      >
                        {bank.isCash ? (
                          <Wallet className="w-4 h-4" />
                        ) : (
                          <Building2 className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {bank.name}
                        </div>
                        {bank.accountHolderName && (
                          <div className="text-[10px] font-semibold text-teal-700 dark:text-[#b4f434] truncate">
                            {bank.accountHolderName}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 flex items-center gap-1">
                          {!bank.isCash && <CreditCard className="w-3 h-3" />}
                          <span dir="ltr">
                            {bank.isCash
                              ? 'صندوق نقدی'
                              : bank.cardLast4
                              ? `•••• ${bank.cardLast4}`
                              : 'حساب بانکی'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {onEditBank && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditBank(bank);
                        }}
                        className="h-7 px-2 rounded-xl glass-subtle text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-[#b4f434] shrink-0"
                        title="ویرایش بانک، سرشماره و الگوی پیامک"
                      >
                        سرشماره
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {formatMaybeHidden(balance)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between">
                      <span>
                        {bankPending > 0
                          ? `${toPersianDigits(bankPending)} مورد منتظر بابت`
                          : 'حساب به‌روز است'}
                      </span>
                      <ChevronLeft className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean Date-Grouped Recent Activity Feed */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            گردش‌های اخیر
            {scopeFilter === 'personal'
              ? ' — جیب شخصی'
              : scopeFilter === 'company'
              ? ' — تنخواه شرکتی'
              : ''}
          </h2>
          <button
            type="button"
            onClick={() => (onOpenDocuments ? onOpenDocuments() : onNavigate('reports'))}
            className="text-xs font-semibold text-teal-600 dark:text-[#b4f434] hover:underline flex items-center gap-0.5"
          >
            <span>همه اسناد / ویرایش</span>
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {groupedRecent.length === 0 ? (
          <div className="rounded-[26px] glass-card p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              تراکنشی در این نما ثبت نشده است
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              با دکمه «ثبت صوتی»، «اسکن رسید» یا «پیامک بانک» اولین سند را ثبت کنید.
            </p>
          </div>
        ) : (
          <div className="rounded-[26px] glass-card overflow-hidden divide-y divide-slate-900/8 dark:divide-white/10">
            {groupedRecent.map((group) => (
              <div key={group.key}>
                <div className="px-4 sm:px-5 py-2 bg-slate-900/5 dark:bg-white/5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {group.label}
                </div>
                <div className="divide-y divide-slate-900/8 dark:divide-white/8">
                  {group.items.map((tx) => {
                    const bank = banks.find((b) => b.id === tx.bankId);
                    const isDeposit = tx.type === 'deposit';
                    const isPending = tx.categoryId === null;
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => onOpenCategorize(tx)}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-right hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06] active:bg-slate-900/[0.07] dark:active:bg-white/[0.09] transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                              isDeposit
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#b4f434]'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {isDeposit ? (
                              <ArrowDownLeft className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {isPending ? (
                                <span className="text-amber-700 dark:text-amber-400">
                                  منتظر تعیین بابت
                                </span>
                              ) : (
                                getCategoryName(tx.categoryId)
                              )}
                              {isInternalTransferTx(tx) && (
                                <span className="mr-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                                  · انتقال داخلی
                                </span>
                              )}
                              {isPartySettlementTx(tx) && (
                                <span className="mr-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                                  · تسویه شخص
                                </span>
                              )}
                              {isAssetConversionTx(tx) && (
                                <span className="mr-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                  · تبدیل دارایی
                                </span>
                              )}
                              {tx.scope === 'company' && !isInternalTransferTx(tx) && (
                                <span className="mr-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                                  · شرکتی
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {bank?.name || 'بانک'}
                              {tx.partyName && !(tx.note || '').includes(tx.partyName)
                                ? ` · طرف‌حساب: ${tx.partyName}`
                                : ''}
                              {tx.note ? ` · ${tx.note}` : ''} ·{' '}
                              {toPersianDigits(tx.date.slice(11, 16) || '')}
                            </div>
                          </div>
                        </div>

                        <div
                          className={`text-sm font-extrabold tabular-nums shrink-0 ${
                            isDeposit
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {isDeposit ? '+' : '−'} {formatMaybeHidden(tx.amount)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
