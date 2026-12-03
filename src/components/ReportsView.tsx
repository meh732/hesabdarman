import React, { useMemo, useState } from 'react';
import { Briefcase, ChevronLeft, ChevronRight, Download, FileText, Filter } from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  TradeRecord,
  Transaction,
  TransactionCategory,
  TransactionScope,
} from '../types';
import {
  formatCurrency,
  formatJalaliDate,
  formatJalaliNumeric,
  getCurrentJalali,
  getJalaliMonthDays,
  isoToJalali,
  JALALI_MONTHS,
  JALALI_MONTHS_SHORT,
  jalaliToIsoDate,
  toPersianDigits,
} from '../utils/jalali';
import { downloadTextFile } from '../utils/notifications';

interface ReportsViewProps {
  banks: BankAccount[];
  transactions: Transaction[];
  categories: TransactionCategory[];
  trades: TradeRecord[];
  displayCurrency: DisplayCurrency;
  onOpenStatementModal: (
    mode: 'report' | 'accountant',
    txList: Transaction[],
    periodLabel: string,
    bankId?: string
  ) => void;
}

type ReportMode = 'monthly' | 'custom' | 'yearly';

const DONUT_COLORS = ['#0D9488', '#0F172A', '#E11D48', '#D97706', '#0284C7', '#64748B'];

