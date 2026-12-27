import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Briefcase, Check, Info, Plus, User, UserPlus, X } from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  PortfolioRates,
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
import { getTodayIsoLocal, toEnglishDigits } from '../utils/jalali';
import { getBankDistinctAccounts, normalizeAccountToken } from '../utils/smsParser';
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
import { JalaliDateInput } from './JalaliDateInput';

export type ManualTxMode = 'withdrawal' | 'deposit' | 'transfer';

interface ManualTransactionModalProps {
  open: boolean;
  initialMode?: ManualTxMode;
  banks: BankAccount[];
  categories: TransactionCategory[];
  parties: PartyAccount[];
  displayCurrency: DisplayCurrency;
  defaultBankId?: string;
  portfolioRates?: PortfolioRates;
  onAddCategory: (cat: Omit<TransactionCategory, 'id'>) => TransactionCategory;
  onAddParty: (party: Omit<PartyAccount, 'id'>) => PartyAccount;
  onAdd: (payload: {
    bankId: string;
    accountNumber?: string;
    type: TransactionType;
    amountToman: number;
    categoryId: string;
    scope: TransactionScope;
    note: string;
    date: string;
    partyId?: string;
    partyName?: string;
    assetDetails?: AssetTradeResolved | null;
    loanDetails?: LoanResolved | null;
  }) => void;
  onTransfer: (payload: {
    fromBankId: string;
    toBankId: string;
    fromSubAccount?: string;
    toSubAccount?: string;
    amountToman: number;
    date: string;
    note: string;
  }) => void;
  onClose: () => void;
}

