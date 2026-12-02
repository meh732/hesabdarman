import React, { useEffect, useState } from 'react';
import { Briefcase, User, X } from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  TransactionCategory,
  TransactionScope,
  TransactionType,
} from '../types';
import { getTodayIsoLocal, toEnglishDigits } from '../utils/jalali';
import { JalaliDateInput } from './JalaliDateInput';

interface ManualTransactionModalProps {
  open: boolean;
  banks: BankAccount[];
  categories: TransactionCategory[];
  displayCurrency: DisplayCurrency;
  defaultBankId?: string;
  onAdd: (payload: {
    bankId: string;
    type: TransactionType;
    amountToman: number;
    categoryId: string;
    scope: TransactionScope;
    note: string;
    date: string;
  }) => void;
  onClose: () => void;
}

export const ManualTransactionModal: React.FC<ManualTransactionModalProps> = ({
  open,
  banks,
  categories,
  displayCurrency,
  defaultBankId,
  onAdd,
  onClose,
}) => {
  const [type, setType] = useState<TransactionType>('withdrawal');
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [bankId, setBankId] = useState(defaultBankId || banks[0]?.id || '');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(getTodayIsoLocal());

  useEffect(() => {
    if (!open) return;
    setDate(getTodayIsoLocal());
    setBankId((prev) => {
      if (defaultBankId && banks.some((b) => b.id === defaultBankId)) {
        return defaultBankId;
      }
      if (prev && banks.some((b) => b.id === prev)) {
        return prev;
      }
      return banks[0]?.id || '';
    });
  }, [open, defaultBankId, banks]);

  if (!open) return null;

  const filteredCats = categories.filter(
    (c) => c.type === 'both' || c.type === (type === 'deposit' ? 'income' : 'expense')
  );

  const numericAmount = Number(toEnglishDigits(amountInput).replace(/[^0-9]/g, '')) || 0;
  const amountToman = displayCurrency === 'rial' ? Math.round(numericAmount / 10) : numericAmount;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankId || amountToman <= 0) return;
    const validCategoryId =
      filteredCats.find((c) => c.id === categoryId)?.id || filteredCats[0]?.id || categories[0]?.id;
    onAdd({
      bankId,
      type,
      amountToman,
      categoryId: validCategoryId,
      scope,
      note: note.trim(),
      date,
    });
    setAmountInput('');
    setNote('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">ثبت دستی تراکنش</h3>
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
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setType('withdrawal')}
              className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
                type === 'withdrawal'
                  ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              برداشت / هزینه
            </button>
            <button
              type="button"
              onClick={() => setType('deposit')}
              className={`h-10 rounded-lg text-xs font-semibold transition-colors ${
                type === 'deposit'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              واریز / درآمد
            </button>
          </div>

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
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                بابت (دسته‌بندی)
              </label>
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
              placeholder="توضیحات بیشتر..."
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={amountToman <= 0}
            className="w-full h-12 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-teal-700 disabled:opacity-40 transition-colors"
          >
            ثبت تراکنش
          </button>
        </form>
      </div>
    </div>
  );
};
