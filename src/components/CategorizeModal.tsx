import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Ban,
  Briefcase,
  Check,
  Info,
  Plus,
  Trash2,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  PortfolioRates,
  PortfolioTrade,
  Transaction,
  TransactionCategory,
  TransactionScope,
  TransactionType,
} from '../types';
import {
  GOLD_INVEST_CAT_ID,
  INTERNAL_TRANSFER_CAT_ID,
  LOAN_CAT_ID,
  PARTY_SETTLEMENT_CAT_ID,
} from '../utils/accounting';
import { formatCurrency, formatJalaliDateTime, toEnglishDigits } from '../utils/jalali';
import {
  detectExplicitSmsType,
  extractAccountNumberFromSms,
  getBankDistinctAccounts,
  normalizeAccountToken,
  suggestIgnorePatterns,
} from '../utils/smsParser';
import {
  AssetDetailsFields,
  resolveAssetTradeFromAmount,
  type AssetTradeDraft,
  type AssetTradeResolved,
} from './AssetDetailsFields';
import {
  createDefaultLoanDraft,
  LoanDetailsFields,
  resolveLoanDraft,
  type LoanDraft,
  type LoanResolved,
} from './LoanDetailsFields';

interface CategorizeModalProps {
  transaction: Transaction | null;
  bank: BankAccount | undefined;
  banks: BankAccount[];
  categories: TransactionCategory[];
  parties: PartyAccount[];
  displayCurrency: DisplayCurrency;
  remainingCount: number;
  portfolioRates?: PortfolioRates;
  linkedPortfolioTrade?: PortfolioTrade;
  onAddCategory: (cat: Omit<TransactionCategory, 'id'>) => TransactionCategory;
  onAddParty: (party: Omit<PartyAccount, 'id'>) => PartyAccount;
  onSave: (
    txId: string,
    categoryId: string,
    note: string,
    scope: TransactionScope,
    partyId?: string,
    transferCounterpartyBankId?: string,
    assetDetails?: AssetTradeResolved | null,
    updatedType?: TransactionType,
    transferCounterpartySubAccount?: string,
    selectedAccountNumber?: string,
    loanDetails?: LoanResolved | null
  ) => void;
  onDismissTransaction?: (txId: string) => void;
  onIgnoreSmsFormat?: (payload: {
    txId: string;
    pattern: string;
    target: 'sender' | 'text' | 'any';
    removeSimilarQueued: boolean;
  }) => void;
  onClose: () => void;
}

