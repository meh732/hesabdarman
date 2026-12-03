import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  Check,
  Plus,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  Transaction,
  TransactionCategory,
  TransactionScope,
} from '../types';
import { formatCurrency, formatJalaliDateTime, toEnglishDigits } from '../utils/jalali';

interface CategorizeModalProps {
  transaction: Transaction | null;
  bank: BankAccount | undefined;
  banks: BankAccount[];
  categories: TransactionCategory[];
  parties: PartyAccount[];
  displayCurrency: DisplayCurrency;
  remainingCount: number;
  onAddCategory: (cat: Omit<TransactionCategory, 'id'>) => TransactionCategory;
  onAddParty: (party: Omit<PartyAccount, 'id'>) => PartyAccount;
  onSave: (
    txId: string,
    categoryId: string,
    note: string,
    scope: TransactionScope,
    partyId?: string,
    transferCounterpartyBankId?: string
  ) => void;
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
  onAddCategory,
  onAddParty,
  onSave,
  onClose,
}) => {
  const [selectedCatId, setSelectedCatId] = useState<string>('');
  const [note, setNote] = useState('');
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [partyId, setPartyId] = useState<string>('');
  const [transferTargetBankId, setTransferTargetBankId] = useState<string>('');
  const [showAllCats, setShowAllCats] = useState(false);

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const [showNewParty, setShowNewParty] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');

  useEffect(() => {
    if (transaction) {
      setSelectedCatId(transaction.categoryId || '');
      setNote(transaction.note || '');
      setScope(transaction.scope || 'personal');
      setPartyId(transaction.partyId || '');
      setTransferTargetBankId(transaction.transferCounterpartyBankId || '');
      setShowAllCats(false);
      setShowNewCat(false);
      setNewCatName('');
      setShowNewParty(false);
      setNewPartyName('');
      setNewPartyPhone('');
    }
  }, [transaction]);

  if (!transaction) return null;

  const isDeposit = transaction.type === 'deposit';
  const isTransferSelected = selectedCatId === 'cat-transfer';
  const otherBanks = banks.filter((b) => b.id !== transaction.bankId);
  const filteredCats = showAllCats
    ? categories
    : categories.filter((c) => c.type === 'both' || c.type === (isDeposit ? 'income' : 'expense'));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCatId) return;
    onSave(
      transaction.id,
      selectedCatId,
      note.trim(),
      isTransferSelected ? 'personal' : scope,
      isTransferSelected ? undefined : partyId || undefined,
      isTransferSelected ? transferTargetBankId || undefined : undefined
    );
  };

  const handleQuickTap = (catId: string) => {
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
    setNewPartyName('');
    setNewPartyPhone('');
    setShowNewParty(false);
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
          {!isTransferSelected && (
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
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                انتخاب سرفصل (بابت چی بوده)
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewCat((v) => !v)}
                  className="text-xs font-bold text-teal-600 dark:text-teal-400 flex items-center gap-0.5 hover:underline"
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
              <div className="mb-2.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/30 p-2.5 flex items-center gap-2">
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
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
                <button
                  type="button"
                  onClick={handleCreateInlineCategory}
                  disabled={!newCatName.trim()}
                  className="h-9 px-3 rounded-lg bg-teal-600 text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1 shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>افزودن</span>
                </button>
              </div>
            )}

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

          {/* Internal Transfer Counterparty vs Person / Party Assignment */}
          {isTransferSelected ? (
            <div className="rounded-2xl border border-teal-200/80 dark:border-teal-800/70 bg-teal-50/60 dark:bg-teal-950/30 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-teal-800 dark:text-teal-200">
                <ArrowLeftRight className="w-4 h-4 shrink-0" />
                <span>انتقال بین حساب‌های خودم (بدون تاثیر در هزینه و درآمد)</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                این تراکنش فقط موجودی بانک را جابه‌جا می‌کند و در گزارش هزینه یا درآمد ماهانه محاسبه نمی‌شود.
              </p>

              {!transaction.transferGroupId && otherBanks.length > 0 && (
                <div className="pt-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    ثبت خودکار طرف مقابل در بانک دیگر (اختیاری)
                  </label>
                  <select
                    value={transferTargetBankId}
                    onChange={(e) => setTransferTargetBankId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
                  >
                    <option value="">فقط علامت‌گذاری همین تراکنش (بدون ثبت در حساب دیگر)</option>
                    {otherBanks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {isDeposit ? `مبدأ برداشت: ${b.name}` : `مقصد واریز: ${b.name}`}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-teal-700 dark:text-teal-400 mt-1">
                    اگر بانک دوم پیامک/نوتیف نفرستاده، با انتخاب آن طرف مقابل هم خودکار ثبت می‌شود.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <>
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
                    className="text-xs font-bold text-teal-600 dark:text-teal-400 flex items-center gap-0.5 hover:underline"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>شخص جدید</span>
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
                    این {isDeposit ? 'واریز' : 'پرداخت'} در دفتر حساب این شخص نیز لحاظ می‌شود.
                  </p>
                )}
              </div>

              {showNewParty && (
                <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/30 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-teal-800 dark:text-teal-200">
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
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              توضیح کوتاه (اختیاری)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً خرید نان و لبنیات یا تسویه حساب با..."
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
