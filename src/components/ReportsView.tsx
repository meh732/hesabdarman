import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Info,
  Search,
  Users,
} from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  PartySettlement,
  TradeRecord,
  Transaction,
  TransactionCategory,
  TransactionScope,
} from '../types';
import {
  classifyTransaction,
  computePeriodAccountingSummary,
  isPnlTransaction,
} from '../utils/accounting';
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
import { computePartyLedger, type PartyLedgerSummary } from '../utils/portfolioMath';
import { RecordedDocumentsSection } from './RecordedDocumentsSection';

interface ReportsViewProps {
  banks: BankAccount[];
  transactions: Transaction[];
  categories: TransactionCategory[];
  trades: TradeRecord[];
  parties: PartyAccount[];
  partySettlements: PartySettlement[];
  displayCurrency: DisplayCurrency;
  initialSectionTab?: 'summary' | 'parties' | 'documents';
  onEditTransaction?: (tx: Transaction) => void;
  onDeleteTransaction?: (txId: string) => void;
  onOpenNewTransaction?: () => void;
  onOpenStatementModal: (
    mode: 'report' | 'accountant',
    txList: Transaction[],
    periodLabel: string,
    bankId?: string
  ) => void;
  onSharePartyStatement: (ledger: PartyLedgerSummary) => void;
}

type ReportMode = 'monthly' | 'custom' | 'yearly';
type ReportSectionTab = 'documents' | 'summary' | 'parties';
type PartyStatusFilter = 'all' | 'debtor' | 'creditor' | 'settled';

const DONUT_COLORS = ['#0D9488', '#0F172A', '#E11D48', '#D97706', '#0284C7', '#64748B'];