export const ManualTransactionModal: React.FC<ManualTransactionModalProps> = ({
  open,
  initialMode = 'withdrawal',
  banks,
  categories,
  parties,
  displayCurrency,
  defaultBankId,
  portfolioRates,
  onAddCategory,
  onAddParty,
  onAdd,
  onTransfer,
  onClose,
}) => {
  const [mode, setMode] = useState<ManualTxMode>(initialMode);
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [bankId, setBankId] = useState(defaultBankId || banks[0]?.id || '');
  const [toBankId, setToBankId] = useState(banks[1]?.id || banks[0]?.id || '');
  const [fromSubAccount, setFromSubAccount] = useState('');
  const [toSubAccount, setToSubAccount] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [partyId, setPartyId] = useState('');
  // When a person is picked, default to pure balance-sheet settlement unless user picks a specific expense/income head
  const [partyRecordMode, setPartyRecordMode] = useState<'settlement_only' | 'with_category'>(
    'settlement_only'
  );
  const [note, setNote] = useState('');
  const [date, setDate] = useState(getTodayIsoLocal());

  // Inline new category form state
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  // Inline new party form state
  const [showNewParty, setShowNewParty] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');
  const [assetDraft, setAssetDraft] = useState<AssetTradeDraft>({
    assetType: 'gold18k',
    quantityInput: '',
    feeInput: '',
  });
  const [loanDraft, setLoanDraft] = useState<LoanDraft>(() => createDefaultLoanDraft());

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setDate(getTodayIsoLocal());
    setPartyId('');
    setPartyRecordMode('settlement_only');
    setShowNewCat(false);
    setNewCatName('');
    setShowNewParty(false);
    setNewPartyName('');
    setNewPartyPhone('');
    setAssetDraft({
      assetType: 'gold18k',
      quantityInput: '',
      feeInput: '',
    });
    setLoanDraft(createDefaultLoanDraft());

    const resolvedFrom =
      defaultBankId && banks.some((b) => b.id === defaultBankId)
        ? defaultBankId
        : banks[0]?.id || '';
    setBankId(resolvedFrom);
    const fromBankObj = banks.find((b) => b.id === resolvedFrom);
    const fromAccs = getBankDistinctAccounts(fromBankObj);
    setFromSubAccount(fromAccs.length === 1 ? fromAccs[0].accountNumber : '');
    const otherBank = banks.find((b) => b.id !== resolvedFrom);
    const resolvedTo = otherBank?.id || resolvedFrom;
    setToBankId(resolvedTo);
    const toBankObj = banks.find((b) => b.id === resolvedTo);
    const toAccs = getBankDistinctAccounts(toBankObj);
    setToSubAccount(toAccs.length === 1 ? toAccs[0].accountNumber : '');
  }, [open, initialMode, defaultBankId, banks]);

  if (!open) return null;

  const isTransfer = mode === 'transfer';
  const txType: TransactionType = mode === 'deposit' ? 'deposit' : 'withdrawal';
  const filteredCats = categories.filter(
    (c) =>
      c.id !== INTERNAL_TRANSFER_CAT_ID &&
      c.id !== PARTY_SETTLEMENT_CAT_ID &&
      (c.type === 'both' || c.type === (txType === 'deposit' ? 'income' : 'expense'))
  );

  const selectedParty = partyId ? parties.find((p) => p.id === partyId) : undefined;
  const isPartyOnlyMode = Boolean(selectedParty && partyRecordMode === 'settlement_only');

  const activeCategoryId = filteredCats.some((c) => c.id === categoryId)
    ? categoryId
    : filteredCats[0]?.id || '';
  const isAssetCategory = activeCategoryId === GOLD_INVEST_CAT_ID;
  const isLoanCategory = activeCategoryId === LOAN_CAT_ID;

  const numericAmount = Number(toEnglishDigits(amountInput).replace(/[^0-9]/g, '')) || 0;
  const amountToman = displayCurrency === 'rial' ? Math.round(numericAmount / 10) : numericAmount;

  const handleCreateInlineCategory = () => {
    const clean = newCatName.trim();
    if (!clean) return;
    const created = onAddCategory({
      name: clean,
      type: txType === 'deposit' ? 'income' : 'expense',
    });
    setCategoryId(created.id);
    if (selectedParty) {
      setPartyRecordMode('with_category');
    }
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
    setPartyRecordMode('settlement_only');
    setNewPartyName('');
    setNewPartyPhone('');
    setShowNewParty(false);
  };

  const fromBankObj = banks.find((b) => b.id === bankId);
  const toBankObj = banks.find((b) => b.id === toBankId);
  const fromBankAccounts = getBankDistinctAccounts(fromBankObj);
  const toBankAccounts = getBankDistinctAccounts(toBankObj);
  const resolvedFromSub =
    fromBankAccounts.length === 1 ? fromBankAccounts[0].accountNumber : fromSubAccount;
  const resolvedToSub =
    toBankAccounts.length === 1 ? toBankAccounts[0].accountNumber : toSubAccount;
  const isSameBankTransfer = Boolean(bankId && toBankId && bankId === toBankId);
  const canUseSameBankTransfer = fromBankAccounts.length >= 2;
  const canTransferExist = banks.length >= 2 || canUseSameBankTransfer;
  const hasDifferentSubAccounts =
    Boolean(resolvedFromSub && resolvedToSub) &&
    normalizeAccountToken(resolvedFromSub) !== normalizeAccountToken(resolvedToSub);
  const needsFromSubPick = fromBankAccounts.length >= 2 && !resolvedFromSub;
  const needsToSubPick = toBankAccounts.length >= 2 && !resolvedToSub;

  const needsStandardSubPick = !isTransfer && fromBankAccounts.length >= 2 && !resolvedFromSub;

  const canSubmitTransfer =
    isTransfer &&
    canTransferExist &&
    Boolean(bankId && toBankId) &&
    amountToman > 0 &&
    !needsFromSubPick &&
    !needsToSubPick &&
    (!isSameBankTransfer || hasDifferentSubAccounts);
  const canSubmitStandard = !isTransfer && !!bankId && amountToman > 0 && !needsStandardSubPick;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isTransfer) {
      if (!canSubmitTransfer) return;
      onTransfer({
        fromBankId: bankId,
        toBankId,
        fromSubAccount: resolvedFromSub || undefined,
        toSubAccount: resolvedToSub || undefined,
        amountToman,
        date,
        note: note.trim(),
      });
    } else {
      if (!canSubmitStandard) return;
      const finalCategoryId = isPartyOnlyMode
        ? PARTY_SETTLEMENT_CAT_ID
        : activeCategoryId || categories[0]?.id || PARTY_SETTLEMENT_CAT_ID;
      const assetDetails =
        finalCategoryId === GOLD_INVEST_CAT_ID
          ? resolveAssetTradeFromAmount(
              assetDraft,
              amountToman,
              txType === 'deposit' ? 'sell' : 'buy',
              displayCurrency
            )
          : null;
      const loanDetails =
        finalCategoryId === LOAN_CAT_ID && txType === 'deposit'
          ? resolveLoanDraft(
              loanDraft,
              amountToman,
              displayCurrency,
              fromBankObj ? `وام ${fromBankObj.name}` : 'وام بانکی'
            )
          : null;
      onAdd({
        bankId,
        accountNumber: resolvedFromSub || undefined,
        type: txType,
        amountToman,
        categoryId: finalCategoryId,
        scope,
        note: note.trim(),
        date,
        partyId: selectedParty?.id,
        partyName: selectedParty?.name,
        assetDetails,
        loanDetails,
      });
    }
    setAmountInput('');
    setNote('');
    setPartyId('');
    setPartyRecordMode('settlement_only');
    onClose();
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
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {isTransfer ? 'انتقال وجه بین بانک‌های خودم' : 'ثبت دستی تراکنش'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 3-way Type Switcher: Withdrawal / Deposit / Transfer */}
          <div className="grid grid-cols-3 gap-1 p-1 glass-subtle rounded-xl">
            <button
              type="button"
              onClick={() => setMode('withdrawal')}
              className={`h-10 rounded-lg text-[11px] sm:text-xs font-semibold transition-all ${
                mode === 'withdrawal'
                  ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              برداشت / پرداخت
            </button>
            <button
              type="button"
              onClick={() => setMode('deposit')}
              className={`h-10 rounded-lg text-[11px] sm:text-xs font-semibold transition-all ${
                mode === 'deposit'
                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              واریز / دریافت
            </button>
            <button
              type="button"
              onClick={() => setMode('transfer')}
              className={`h-10 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center justify-center gap-1 ${
                mode === 'transfer'
                  ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 font-extrabold shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              <span>بین بانک‌ها</span>
            </button>
          </div>

          {!isTransfer && (
            <div className="grid grid-cols-2 gap-1.5 p-1 glass-subtle rounded-xl">
              <button
                type="button"
                onClick={() => setScope('personal')}
                className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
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
                className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  scope === 'company'
                    ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 font-extrabold shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>تنخواه / شرکتی</span>
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              مبلغ ({displayCurrency === 'rial' ? 'ریال' : 'تومان'})
            </label>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="مثلاً 250000"
              className="w-full h-11 px-3.5 rounded-xl glass-input text-base font-bold tabular-nums text-slate-900 dark:text-white"
              required
            />
          </div>

          {isTransfer ? (
            <div className="space-y-3">
              {!canTransferExist ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/15 p-3 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                  برای جابجایی وجه بین حساب‌های خودتان باید حداقل دو بانک یا دو شماره حساب تعریف کرده باشید.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        از حساب / بانک مبدا
                      </label>
                      <select
                        value={bankId}
                        onChange={(e) => {
                          const nextFrom = e.target.value;
                          setBankId(nextFrom);
                          const nextFromBank = banks.find((b) => b.id === nextFrom);
                          const nextFromAccs = getBankDistinctAccounts(nextFromBank);
                          setFromSubAccount(nextFromAccs.length === 1 ? nextFromAccs[0].accountNumber : '');
                          if (nextFrom === toBankId && nextFromAccs.length < 2) {
                            const alt = banks.find((b) => b.id !== nextFrom);
                            if (alt) {
                              setToBankId(alt.id);
                              const altAccs = getBankDistinctAccounts(alt);
                              setToSubAccount(altAccs.length === 1 ? altAccs[0].accountNumber : '');
                            }
                          }
                        }}
                        className="w-full h-11 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-slate-100"
                      >
                        {banks.map((b) => (
                          <option key={b.id} value={b.id} className="dark:bg-slate-900">
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        به حساب / بانک مقصد
                      </label>
                      <select
                        value={toBankId}
                        onChange={(e) => {
                          const nextTo = e.target.value;
                          setToBankId(nextTo);
                          const nextToBank = banks.find((b) => b.id === nextTo);
                          const nextToAccs = getBankDistinctAccounts(nextToBank);
                          setToSubAccount(nextToAccs.length === 1 ? nextToAccs[0].accountNumber : '');
                        }}
                        className="w-full h-11 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-slate-100"
                      >
                        {banks.map((b) => {
                          const allowSame = b.id === bankId && fromBankAccounts.length >= 2;
                          return (
                            <option
                              key={b.id}
                              value={b.id}
                              disabled={b.id === bankId && !allowSame}
                              className="dark:bg-slate-900"
                            >
                              {b.name}
                              {allowSame ? ' (زیرحساب دیگر)' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  {fromBankAccounts.length >= 2 && (
                    <div className="space-y-1.5 rounded-xl bg-black/5 dark:bg-white/5 p-2.5">
                      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        شماره حساب مبدا ({fromBankObj?.name}):
                      </div>
                      <div className="space-y-1.5">
                        {fromBankAccounts.map((acc) => {
                          const active = resolvedFromSub === acc.accountNumber;
                          return (
                            <button
                              key={acc.accountNumber}
                              type="button"
                              onClick={() => setFromSubAccount(acc.accountNumber)}
                              className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs flex items-center justify-between gap-2 transition-all border ${
                                active
                                  ? 'glass-nav-active border-teal-500/60 text-teal-900 dark:text-[#b4f434] font-bold'
                                  : 'glass-subtle border-transparent text-slate-700 dark:text-slate-200'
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

                  {toBankAccounts.length >= 2 && (
                    <div className="space-y-1.5 rounded-xl bg-black/5 dark:bg-white/5 p-2.5">
                      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        شماره حساب مقصد ({toBankObj?.name}):
                      </div>
                      <div className="space-y-1.5">
                        {toBankAccounts
                          .filter((acc) => {
                            if (isSameBankTransfer && resolvedFromSub) {
                              return (
                                normalizeAccountToken(acc.accountNumber) !==
                                normalizeAccountToken(resolvedFromSub)
                              );
                            }
                            return true;
                          })
                          .map((acc) => {
                            const active = resolvedToSub === acc.accountNumber;
                            return (
                              <button
                                key={acc.accountNumber}
                                type="button"
                                onClick={() => setToSubAccount(acc.accountNumber)}
                                className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs flex items-center justify-between gap-2 transition-all border ${
                                  active
                                    ? 'glass-nav-active border-teal-500/60 text-teal-900 dark:text-[#b4f434] font-bold'
                                    : 'glass-subtle border-transparent text-slate-700 dark:text-slate-200'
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

                  {isSameBankTransfer && resolvedFromSub && resolvedToSub && !hasDifferentSubAccounts && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/15 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                      شماره حساب مبدا و مقصد نباید یکی باشد.
                    </div>
                  )}

                  <div className="rounded-xl glass-subtle border-teal-500/25 px-3 py-2 text-[11px] text-teal-800 dark:text-teal-200 leading-relaxed">
                    موجودی بانک مبدا کاهش و موجودی بانک مقصد افزایش می‌یابد، اما این جابجایی در جمع «هزینه» یا «درآمد» ماهانه محاسبه نمی‌شود.
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    حساب / بانک
                  </label>
                  <select
                    value={bankId}
                    onChange={(e) => {
                      const nextBankId = e.target.value;
                      setBankId(nextBankId);
                      const nextBankObj = banks.find((b) => b.id === nextBankId);
                      const accs = getBankDistinctAccounts(nextBankObj);
                      setFromSubAccount(accs.length === 1 ? accs[0].accountNumber : '');
                    }}
                    className="w-full h-11 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    {banks.map((b) => {
                      const cnt = getBankDistinctAccounts(b).length;
                      return (
                        <option key={b.id} value={b.id} className="dark:bg-slate-900">
                          {b.name}
                          {cnt >= 2 ? ` · ${cnt} شماره حساب` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {fromBankAccounts.length >= 2 && (
                  <div className="space-y-1.5 rounded-xl bg-black/5 dark:bg-white/5 p-2.5">
                    <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      {txType === 'deposit'
                        ? `به کدام شماره حساب «${fromBankObj?.name}» واریز شده؟`
                        : `از کدام شماره حساب «${fromBankObj?.name}» برداشت شده؟`}
                    </div>
                    <div className="space-y-1.5">
                      {fromBankAccounts.map((acc) => {
                        const active = resolvedFromSub === acc.accountNumber;
                        return (
                          <button
                            key={acc.accountNumber}
                            type="button"
                            onClick={() => setFromSubAccount(acc.accountNumber)}
                            className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs flex items-center justify-between gap-2 transition-all border ${
                              active
                                ? 'glass-nav-active border-teal-500/60 text-teal-900 dark:text-[#b4f434] font-bold'
                                : 'glass-subtle border-transparent text-slate-700 dark:text-slate-200'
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
                    {needsStandardSubPick && (
                      <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        لطفاً شماره حساب مورد نظر را از لیست بالا انتخاب کنید.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Specific Person / Party Assignment */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {txType === 'withdrawal'
                      ? 'پرداخت به شخص / طرف‌حساب (اختیاری)'
                      : 'دریافت از شخص / طرف‌حساب (اختیاری)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewParty((v) => !v)}
                    className="text-[11px] font-bold text-teal-600 dark:text-[#b4f434] flex items-center gap-0.5 hover:underline"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>افزودن شخص جدید</span>
                  </button>
                </div>
                <select
                  value={partyId}
                  onChange={(e) => {
                    const nextParty = e.target.value;
                    setPartyId(nextParty);
                    if (nextParty) {
                      setPartyRecordMode('settlement_only');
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
              </div>

              {showNewParty && (
                <div className="rounded-xl glass-subtle border-teal-500/25 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-teal-800 dark:text-[#b4f434]">
                    تعریف فوری شخص / طرف‌حساب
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

              {/* When a person is chosen, make expense/income category explicitly OPTIONAL */}
              {selectedParty && (
                <div className="rounded-2xl glass-subtle border border-teal-500/25 p-3 space-y-2.5">
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    نوع ثبت حسابداری برای «{selectedParty.name}»:
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPartyRecordMode('settlement_only')}
                      className={`text-right px-3 py-2.5 rounded-xl text-xs transition-all border ${
                        isPartyOnlyMode
                          ? 'glass-nav-active border-teal-500/50 text-teal-900 dark:text-[#b4f434] font-bold'
                          : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>فقط حساب شخص / تسویه / دستی (بدون سرفصل)</span>
                        {isPartyOnlyMode && <Check className="w-4 h-4 shrink-0" />}
                      </div>
                      <p className="text-[10px] opacity-80 font-normal mt-0.5 leading-relaxed">
                        سرفصل {txType === 'withdrawal' ? 'هزینه' : 'درآمد'} لازم نیست؛ فقط موجودی بانک و دفتر حساب {selectedParty.name} تغییر می‌کند و تراز سود و زیان دست‌کاری نمی‌شود.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPartyRecordMode('with_category')}
                      className={`text-right px-3 py-2.5 rounded-xl text-xs transition-all border ${
                        !isPartyOnlyMode
                          ? 'glass-nav-active border-teal-500/50 text-teal-900 dark:text-[#b4f434] font-bold'
                          : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>همراه با سرفصل {txType === 'withdrawal' ? 'هزینه' : 'درآمد'} مشخص</span>
                        {!isPartyOnlyMode && <Check className="w-4 h-4 shrink-0" />}
                      </div>
                      <p className="text-[10px] opacity-80 font-normal mt-0.5 leading-relaxed">
                        مثل پرداخت اجاره یا خرید کالا: هم در سرفصل سود و زیان و هم در سابقه پرداخت‌های شخص ثبت می‌شود.
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Category Picker (hidden when in pure party settlement mode so user never double-enters) */}
              {!isPartyOnlyMode && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      سرفصل / بابت {txType === 'withdrawal' ? '(هزینه)' : '(درآمد)'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewCat((v) => !v)}
                      className="text-[11px] font-bold text-teal-600 dark:text-[#b4f434] flex items-center gap-0.5 hover:underline"
                    >
                      <Plus className="w-3 h-3" />
                      <span>سرفصل جدید</span>
                    </button>
                  </div>
                  <select
                    value={activeCategoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    {filteredCats.map((c) => (
                      <option key={c.id} value={c.id} className="dark:bg-slate-900">
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {isAssetCategory && (
                    <p className="mt-1.5 text-[11px] text-teal-700 dark:text-[#b4f434] flex items-center gap-1 leading-relaxed">
                      <Info className="w-3.5 h-3.5 shrink-0" />
                      <span>تبدیل دارایی (طلا/سکه/ارز) در سود و زیان ماهانه به‌عنوان هزینه لحاظ نمی‌شود.</span>
                    </p>
                  )}
                </div>
              )}

              {showNewCat && !isPartyOnlyMode && (
                <div className="rounded-xl glass-subtle border-teal-500/25 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-teal-800 dark:text-[#b4f434]">
                    افزودن سرفصل {txType === 'deposit' ? 'درآمد' : 'هزینه'} جدید
                  </div>
                  <div className="flex items-center gap-2">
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
                      placeholder="مثلاً کرایه بار، شارژ ساختمان..."
                      className="flex-1 h-9 px-3 rounded-lg glass-input text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineCategory}
                      disabled={!newCatName.trim()}
                      className="h-9 px-3 rounded-lg bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold disabled:opacity-40 flex items-center gap-1 shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>ثبت</span>
                    </button>
                  </div>
                </div>
              )}

              {!isPartyOnlyMode && isAssetCategory && (
                <AssetDetailsFields
                  draft={assetDraft}
                  onChange={setAssetDraft}
                  totalAmountToman={amountToman}
                  side={txType === 'deposit' ? 'sell' : 'buy'}
                  displayCurrency={displayCurrency}
                  portfolioRates={portfolioRates}
                />
              )}

              {!isPartyOnlyMode && isLoanCategory && txType === 'deposit' && (
                <LoanDetailsFields
                  draft={loanDraft}
                  onChange={setLoanDraft}
                  principalToman={amountToman}
                  displayCurrency={displayCurrency}
                  bankName={fromBankObj?.name}
                />
              )}
            </>
          )}

          <div>
            <JalaliDateInput
              value={date}
              onChange={setDate}
              withTime={true}
              label="تاریخ و ساعت"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              شرح تراکنش (اختیاری)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isTransfer
                  ? 'مثلاً کارت به کارت جهت موجودی...'
                  : isPartyOnlyMode
                  ? 'مثلاً دستی، قرض، تسویه فاکتور...'
                  : 'توضیحات بیشتر...'
              }
              className="w-full h-11 px-3.5 rounded-xl glass-input text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={isTransfer ? !canSubmitTransfer : !canSubmitStandard}
            className="w-full h-12 rounded-2xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-sm font-extrabold hover:opacity-95 disabled:opacity-40 transition-opacity"
          >
            {isTransfer
              ? 'ثبت انتقال بین بانک‌ها'
              : isPartyOnlyMode && selectedParty
              ? `ثبت در حساب «${selectedParty.name}»`
              : 'ثبت تراکنش'}
          </button>
        </form>
      </div>
    </div>
  );
};