export const CategorizeModal: React.FC<CategorizeModalProps> = ({
  transaction,
  bank,
  banks,
  categories,
  parties,
  displayCurrency,
  remainingCount,
  portfolioRates,
  linkedPortfolioTrade,
  onAddCategory,
  onAddParty,
  onSave,
  onDismissTransaction,
  onIgnoreSmsFormat,
  onClose,
}) => {
  const [txType, setTxType] = useState<TransactionType>('withdrawal');
  const [selectedCatId, setSelectedCatId] = useState<string>('');
  const [note, setNote] = useState('');
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [partyId, setPartyId] = useState<string>('');
  const [transferTargetBankId, setTransferTargetBankId] = useState<string>('');
  const [transferTargetSubAccount, setTransferTargetSubAccount] = useState<string>('');
  const [showAllCats, setShowAllCats] = useState(false);

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const [showNewParty, setShowNewParty] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');
  const [showIgnorePanel, setShowIgnorePanel] = useState(false);
  const [ignoreTarget, setIgnoreTarget] = useState<'sender' | 'text' | 'any'>('text');
  const [ignorePattern, setIgnorePattern] = useState('');
  const [removeSimilarQueued, setRemoveSimilarQueued] = useState(true);
  const [assetDraft, setAssetDraft] = useState<AssetTradeDraft>({
    assetType: 'gold18k',
    quantityInput: '',
    feeInput: '',
  });
  const [selectedOwnAccount, setSelectedOwnAccount] = useState('');
  const [loanDraft, setLoanDraft] = useState<LoanDraft>(() => createDefaultLoanDraft());

  useEffect(() => {
    if (transaction) {
      const explicitSmsType =
        transaction.categoryId === null &&
        (transaction.source === 'sms' || transaction.source === 'ios_shortcut') &&
        transaction.smsRaw
          ? detectExplicitSmsType(transaction.smsRaw)
          : null;
      setTxType(explicitSmsType || transaction.type);
      setSelectedCatId(transaction.categoryId || '');
      setNote(transaction.note || '');
      setScope(transaction.scope || 'personal');
      setPartyId(transaction.partyId || '');
      setTransferTargetBankId(transaction.transferCounterpartyBankId || '');
      setTransferTargetSubAccount('');
      setShowAllCats(false);
      setShowNewCat(false);
      setNewCatName('');
      setShowNewParty(false);
      setNewPartyName('');
      setNewPartyPhone('');
      setShowIgnorePanel(false);
      const suggested = suggestIgnorePatterns(transaction.smsSender || '', transaction.smsRaw || '');
      if (suggested.textPattern) {
        setIgnoreTarget('text');
        setIgnorePattern(suggested.textPattern);
      } else if (suggested.senderPattern) {
        setIgnoreTarget('sender');
        setIgnorePattern(suggested.senderPattern);
      } else {
        setIgnoreTarget('any');
        setIgnorePattern('');
      }
      setRemoveSimilarQueued(true);
      setAssetDraft({
        assetType: linkedPortfolioTrade?.assetType || 'gold18k',
        quantityInput: linkedPortfolioTrade ? String(linkedPortfolioTrade.quantity) : '',
        feeInput: linkedPortfolioTrade?.fee
          ? String(
              displayCurrency === 'rial'
                ? Math.round(linkedPortfolioTrade.fee * 10)
                : Math.round(linkedPortfolioTrade.fee)
            )
          : '',
      });
      setSelectedOwnAccount(transaction.accountNumber || '');
      setLoanDraft(createDefaultLoanDraft());
    }
  }, [transaction, linkedPortfolioTrade, displayCurrency]);

  if (!transaction) return null;

  const isDeposit = txType === 'deposit';
  const isTransferSelected = selectedCatId === INTERNAL_TRANSFER_CAT_ID;
  const isPartySettlementCat = selectedCatId === PARTY_SETTLEMENT_CAT_ID;
  const isAssetCat = selectedCatId === GOLD_INVEST_CAT_ID;
  const selectedParty = partyId ? parties.find((p) => p.id === partyId) : undefined;
  const selectedCatObj = selectedCatId
    ? categories.find((c) => c.id === selectedCatId)
    : undefined;

  const currentSmsAccount = (
    transaction.accountNumber ||
    (transaction.smsRaw ? extractAccountNumberFromSms(transaction.smsRaw) : '')
  ).trim();
  const currentSmsAccountNorm = normalizeAccountToken(currentSmsAccount);

  // Build eligible counterparty banks: all other banks, plus the current bank if it has 2+ distinct account numbers
  const eligibleTransferBanks = banks.filter((b) => {
    if (b.id !== transaction.bankId) return true;
    return getBankDistinctAccounts(b).length >= 2;
  });

  const selectedCounterBank = transferTargetBankId
    ? eligibleTransferBanks.find((b) => b.id === transferTargetBankId)
    : undefined;

  const counterBankAccountOptions = selectedCounterBank
    ? getBankDistinctAccounts(selectedCounterBank).filter((acc) => {
        if (selectedCounterBank.id === transaction.bankId && currentSmsAccountNorm) {
          return normalizeAccountToken(acc.accountNumber) !== currentSmsAccountNorm;
        }
        return true;
      })
    : [];

  const needsSubAccountSelection =
    isTransferSelected &&
    !transaction.transferGroupId &&
    Boolean(selectedCounterBank) &&
    counterBankAccountOptions.length >= 2 &&
    !transferTargetSubAccount;

  const resolvedTransferSubAccount =
    counterBankAccountOptions.length === 1
      ? counterBankAccountOptions[0].accountNumber
      : transferTargetSubAccount;

  const filteredCats = showAllCats
    ? categories
    : categories.filter((c) => c.type === 'both' || c.type === (isDeposit ? 'income' : 'expense'));

  // Category is NOT required when a person/party is selected!
  const effectiveCategoryId =
    selectedCatId || (selectedParty ? PARTY_SETTLEMENT_CAT_ID : '');
  const isPartyOnlyRecording =
    !isTransferSelected &&
    Boolean(selectedParty) &&
    (!selectedCatId || isPartySettlementCat);
  const isLoanCat = selectedCatId === LOAN_CAT_ID;
  const ownBankDistinctAccounts = getBankDistinctAccounts(bank);
  const effectiveOwnAccount = (currentSmsAccount || selectedOwnAccount).trim();
  const needsOwnAccountPick =
    ownBankDistinctAccounts.length >= 2 && !currentSmsAccount && !selectedOwnAccount;

  const canSubmit =
    Boolean(effectiveCategoryId) && !needsSubAccountSelection && !needsOwnAccountPick;

  const handleFlipType = (nextType: TransactionType) => {
    if (nextType === txType) return;
    setTxType(nextType);
    if (
      selectedCatId &&
      selectedCatId !== INTERNAL_TRANSFER_CAT_ID &&
      selectedCatId !== PARTY_SETTLEMENT_CAT_ID &&
      selectedCatId !== GOLD_INVEST_CAT_ID
    ) {
      const cat = categories.find((c) => c.id === selectedCatId);
      if (cat && cat.type !== 'both' && cat.type !== (nextType === 'deposit' ? 'income' : 'expense')) {
        setSelectedCatId('');
      }
    }
  };

  const handleSelectCounterBank = (nextBankId: string) => {
    setTransferTargetBankId(nextBankId);
    if (!nextBankId) {
      setTransferTargetSubAccount('');
      return;
    }
    const targetBank = eligibleTransferBanks.find((b) => b.id === nextBankId);
    const options = getBankDistinctAccounts(targetBank).filter((acc) => {
      if (nextBankId === transaction.bankId && currentSmsAccountNorm) {
        return normalizeAccountToken(acc.accountNumber) !== currentSmsAccountNorm;
      }
      return true;
    });
    setTransferTargetSubAccount(options.length === 1 ? options[0].accountNumber : '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const assetDetails = isAssetCat
      ? resolveAssetTradeFromAmount(
          assetDraft,
          transaction.amount,
          isDeposit ? 'sell' : 'buy',
          displayCurrency
        )
      : null;
    const loanDetails =
      isLoanCat && isDeposit
        ? resolveLoanDraft(
            loanDraft,
            transaction.amount,
            displayCurrency,
            bank ? `وام ${bank.name}` : 'وام بانکی'
          )
        : null;
    onSave(
      transaction.id,
      effectiveCategoryId,
      note.trim(),
      isTransferSelected ? 'personal' : scope,
      isTransferSelected ? undefined : partyId || undefined,
      isTransferSelected ? transferTargetBankId || undefined : undefined,
      assetDetails,
      txType,
      isTransferSelected && resolvedTransferSubAccount ? resolvedTransferSubAccount : undefined,
      effectiveOwnAccount || undefined,
      loanDetails
    );
  };

  const handleQuickTap = (catId: string) => {
    // Tapping the active category toggles it off so users can easily switch to party-only mode
    if (selectedCatId === catId) {
      setSelectedCatId('');
      return;
    }
    setSelectedCatId(catId);
    if (catId === 'cat-company-petty' || catId === 'cat-biz-buy' || catId === 'cat-biz-sell') {
      setScope('company');
    }
  };

  const handleCreateInlineCategory = () => {
    const clean = newCatName.trim();
    if (!clean) return;
    const created = onAddCategory({
      name: clean,
      type: isDeposit ? 'income' : 'expense',
    });
    setSelectedCatId(created.id);
    setNewCatName('');
    setShowNewCat(false);
  };

  const handleCreateInlineParty = () => {
    const clean = newPartyName.trim();
    if (!clean) return;
    const created = onAddParty({
      name: clean,
      phone: toEnglishDigits(newPartyPhone.trim()),
      openingBalance: 0,
      note: '',
    });
    setPartyId(created.id);
    // Automatically clear generic/forced category when adding a new person so user isn't double-entering
    if (!selectedCatId || selectedCatId === 'cat-other') {
      setSelectedCatId('');
    }
    setNewPartyName('');
    setNewPartyPhone('');
    setShowNewParty(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl glass-modal p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-400/40 dark:bg-white/20 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              این {isDeposit ? 'واریز' : 'برداشت'} بابت چی بوده؟
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {bank?.name || 'حساب بانکی'}
              {currentSmsAccount ? ` (${currentSmsAccount})` : ''} · {formatJalaliDateTime(transaction.date)}
              {remainingCount > 1 ? ` · ${remainingCount} مورد در صف` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Amount highlight + 1-tap Deposit/Withdrawal toggle */}
        <div className="rounded-2xl glass-subtle p-4 mb-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isDeposit
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                }`}
              >
                {isDeposit ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isDeposit ? 'مبلغ واریز شده' : 'مبلغ برداشت شده'}
                </div>
                <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                  {formatCurrency(transaction.amount, displayCurrency)}
                </div>
              </div>
            </div>
            {transaction.smsSender && (
              <div className="text-left text-xs text-slate-500 dark:text-slate-400 shrink-0">
                <span>فرستنده</span>
                <span dir="ltr" className="block font-medium text-slate-700 dark:text-slate-300">
                  {transaction.smsSender}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/5">
            <button
              type="button"
              onClick={() => handleFlipType('deposit')}
              className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                isDeposit
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>واریز</span>
            </button>
            <button
              type="button"
              onClick={() => handleFlipType('withdrawal')}
              className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                !isDeposit
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>برداشت</span>
            </button>
          </div>
        </div>

        {transaction.smsRaw && (
          <div className="mb-4 space-y-2">
            <div className="rounded-xl glass-subtle p-3 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
              {transaction.smsRaw}
            </div>

            {(onDismissTransaction || onIgnoreSmsFormat) && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {onIgnoreSmsFormat && (
                  <button
                    type="button"
                    onClick={() => setShowIgnorePanel((v) => !v)}
                    className="h-9 px-3 rounded-xl text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 flex items-center gap-1.5 transition-colors"
                  >
                    <Ban className="w-3.5 h-3.5 shrink-0" />
                    <span>این پیام بانکی نیست / نادیده بگیر</span>
                  </button>
                )}
                {onDismissTransaction && !showIgnorePanel && (
                  <button
                    type="button"
                    onClick={() => onDismissTransaction(transaction.id)}
                    className="h-9 px-3 rounded-xl text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 flex items-center gap-1 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>حذف فقط این مورد</span>
                  </button>
                )}
              </div>
            )}

            {showIgnorePanel && onIgnoreSmsFormat && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-3">
                <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  نادیده‌گرفتن همیشگی پیامک‌ها و نوتیف‌های غیربانکی
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/5 dark:bg-white/5">
                  <button
                    type="button"
                    onClick={() => {
                      setIgnoreTarget('text');
                      const sug = suggestIgnorePatterns(transaction.smsSender || '', transaction.smsRaw || '');
                      if (sug.textPattern) setIgnorePattern(sug.textPattern);
                    }}
                    className={`h-8 rounded-lg text-[11px] font-bold transition-all ${
                      ignoreTarget === 'text'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    بر اساس متن / فرمت
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIgnoreTarget('sender');
                      const sug = suggestIgnorePatterns(transaction.smsSender || '', transaction.smsRaw || '');
                      if (sug.senderPattern) setIgnorePattern(sug.senderPattern);
                    }}
                    className={`h-8 rounded-lg text-[11px] font-bold transition-all ${
                      ignoreTarget === 'sender'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    بر اساس فرستنده
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-700 dark:text-slate-200 mb-1">
                    {ignoreTarget === 'sender'
                      ? 'هر نوتیف/پیامکی که فرستنده‌اش شامل این عبارت باشد نادیده گرفته می‌شود:'
                      : 'هر نوتیف/پیامکی که متنش شامل این عبارت یا فرمت باشد نادیده گرفته می‌شود:'}
                  </label>
                  <input
                    type="text"
                    value={ignorePattern}
                    onChange={(e) => setIgnorePattern(e.target.value)}
                    placeholder={
                      ignoreTarget === 'sender'
                        ? 'مثلاً دستور پرداخت جدید'
                        : 'مثلاً درخواست کننده یا ذینفع:'
                    }
                    className="w-full h-10 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={removeSimilarQueued}
                    onChange={(e) => setRemoveSimilarQueued(e.target.checked)}
                    className="w-4 h-4 rounded accent-amber-600"
                  />
                  <span>موارد مشابه موجود در صف هم همین الان پاک شوند</span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowIgnorePanel(false)}
                    className="h-9 px-3 rounded-xl text-xs text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    انصراف
                  </button>
                  {onDismissTransaction && (
                    <button
                      type="button"
                      onClick={() => onDismissTransaction(transaction.id)}
                      className="h-9 px-3 rounded-xl glass-subtle text-xs font-bold text-rose-600 dark:text-rose-300"
                    >
                      فقط حذف همین یکی
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={ignorePattern.trim().length < 2}
                    onClick={() =>
                      onIgnoreSmsFormat({
                        txId: transaction.id,
                        pattern: ignorePattern.trim(),
                        target: ignoreTarget,
                        removeSimilarQueued,
                      })
                    }
                    className="h-9 px-3.5 rounded-xl bg-amber-600 text-white text-xs font-extrabold disabled:opacity-40"
                  >
                    ثبت قانون و حذف
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {ownBankDistinctAccounts.length >= 2 && !currentSmsAccount && (
            <div className="space-y-1.5 rounded-2xl glass-subtle border border-teal-500/25 p-3">
              <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                این {isDeposit ? 'واریز' : 'برداشت'} مربوط به کدام شماره حساب «{bank?.name}» است؟
              </div>
              <div className="space-y-1.5">
                {ownBankDistinctAccounts.map((acc) => {
                  const active = selectedOwnAccount === acc.accountNumber;
                  return (
                    <button
                      key={acc.accountNumber}
                      type="button"
                      onClick={() => setSelectedOwnAccount(acc.accountNumber)}
                      className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs flex items-center justify-between gap-2 transition-all border ${
                        active
                          ? 'glass-nav-active border-teal-500/60 text-teal-900 dark:text-[#b4f434] font-bold'
                          : 'bg-black/5 dark:bg-white/5 border-transparent text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="text-right min-w-0">
                        <div dir="ltr" className="font-mono text-xs font-bold">
                          {acc.accountNumber}
                        </div>
                        {acc.label && (
                          <div className="text-[10px] opacity-75 font-normal truncate">
                            {acc.label}
                          </div>
                        )}
                      </div>
                      {active && (
                        <Check className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Personal vs Company Petty Cash Switcher */}
          {!isTransferSelected && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                تفکیک حسابداری (جیب شخصی یا تنخواه شرکتی)
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 glass-subtle rounded-xl">
                <button
                  type="button"
                  onClick={() => setScope('personal')}
                  className={`h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    scope === 'personal'
                      ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 font-extrabold shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>جیب شخصی</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScope('company')}
                  className={`h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    scope === 'company'
                      ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 font-extrabold shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>تنخواه / شرکتی</span>
                </button>
              </div>
            </div>
          )}

          {/* Specific Person / Party Assignment FIRST or alongside Category */}
          {!isTransferSelected && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isDeposit
                    ? 'دریافت از شخص / طرف‌حساب (اختیاری)'
                    : 'پرداخت به شخص / طرف‌حساب (اختیاری)'}
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewParty((v) => !v)}
                  className="text-xs font-bold text-teal-600 dark:text-[#b4f434] flex items-center gap-0.5 hover:underline"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>شخص جدید</span>
                </button>
              </div>
              <select
                value={partyId}
                onChange={(e) => {
                  const nextParty = e.target.value;
                  setPartyId(nextParty);
                  // If picking a person while 'متفرقه' was picked, clear it so user gets clean party-only accounting by default
                  if (nextParty && selectedCatId === 'cat-other') {
                    setSelectedCatId('');
                  }
                }}
                className="w-full h-11 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                <option value="" className="dark:bg-slate-900">بدون شخص خاص (عمومی)</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id} className="dark:bg-slate-900">
                    {p.name}
                    {p.phone ? ` (${p.phone})` : ''}
                  </option>
                ))}
              </select>

              {showNewParty && (
                <div className="mt-2.5 rounded-xl glass-subtle border-teal-500/25 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-teal-800 dark:text-[#b4f434]">
                    افزودن فوری شخص / طرف‌حساب
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newPartyName}
                      onChange={(e) => setNewPartyName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateInlineParty();
                        }
                      }}
                      placeholder="نام شخص یا شرکت..."
                      className="h-9 px-3 rounded-lg glass-input text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      inputMode="tel"
                      value={newPartyPhone}
                      onChange={(e) => setNewPartyPhone(e.target.value)}
                      placeholder="شماره تماس (اختیاری)"
                      className="h-9 px-3 rounded-lg glass-input text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewParty(false)}
                      className="h-8 px-3 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateInlineParty}
                      disabled={!newPartyName.trim()}
                      className="h-8 px-3.5 rounded-lg bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold disabled:opacity-40 flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>ذخیره شخص</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Accounting Status Clarity Banner */}
          {!isTransferSelected && selectedParty && (
            <div className="rounded-2xl glass-subtle border border-teal-500/25 p-3 text-[11px] leading-relaxed flex items-start gap-2">
              <Info className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0 mt-0.5" />
              <div className="space-y-1 text-slate-700 dark:text-slate-200">
                {isPartyOnlyRecording ? (
                  <>
                    <div className="font-bold text-teal-800 dark:text-[#b4f434]">
                      ثبت ترازنامه‌ای فقط در حساب «{selectedParty.name}»
                    </div>
                    <p>
                      انتخاب سرفصل {isDeposit ? 'درآمد' : 'هزینه'} اجباری نیست؛ این مبلغ فقط موجودی بانک و دفتر حساب {selectedParty.name} را تغییر می‌دهد و وارد سود و زیان ماهانه نمی‌شود (مناسب دستی، قرض، بیعانه یا تسویه).
                    </p>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-teal-800 dark:text-[#b4f434]">
                      ثبت در سرفصل «{selectedCatObj?.name}» + درج در گردش «{selectedParty.name}»
                    </div>
                    <p>
                      اگر این {isDeposit ? 'واریز' : 'پرداخت'} صرفاً تسویه یا قرض/دستی بوده، روی سرفصل انتخاب‌شده دوباره بزنید تا غیرانتخاب شود و در سود و زیان دوباره‌شماری نشود.
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {selectedParty
                  ? 'انتخاب سرفصل (اختیاری — فقط اگر هزینه/درآمد است)'
                  : 'انتخاب سرفصل (بابت چی بوده)'}
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewCat((v) => !v)}
                  className="text-xs font-bold text-teal-600 dark:text-[#b4f434] flex items-center gap-0.5 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>سرفصل جدید</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllCats(!showAllCats)}
                  className="text-xs text-slate-500 dark:text-slate-400 hover:underline"
                >
                  {showAllCats ? 'دسته‌های مرتبط' : 'همه دسته‌ها'}
                </button>
              </div>
            </div>

            {showNewCat && (
              <div className="mb-2.5 rounded-xl glass-subtle border-teal-500/25 p-2.5 flex items-center gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateInlineCategory();
                    }
                  }}
                  placeholder={`نام سرفصل ${isDeposit ? 'درآمد' : 'هزینه'} جدید...`}
                  className="flex-1 h-9 px-3 rounded-lg glass-input text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleCreateInlineCategory}
                  disabled={!newCatName.trim()}
                  className="h-9 px-3 rounded-lg bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold disabled:opacity-40 flex items-center gap-1 shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>افزودن</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {filteredCats.map((cat) => {
                const active = selectedCatId === cat.id;
                const isBalanceSheetCat =
                  cat.id === INTERNAL_TRANSFER_CAT_ID ||
                  cat.id === PARTY_SETTLEMENT_CAT_ID ||
                  cat.id === GOLD_INVEST_CAT_ID;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleQuickTap(cat.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-right flex items-center justify-between gap-1 transition-all ${
                      active
                        ? 'glass-nav-active text-teal-900 dark:text-[#b4f434] font-bold'
                        : 'glass-subtle text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">
                      {cat.name}
                      {isBalanceSheetCat && !active && (
                        <span className="block text-[9px] font-normal text-slate-400">
                          خارج از سود و زیان
                        </span>
                      )}
                    </span>
                    {active && <Check className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />}
                  </button>
                );
              })}
            </div>

            {isAssetCat && !isTransferSelected && (
              <div className="mt-3">
                <AssetDetailsFields
                  draft={assetDraft}
                  onChange={setAssetDraft}
                  totalAmountToman={transaction.amount}
                  side={isDeposit ? 'sell' : 'buy'}
                  displayCurrency={displayCurrency}
                  portfolioRates={portfolioRates}
                />
              </div>
            )}

            {isLoanCat && isDeposit && !isTransferSelected && (
              <div className="mt-3">
                <LoanDetailsFields
                  draft={loanDraft}
                  onChange={setLoanDraft}
                  principalToman={transaction.amount}
                  displayCurrency={displayCurrency}
                  bankName={bank?.name}
                />
              </div>
            )}
          </div>

          {/* Internal Transfer Counterparty Options */}
          {isTransferSelected && (
            <div className="rounded-2xl glass-subtle border-teal-500/25 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-teal-800 dark:text-[#b4f434]">
                <ArrowLeftRight className="w-4 h-4 shrink-0" />
                <span>انتقال بین حساب‌های خودم (بدون تاثیر در هزینه و درآمد)</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                این تراکنش فقط موجودی بانک را جابه‌جا می‌کند و در گزارش هزینه یا درآمد ماهانه محاسبه نمی‌شود.
              </p>

              {!transaction.transferGroupId && eligibleTransferBanks.length > 0 && (
                <div className="pt-1 space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isDeposit
                      ? 'مبدأ برداشت (از کدام بانک و شماره حساب برداشت شده؟)'
                      : 'مقصد واریز (به کدام بانک و شماره حساب واریز شده؟)'}
                  </label>

                  <select
                    value={transferTargetBankId}
                    onChange={(e) => handleSelectCounterBank(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    <option value="" className="dark:bg-slate-900">
                      فقط علامت‌گذاری همین تراکنش (بدون ثبت در حساب دیگر)
                    </option>
                    {eligibleTransferBanks.map((b) => {
                      const accCount = getBankDistinctAccounts(b).length;
                      const isSameBank = b.id === transaction.bankId;
                      return (
                        <option key={b.id} value={b.id} className="dark:bg-slate-900">
                          {isDeposit ? `برداشت از: ${b.name}` : `واریز به: ${b.name}`}
                          {isSameBank ? ' (بین حساب‌های همین بانک)' : ''}
                          {accCount >= 2 ? ` · ${accCount} شماره حساب` : ''}
                        </option>
                      );
                    })}
                  </select>

                  {selectedCounterBank && counterBankAccountOptions.length > 0 && (
                    <div className="space-y-1.5 rounded-xl bg-black/5 dark:bg-white/5 p-2.5">
                      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        {isDeposit
                          ? `از کدام شماره حساب «${selectedCounterBank.name}» برداشت شده؟`
                          : `به کدام شماره حساب «${selectedCounterBank.name}» واریز شده؟`}
                      </div>
                      <div className="space-y-1.5">
                        {counterBankAccountOptions.map((acc) => {
                          const active = resolvedTransferSubAccount === acc.accountNumber;
                          return (
                            <button
                              key={acc.accountNumber}
                              type="button"
                              onClick={() => setTransferTargetSubAccount(acc.accountNumber)}
                              className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-all border ${
                                active
                                  ? 'glass-nav-active border-teal-500/60 text-teal-900 dark:text-[#b4f434] font-bold'
                                  : 'glass-subtle border-transparent text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10'
                              }`}
                            >
                              <div className="text-right min-w-0">
                                <div dir="ltr" className="font-mono text-xs font-bold tracking-tight">
                                  {acc.accountNumber}
                                </div>
                                {acc.label && (
                                  <div className="text-[10px] opacity-75 font-normal truncate">
                                    {acc.label}
                                  </div>
                                )}
                              </div>
                              {active && (
                                <Check className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {needsSubAccountSelection && (
                        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 pt-0.5">
                          لطفاً شماره حساب مورد نظر را از لیست بالا انتخاب کنید.
                        </p>
                      )}
                    </div>
                  )}

                  {selectedCounterBank && !needsSubAccountSelection && (
                    <div className="rounded-xl bg-teal-500/10 dark:bg-[#b4f434]/10 border border-teal-500/20 px-3 py-2 text-[11px] text-teal-900 dark:text-teal-100 leading-relaxed">
                      {isDeposit ? (
                        <>
                          ثبت خودکار <span className="font-bold">برداشت</span> از{' '}
                          <span className="font-bold">{selectedCounterBank.name}</span>
                          {resolvedTransferSubAccount ? ` (${resolvedTransferSubAccount})` : ''} و{' '}
                          <span className="font-bold">واریز</span> به{' '}
                          <span className="font-bold">{bank?.name || 'این بانک'}</span>
                          {currentSmsAccount ? ` (${currentSmsAccount})` : ''}.
                        </>
                      ) : (
                        <>
                          ثبت خودکار <span className="font-bold">برداشت</span> از{' '}
                          <span className="font-bold">{bank?.name || 'این بانک'}</span>
                          {currentSmsAccount ? ` (${currentSmsAccount})` : ''} و{' '}
                          <span className="font-bold">واریز</span> به{' '}
                          <span className="font-bold">{selectedCounterBank.name}</span>
                          {resolvedTransferSubAccount ? ` (${resolvedTransferSubAccount})` : ''}.
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              توضیح کوتاه (اختیاری)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isPartyOnlyRecording
                  ? 'مثلاً دستی، قرض، تسویه حساب...'
                  : 'مثلاً خرید نان و لبنیات یا تسویه حساب با...'
              }
              className="w-full h-11 px-3.5 rounded-xl glass-input text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full h-12 rounded-2xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-sm font-extrabold hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
          >
            {isPartyOnlyRecording && selectedParty
              ? `ثبت در حساب «${selectedParty.name}»`
              : 'ثبت و ذخیره در حسابداری'}
          </button>
        </form>
      </div>
    </div>
  );
};
