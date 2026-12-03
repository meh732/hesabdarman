import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Briefcase, Check, Plus, User, UserPlus, X } from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  TransactionCategory,
  TransactionScope,
  TransactionType,
} from '../types';
import { getTodayIsoLocal, toEnglishDigits } from '../utils/jalali';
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
  onAddCategory: (cat: Omit<TransactionCategory, 'id'>) => TransactionCategory;
  onAddParty: (party: Omit<PartyAccount, 'id'>) => PartyAccount;
  onAdd: (payload: {
    bankId: string;
    type: TransactionType;
    amountToman: number;
    categoryId: string;
    scope: TransactionScope;
    note: string;
    date: string;
    partyId?: string;
    partyName?: string;
  }) => void;
  onTransfer: (payload: {
    fromBankId: string;
    toBankId: string;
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
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [partyId, setPartyId] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(getTodayIsoLocal());

  // Inline new category form state
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  // Inline new party form state
  const [showNewParty, setShowNewParty] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setDate(getTodayIsoLocal());
    setPartyId('');
    setShowNewCat(false);
    setNewCatName('');
    setShowNewParty(false);
    setNewPartyName('');
    setNewPartyPhone('');

    const resolvedFrom =
      defaultBankId && banks.some((b) => b.id === defaultBankId)
        ? defaultBankId
        : banks[0]?.id || '';
    setBankId(resolvedFrom);
    const otherBank = banks.find((b) => b.id !== resolvedFrom);
    setToBankId(otherBank?.id || resolvedFrom);
  }, [open, initialMode, defaultBankId, banks]);

  if (!open) return null;

  const isTransfer = mode === 'transfer';
  const txType: TransactionType = mode === 'deposit' ? 'deposit' : 'withdrawal';
  const filteredCats = categories.filter(
    (c) => c.type === 'both' || c.type === (txType === 'deposit' ? 'income' : 'expense')
  );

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
    setNewPartyName('');
    setNewPartyPhone('');
    setShowNewParty(false);
  };

  const canSubmitTransfer =
    isTransfer && banks.length >= 2 && bankId && toBankId && bankId !== toBankId && amountToman > 0;
  const canSubmitStandard = !isTransfer && !!bankId && amountToman > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isTransfer) {
      if (!canSubmitTransfer) return;
      onTransfer({
        fromBankId: bankId,
        toBankId,
        amountToman,
        date,
        note: note.trim(),
      });
    } else {
      if (!canSubmitStandard) return;
      const validCategoryId =
        filteredCats.find((c) => c.id === categoryId)?.id || filteredCats[0]?.id || categories[0]?.id;
      const selectedParty = partyId ? parties.find((p) => p.id === partyId) : undefined;
      onAdd({
        bankId,
        type: txType,
        amountToman,
        categoryId: validCategoryId,
        scope,
        note: note.trim(),
        date,
        partyId: selectedParty?.id,
        partyName: selectedParty?.name,
      });
    }
    setAmountInput('');
    setNote('');
    setPartyId('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {isTransfer ? 'انتقال وجه بین بانک‌های خودم' : 'ثبت دستی تراکنش'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 3-way Type Switcher: Withdrawal / Deposit / Transfer */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('withdrawal')}
              className={`h-10 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors ${
                mode === 'withdrawal'
                  ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              برداشت / هزینه
            </button>
            <button
              type="button"
              onClick={() => setMode('deposit')}
              className={`h-10 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors ${
                mode === 'deposit'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              واریز / درآمد
            </button>
            <button
              type="button"
              onClick={() => setMode('transfer')}
              className={`h-10 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors flex items-center justify-center gap-1 ${
                mode === 'transfer'
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
              <span>بین بانک‌ها</span>
            </button>
          </div>

          {!isTransfer && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setScope('personal')}
                className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  scope === 'personal'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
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
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-500'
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
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              required
            />
          </div>

          {isTransfer ? (
            <div className="space-y-3">
              {banks.length < 2 ? (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                  برای جابجایی وجه بین حساب‌های خودتان باید حداقل دو بانک یا صندوق نقدی تعریف کرده باشید.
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
                          if (nextFrom === toBankId) {
                            const alt = banks.find((b) => b.id !== nextFrom);
                            if (alt) setToBankId(alt.id);
                          }
                        }}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
                      >
                        {banks.map((b) => (
                          <option key={b.id} value={b.id}>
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
                        onChange={(e) => setToBankId(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
                      >
                        {banks.map((b) => (
                          <option key={b.id} value={b.id} disabled={b.id === bankId}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800 px-3 py-2 text-[11px] text-teal-800 dark:text-teal-200 leading-relaxed">
                    موجودی بانک مبدا کاهش و موجودی بانک مقصد افزایش می‌یابد، اما این جابجایی در جمع «هزینه» یا «درآمد» ماهانه محاسبه نمی‌شود.
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    حساب / بانک
                  </label>
                  <select
                    value={bankId}
                    onChange={(e) => setBankId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      سرفصل / بابت
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewCat((v) => !v)}
                      className="text-[11px] font-bold text-teal-600 dark:text-teal-400 flex items-center gap-0.5 hover:underline"
                    >
                      <Plus className="w-3 h-3" />
                      <span>سرفصل جدید</span>
                    </button>
                  </div>
                  <select
                    value={filteredCats.some((c) => c.id === categoryId) ? categoryId : filteredCats[0]?.id}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    {filteredCats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {showNewCat && (
                <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/30 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-teal-800 dark:text-teal-200">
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
                      className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineCategory}
                      disabled={!newCatName.trim()}
                      className="h-9 px-3 rounded-lg bg-teal-600 text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1 shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>ثبت</span>
                    </button>
                  </div>
                </div>
              )}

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
                    className="text-[11px] font-bold text-teal-600 dark:text-teal-400 flex items-center gap-0.5 hover:underline"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>افزودن شخص جدید</span>
                  </button>
                </div>
                <select
                  value={partyId}
                  onChange={(e) => setPartyId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
                >
                  <option value="">بدون شخص خاص (عمومی)</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.phone ? ` (${p.phone})` : ''}
                    </option>
                  ))}
                </select>
                {partyId && (
                  <p className="text-[11px] text-teal-700 dark:text-teal-400 mt-1">
                    این {txType === 'withdrawal' ? 'پرداخت' : 'دریافت'} همزمان در حساب بانک و دفتر حساب شخص ثبت می‌شود.
                  </p>
                )}
              </div>

              {showNewParty && (
                <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/30 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-teal-800 dark:text-teal-200">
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
                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      inputMode="tel"
                      value={newPartyPhone}
                      onChange={(e) => setNewPartyPhone(e.target.value)}
                      placeholder="شماره تماس (اختیاری)"
                      className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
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
                      className="h-8 px-3.5 rounded-lg bg-teal-600 text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>ذخیره شخص</span>
                    </button>
                  </div>
                </div>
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
              placeholder={isTransfer ? 'مثلاً کارت به کارت جهت موجودی...' : 'توضیحات بیشتر...'}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={isTransfer ? !canSubmitTransfer : !canSubmitStandard}
            className="w-full h-12 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-teal-700 disabled:opacity-40 transition-colors"
          >
            {isTransfer ? 'ثبت انتقال بین بانک‌ها' : 'ثبت تراکنش'}
          </button>
        </form>
      </div>
    </div>
  );
};