export const ReportsView: React.FC<ReportsViewProps> = ({
  banks,
  transactions,
  categories,
  trades,
  displayCurrency,
  onOpenStatementModal,
}) => {
  const currentJ = getCurrentJalali();
  const [mode, setMode] = useState<ReportMode>('monthly');
  const [selectedBankId, setSelectedBankId] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | TransactionScope>('all');
  const [activeSliceIdx, setActiveSliceIdx] = useState<number | null>(null);

  const [selectedYear, setSelectedYear] = useState<number>(currentJ.jy);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentJ.jm);

  const [startJ, setStartJ] = useState({ jy: currentJ.jy, jm: currentJ.jm, jd: 1 });
  const [endJ, setEndJ] = useState({ jy: currentJ.jy, jm: currentJ.jm, jd: currentJ.jd });

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentJ.jy - 1, currentJ.jy, currentJ.jy + 1]);
    transactions.forEach((t) => years.add(isoToJalali(t.date).jy));
    return Array.from(years).sort((a, b) => b - a);
  }, [transactions, currentJ.jy]);

  const stepMonth = (delta: number) => {
    let m = selectedMonth + delta;
    let y = selectedYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setSelectedMonth(m);
    setSelectedYear(y);
    setActiveSliceIdx(null);
  };

  const dateRange = useMemo(() => {
    if (mode === 'monthly') {
      const startIso = jalaliToIsoDate(selectedYear, selectedMonth, 1);
      const days = getJalaliMonthDays(selectedYear, selectedMonth);
      const endIso = jalaliToIsoDate(selectedYear, selectedMonth, days);
      return {
        startIso,
        endIso,
        label: `${JALALI_MONTHS[selectedMonth - 1]} ${toPersianDigits(selectedYear)}`,
      };
    }
    if (mode === 'yearly') {
      const startIso = jalaliToIsoDate(selectedYear, 1, 1);
      const daysInEsfand = getJalaliMonthDays(selectedYear, 12);
      const endIso = jalaliToIsoDate(selectedYear, 12, daysInEsfand);
      return {
        startIso,
        endIso,
        label: `سال ${toPersianDigits(selectedYear)}`,
      };
    }
    const sIso = jalaliToIsoDate(
      startJ.jy,
      startJ.jm,
      Math.min(startJ.jd, getJalaliMonthDays(startJ.jy, startJ.jm))
    );
    const eIso = jalaliToIsoDate(
      endJ.jy,
      endJ.jm,
      Math.min(endJ.jd, getJalaliMonthDays(endJ.jy, endJ.jm))
    );
    const startIso = sIso <= eIso ? sIso : eIso;
    const endIso = sIso <= eIso ? eIso : sIso;
    return {
      startIso,
      endIso,
      label: `از ${formatJalaliDate(startIso)} تا ${formatJalaliDate(endIso)}`,
    };
  }, [mode, selectedYear, selectedMonth, startJ, endJ]);

  const filteredTx = useMemo(() => {
    return transactions
      .filter((t) => {
        const d = t.date.slice(0, 10);
        const inRange = d >= dateRange.startIso && d <= dateRange.endIso;
        const inBank = selectedBankId === 'all' || t.bankId === selectedBankId;
        const inScope = scopeFilter === 'all' || (t.scope || 'personal') === scopeFilter;
        return inRange && inBank && inScope;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, dateRange, selectedBankId, scopeFilter]);

  const filteredTrades = useMemo(() => {
    return trades.filter((tr) => {
      const d = tr.date.slice(0, 10);
      const inRange = d >= dateRange.startIso && d <= dateRange.endIso;
      const inBank = selectedBankId === 'all' || tr.bankId === selectedBankId;
      return inRange && inBank;
    });
  }, [trades, dateRange, selectedBankId]);

  const isInternalTransferTx = (t: Transaction) =>
    Boolean(t.isInternalTransfer || t.categoryId === 'cat-transfer');

  const nonTransferTx = useMemo(
    () => filteredTx.filter((t) => !isInternalTransferTx(t)),
    [filteredTx]
  );

  const internalTransferCount = filteredTx.length - nonTransferTx.length;

  const summary = useMemo(() => {
    const income = nonTransferTx
      .filter((t) => t.type === 'deposit')
      .reduce((s, t) => s + t.amount, 0);
    const expense = nonTransferTx
      .filter((t) => t.type === 'withdrawal')
      .reduce((s, t) => s + t.amount, 0);
    const businessProfit = filteredTrades
      .filter((tr) => tr.type === 'sale')
      .reduce((s, tr) => s + tr.grossProfit, 0);
    const uncategorizedCount = filteredTx.filter((t) => t.categoryId === null).length;
    return {
      income,
      expense,
      net: income - expense,
      businessProfit,
      uncategorizedCount,
    };
  }, [nonTransferTx, filteredTx, filteredTrades]);

  const categoryBreakdown = useMemo(() => {
    const expenseMap = new Map<string, number>();
    const incomeMap = new Map<string, number>();

    nonTransferTx.forEach((t) => {
      const key = t.categoryId || '__uncategorized__';
      if (t.type === 'withdrawal') {
        expenseMap.set(key, (expenseMap.get(key) || 0) + t.amount);
      } else {
        incomeMap.set(key, (incomeMap.get(key) || 0) + t.amount);
      }
    });

    const mapToRows = (map: Map<string, number>, total: number) =>
      Array.from(map.entries())
        .map(([catId, amount]) => ({
          catId,
          name:
            catId === '__uncategorized__'
              ? 'تعیین‌نشده (منتظر بابت)'
              : categories.find((c) => c.id === catId)?.name || 'سایر',
          amount,
          percent: total > 0 ? Math.round((amount / total) * 100) : 0,
        }))
        .sort((a, b) => b.amount - a.amount);

    return {
      expenses: mapToRows(expenseMap, summary.expense),
      incomes: mapToRows(incomeMap, summary.income),
    };
  }, [nonTransferTx, categories, summary.expense, summary.income]);

  const donutSegments = useMemo(() => {
    const rows = categoryBreakdown.expenses.slice(0, 6);
    const total = rows.reduce((s, r) => s + r.amount, 0);
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    return rows.map((row, idx) => {
      const fraction = total > 0 ? row.amount / total : 0;
      const length = fraction * circumference;
      const seg = {
        ...row,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
        dashArray: `${Math.max(0, length - 2)} ${circumference}`,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [categoryBreakdown.expenses]);

  const chartSeries = useMemo(() => {
    if (mode === 'yearly') {
      const months = Array.from({ length: 12 }, (_, idx) => ({
        label: JALALI_MONTHS_SHORT[idx],
        income: 0,
        expense: 0,
      }));
      nonTransferTx.forEach((t) => {
        const j = isoToJalali(t.date);
        if (j.jy === selectedYear && j.jm >= 1 && j.jm <= 12) {
          if (t.type === 'deposit') months[j.jm - 1].income += t.amount;
          else months[j.jm - 1].expense += t.amount;
        }
      });
      return months;
    }

    const dayMap = new Map<string, { label: string; income: number; expense: number }>();
    [...nonTransferTx]
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((t) => {
        const key = t.date.slice(0, 10);
        const j = isoToJalali(t.date);
        const label = toPersianDigits(`${j.jm}/${j.jd}`);
        const entry = dayMap.get(key) || { label, income: 0, expense: 0 };
        if (t.type === 'deposit') entry.income += t.amount;
        else entry.expense += t.amount;
        dayMap.set(key, entry);
      });
    return Array.from(dayMap.values()).slice(-12);
  }, [mode, nonTransferTx, selectedYear]);

  const maxChartVal = Math.max(1, ...chartSeries.flatMap((d) => [d.income, d.expense]));

  const handleExportCsv = () => {
    const header = ['تاریخ', 'بانک', 'نوع', 'مبلغ (تومان)', 'دسته‌بندی', 'شرح', 'منبع'].join(',');
    const rows = filteredTx.map((t) => {
      const bankName = banks.find((b) => b.id === t.bankId)?.name || '';
      const catName =
        t.categoryId === null
          ? 'تعیین‌نشده'
          : categories.find((c) => c.id === t.categoryId)?.name || 'سایر';
      const typeLabel = t.type === 'deposit' ? 'واریز' : 'برداشت';
      const safeNote = `"${(t.note || '').replace(/"/g, '""')}"`;
      return [
        formatJalaliNumeric(t.date),
        `"${bankName}"`,
        typeLabel,
        t.amount,
        `"${catName}"`,
        safeNote,
        t.source,
      ].join(',');
    });
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    downloadTextFile(
      `gozaresh-${dateRange.startIso}-to-${dateRange.endIso}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  };

  const activeDonut =
    activeSliceIdx !== null && donutSegments[activeSliceIdx]
      ? donutSegments[activeSliceIdx]
      : null;

  return (
    <div className="space-y-6">
      {/* Period Selector & Filters */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl">
            {[
              { id: 'monthly', label: 'ماهانه' },
              { id: 'custom', label: 'بازه سفارشی' },
              { id: 'yearly', label: 'سالانه' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id as ReportMode);
                  setActiveSliceIdx(null);
                }}
                className={`h-9 px-4 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  mode === item.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'personal', label: 'شخصی' },
                  { id: 'company', label: 'شرکتی' },
                ] as { id: 'all' | TransactionScope; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setScopeFilter(s.id)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition-all ${
                    scopeFilter === s.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <Filter className="w-4 h-4 text-slate-400" />
              <select
                value={selectedBankId}
                onChange={(e) => setSelectedBankId(e.target.value)}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
              >
                <option value="all">همه بانک‌ها و صندوق</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenStatementModal(
                  'report',
                  filteredTx,
                  dateRange.label,
                  selectedBankId !== 'all' ? selectedBankId : undefined
                )
              }
              className="h-9 px-3.5 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>خروجی پی‌دی‌اف و ارسال</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenStatementModal(
                  'accountant',
                  filteredTx,
                  dateRange.label,
                  selectedBankId !== 'all' ? selectedBankId : undefined
                )
              }
              className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold hover:bg-slate-800 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap"
            >
              <Briefcase className="w-3.5 h-3.5 text-teal-400" />
              <span>ارسال برای حسابدار شرکت</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>اکسل</span>
            </button>
          </div>
        </div>

        {/* One-Tap Month Stepper */}
        {mode === 'monthly' && (
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
            >
              <ChevronRight className="w-4 h-4" />
              <span>ماه قبل</span>
            </button>

            <div className="flex items-center gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs font-bold"
              >
                {JALALI_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs font-bold tabular-nums"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {toPersianDigits(y)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => stepMonth(1)}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
            >
              <span>ماه بعد</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        )}

        {mode === 'yearly' && (
          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              انتخاب سال شمسی:
            </span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs font-bold tabular-nums"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {toPersianDigits(y)}
                </option>
              ))}
            </select>
          </div>
        )}

        {mode === 'custom' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 w-16">
                از تاریخ:
              </span>
              <select
                value={startJ.jd}
                onChange={(e) => setStartJ({ ...startJ, jd: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              >
                {Array.from(
                  { length: getJalaliMonthDays(startJ.jy, startJ.jm) },
                  (_, i) => i + 1
                ).map((d) => (
                  <option key={d} value={d}>
                    {toPersianDigits(d)}
                  </option>
                ))}
              </select>
              <select
                value={startJ.jm}
                onChange={(e) => setStartJ({ ...startJ, jm: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {JALALI_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={startJ.jy}
                onChange={(e) => setStartJ({ ...startJ, jy: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {toPersianDigits(y)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 w-16">
                تا تاریخ:
              </span>
              <select
                value={endJ.jd}
                onChange={(e) => setEndJ({ ...endJ, jd: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              >
                {Array.from(
                  { length: getJalaliMonthDays(endJ.jy, endJ.jm) },
                  (_, i) => i + 1
                ).map((d) => (
                  <option key={d} value={d}>
                    {toPersianDigits(d)}
                  </option>
                ))}
              </select>
              <select
                value={endJ.jm}
                onChange={(e) => setEndJ({ ...endJ, jm: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              >
                {JALALI_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={endJ.jy}
                onChange={(e) => setEndJ({ ...endJ, jy: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {toPersianDigits(y)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">مجموع درآمد</div>
          <div className="text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1.5">
            {formatCurrency(summary.income, displayCurrency)}
          </div>
        </div>
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">مجموع هزینه</div>
          <div className="text-base sm:text-lg font-extrabold text-rose-700 dark:text-rose-400 tabular-nums mt-1.5">
            {formatCurrency(summary.expense, displayCurrency)}
          </div>
        </div>
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">تراز خالص دوره</div>
          <div
            className={`text-base sm:text-lg font-extrabold tabular-nums mt-1.5 ${
              summary.net >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {formatCurrency(summary.net, displayCurrency)}
          </div>
        </div>
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">سود فروش کاسبی</div>
          <div className="text-base sm:text-lg font-extrabold text-teal-700 dark:text-teal-400 tabular-nums mt-1.5">
            {formatCurrency(summary.businessProfit, displayCurrency)}
          </div>
        </div>
      </div>

      {/* Visual Analytics Row: Bar Chart + Interactive Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              روند درآمد و هزینه · {dateRange.label}
            </h3>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-teal-600 inline-block" />
                درآمد
              </span>
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" />
                هزینه
              </span>
            </div>
          </div>

          {chartSeries.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-sm text-slate-400">
              تراکنشی در این بازه زمانی ثبت نشده است.
            </div>
          ) : (
            <div className="h-52 flex items-end gap-2 sm:gap-3 pt-4 overflow-x-auto no-scrollbar">
              {chartSeries.map((item, idx) => {
                const incH = Math.max(4, Math.round((item.income / maxChartVal) * 140));
                const expH = Math.max(4, Math.round((item.expense / maxChartVal) * 140));
                return (
                  <div
                    key={`${item.label}-${idx}`}
                    className="flex-1 min-w-[34px] flex flex-col items-center gap-2"
                  >
                    <div className="h-36 flex items-end gap-1">
                      <div
                        className="w-3 sm:w-4 rounded-t-lg bg-teal-600 transition-all duration-300"
                        style={{ height: `${item.income > 0 ? incH : 3}px` }}
                        title={`درآمد: ${formatCurrency(item.income, displayCurrency)}`}
                      />
                      <div
                        className="w-3 sm:w-4 rounded-t-lg bg-rose-500 transition-all duration-300"
                        style={{ height: `${item.expense > 0 ? expH : 3}px` }}
                        title={`هزینه: ${formatCurrency(item.expense, displayCurrency)}`}
                      />
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Interactive Expense Donut Chart */}
        <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] p-5 flex flex-col justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mb-3">
            سهم هزینه‌ها به تفکیک موضوع
          </h3>

          {donutSegments.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              هزینه‌ای در این بازه ثبت نشده است.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
              <div className="relative w-36 h-36 shrink-0">
                <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                  <circle
                    cx="70"
                    cy="70"
                    r="56"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="16"
                    className="text-slate-100 dark:text-slate-800"
                  />
                  {donutSegments.map((seg, idx) => (
                    <circle
                      key={seg.catId}
                      cx="70"
                      cy="70"
                      r="56"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={activeSliceIdx === idx ? '20' : '16'}
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      className="cursor-pointer transition-all duration-200"
                      onClick={() => setActiveSliceIdx(activeSliceIdx === idx ? null : idx)}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[90px]">
                    {activeDonut ? activeDonut.name : 'کل هزینه‌ها'}
                  </span>
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {activeDonut
                      ? `${toPersianDigits(activeDonut.percent)}٪`
                      : formatCurrency(summary.expense, displayCurrency)}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2">
                {donutSegments.map((seg, idx) => (
                  <button
                    key={seg.catId}
                    type="button"
                    onClick={() => setActiveSliceIdx(activeSliceIdx === idx ? null : idx)}
                    className={`w-full flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-xl transition-colors ${
                      activeSliceIdx === idx
                        ? 'bg-slate-100 dark:bg-slate-800'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="truncate text-slate-700 dark:text-slate-200 font-medium">
                        {seg.name}
                      </span>
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                      {toPersianDigits(seg.percent)}٪
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Detailed Category Progress Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            ریز هزینه‌ها به تفکیک بابت
          </h3>
          {categoryBreakdown.expenses.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">هزینه‌ای در این بازه ثبت نشده است.</p>
          ) : (
            <div className="space-y-3.5">
              {categoryBreakdown.expenses.map((row) => (
                <div key={row.catId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {row.name}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(row.amount, displayCurrency)} ({toPersianDigits(row.percent)}٪)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-rose-500 transition-all duration-300"
                      style={{ width: `${row.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            ریز درآمدها به تفکیک بابت
          </h3>
          {categoryBreakdown.incomes.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">درآمدی در این بازه ثبت نشده است.</p>
          ) : (
            <div className="space-y-3.5">
              {categoryBreakdown.incomes.map((row) => (
                <div key={row.catId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {row.name}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(row.amount, displayCurrency)} ({toPersianDigits(row.percent)}٪)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all duration-300"
                      style={{ width: `${row.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Detailed Ledger Table */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            جدول کامل تراکنش‌های بازه ({toPersianDigits(filteredTx.length)} مورد)
          </h3>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {internalTransferCount > 0 && (
              <span className="text-teal-700 dark:text-teal-400 font-semibold">
                {toPersianDigits(internalTransferCount)} انتقال بین‌حسابی (خارج از جمع درآمد/هزینه)
              </span>
            )}
            {summary.uncategorizedCount > 0 && (
              <span className="text-amber-700 dark:text-amber-400 font-semibold">
                {toPersianDigits(summary.uncategorizedCount)} مورد منتظر تعیین بابت
              </span>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-4 font-semibold">تاریخ</th>
                <th className="py-3 px-4 font-semibold">بانک</th>
                <th className="py-3 px-4 font-semibold">بابت (دسته‌بندی)</th>
                <th className="py-3 px-4 font-semibold">شرح</th>
                <th className="py-3 px-4 font-semibold text-left">مبلغ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTx.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    داده‌ای برای نمایش در این بازه وجود ندارد.
                  </td>
                </tr>
              ) : (
                filteredTx.map((tx) => {
                  const bankName = banks.find((b) => b.id === tx.bankId)?.name || '—';
                  const catName =
                    tx.categoryId === null
                      ? 'تعیین‌نشده'
                      : categories.find((c) => c.id === tx.categoryId)?.name || 'سایر';
                  const isDeposit = tx.type === 'deposit';
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 px-4 tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatJalaliNumeric(tx.date)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-800 dark:text-slate-200">
                        {bankName}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-bold text-slate-900 dark:text-white">
                        <span>{catName}</span>
                        {isInternalTransferTx(tx) && (
                          <span className="mr-1.5 px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                            انتقال داخلی
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 max-w-xs truncate">
                        {tx.partyName && !(tx.note || '').includes(tx.partyName) ? (
                          <span>
                            <strong className="text-teal-700 dark:text-teal-400 font-semibold">
                              {tx.partyName}
                            </strong>
                            {tx.note ? ` · ${tx.note}` : ''}
                          </span>
                        ) : (
                          tx.note || '—'
                        )}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-left font-extrabold tabular-nums whitespace-nowrap ${
                          isDeposit
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {isDeposit ? '+' : '−'} {formatCurrency(tx.amount, displayCurrency)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
