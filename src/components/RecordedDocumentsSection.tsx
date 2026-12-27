import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  ChevronDown,
  Download,
  FileText,
  Filter,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  Transaction,
  TransactionCategory,
  TransactionScope,
  TransactionSource,
} from '../types';
import {
  classifyTransaction,
  INTERNAL_TRANSFER_CAT_ID,
} from '../utils/accounting';
import {
  formatCurrency,
  formatJalaliDateTime,
  formatJalaliNumeric,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/jalali';
import { downloadTextFile } from '../utils/notifications';

interface RecordedDocumentsSectionProps {
  banks: BankAccount[];
  transactions: Transaction[];
  categories: TransactionCategory[];
  parties: PartyAccount[];
  displayCurrency: DisplayCurrency;
  reportRangeStart: string; // YYYY-MM-DD
  reportRangeEnd: string; // YYYY-MM-DD
  reportRangeLabel: string;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (txId: string) => void;
  onOpenNewTransaction?: () => void;
}

type TypeFilter = 'all' | 'deposit' | 'withdrawal' | 'transfer' | 'pending';
type SortOption = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';

const SOURCE_LABELS: Record<TransactionSource, string> = {
  manual: 'دستی',
  sms: 'پیامک',
  voice: 'صوتی',
  receipt: 'رسید',
  ios_shortcut: 'آیفون',
  trade: 'فاکتور',
  portfolio: 'طلا و ارز',
  settlement: 'تسویه',
};

const PAGE_SIZE = 40;

export const RecordedDocumentsSection: React.FC<RecordedDocumentsSectionProps> = ({
  banks,
  transactions,
  categories,
  parties,
  displayCurrency,
  reportRangeStart,
  reportRangeEnd,
  reportRangeLabel,
  onEditTransaction,
  onDeleteTransaction,
  onOpenNewTransaction,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [dateScope, setDateScope] = useState<'all' | 'period'>('all');
  const [bankFilter, setBankFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | TransactionScope>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [partyFilter, setPartyFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [showFilters, setShowFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const bankMap = useMemo(() => new Map(banks.map((b) => [b.id, b])), [banks]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const activeFilterCount =
    (bankFilter !== 'all' ? 1 : 0) +
    (scopeFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (partyFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = toEnglishDigits(q).replace(/[^\d]/g, '');

    return transactions
      .filter((tx) => {
        if (dateScope === 'period') {
          const d = tx.date.slice(0, 10);
          if (d < reportRangeStart || d > reportRangeEnd) return false;
        }
        if (bankFilter !== 'all' && tx.bankId !== bankFilter) return false;
        if (scopeFilter !== 'all' && tx.scope !== scopeFilter) return false;
        if (partyFilter !== 'all' && tx.partyId !== partyFilter) return false;
        if (categoryFilter === 'pending' && tx.categoryId !== null) return false;
        if (
          categoryFilter !== 'all' &&
          categoryFilter !== 'pending' &&
          tx.categoryId !== categoryFilter
        ) {
          return false;
        }

        const isTransfer = Boolean(tx.isInternalTransfer || tx.categoryId === INTERNAL_TRANSFER_CAT_ID);
        if (typeFilter === 'deposit' && (tx.type !== 'deposit' || isTransfer)) return false;
        if (typeFilter === 'withdrawal' && (tx.type !== 'withdrawal' || isTransfer)) return false;
        if (typeFilter === 'transfer' && !isTransfer) return false;
        if (typeFilter === 'pending' && tx.categoryId !== null) return false;

        if (!q) return true;
        const bankName = bankMap.get(tx.bankId)?.name || '';
        const catName = tx.categoryId ? categoryMap.get(tx.categoryId)?.name || '' : 'منتظر تعیین بابت';
        const haystack = [
          tx.note,
          tx.partyName || '',
          bankName,
          catName,
          tx.smsSender || '',
          tx.smsRaw || '',
          SOURCE_LABELS[tx.source] || '',
        ]
          .join(' ')
          .toLowerCase();

        if (haystack.includes(q)) return true;
        if (qDigits && String(tx.amount).includes(qDigits)) return true;
        return false;
      })
      .sort((a, b) => {
        if (sortBy === 'oldest') return a.date.localeCompare(b.date);
        if (sortBy === 'amount_desc') return b.amount - a.amount;
        if (sortBy === 'amount_asc') return a.amount - b.amount;
        return b.date.localeCompare(a.date);
      });
  }, [
    transactions,
    dateScope,
    reportRangeStart,
    reportRangeEnd,
    bankFilter,
    scopeFilter,
    partyFilter,
    categoryFilter,
    typeFilter,
    searchQuery,
    sortBy,
    bankMap,
    categoryMap,
  ]);

  const totals = useMemo(() => {
    let deposit = 0;
    let withdrawal = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === 'deposit') deposit += tx.amount;
      else withdrawal += tx.amount;
    }
    return {
      count: filteredTransactions.length,
      deposit,
      withdrawal,
      net: deposit - withdrawal,
    };
  }, [filteredTransactions]);

  const visibleItems = filteredTransactions.slice(0, visibleCount);
  const hasMore = filteredTransactions.length > visibleCount;

  const resetFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
    setBankFilter('all');
    setScopeFilter('all');
    setCategoryFilter('all');
    setPartyFilter('all');
    setSortBy('newest');
    setDateScope('all');
    setVisibleCount(PAGE_SIZE);
  };

  const handleExportCsv = () => {
    const header = [
      'تاریخ',
      'حساب بانکی',
      'نوع',
      'طبقه‌بندی',
      'مبلغ (تومان)',
      'سرفصل',
      'طرف‌حساب',
      'شخصی/شرکتی',
      'منبع',
      'شرح',
    ].join(',');
    const rows = filteredTransactions.map((t) => {
      const bankName = bankMap.get(t.bankId)?.name || '';
      const catName =
        t.categoryId === null ? 'منتظر تعیین بابت' : categoryMap.get(t.categoryId)?.name || '';
      const cls = classifyTransaction(t);
      const clsFa =
        cls === 'transfer'
          ? 'انتقال داخلی'
          : cls === 'party_settlement'
          ? 'تسویه شخص'
          : cls === 'asset_conversion'
          ? 'تبدیل دارایی'
          : cls === 'loan'
          ? 'وام / تسهیلات'
          : cls === 'uncategorized'
          ? 'نامشخص'
          : t.type === 'deposit'
          ? 'درآمد'
          : 'هزینه';
      return [
        formatJalaliNumeric(t.date),
        `"${bankName.replace(/"/g, '""')}"`,
        t.type === 'deposit' ? 'واریز' : 'برداشت',
        `"${clsFa}"`,
        t.amount,
        `"${catName.replace(/"/g, '""')}"`,
        `"${(t.partyName || '').replace(/"/g, '""')}"`,
        t.scope === 'company' ? 'شرکتی' : 'شخصی',
        `"${SOURCE_LABELS[t.source] || t.source}"`,
        `"${(t.note || '').replace(/"/g, '""')}"`,
      ].join(',');
    });
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    downloadTextFile('asnad-sabt-shode.csv', csv, 'text/csv;charset=utf-8;');
  };

  return (
    <div className="space-y-4">
      {/* Header & Search Card */}
      <div className="rounded-3xl glass-panel p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              دفتر اسناد ثبت‌شده
            </h3>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              ({toPersianDigits(totals.count)} سند)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenNewTransaction && (
              <button
                type="button"
                onClick={onOpenNewTransaction}
                className="h-9 px-3.5 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold flex items-center gap-1.5 hover:opacity-95 transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>سند جدید</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredTransactions.length === 0}
              className="h-9 px-3 rounded-xl glass-subtle text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>خروجی اکسل</span>
            </button>
          </div>
        </div>

        {/* Date Scope Toggle & Search */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="جستجو در شرح، مبلغ، نام طرف‌حساب، بانک یا سرفصل..."
              className="w-full h-11 pr-10 pl-9 rounded-2xl glass-input text-xs text-slate-900 dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="پاک کردن جستجو"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 glass-subtle rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setDateScope('all');
                setVisibleCount(PAGE_SIZE);
              }}
              className={`h-9 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                dateScope === 'all'
                  ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              همه تاریخ‌ها
            </button>
            <button
              type="button"
              onClick={() => {
                setDateScope('period');
                setVisibleCount(PAGE_SIZE);
              }}
              className={`h-9 px-3 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                dateScope === 'period'
                  ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              بازه: {reportRangeLabel}
            </button>
          </div>
        </div>

        {/* Quick Type Filters + Advanced Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'همه' },
                { id: 'withdrawal', label: 'برداشت' },
                { id: 'deposit', label: 'واریز' },
                { id: 'transfer', label: 'انتقال داخلی' },
                { id: 'pending', label: 'در انتظار بابت' },
              ] as Array<{ id: TypeFilter; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTypeFilter(item.id);
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`h-8 px-3 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap ${
                  typeFilter === item.id
                    ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                    : 'glass-subtle text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="h-8 px-3 rounded-xl glass-subtle text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
          >
            <Filter className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434]" />
            <span>
              فیلتر پیشرفته
              {activeFilterCount > 0 ? ` (${toPersianDigits(activeFilterCount)})` : ''}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${showFilters ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* Collapsible Advanced Filters */}
        {showFilters && (
          <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <select
              value={bankFilter}
              onChange={(e) => setBankFilter(e.target.value)}
              className="h-10 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="all" className="dark:bg-slate-900">همه بانک‌ها</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id} className="dark:bg-slate-900">
                  {b.name}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="all" className="dark:bg-slate-900">همه سرفصل‌ها</option>
              <option value="pending" className="dark:bg-slate-900">منتظر تعیین بابت</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id} className="dark:bg-slate-900">
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={partyFilter}
              onChange={(e) => setPartyFilter(e.target.value)}
              className="h-10 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="all" className="dark:bg-slate-900">همه طرف‌حساب‌ها</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id} className="dark:bg-slate-900">
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as 'all' | TransactionScope)}
              className="h-10 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="all" className="dark:bg-slate-900">شخصی و شرکتی</option>
              <option value="personal" className="dark:bg-slate-900">فقط جیب شخصی</option>
              <option value="company" className="dark:bg-slate-900">فقط تنخواه شرکتی</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-10 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
            >
              <option value="newest" className="dark:bg-slate-900">جدیدترین</option>
              <option value="oldest" className="dark:bg-slate-900">قدیمی‌ترین</option>
              <option value="amount_desc" className="dark:bg-slate-900">بیشترین مبلغ</option>
              <option value="amount_asc" className="dark:bg-slate-900">کمترین مبلغ</option>
            </select>

            {(activeFilterCount > 0 || searchQuery || typeFilter !== 'all' || dateScope !== 'all') && (
              <button
                type="button"
                onClick={resetFilters}
                className="sm:col-span-2 lg:col-span-5 h-9 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                پاک کردن همه فیلترها
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live Totals Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-2xl glass-card p-3.5 text-center sm:text-right">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">تعداد اسناد</div>
          <div className="text-base font-extrabold tabular-nums text-slate-900 dark:text-white mt-0.5">
            {toPersianDigits(totals.count)}
          </div>
        </div>
        <div className="rounded-2xl glass-card p-3.5 text-center sm:text-right">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">جمع واریزها</div>
          <div className="text-sm sm:text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
            {formatCurrency(totals.deposit, displayCurrency)}
          </div>
        </div>
        <div className="rounded-2xl glass-card p-3.5 text-center sm:text-right">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">جمع برداشت‌ها</div>
          <div className="text-sm sm:text-base font-extrabold tabular-nums text-rose-700 dark:text-rose-400 mt-0.5">
            {formatCurrency(totals.withdrawal, displayCurrency)}
          </div>
        </div>
        <div className="rounded-2xl glass-card p-3.5 text-center sm:text-right">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">خالص گردش</div>
          <div
            className={`text-sm sm:text-base font-extrabold tabular-nums mt-0.5 ${
              totals.net >= 0
                ? 'text-teal-700 dark:text-[#b4f434]'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {totals.net >= 0 ? '+' : ''}
            {formatCurrency(totals.net, displayCurrency)}
          </div>
        </div>
      </div>

      {/* Documents List */}
      {visibleItems.length === 0 ? (
        <div className="rounded-3xl glass-card p-10 text-center space-y-2.5">
          <FileText className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            هیچ سندی با این فیلترها پیدا نشد
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            فیلتر جستجو یا تاریخ را تغییر دهید یا سند جدیدی ثبت کنید.
          </p>
          {(activeFilterCount > 0 || searchQuery || typeFilter !== 'all' || dateScope !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1 h-9 px-4 rounded-xl glass-subtle text-xs font-bold text-teal-700 dark:text-[#b4f434]"
            >
              نمایش همه اسناد
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-3xl glass-card overflow-hidden divide-y divide-slate-900/8 dark:divide-white/10">
          {visibleItems.map((tx) => {
            const bank = bankMap.get(tx.bankId);
            const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
            const isTransfer = Boolean(tx.isInternalTransfer || tx.categoryId === INTERNAL_TRANSFER_CAT_ID);
            const isPending = tx.categoryId === null;
            const isDeposit = tx.type === 'deposit';
            const isConfirming = confirmDeleteId === tx.id;

            const title =
              tx.note?.trim() ||
              (isPending ? 'منتظر تعیین بابت' : cat?.name) ||
              tx.partyName ||
              (isDeposit ? 'واریز بانکی' : 'برداشت بانکی');

            return (
              <div
                key={tx.id}
                className="p-3.5 sm:p-4 hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03] transition-colors space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${
                        isTransfer
                          ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                          : isPending
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : isDeposit
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-[#b4f434]'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {isTransfer ? (
                        <ArrowLeftRight className="w-4 h-4" />
                      ) : isDeposit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-white break-words">
                          {title}
                        </span>
                        {tx.scope === 'company' && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                            <Briefcase className="w-3 h-3" />
                            <span>شرکتی{tx.reimbursed ? ' (تسویه)' : ''}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{formatJalaliDateTime(tx.date)}</span>
                        <span>·</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {bank?.name || 'حساب بانکی'}
                        </span>
                        {!isPending && cat && (
                          <>
                            <span>·</span>
                            <span>{cat.name}</span>
                          </>
                        )}
                        {tx.partyName && (
                          <>
                            <span>·</span>
                            <span className="text-teal-700 dark:text-[#b4f434] font-semibold">
                              {tx.partyName}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span>{SOURCE_LABELS[tx.source] || tx.source}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-left shrink-0">
                    <div
                      className={`text-sm sm:text-base font-extrabold tabular-nums whitespace-nowrap ${
                        isTransfer
                          ? 'text-teal-700 dark:text-teal-300'
                          : isDeposit
                          ? 'text-emerald-700 dark:text-[#b4f434]'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isTransfer ? '' : isDeposit ? '+' : '-'}
                      {formatCurrency(tx.amount, displayCurrency)}
                    </div>
                  </div>
                </div>

                {/* Actions Row */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
                  {isConfirming ? (
                    <div className="flex items-center gap-2 rounded-xl bg-rose-500/15 border border-rose-500/30 px-2.5 py-1.5">
                      <span className="text-[11px] font-semibold text-rose-800 dark:text-rose-200">
                        {tx.transferGroupId ? 'هر دو طرف انتقال حذف شوند؟' : 'حذف شود؟'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-7 px-2.5 rounded-lg glass-subtle text-[11px] font-bold text-slate-700 dark:text-slate-200"
                      >
                        لغو
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteTransaction(tx.id);
                          setConfirmDeleteId(null);
                        }}
                        className="h-7 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700"
                      >
                        بله، حذف
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditTransaction(tx)}
                        className="h-8 px-3 rounded-xl glass-subtle text-[11px] font-bold text-teal-800 dark:text-[#b4f434] hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>ویرایش</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(tx.id)}
                        className="h-8 px-3 rounded-xl glass-subtle text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-1.5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div className="text-center pt-1">
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            className="h-10 px-5 rounded-2xl glass-subtle text-xs font-extrabold text-slate-800 dark:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            نمایش {toPersianDigits(Math.min(PAGE_SIZE, filteredTransactions.length - visibleCount))} سند بعدی (از {toPersianDigits(filteredTransactions.length - visibleCount)} باقیمانده)
          </button>
        </div>
      )}
    </div>
  );
};
