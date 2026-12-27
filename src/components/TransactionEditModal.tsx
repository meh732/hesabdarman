import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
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
  PARTY_SETTLEMENT_CAT_ID,
} from '../utils/accounting';
import {
  formatCurrency,
  toEnglishDigits,
} from '../utils/jalali';
import { getBankDistinctAccounts } from '../utils/smsParser';
import { registerChildBackHandler } from '../utils/notifications';
import {
  AssetDetailsFields,
  resolveAssetTradeFromAmount,
  type AssetTradeDraft,
  type AssetTradeResolved,
} from './AssetDetailsFields';
import { JalaliDateInput } from './JalaliDateInput';

export interface TransactionUpdatePayload {
  id: string;
  bankId: string;
  accountNumber?: string;
  type: TransactionType;
  amount: number; // Toman
  date: string; // YYYY-MM-DDTHH:mm
  categoryId: string | null;
  note: string;
  scope: TransactionScope;
  partyId?: string;
  reimbursed?: boolean;
  assetDetails?: AssetTradeResolved | null;
}

interface TransactionEditModalProps {
  transaction: Transaction | null;
  banks: BankAccount[];
  categories: TransactionCategory[];
  parties: PartyAccount[];
  displayCurrency: DisplayCurrency;
  portfolioRates?: PortfolioRates;
  linkedPortfolioTrade?: PortfolioTrade;
  onAddCategory: (cat: Omit<TransactionCategory, 'id'>) => TransactionCategory;
  onAddParty: (party: Omit<PartyAccount, 'id'>) => PartyAccount;
  onUpdate: (payload: TransactionUpdatePayload) => void;
  onDelete: (txId: string) => void;
  onClose: () => void;
}