export const ReportsView: React.FC<ReportsViewProps> = ({
  banks,
  transactions,
  categories,
  trades,
  parties,
  partySettlements,
  displayCurrency,
  initialSectionTab = 'documents',
  onEditTransaction,
  onDeleteTransaction,
  onOpenNewTransaction,
  onOpenStatementModal,
  onSharePartyStatement,
}) => {
  const currentJ = getCurrentJalali();
  const [sectionTab, setSectionTab] = useState<ReportSectionTab>(initialSectionTab);

  useEffect(() => {
    if (initialSectionTab) setSectionTab(initialSectionTab);
  }, [initialSectionTab]);
  const [mode, setMode] = useState<ReportMode>('monthly');
  const [selectedBankId, setSelectedBankId] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | TransactionScope>('all');
  const [activeSliceIdx, setActiveSliceIdx] = useState<number | null>(null);

  const [partySearch, setPartySearch] = useState('');
  const [partyStatusFilter, setPartyStatusFilter] = useState<PartyStatusFilter>('all');
  const [expandedPartyId, setExpandedPartyId] = useState<string | null>(null);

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

  const pnlTx = useMemo(() => filteredTx.filter(isPnlTransaction), [filteredTx]);

  const summary = useMemo(
    () => computePeriodAccountingSummary(filteredTx, filteredTrades),
    [filteredTx, filteredTrades]
  );

  const categoryBreakdown = useMemo(() => {
    const expenseMap = new Map<string, number>();
    const incomeMap = new Map<string, number>();

    pnlTx.forEach((t) => {
      const key = t.categoryId || 'cat-other';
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
          name: categories.find((c) => c.id === catId)?.name || 'سایر',
          amount,
          percent: total > 0 ? Math.round((amount / total) * 100) : 0,
        }))
        .sort((a, b) => b.amount - a.amount);

    return {
      expenses: mapToRows(expenseMap, summary.expense),
      incomes: mapToRows(incomeMap, summary.income),
    };
  }, [pnlTx, categories, summary.expense, summary.income]);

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
      pnlTx.forEach((t) => {
        const j = isoToJalali(t.date);
        if (j.jy === selectedYear && j.jm >= 1 && j.jm <= 12) {
          if (t.type === 'deposit') months[j.jm - 1].income += t.amount;
          else months[j.jm - 1].expense += t.amount;
        }
      });
      return months;
    }

    const dayMap = new Map<string, { label: string; income: number; expense: number }>();
    [...pnlTx]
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
  }, [mode, pnlTx, selectedYear]);

  const maxChartVal = Math.max(1, ...chartSeries.flatMap((d) => [d.income, d.expense]));

  // Parties report computation (overall balance + period activity)
  const partyReports = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    return parties
      .map((party) => {
        const ledger = computePartyLedger(party, trades, partySettlements);
        const periodEntries = ledger.entries.filter((e) => {
          if (!e.date) return false;
          const d = e.date.slice(0, 10);
          return d >= dateRange.startIso && d <= dateRange.endIso;
        });
        const periodReceived = periodEntries
          .filter((e) => e.refType === 'receive')
          .reduce((s, e) => s + e.credit, 0);
        const periodPaid = periodEntries
          .filter((e) => e.refType === 'pay')
          .reduce((s, e) => s + e.debit, 0);
        return {
          ledger,
          periodEntries,
          periodReceived,
          periodPaid,
        };
      })
      .filter(({ ledger }) => {
        if (partyStatusFilter !== 'all' && ledger.status !== partyStatusFilter) return false;
        if (
          q &&
          !ledger.party.name.toLowerCase().includes(q) &&
          !(ledger.party.phone || '').includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Math.abs(b.ledger.balance) - Math.abs(a.ledger.balance));
  }, [parties, trades, partySettlements, dateRange, partySearch, partyStatusFilter]);

  const allPartyTotals = useMemo(() => {
    let totalReceivable = 0; // بدهکاران (طلب ما از اشخاص)
    let totalPayable = 0; // بستانکاران (بدهی ما به اشخاص)
    let activeCount = 0;
    parties.forEach((p) => {
      const l = computePartyLedger(p, trades, partySettlements);
      if (l.balance > 0) {
        totalReceivable += l.balance;
        activeCount += 1;
      } else if (l.balance < 0) {
        totalPayable += Math.abs(l.balance);
        activeCount += 1;
      }
    });
    return {
      totalReceivable,
      totalPayable,
      netPartyPosition: totalReceivable - totalPayable,
      activeCount,
    };
  }, [parties, trades, partySettlements]);

  const handleExportCsv = () => {
    const header = [
      'تاریخ',
      'بانک',
      'نوع',
      'طبقه‌بندی حسابداری',
      'مبلغ (تومان)',
      'سرفصل',
      'طرف‌حساب',
      'شرح',
      'منبع',
    ].join(',');
    const clsLabel: Record<ReturnType<typeof classifyTransaction>, string> = {
      income: 'درآمد (سود و زیان)',
      expense: 'هزینه (سود و زیان)',
      transfer: 'انتقال داخلی (ترازنامه‌ای)',
      party_settlement: 'تسویه/حساب شخص (ترازنامه‌ای)',
      asset_conversion: 'تبدیل دارایی طلا/ارز (ترازنامه‌ای)',
      loan: 'وام / تسهیلات (ترازنامه‌ای)',
      uncategorized: 'منتظر تعیین بابت',
    };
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
        `"${clsLabel[classifyTransaction(t)]}"`,
        t.amount,
        `"${catName}"`,
        `"${t.partyName || ''}"`,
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

  const handleExportPartiesCsv = () => {
    const header = [
      'نام طرف‌حساب',
      'تلفن',
      'جمع فروش/بدهکاری',
      'جمع خرید/بستانکاری',
      'دریافتی کل',
      'پرداختی کل',
      'مانده نهایی (تومان)',
      'وضعیت',
    ].join(',');
    const rows = partyReports.map(({ ledger }) => {
      const statusFa =
        ledger.status === 'debtor'
          ? 'بدهکار به ما'
          : ledger.status === 'creditor'
          ? 'طلبکار از ما'
          : 'تسویه';
      return [
        `"${ledger.party.name.replace(/"/g, '""')}"`,
        `"${ledger.party.phone || ''}"`,
        ledger.totalSales,
        ledger.totalPurchases,
        ledger.totalReceived,
        ledger.totalPaid,
        Math.abs(ledger.balance),
        `"${statusFa}"`,
      ].join(',');
    });
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    downloadTextFile(`gozaresh-ashkhas-${dateRange.startIso}.csv`, csv, 'text/csv;charset=utf-8;');
  };

  const activeDonut =
    activeSliceIdx !== null && donutSegments[activeSliceIdx]
      ? donutSegments[activeSliceIdx]
      : null;

  const hasExcludedItems =
    summary.transferCount > 0 ||
    summary.partySettlementCount > 0 ||
    summary.assetCount > 0 ||
    summary.uncategorizedCount > 0;

  return (
    <div className="space-y-5 pb-8">
      {/* Main Report Section Switcher */}
      <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl glass-panel">
        <button
          type="button"
          onClick={() => setSectionTab('documents')}
          className={`h-11 px-2 rounded-xl text-[11px] sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            sectionTab === 'documents'
              ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4 shrink-0" />
          <span>اسناد ({toPersianDigits(transactions.length)})</span>
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('summary')}
          className={`h-11 px-2 rounded-xl text-[11px] sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            sectionTab === 'summary'
              ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>سود و زیان</span>
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('parties')}
          className={`h-11 px-2 rounded-xl text-[11px] sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
            sectionTab === 'parties'
              ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>اشخاص ({toPersianDigits(parties.length)})</span>
        </button>
      </div>

      {/* Period Selector & Filters */}
      <div className="rounded-3xl glass-panel p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 glass-subtle rounded-2xl">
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
                className={`h-9 px-3.5 sm:px-4 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  mode === item.id
                    ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {sectionTab === 'summary' ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 glass-subtle rounded-xl">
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
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap ${
                      scopeFilter === s.id
                        ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <Filter className="w-4 h-4 text-slate-400 shrink-0" />
                <select
                  value={selectedBankId}
                  onChange={(e) => setSelectedBankId(e.target.value)}
                  className="h-9 px-3 rounded-xl glass-input text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="all" className="dark:bg-slate-900">همه بانک‌ها و صندوق</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id} className="dark:bg-slate-900">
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
                className="h-9 px-3.5 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap shadow-xs"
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
                className="h-9 px-3.5 rounded-xl glass-subtle text-slate-800 dark:text-white text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap"
              >
                <Briefcase className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434]" />
                <span>ارسال برای حسابدار شرکت</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="h-9 px-3 rounded-xl glass-subtle text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434]" />
                <span>اکسل</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleExportPartiesCsv}
              className="h-9 px-3.5 rounded-xl glass-subtle text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434]" />
              <span>خروجی اکسل اشخاص</span>
            </button>
          )}
        </div>

        {/* One-Tap Month Stepper (fixed wrapping on narrow screens) */}
        {mode === 'monthly' && (
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-900/10 dark:border-white/10">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <ChevronRight className="w-4 h-4 shrink-0" />
              <span>ماه قبل</span>
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="h-10 px-2.5 sm:px-3 rounded-xl glass-input text-xs font-bold text-slate-900 dark:text-white"
              >
                {JALALI_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1} className="dark:bg-slate-900">
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="h-10 px-2.5 sm:px-3 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y} className="dark:bg-slate-900">
                    {toPersianDigits(y)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => stepMonth(1)}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>ماه بعد</span>
              <ChevronLeft className="w-4 h-4 shrink-0" />
            </button>
          </div>
        )}

        {mode === 'yearly' && (
          <div className="flex items-center justify-between pt-3 border-t border-slate-900/10 dark:border-white/10">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              انتخاب سال شمسی:
            </span>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-10 px-4 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
            >
              {availableYears.map((y) => (
                <option key={y} value={y} className="dark:bg-slate-900">
                  {toPersianDigits(y)}
                </option>
              ))}
            </select>
          </div>
        )}

        {mode === 'custom' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-900/10 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 w-16">
                از تاریخ:
              </span>
              <select
                value={startJ.jd}
                onChange={(e) => setStartJ({ ...startJ, jd: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl glass-input text-xs tabular-nums text-slate-900 dark:text-white"
              >
                {Array.from(
                  { length: getJalaliMonthDays(startJ.jy, startJ.jm) },
                  (_, i) => i + 1
                ).map((d) => (
                  <option key={d} value={d} className="dark:bg-slate-900">
                    {toPersianDigits(d)}
                  </option>
                ))}
              </select>
              <select
                value={startJ.jm}
                onChange={(e) => setStartJ({ ...startJ, jm: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
              >
                {JALALI_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1} className="dark:bg-slate-900">
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={startJ.jy}
                onChange={(e) => setStartJ({ ...startJ, jy: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl glass-input text-xs tabular-nums text-slate-900 dark:text-white"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y} className="dark:bg-slate-900">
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
                className="h-9 px-2.5 rounded-xl glass-input text-xs tabular-nums text-slate-900 dark:text-white"
              >
                {Array.from(
                  { length: getJalaliMonthDays(endJ.jy, endJ.jm) },
                  (_, i) => i + 1
                ).map((d) => (
                  <option key={d} value={d} className="dark:bg-slate-900">
                    {toPersianDigits(d)}
                  </option>
                ))}
              </select>
              <select
                value={endJ.jm}
                onChange={(e) => setEndJ({ ...endJ, jm: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
              >
                {JALALI_MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1} className="dark:bg-slate-900">
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={endJ.jy}
                onChange={(e) => setEndJ({ ...endJ, jy: Number(e.target.value) })}
                className="h-9 px-2.5 rounded-xl glass-input text-xs tabular-nums text-slate-900 dark:text-white"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y} className="dark:bg-slate-900">
                    {toPersianDigits(y)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {sectionTab === 'documents' ? (
        <RecordedDocumentsSection
          banks={banks}
          transactions={transactions}
          categories={categories}
          parties={parties}
          displayCurrency={displayCurrency}
          reportRangeStart={dateRange.startIso}
          reportRangeEnd={dateRange.endIso}
          reportRangeLabel={dateRange.label}
          onEditTransaction={(tx) => onEditTransaction?.(tx)}
          onDeleteTransaction={(txId) => onDeleteTransaction?.(txId)}
          onOpenNewTransaction={onOpenNewTransaction}
        />
      ) : sectionTab === 'summary' ? (
        <>
          {/* KPI Strip (TRUE Profit & Loss only) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-3xl glass-card p-4 sm:p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">درآمد قطعی دوره</div>
              <div className="text-sm sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1.5 break-words">
                {formatCurrency(summary.income, displayCurrency)}
              </div>
            </div>
            <div className="rounded-3xl glass-card p-4 sm:p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">هزینه قطعی دوره</div>
              <div className="text-sm sm:text-lg font-extrabold text-rose-700 dark:text-rose-400 tabular-nums mt-1.5 break-words">
                {formatCurrency(summary.expense, displayCurrency)}
              </div>
            </div>
            <div className="rounded-3xl glass-card p-4 sm:p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">تراز سود و زیان دوره</div>
              <div
                className={`text-sm sm:text-lg font-extrabold tabular-nums mt-1.5 break-words ${
                  summary.net >= 0
                    ? 'text-slate-900 dark:text-white'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {formatCurrency(summary.net, displayCurrency)}
              </div>
            </div>
            <div className="rounded-3xl glass-card p-4 sm:p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">سود ناخالص فروش کاسبی</div>
              <div className="text-sm sm:text-lg font-extrabold text-teal-700 dark:text-[#b4f434] tabular-nums mt-1.5 break-words">
                {formatCurrency(summary.businessProfit, displayCurrency)}
              </div>
            </div>
          </div>

          {/* Excluded Balance-Sheet & Pending Reconciliation Bar */}
          {hasExcludedItems && (
            <div className="rounded-3xl glass-subtle border border-teal-500/20 p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                <Info className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
                <span>اقلام خارج از سود و زیان (جهت دقت تراز حسابداری)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
                {summary.uncategorizedCount > 0 && (
                  <div className="rounded-2xl bg-amber-500/15 border border-amber-500/30 p-2.5 text-amber-900 dark:text-amber-200">
                    <div className="font-bold">
                      منتظر تعیین بابت ({toPersianDigits(summary.uncategorizedCount)} مورد)
                    </div>
                    <div className="mt-0.5 tabular-nums opacity-90">
                      واریز: {formatCurrency(summary.uncategorizedDeposit, displayCurrency)}
                    </div>
                    <div className="tabular-nums opacity-90">
                      برداشت: {formatCurrency(summary.uncategorizedWithdrawal, displayCurrency)}
                    </div>
                  </div>
                )}
                {summary.partySettlementCount > 0 && (
                  <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 p-2.5 text-sky-900 dark:text-sky-200">
                    <div className="font-bold">
                      تسویه / حساب اشخاص ({toPersianDigits(summary.partySettlementCount)} مورد)
                    </div>
                    <div className="mt-0.5 tabular-nums opacity-90">
                      دریافت: {formatCurrency(summary.partySettlementReceived, displayCurrency)}
                    </div>
                    <div className="tabular-nums opacity-90">
                      پرداخت: {formatCurrency(summary.partySettlementPaid, displayCurrency)}
                    </div>
                  </div>
                )}
                {summary.transferCount > 0 && (
                  <div className="rounded-2xl bg-teal-500/10 border border-teal-500/25 p-2.5 text-teal-900 dark:text-teal-200">
                    <div className="font-bold">
                      انتقال بین‌حسابی ({toPersianDigits(summary.transferCount)} سند)
                    </div>
                    <div className="mt-0.5 tabular-nums opacity-90">
                      حجم جابجایی: {formatCurrency(summary.transferVolume, displayCurrency)}
                    </div>
                  </div>
                )}
                {summary.assetCount > 0 && (
                  <div className="rounded-2xl bg-violet-500/10 border border-violet-500/25 p-2.5 text-violet-900 dark:text-violet-200">
                    <div className="font-bold">
                      تبدیل دارایی طلا/ارز ({toPersianDigits(summary.assetCount)} مورد)
                    </div>
                    <div className="mt-0.5 tabular-nums opacity-90">
                      خرید: {formatCurrency(summary.assetBought, displayCurrency)} · فروش:{' '}
                      {formatCurrency(summary.assetSold, displayCurrency)}
                    </div>
                  </div>
                )}
              </div>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                انتقال بین بانک‌های خودتان، پرداخت/دریافت تسویه اشخاص، خرید طلا/ارز و پیامک‌های بدون بابت فقط موجودی بانک را تغییر می‌دهند و وارد «درآمد/هزینه سود و زیان» نمی‌شوند تا سود و زیان واقعی نمایش داده شود.
              </p>
            </div>
          )}

          {/* Visual Analytics Row: Bar Chart + Interactive Donut */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-7 rounded-3xl glass-card p-5">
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
                  تراکنش قطعی درآمد یا هزینه‌ای در این بازه ثبت نشده است.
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
            <section className="lg:col-span-5 rounded-3xl glass-card p-5 flex flex-col justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mb-3">
                سهم هزینه‌ها به تفکیک موضوع
              </h3>

              {donutSegments.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                  هزینه قطعی در این بازه ثبت نشده است.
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
                        className="text-slate-900/10 dark:text-white/10"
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
                            ? 'glass-nav-active'
                            : 'hover:bg-black/5 dark:hover:bg-white/10'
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
            <section className="rounded-3xl glass-card p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                ریز هزینه‌های قطعی به تفکیک بابت
              </h3>
              {categoryBreakdown.expenses.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">هزینه قطعی در این بازه ثبت نشده است.</p>
              ) : (
                <div className="space-y-3.5">
                  {categoryBreakdown.expenses.map((row) => (
                    <div key={row.catId} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {row.name}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                          {formatCurrency(row.amount, displayCurrency)} ({toPersianDigits(row.percent)}٪)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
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

            <section className="rounded-3xl glass-card p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                ریز درآمدهای قطعی به تفکیک بابت
              </h3>
              {categoryBreakdown.incomes.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">درآمد قطعی در این بازه ثبت نشده است.</p>
              ) : (
                <div className="space-y-3.5">
                  {categoryBreakdown.incomes.map((row) => (
                    <div key={row.catId} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {row.name}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                          {formatCurrency(row.amount, displayCurrency)} ({toPersianDigits(row.percent)}٪)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-teal-600 dark:bg-[#b4f434] transition-all duration-300"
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
          <section className="rounded-3xl glass-card overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                جدول کامل گردش بانکی بازه ({toPersianDigits(filteredTx.length)} مورد)
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                جریان نقدی خالص (بدون انتقال داخلی):{' '}
                <strong className={summary.netCashFlow >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                  {formatCurrency(summary.netCashFlow, displayCurrency)}
                </strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-900/[0.03] dark:bg-white/[0.04] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-semibold">تاریخ</th>
                    <th className="py-3 px-4 font-semibold">بانک</th>
                    <th className="py-3 px-4 font-semibold">بابت / نوع</th>
                    <th className="py-3 px-4 font-semibold">شرح</th>
                    <th className="py-3 px-4 font-semibold text-left">مبلغ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                  {filteredTx.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        داده‌ای برای نمایش در این بازه وجود ندارد.
                      </td>
                    </tr>
                  ) : (
                    filteredTx.map((tx) => {
                      const bankName = banks.find((b) => b.id === tx.bankId)?.name || '—';
                      const cls = classifyTransaction(tx);
                      const catName =
                        tx.categoryId === null
                          ? 'تعیین‌نشده'
                          : categories.find((c) => c.id === tx.categoryId)?.name || 'سایر';
                      const isDeposit = tx.type === 'deposit';
                      return (
                        <tr key={tx.id} className="hover:bg-black/[0.025] dark:hover:bg-white/[0.04]">
                          <td className="py-3.5 px-4 tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                            {formatJalaliNumeric(tx.date)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-slate-800 dark:text-slate-200">
                            {bankName}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap font-bold text-slate-900 dark:text-white">
                            <span>{catName}</span>
                            {cls === 'transfer' && (
                              <span className="mr-1.5 px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-[10px] font-bold text-teal-700 dark:text-teal-300">
                                انتقال داخلی
                              </span>
                            )}
                            {cls === 'party_settlement' && (
                              <span className="mr-1.5 px-1.5 py-0.5 rounded bg-sky-500/15 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                حساب شخص
                              </span>
                            )}
                            {cls === 'asset_conversion' && (
                              <span className="mr-1.5 px-1.5 py-0.5 rounded bg-violet-500/15 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                                تبدیل دارایی
                              </span>
                            )}
                            {cls === 'uncategorized' && (
                              <span className="mr-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                خارج از سود و زیان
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
        </>
      ) : (
        /* Party / Persons Report Section */
        <div className="space-y-5">
          {/* Party Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-3xl glass-card p-4 sm:p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">کل طلب ما (بدهکاران)</div>
              <div className="text-sm sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1.5 break-words">
                {formatCurrency(allPartyTotals.totalReceivable, displayCurrency)}
              </div>
            </div>
            <div className="rounded-3xl glass-card p-4 sm:p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">کل بدهی ما (طلبکاران)</div>
              <div className="text-sm sm:text-lg font-extrabold text-rose-700 dark:text-rose-400 tabular-nums mt-1.5 break-words">
                {formatCurrency(allPartyTotals.totalPayable, displayCurrency)}
              </div>
            </div>
            <div className="rounded-3xl glass-card p-4 sm:p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">تراز خالص حساب اشخاص</div>
              <div
                className={`text-sm sm:text-lg font-extrabold tabular-nums mt-1.5 break-words ${
                  allPartyTotals.netPartyPosition >= 0
                    ? 'text-teal-700 dark:text-[#b4f434]'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {formatCurrency(allPartyTotals.netPartyPosition, displayCurrency)}
              </div>
            </div>
            <div className="rounded-3xl glass-card p-4 sm:p-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">طرف‌حساب‌های دارای مانده</div>
              <div className="text-sm sm:text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-1.5">
                {toPersianDigits(allPartyTotals.activeCount)} نفر
              </div>
            </div>
          </div>

          {/* Search & Status Filter */}
          <div className="rounded-3xl glass-panel p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={partySearch}
                onChange={(e) => setPartySearch(e.target.value)}
                placeholder="جستجوی نام یا شماره شخص..."
                className="w-full h-10 pr-9 pl-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 glass-subtle rounded-xl">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'debtor', label: 'بدهکار به ما' },
                  { id: 'creditor', label: 'طلبکار از ما' },
                  { id: 'settled', label: 'تسویه' },
                ] as { id: PartyStatusFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPartyStatusFilter(f.id)}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all ${
                    partyStatusFilter === f.id
                      ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Party Cards + Expandable Ledgers */}
          {partyReports.length === 0 ? (
            <div className="rounded-3xl glass-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              طرف‌حسابی با این مشخصات یافت نشد.
            </div>
          ) : (
            <div className="space-y-3">
              {partyReports.map(({ ledger, periodEntries, periodReceived, periodPaid }) => {
                const isExpanded = expandedPartyId === ledger.party.id;
                const statusBadge =
                  ledger.status === 'debtor'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : ledger.status === 'creditor'
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : 'bg-slate-500/15 text-slate-600 dark:text-slate-300';
                const statusText =
                  ledger.status === 'debtor'
                    ? 'بدهکار به ما'
                    : ledger.status === 'creditor'
                    ? 'طلبکار از ما'
                    : 'تسویه‌شده';

                return (
                  <div key={ledger.party.id} className="rounded-3xl glass-card overflow-hidden">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setExpandedPartyId(isExpanded ? null : ledger.party.id)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedPartyId(isExpanded ? null : ledger.party.id);
                        }
                      }}
                      className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {ledger.party.name}
                          </span>
                          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${statusBadge}`}>
                            {statusText}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
                          {ledger.party.phone && <span dir="ltr">{ledger.party.phone}</span>}
                          <span>
                            گردش {dateRange.label}: دریافت {formatCurrency(periodReceived, displayCurrency)} · پرداخت{' '}
                            {formatCurrency(periodPaid, displayCurrency)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        <div className="text-left">
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            مانده نهایی کل
                          </div>
                          <div
                            className={`text-sm sm:text-base font-extrabold tabular-nums ${
                              ledger.status === 'debtor'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : ledger.status === 'creditor'
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {formatCurrency(Math.abs(ledger.balance), displayCurrency)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSharePartyStatement(ledger);
                          }}
                          className="h-9 px-3 rounded-xl bg-teal-600/15 dark:bg-[#b4f434]/15 text-teal-800 dark:text-[#b4f434] text-xs font-bold hover:opacity-90 flex items-center gap-1 whitespace-nowrap"
                          title="صورت‌حساب پی‌دی‌اف شخص"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">صورت‌حساب</span>
                        </button>

                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-slate-900/10 dark:border-white/10 p-4 space-y-3 bg-slate-900/[0.015] dark:bg-white/[0.02]">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div className="rounded-xl glass-subtle p-2.5">
                            <span className="text-slate-500 dark:text-slate-400 block">فروش کل</span>
                            <strong className="tabular-nums text-slate-900 dark:text-white">
                              {formatCurrency(ledger.totalSales, displayCurrency)}
                            </strong>
                          </div>
                          <div className="rounded-xl glass-subtle p-2.5">
                            <span className="text-slate-500 dark:text-slate-400 block">خرید کل</span>
                            <strong className="tabular-nums text-slate-900 dark:text-white">
                              {formatCurrency(ledger.totalPurchases, displayCurrency)}
                            </strong>
                          </div>
                          <div className="rounded-xl glass-subtle p-2.5">
                            <span className="text-slate-500 dark:text-slate-400 block">کل دریافتی از شخص</span>
                            <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(ledger.totalReceived, displayCurrency)}
                            </strong>
                          </div>
                          <div className="rounded-xl glass-subtle p-2.5">
                            <span className="text-slate-500 dark:text-slate-400 block">کل پرداختی به شخص</span>
                            <strong className="tabular-nums text-rose-700 dark:text-rose-400">
                              {formatCurrency(ledger.totalPaid, displayCurrency)}
                            </strong>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>
                            ریز دفتر حساب ({toPersianDigits(ledger.entries.length)} ردیف کل ·{' '}
                            {toPersianDigits(periodEntries.length)} ردیف در بازه انتخابی)
                          </span>
                          <button
                            type="button"
                            onClick={() => onSharePartyStatement(ledger)}
                            className="font-bold text-teal-600 dark:text-[#b4f434] hover:underline"
                          >
                            چاپ / ارسال PDF
                          </button>
                        </div>

                        <div className="overflow-x-auto rounded-2xl border border-slate-900/10 dark:border-white/10">
                          <table className="w-full text-right text-[11px]">
                            <thead className="bg-slate-900/[0.04] dark:bg-white/[0.05] text-slate-500 dark:text-slate-400">
                              <tr>
                                <th className="py-2.5 px-3 font-semibold">تاریخ</th>
                                <th className="py-2.5 px-3 font-semibold">شرح</th>
                                <th className="py-2.5 px-3 font-semibold">بدهکار</th>
                                <th className="py-2.5 px-3 font-semibold">بستانکار</th>
                                <th className="py-2.5 px-3 font-semibold text-left">مانده</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                              {ledger.entries.length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="py-5 text-center text-slate-500">
                                    تراکنشی برای این شخص ثبت نشده است.
                                  </td>
                                </tr>
                              ) : (
                                ledger.entries.map((ev) => (
                                  <tr key={ev.id}>
                                    <td className="py-2 px-3 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
                                      {ev.date ? formatJalaliNumeric(ev.date) : 'اول دوره'}
                                    </td>
                                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200 max-w-[200px] truncate">
                                      {ev.title}
                                      {ev.note ? ` · ${ev.note}` : ''}
                                    </td>
                                    <td className="py-2 px-3 tabular-nums whitespace-nowrap text-emerald-700 dark:text-emerald-400">
                                      {ev.debit > 0 ? formatCurrency(ev.debit, displayCurrency) : '—'}
                                    </td>
                                    <td className="py-2 px-3 tabular-nums whitespace-nowrap text-rose-700 dark:text-rose-400">
                                      {ev.credit > 0 ? formatCurrency(ev.credit, displayCurrency) : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-left tabular-nums whitespace-nowrap font-bold text-slate-900 dark:text-white">
                                      {formatCurrency(Math.abs(ev.runningBalance), displayCurrency)}{' '}
                                      <span className="text-[9px] font-normal text-slate-500">
                                        {ev.runningBalance > 0
                                          ? 'بد'
                                          : ev.runningBalance < 0
                                          ? 'بس'
                                          : 'تسویه'}
                                      </span>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
