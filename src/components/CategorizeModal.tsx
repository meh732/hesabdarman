import React, { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Briefcase, Check, User, X } from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  Transaction,
  TransactionCategory,
  TransactionScope,
} from '../types';
import { formatCurrency, formatJalaliDateTime } from '../utils/jalali';

interface CategorizeModalProps {
  transaction: Transaction | null;
  bank: BankAccount | undefined;
  categories: TransactionCategory[];
  displayCurrency: DisplayCurrency;
  remainingCount: number;
  onSave: (txId: string, categoryId: string, note: string, scope: TransactionScope) => void;
  onClose: () => void;
}

export const CategorizeModal: React.FC<CategorizeModalProps> = ({
  transaction,
  bank,
  categories,
  displayCurrency,
  remainingCount,
  onSave,
  onClose,
}) => {
  const [selectedCatId, setSelectedCatId] = useState<string>('');
  const [note, setNote] = useState('');
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [showAllCats, setShowAllCats] = useState(false);

  useEffect(() => {
    if (transaction) {
      setSelectedCatId(transaction.categoryId || '');
      setNote(transaction.note || '');
      setScope(transaction.scope || 'personal');
      setShowAllCats(false);
    }
  }, [transaction]);

  if (!transaction) return null;

  const isDeposit = transaction.type === 'deposit';
  const filteredCats = showAllCats
    ? categories
    : categories.filter((c) => c.type === 'both' || c.type === (isDeposit ? 'income' : 'expense'));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCatId) return;
    onSave(transaction.id, selectedCatId, note.trim(), scope);
  };

  const handleQuickTap = (catId: string) => {
    setSelectedCatId(catId);
    if (catId === 'cat-company-petty' || catId === 'cat-biz-buy' || catId === 'cat-biz-sell') {
      setScope('company');
    }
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
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              این {isDeposit ? 'واریز' : 'برداشت'} بابت چی بوده؟
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {bank?.name || 'حساب بانکی'} · {formatJalaliDateTime(transaction.date)}
              {remainingCount > 1 ? ` · ${remainingCount} مورد در صف` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Amount highlight */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-4 mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                isDeposit
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-400'
              }`}
            >
              {isDeposit ? <ArrowDownLeft className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {isDeposit ? 'مبلغ واریز شده' : 'مبلغ برداشت شده'}
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatCurrency(transaction.amount, displayCurrency)}
              </div>
            </div>
          </div>
          {transaction.smsSender && (
            <div className="text-left text-xs text-slate-500 dark:text-slate-400">
              <span>فرستنده</span>
              <span dir="ltr" className="block font-medium text-slate-700 dark:text-slate-300">
                {transaction.smsSender}
              </span>
            </div>
          )}
        </div>

        {transaction.smsRaw && (
          <div className="mb-4 rounded-xl bg-slate-100/70 dark:bg-slate-800/40 p-3 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
            {transaction.smsRaw}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Personal vs Company Petty Cash Switcher */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
              تفکیک حسابداری (جیب شخصی یا تنخواه شرکتی)
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setScope('personal')}
                className={`h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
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
                className={`h-10 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  scope === 'company'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>تنخواه / شرکتی</span>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                انتخاب موضوع (بابت چی بوده)
              </label>
              <button
                type="button"
                onClick={() => setShowAllCats(!showAllCats)}
                className="text-xs text-teal-600 dark:text-teal-400 hover:underline"
              >
                {showAllCats ? 'نمایش دسته‌های مرتبط' : 'نمایش همه دسته‌ها'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {filteredCats.map((cat) => {
                const active = selectedCatId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleQuickTap(cat.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium text-right flex items-center justify-between transition-all ${
                      active
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-100 ring-1 ring-teal-600'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    {active && <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              توضیح کوتاه (اختیاری)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً خرید نان و لبنیات یا ناهار جلسه شرکت..."
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <button
            type="submit"
            disabled={!selectedCatId}
            className="w-full h-12 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            ثبت و ذخیره در حسابداری
          </button>
        </form>
      </div>
    </div>
  );
};