export const TransactionEditModal: React.FC<TransactionEditModalProps> = ({
  transaction,
  banks,
  categories,
  parties,
  displayCurrency,
  portfolioRates,
  linkedPortfolioTrade,
  onAddCategory,
  onAddParty,
  onUpdate,
  onDelete,
  onClose,
}) => {
  const [type, setType] = useState<TransactionType>('withdrawal');
  const [amountInput, setAmountInput] = useState('');
  const [bankId, setBankId] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [date, setDate] = useState('');
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [reimbursed, setReimbursed] = useState(false);
  const [categoryId, setCategoryId] = useState<string>('');
  const [partyId, setPartyId] = useState<string>('');
  const [note, setNote] = useState('');
  const [showAllCats, setShowAllCats] = useState(false);

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [showNewParty, setShowNewParty] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [assetDraft, setAssetDraft] = useState<AssetTradeDraft>({
    assetType: 'gold18k',
    quantityInput: '',
    feeInput: '',
  });

  useEffect(() => {
    if (!transaction) return;
    return registerChildBackHandler(() => {
      onClose();
      return true;
    });
  }, [transaction, onClose]);

  useEffect(() => {
    if (!transaction) return;
    setType(transaction.type);
    const displayVal =
      displayCurrency === 'rial' ? Math.round(transaction.amount * 10) : Math.round(transaction.amount);
    setAmountInput(String(displayVal));
    setBankId(transaction.bankId || banks[0]?.id || '');
    setAccountNumber(transaction.accountNumber || '');
    setDate(transaction.date || new Date().toISOString().slice(0, 16));
    setScope(transaction.scope || 'personal');
    setReimbursed(Boolean(transaction.reimbursed));
    setCategoryId(transaction.categoryId || '');
    setPartyId(transaction.partyId || '');
    setNote(transaction.note || '');
    setShowAllCats(false);
    setShowNewCat(false);
    setNewCatName('');
    setShowNewParty(false);
    setNewPartyName('');
    setNewPartyPhone('');
    setConfirmDelete(false);
    setErrorMsg('');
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
  }, [transaction, linkedPortfolioTrade, displayCurrency, banks]);

  if (!transaction) return null;

  const selectedBankObj = banks.find((b) => b.id === bankId);
  const bankSubAccounts = getBankDistinctAccounts(selectedBankObj);
  const resolvedAccountNumber =
    bankSubAccounts.length === 1 ? bankSubAccounts[0].accountNumber : accountNumber;

  const isLinkedTransfer = Boolean(transaction.transferGroupId);
  const isTransferCat = isLinkedTransfer || categoryId === INTERNAL_TRANSFER_CAT_ID;
  const isDeposit = type === 'deposit';
  const selectedParty = partyId ? parties.find((p) => p.id === partyId) : undefined;
  const selectedCatObj = categoryId ? categories.find((c) => c.id === categoryId) : undefined;
  const isPartySettlementCat = categoryId === PARTY_SETTLEMENT_CAT_ID;
  const isPartyOnlyRecording =
    !isTransferCat && Boolean(selectedParty) && (!categoryId || isPartySettlementCat);

  const numericDisplay = Number(toEnglishDigits(amountInput).replace(/[^\d]/g, '')) || 0;
  const amountToman = displayCurrency === 'rial' ? Math.round(numericDisplay / 10) : numericDisplay;

  const filteredCats = showAllCats
    ? categories
    : categories.filter((c) => c.type === 'both' || c.type === (isDeposit ? 'income' : 'expense'));

  const effectiveCategoryId: string | null = isLinkedTransfer
    ? INTERNAL_TRANSFER_CAT_ID
    : categoryId || (selectedParty ? PARTY_SETTLEMENT_CAT_ID : null);

  const handleCreateInlineCategory = () => {
    const clean = newCatName.trim();
    if (!clean) return;
    const created = onAddCategory({
      name: clean,
      type: isDeposit ? 'income' : 'expense',
    });
    setCategoryId(created.id);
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
    if (!categoryId || categoryId === 'cat-other') {
      setCategoryId('');
    }
    setNewPartyName('');
    setNewPartyPhone('');
    setShowNewParty(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (amountToman <= 0) {
      setErrorMsg('مبلغ سند باید بیشتر از صفر باشد.');
      return;
    }
    if (!bankId) {
      setErrorMsg('لطفاً یک حساب بانکی یا صندوق انتخاب کنید.');
      return;
    }
    const isAssetCat = effectiveCategoryId === GOLD_INVEST_CAT_ID;
    const assetDetails = isAssetCat
      ? resolveAssetTradeFromAmount(
          assetDraft,
          amountToman,
          (isLinkedTransfer ? transaction.type : type) === 'deposit' ? 'sell' : 'buy',
          displayCurrency
        )
      : null;
    onUpdate({
      id: transaction.id,
      bankId,
      accountNumber: resolvedAccountNumber || undefined,
      type: isLinkedTransfer ? transaction.type : type,
      amount: amountToman,
      date: date || transaction.date,
      categoryId: effectiveCategoryId,
      note: note.trim(),
      scope: isTransferCat ? 'personal' : scope,
      partyId: isTransferCat ? undefined : partyId || undefined,
      reimbursed: !isTransferCat && scope === 'company' ? reimbursed : undefined,
      assetDetails,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl glass-modal p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-400/40 dark:bg-white/20 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              ویرایش سند ثبت‌شده
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تغییر مبلغ، حساب، تاریخ، سرفصل، طرف‌حساب یا حذف کامل سند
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

        {isLinkedTransfer && (
          <div className="mb-4 rounded-2xl glass-subtle border border-teal-500/30 p-3 flex items-start gap-2 text-xs text-teal-800 dark:text-teal-200 leading-relaxed">
            <ArrowLeftRight className="w-4 h-4 shrink-0 mt-0.5 text-teal-600 dark:text-[#b4f434]" />
            <span>
              این سند یک طرف از <strong>انتقال بین حساب‌های خودتان</strong> است. تغییر مبلغ یا تاریخ به‌طور خودکار در حساب مقابل هم اعمال می‌شود و با حذف آن هر دو طرف حذف خواهند شد.
            </span>
          </div>
        )}

        {transaction.smsRaw && (
          <div className="mb-4 rounded-xl glass-subtle p-3 text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
            <div className="font-bold text-slate-700 dark:text-slate-200 mb-1">متن پیامک / رسید اصلی:</div>
            {transaction.smsRaw}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Type Switcher */}
          {!isLinkedTransfer && (
            <div className="grid grid-cols-2 gap-1.5 p-1 glass-subtle rounded-2xl">
              <button
                type="button"
                onClick={() => setType('withdrawal')}
                className={`h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                  type === 'withdrawal'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>برداشت / هزینه</span>
              </button>
              <button
                type="button"
                onClick={() => setType('deposit')}
                className={`h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                  type === 'deposit'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>واریز / درآمد</span>
              </button>
            </div>
          )}

          {/* Amount & Bank */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                مبلغ ({displayCurrency === 'rial' ? 'ریال' : 'تومان'})
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={amountInput}
                onChange={(e) => {
                  const raw = toEnglishDigits(e.target.value).replace(/[^\d]/g, '');
                  setAmountInput(raw);
                }}
                placeholder="مثلاً 250000"
                className="w-full h-11 px-3.5 rounded-xl glass-input text-sm font-extrabold tabular-nums text-slate-900 dark:text-white"
                required
              />
              {amountToman > 0 && (
                <p className="text-[11px] text-teal-700 dark:text-[#b4f434] mt-1 tabular-nums">
                  معادل: {formatCurrency(amountToman, displayCurrency)}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                حساب بانکی / صندوق
              </label>
              <select
                value={bankId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setBankId(nextId);
                  const nextBank = banks.find((b) => b.id === nextId);
                  const nextAccs = getBankDistinctAccounts(nextBank);
                  setAccountNumber(nextAccs.length === 1 ? nextAccs[0].accountNumber : '');
                }}
                className="w-full h-11 px-3 rounded-xl glass-input text-xs font-bold text-slate-900 dark:text-white"
                required
              >
                {banks.map((b) => (
                  <option key={b.id} value={b.id} className="dark:bg-slate-900">
                    {b.name}
                    {b.cardLast4 ? ` (•••• ${b.cardLast4})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {bankSubAccounts.length >= 2 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                شماره حساب / زیرحساب ({selectedBankObj?.name})
              </label>
              <select
                value={resolvedAccountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="w-full h-11 px-3 rounded-xl glass-input text-xs font-mono font-bold text-slate-900 dark:text-white"
              >
                <option value="" className="dark:bg-slate-900">نامشخص / بدون تفکیک</option>
                {bankSubAccounts.map((acc) => (
                  <option key={acc.accountNumber} value={acc.accountNumber} className="dark:bg-slate-900">
                    {acc.accountNumber}
                    {acc.label ? ` (${acc.label})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Jalali Date & Time */}
          <JalaliDateInput
            label="تاریخ و ساعت سند (شمسی)"
            value={date}
            onChange={setDate}
            withTime
          />

          {/* Personal vs Company Scope */}
          {!isTransferCat && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                تفکیک حسابداری (شخصی / شرکتی)
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 glass-subtle rounded-xl">
                <button
                  type="button"
                  onClick={() => setScope('personal')}
                  className={`h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    scope === 'personal'
                      ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 font-extrabold'
                      : 'text-slate-600 dark:text-slate-300'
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
                      ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 font-extrabold'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>تنخواه / شرکتی</span>
                </button>
              </div>
              {scope === 'company' && (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={reimbursed}
                    onChange={(e) => setReimbursed(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>این سند تنخواه با شرکت تسویه شده است</span>
                </label>
              )}
            </div>
          )}

          {/* Party / Person selector */}
          {!isTransferCat && (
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
                  if (nextParty && categoryId === 'cat-other') {
                    setCategoryId('');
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
                <div className="mt-2 rounded-xl glass-subtle p-3 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newPartyName}
                      onChange={(e) => setNewPartyName(e.target.value)}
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
                      className="h-8 px-3 rounded-lg text-xs text-slate-600 dark:text-slate-300"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateInlineParty}
                      disabled={!newPartyName.trim()}
                      className="h-8 px-3 rounded-lg bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold disabled:opacity-40"
                    >
                      ذخیره شخص
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Category Picker */}
          {!isLinkedTransfer && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {selectedParty
                    ? 'سرفصل (اختیاری — برای تسویه/قرض انتخاب نکنید)'
                    : 'سرفصل / بابت'}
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
                    onClick={() => setShowAllCats((v) => !v)}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:underline"
                  >
                    {showAllCats ? 'دسته‌های مرتبط' : 'همه دسته‌ها'}
                  </button>
                </div>
              </div>

              {selectedParty && (
                <div className="mb-2.5 rounded-xl glass-subtle border border-teal-500/25 p-2.5 text-[11px] flex items-start gap-2 text-slate-700 dark:text-slate-200">
                  <Info className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434] shrink-0 mt-0.5" />
                  <span>
                    {isPartyOnlyRecording
                      ? `فقط در حساب «${selectedParty.name}» ثبت می‌شود و وارد سود و زیان ماهانه نمی‌گردد.`
                      : `هم در سرفصل «${selectedCatObj?.name}» و هم در گردش حساب «${selectedParty.name}» ثبت می‌شود.`}
                  </span>
                </div>
              )}

              {showNewCat && (
                <div className="mb-2.5 rounded-xl glass-subtle p-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="نام سرفصل جدید..."
                    className="flex-1 h-9 px-3 rounded-lg glass-input text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleCreateInlineCategory}
                    disabled={!newCatName.trim()}
                    className="h-9 px-3 rounded-lg bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-bold disabled:opacity-40"
                  >
                    افزودن
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 max-h-[200px] overflow-y-auto">
                {filteredCats.map((cat) => {
                  const active = categoryId === cat.id;
                  const isBalanceSheet =
                    cat.id === INTERNAL_TRANSFER_CAT_ID ||
                    cat.id === PARTY_SETTLEMENT_CAT_ID ||
                    cat.id === GOLD_INVEST_CAT_ID;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(active ? '' : cat.id)}
                      className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-right flex items-center justify-between gap-1 transition-all ${
                        active
                          ? 'glass-nav-active text-teal-900 dark:text-[#b4f434] font-bold'
                          : 'glass-subtle text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">
                        {cat.name}
                        {isBalanceSheet && !active && (
                          <span className="block text-[9px] text-slate-400">خارج از سود/زیان</span>
                        )}
                      </span>
                      {active && <Check className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {categoryId === GOLD_INVEST_CAT_ID && (
                <div className="mt-3">
                  <AssetDetailsFields
                    draft={assetDraft}
                    onChange={setAssetDraft}
                    totalAmountToman={amountToman}
                    side={isDeposit ? 'sell' : 'buy'}
                    displayCurrency={displayCurrency}
                    portfolioRates={portfolioRates}
                  />
                </div>
              )}
            </div>
          )}

          {/* Note */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              شرح / یادداشت سند
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً خرید ملزومات یا شماره فاکتور..."
              className="w-full h-11 px-3.5 rounded-xl glass-input text-sm text-slate-900 dark:text-white"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          {/* Save & Delete Actions */}
          <div className="pt-2 space-y-2.5">
            <button
              type="submit"
              className="w-full h-12 rounded-2xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-sm font-extrabold hover:opacity-95 transition-opacity"
            >
              ذخیره تغییرات سند
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full h-10 rounded-xl glass-subtle text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-500/10 flex items-center justify-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isLinkedTransfer ? 'حذف هر دو طرف این انتقال' : 'حذف این سند'}</span>
              </button>
            ) : (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                  {isLinkedTransfer
                    ? 'هر دو طرف این انتقال از بانک‌ها حذف شود؟'
                    : 'این سند به‌طور کامل حذف شود؟'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="h-8 px-3 rounded-lg glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    انصراف
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(transaction.id);
                      onClose();
                    }}
                    className="h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                  >
                    بله، حذف شود
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
