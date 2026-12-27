import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Download,
  FileDown,
  FileText,
  Filter,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  Transaction,
  TransactionCategory,
  UserProfile,
} from '../types';
import {
  exportAndDownloadPdf,
  exportAndSharePdfFile,
  type PrintableDocumentSpec,
} from '../utils/documentExporter';
import {
  formatCurrency,
  formatJalaliDate,
  formatJalaliNumeric,
  formatNumber,
  getLocalDateYmd,
  isoToJalali,
  toPersianDigits,
} from '../utils/jalali';
import { downloadTextFile, isRunningInAndroidApk } from '../utils/notifications';
import { getBankDistinctAccounts, normalizeAccountToken } from '../utils/smsParser';
import { JalaliDateInput } from './JalaliDateInput';

interface StatementAndErpModalProps {
  open: boolean;
  initialMode: 'report' | 'accountant';
  initialBankId?: string;
  initialAccountNumber?: string;
  profile: UserProfile;
  banks: BankAccount[];
  categories: TransactionCategory[];
  transactions: Transaction[];
  displayCurrency: DisplayCurrency;
  periodLabel: string;
  onMarkCompanyReimbursed: (txIds: string[]) => void;
  onClose: () => void;
}

export const StatementAndErpModal: React.FC<StatementAndErpModalProps> = ({
  open,
  initialMode,
  initialBankId,
  initialAccountNumber,
  profile,
  banks,
  categories,
  transactions,
  displayCurrency,
  periodLabel,
  onMarkCompanyReimbursed,
  onClose,
}) => {
  const [mode, setMode] = useState<'report' | 'accountant'>(initialMode);
  const [selectedBankId, setSelectedBankId] = useState<string>(initialBankId || 'all');
  const [selectedAccountNumber, setSelectedAccountNumber] = useState<string>(
    initialAccountNumber || 'all'
  );
  const [dateFilterMode, setDateFilterMode] = useState<'all' | 'today' | 'month' | '30days' | 'custom'>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);

  const [busyAction, setBusyAction] = useState<'pdf' | 'share' | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setSelectedBankId(initialBankId || 'all');
      setSelectedAccountNumber(initialAccountNumber || 'all');
      setShareFeedback(null);
      setBusyAction(null);
    }
  }, [open, initialMode, initialBankId, initialAccountNumber]);

  // Date Filtering Helpers
  const todayIso = getLocalDateYmd();

  const bankSubAccounts = useMemo(() => {
    if (selectedBankId === 'all') return [];
    return getBankDistinctAccounts(banks.find((b) => b.id === selectedBankId));
  }, [banks, selectedBankId]);

  const dateFilteredForBank = useMemo(() => {
    let list = mode === 'accountant'
      ? transactions.filter((t) => t.scope === 'company')
      : transactions;

    if (selectedBankId !== 'all') {
      list = list.filter((t) => t.bankId === selectedBankId);
    }

    if (dateFilterMode === 'today') {
      list = list.filter((t) => t.date.slice(0, 10) === todayIso);
    } else if (dateFilterMode === 'month') {
      const nowJ = isoToJalali(todayIso);
      list = list.filter((t) => {
        const j = isoToJalali(t.date);
        return j.jy === nowJ.jy && j.jm === nowJ.jm;
      });
    } else if (dateFilterMode === '30days') {
      const limitIso = getLocalDateYmd(-30);
      list = list.filter((t) => t.date.slice(0, 10) >= limitIso);
    } else if (dateFilterMode === 'custom') {
      if (startDate) {
        list = list.filter((t) => t.date.slice(0, 10) >= startDate.slice(0, 10));
      }
      if (endDate) {
        list = list.filter((t) => t.date.slice(0, 10) <= endDate.slice(0, 10));
      }
    }

    return list;
  }, [transactions, mode, selectedBankId, dateFilterMode, startDate, endDate, todayIso]);

  const subAccountBreakdown = useMemo(() => {
    if (bankSubAccounts.length < 2) return [];
    return bankSubAccounts.map((acc) => {
      const norm = normalizeAccountToken(acc.accountNumber);
      const txs = dateFilteredForBank.filter(
        (t) => t.accountNumber && normalizeAccountToken(t.accountNumber) === norm
      );
      const debit = txs.filter((t) => t.type === 'deposit').reduce((s, t) => s + t.amount, 0);
      const credit = txs.filter((t) => t.type === 'withdrawal').reduce((s, t) => s + t.amount, 0);
      return {
        ...acc,
        count: txs.length,
        debit,
        credit,
        net: debit - credit,
      };
    });
  }, [bankSubAccounts, dateFilteredForBank]);

  const effectiveTransactions = useMemo(() => {
    let list = dateFilteredForBank;
    if (selectedBankId !== 'all' && selectedAccountNumber !== 'all') {
      const normAcc = normalizeAccountToken(selectedAccountNumber);
      list = list.filter(
        (t) => t.accountNumber && normalizeAccountToken(t.accountNumber) === normAcc
      );
    }
    return [...list].sort((a, b) => a.date.localeCompare(b.date));
  }, [dateFilteredForBank, selectedBankId, selectedAccountNumber]);

  // Running Balance Calculation (Bank is an Asset: Deposit = Debit / افزایش دارایی, Withdrawal = Credit / کاهش دارایی)
  const ledgerRows = useMemo(() => {
    let running = 0;
    return effectiveTransactions.map((tx, idx) => {
      const debit = tx.type === 'deposit' ? tx.amount : 0; // بدهکار / واریز (افزایش موجودی بانک)
      const credit = tx.type === 'withdrawal' ? tx.amount : 0; // بستانکار / برداشت (کاهش موجودی بانک)
      running += debit - credit;
      const bObj = banks.find((b) => b.id === tx.bankId);
      const bankName = bObj?.name || '—';
      const holder = bObj?.accountHolderName;
      const catName =
        tx.categoryId === null
          ? 'تعیین‌نشده'
          : categories.find((c) => c.id === tx.categoryId)?.name || 'سایر';
      return {
        tx,
        rowNumber: idx + 1,
        bankName,
        holder,
        catName,
        debit,
        credit,
        running,
      };
    });
  }, [effectiveTransactions, banks, categories]);

  const totals = useMemo(() => {
    const totalDebit = ledgerRows.reduce((s, r) => s + r.debit, 0); // جمع بدهکار (واریزها)
    const totalCredit = ledgerRows.reduce((s, r) => s + r.credit, 0); // جمع بستانکار (برداشت‌ها)
    const unreimbursed = effectiveTransactions
      .filter((t) => t.scope === 'company' && t.type === 'withdrawal' && !t.reimbursed)
      .reduce((s, t) => s + t.amount, 0);
    const unreimbursedIds = effectiveTransactions
      .filter((t) => t.scope === 'company' && t.type === 'withdrawal' && !t.reimbursed)
      .map((t) => t.id);
    return {
      totalDebit,
      totalCredit,
      net: totalDebit - totalCredit, // مثبت: مانده بدهکار (موجودی) | منفی: مانده بستانکار (کسری)
      unreimbursed,
      unreimbursedIds,
    };
  }, [ledgerRows, effectiveTransactions]);

  if (!open) return null;

  const todayStr = formatJalaliDate(todayIso);
  const selectedBankObj = banks.find((b) => b.id === selectedBankId);
  const subAccSuffix =
    selectedBankObj && selectedAccountNumber !== 'all'
      ? ` — شماره حساب ${selectedAccountNumber}`
      : '';
  const bankTitlePart = selectedBankObj
    ? `${selectedBankObj.name}${selectedBankObj.accountHolderName ? ` (به نام ${selectedBankObj.accountHolderName})` : ''}${subAccSuffix}`
    : 'همه حساب‌ها و بانک‌ها';

  const dateRangeLabel =
    dateFilterMode === 'today'
      ? 'امروز'
      : dateFilterMode === 'month'
      ? 'ماه جاری'
      : dateFilterMode === '30days'
      ? '۳۰ روز اخیر'
      : dateFilterMode === 'custom' && (startDate || endDate)
      ? `${startDate ? `از ${formatJalaliDate(startDate)}` : ''} ${endDate ? `تا ${formatJalaliDate(endDate)}` : ''}`
      : 'همه تاریخ‌ها';

  const docFullPeriodLabel = `${bankTitlePart} · ${dateRangeLabel}`;
  const ownerTitle =
    [profile.businessName, profile.fullName || 'حسابداری کوچک من'].filter(Boolean).join(' · ');
  const unitLabel = displayCurrency === 'rial' ? 'ریال' : 'تومان';
  const fmtAmt = (valToman: number) =>
    formatNumber(displayCurrency === 'rial' ? valToman * 10 : valToman);
  const amountTextClass = (valToman: number) => {
    const len = fmtAmt(Math.abs(valToman)).length;
    if (len >= 12) return 'text-[8.5px] min-[400px]:text-[9.5px] sm:text-xs';
    if (len >= 9) return 'text-[9.5px] min-[400px]:text-[10.5px] sm:text-xs';
    return 'text-[10.5px] min-[400px]:text-[11.5px] sm:text-sm';
  };

  const buildPdfSpec = (): PrintableDocumentSpec => {
    const docTitle =
      mode === 'accountant'
        ? 'صورت اسناد تنخواه و هزینه‌های شرکتی'
        : `صورت‌حساب بانکی (${bankTitlePart})`;

    return {
      title: docTitle,
      subtitle: ownerTitle,
      metaRightLines: [
        `حساب: ${bankTitlePart}`,
        `صاحب حساب: ${selectedBankObj?.accountHolderName || profile.fullName || '—'}`,
        profile.phone ? `شماره تماس: ${toPersianDigits(profile.phone)}` : 'امور مالی و حسابداری',
      ],
      metaLeftLines: [
        `بازه تاریخی: ${dateRangeLabel}`,
        `تاریخ صدور: ${todayStr}`,
        `تعداد تراکنش: ${toPersianDigits(ledgerRows.length)} ردیف`,
      ],
      kpis: [
        {
          label: 'جمع بدهکار (واریز)',
          value: formatCurrency(totals.totalDebit, displayCurrency),
          tone: 'emerald',
        },
        {
          label: 'جمع بستانکار (برداشت)',
          value: formatCurrency(totals.totalCredit, displayCurrency),
          tone: 'rose',
        },
        {
          label: mode === 'accountant' ? 'مانده تنخواه تسویه‌نشده' : 'تراز / مانده دوره',
          value:
            formatCurrency(
              mode === 'accountant' ? totals.unreimbursed : Math.abs(totals.net),
              displayCurrency
            ) + (mode === 'accountant' ? '' : totals.net > 0 ? ' (بدهکار)' : totals.net < 0 ? ' (بستانکار)' : ' (تسویه)'),
          tone: totals.net >= 0 ? 'emerald' : 'rose',
        },
      ],
      columns: [
        { header: 'تاریخ', widthWeight: 14, align: 'right' },
        { header: 'شرح و بابت', widthWeight: 36, align: 'right' },
        { header: 'بدهکار (واریز)', widthWeight: 16, align: 'center' },
        { header: 'بستانکار (برداشت)', widthWeight: 16, align: 'center' },
        { header: 'مانده', widthWeight: 18, align: 'left' },
      ],
      rows: ledgerRows.map((r) => [
        { text: formatJalaliNumeric(r.tx.date) },
        {
          text: r.catName,
          subText:
            [
              r.bankName,
              r.tx.accountNumber ? `حساب: ${r.tx.accountNumber}` : '',
              r.tx.partyName && !(r.tx.note || '').includes(r.tx.partyName)
                ? `طرف‌حساب: ${r.tx.partyName}`
                : '',
              r.tx.note,
            ]
              .filter(Boolean)
              .join(' — ') || undefined,
          tone: 'bold',
        },
        {
          text: r.debit > 0 ? formatCurrency(r.debit, displayCurrency) : '—',
          tone: r.debit > 0 ? 'emerald' : 'slate',
          align: 'center',
        },
        {
          text: r.credit > 0 ? formatCurrency(r.credit, displayCurrency) : '—',
          tone: r.credit > 0 ? 'rose' : 'slate',
          align: 'center',
        },
        {
          text:
            r.running === 0
              ? '۰'
              : `${formatCurrency(Math.abs(r.running), displayCurrency)} ${
                  r.running > 0 ? 'بد' : 'بس'
                }`,
          tone: r.running > 0 ? 'emerald' : r.running < 0 ? 'rose' : 'slate',
          align: 'left',
        },
      ]),
      footerSummaryRow: [
        { text: 'جمع کل دوره', tone: 'bold' },
        { text: `${toPersianDigits(ledgerRows.length)} سند` },
        {
          text: formatCurrency(totals.totalDebit, displayCurrency),
          tone: 'emerald',
          align: 'center',
        },
        {
          text: formatCurrency(totals.totalCredit, displayCurrency),
          tone: 'rose',
          align: 'center',
        },
        {
          text: `${formatCurrency(Math.abs(totals.net), displayCurrency)} ${
            totals.net > 0 ? 'بد' : totals.net < 0 ? 'بس' : 'تسویه'
          }`,
          tone: totals.net >= 0 ? 'emerald' : 'rose',
          align: 'left',
        },
      ],
      rightSignatureLabel: `تنظیم‌کننده: ${profile.fullName || '...........................'}`,
      leftSignatureLabel: 'تایید و امضای امور مالی: ...........................',
    };
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    setShareFeedback(null);
    try {
      const spec = buildPdfSpec();
      const fileName = `${
        mode === 'accountant' ? 'soorat-tankhah' : 'soorat-hesab-bank'
      }-${getLocalDateYmd()}.pdf`;
      const ok = await exportAndDownloadPdf(spec, fileName);
      setShareFeedback(
        ok
          ? 'فایل PDF در پوشه دانلودهای گوشی ذخیره شد.'
          : 'خطا در ذخیره فایل PDF.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSharePdfFile = async () => {
    setBusyAction('share');
    setShareFeedback(null);
    try {
      const spec = buildPdfSpec();
      const fileName = `${
        mode === 'accountant' ? 'soorat-tankhah' : 'soorat-hesab-bank'
      }-${getLocalDateYmd()}.pdf`;
      const title =
        mode === 'accountant'
          ? `صورت تنخواه شرکتی — ${ownerTitle}`
          : `صورت‌حساب بانکی — ${bankTitlePart}`;
      const caption = `${title}\nبازه: ${dateRangeLabel}\nبدهکار (واریز): ${formatCurrency(
        totals.totalDebit,
        displayCurrency
      )} | بستانکار (برداشت): ${formatCurrency(totals.totalCredit, displayCurrency)}`;

      const res = await exportAndSharePdfFile(spec, fileName, title, caption);
      if (res.ok) {
        setShareFeedback(
          res.method === 'download_fallback'
            ? 'فایل PDF ساخته و دانلود شد.'
            : 'پنجره اشتراک‌گذاری فایل PDF باز شد.'
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrintPage = () => {
    if (isRunningInAndroidApk() && window.AndroidBridge?.printCurrentPage) {
      window.AndroidBridge.printCurrentPage('Hesabdari_Statement');
      return;
    }
    window.print();
  };

  const handleExportAccountantCsv = () => {
    const header = [
      'ردیف',
      'تاریخ شمسی',
      'بانک / حساب',
      'شماره حساب',
      'صاحب حساب',
      'بابت',
      'بدهکار - واریز (تومان)',
      'بستانکار - برداشت (تومان)',
      'مانده (تومان)',
      'تشخیص',
      'شرح سند',
    ].join(',');
    const rows = ledgerRows.map((r) => {
      const t = r.tx;
      return [
        r.rowNumber,
        formatJalaliNumeric(t.date),
        `"${r.bankName}"`,
        `"${t.accountNumber || ''}"`,
        `"${r.holder || ''}"`,
        `"${r.catName}"`,
        r.debit,
        r.credit,
        Math.abs(r.running),
        r.running > 0 ? 'بد' : r.running < 0 ? 'بس' : 'صفر',
        `"${(t.note || '').replace(/"/g, '""')}"`,
      ].join(',');
    });
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    downloadTextFile(
      `soorat-hesab-${getLocalDateYmd()}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    setShareFeedback('فایل اکسل دو ستونی (بدهکار / بستانکار / مانده) دانلود شد.');
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-100/95 dark:bg-[#0b0c0e]/95 backdrop-blur-xl text-slate-900 dark:text-white overflow-hidden">
      {/* 1. Ultra-Compact Top Header Bar */}
      <header className="no-print glass-header px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl glass-subtle hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-extrabold truncate text-slate-900 dark:text-white">
              {mode === 'accountant' ? 'صورت اسناد تنخواه' : 'صورت‌حساب بانکی'}
            </h1>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {docFullPeriodLabel}
            </p>
          </div>
        </div>

        {/* Action Buttons: Compact & Direct */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleSharePdfFile()}
            className="h-9 px-3 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-black flex items-center gap-1.5 transition-opacity hover:opacity-95 shadow-sm"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">{busyAction === 'share' ? 'آماده‌سازی…' : 'ارسال PDF'}</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleDownloadPdf()}
            className="h-9 px-2.5 sm:px-3 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 text-xs font-bold flex items-center gap-1.5 transition-colors"
            title="دانلود فایل PDF"
          >
            <FileDown className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
            <span className="hidden sm:inline">دانلود</span>
          </button>

          <button
            type="button"
            onClick={handleExportAccountantCsv}
            className="h-9 px-2.5 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 text-xs font-bold flex items-center gap-1 transition-colors"
            title="دانلود فایل اکسل (CSV)"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">اکسل</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPage}
            className="h-9 w-9 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
            title="چاپ صورت‌حساب"
          >
            <Printer className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* 2. Fast Filter Bar: Which Bank? What Date Range? */}
      <div className="no-print glass-subtle border-b border-slate-900/10 dark:border-white/10 px-3 sm:px-6 py-2 shrink-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Bank & Sub-Account Selector */}
          <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-[170px]">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 shrink-0">بانک:</span>
            <select
              value={selectedBankId}
              onChange={(e) => {
                setSelectedBankId(e.target.value);
                setSelectedAccountNumber('all');
              }}
              className="flex-1 min-w-[140px] max-w-xs h-8 px-2 rounded-xl glass-input text-xs font-bold text-slate-900 dark:text-white"
            >
              <option value="all" className="dark:bg-slate-900">همه حساب‌ها و بانک‌ها</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id} className="dark:bg-slate-900">
                  {b.name} {b.accountHolderName ? `(${b.accountHolderName})` : ''} {b.cardLast4 ? `• ${b.cardLast4}` : ''}
                </option>
              ))}
            </select>
            {bankSubAccounts.length >= 2 && (
              <select
                value={selectedAccountNumber}
                onChange={(e) => setSelectedAccountNumber(e.target.value)}
                className="flex-1 min-w-[145px] max-w-xs h-8 px-2 rounded-xl glass-input text-xs font-mono font-bold text-teal-800 dark:text-[#b4f434]"
              >
                <option value="all" className="dark:bg-slate-900">همه شماره‌حساب‌های این بانک</option>
                {bankSubAccounts.map((acc) => (
                  <option key={acc.accountNumber} value={acc.accountNumber} className="dark:bg-slate-900">
                    {acc.accountNumber}
                    {acc.label ? ` (${acc.label})` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Quick Date Presets */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'همه' },
                { id: 'month', label: 'ماه جاری' },
                { id: '30days', label: '۳۰ روز اخیر' },
                { id: 'today', label: 'امروز' },
                { id: 'custom', label: 'تقویم دلخواه' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setDateFilterMode(preset.id);
                  if (preset.id === 'custom') setShowFilters(true);
                }}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all ${
                  dateFilterMode === preset.id
                    ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 font-extrabold shadow-xs'
                    : 'glass-card text-slate-700 dark:text-slate-300'
                }`}
              >
                {preset.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`h-7 px-2 rounded-lg text-xs flex items-center gap-1 transition-colors ${
                showFilters
                  ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950'
                  : 'glass-card text-slate-600 dark:text-slate-300'
              }`}
              title="تنظیم دقیق تاریخ با تقویم شمسی"
            >
              <Calendar className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Expandable Custom Jalali Date Picker Strip */}
        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-900/10 dark:border-white/10">
            <JalaliDateInput
              value={startDate || todayIso}
              onChange={setStartDate}
              label="از تاریخ (شمسی):"
              className="text-xs"
            />
            <JalaliDateInput
              value={endDate || todayIso}
              onChange={setEndDate}
              label="تا تاریخ (شمسی):"
              className="text-xs"
            />
          </div>
        )}

        {shareFeedback && (
          <div className="text-xs text-teal-800 dark:text-[#b4f434] font-bold bg-teal-500/10 dark:bg-[#b4f434]/10 border border-teal-500/25 dark:border-[#b4f434]/25 p-2 rounded-xl backdrop-blur-md">
            {shareFeedback}
          </div>
        )}
      </div>

      {/* 3. Three-Column Summary Bar: بدهکار (واریز) | بستانکار (برداشت) | مانده نهایی */}
      <div className="border-b border-slate-900/10 dark:border-white/10 px-2 sm:px-6 py-2 shrink-0 grid grid-cols-3 gap-1.5 sm:gap-2.5 text-center">
        <div className="min-w-0 overflow-hidden px-1.5 py-2 rounded-xl bg-emerald-500/10 backdrop-blur-md border border-emerald-500/25 flex flex-col items-center justify-center">
          <div className="text-[9.5px] sm:text-[11px] text-emerald-700 dark:text-emerald-400 font-bold truncate max-w-full">
            بدهکار (واریز)
          </div>
          <div
            dir="ltr"
            className={`mt-0.5 font-black tabular-nums leading-tight text-emerald-800 dark:text-emerald-300 max-w-full ${amountTextClass(
              totals.totalDebit
            )}`}
          >
            {fmtAmt(totals.totalDebit)}
          </div>
          <div className="text-[9px] font-medium text-emerald-600/90 dark:text-emerald-400/90 mt-0.5">
            {unitLabel}
          </div>
        </div>

        <div className="min-w-0 overflow-hidden px-1.5 py-2 rounded-xl bg-rose-500/10 backdrop-blur-md border border-rose-500/25 flex flex-col items-center justify-center">
          <div className="text-[9.5px] sm:text-[11px] text-rose-700 dark:text-rose-400 font-bold truncate max-w-full">
            بستانکار (برداشت)
          </div>
          <div
            dir="ltr"
            className={`mt-0.5 font-black tabular-nums leading-tight text-rose-800 dark:text-rose-300 max-w-full ${amountTextClass(
              totals.totalCredit
            )}`}
          >
            {fmtAmt(totals.totalCredit)}
          </div>
          <div className="text-[9px] font-medium text-rose-600/90 dark:text-rose-400/90 mt-0.5">
            {unitLabel}
          </div>
        </div>

        <div className="min-w-0 overflow-hidden px-1.5 py-2 rounded-xl glass-card flex flex-col items-center justify-center">
          <div className="flex items-center justify-center gap-1 max-w-full">
            <span className="text-[9.5px] sm:text-[11px] text-slate-600 dark:text-slate-300 font-bold truncate">
              مانده تراز
            </span>
            {totals.net !== 0 && (
              <span
                className={`text-[8.5px] font-black px-1 py-0.2 rounded shrink-0 ${
                  totals.net > 0
                    ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-500/20 text-rose-800 dark:text-rose-300'
                }`}
              >
                {totals.net > 0 ? 'بد' : 'بس'}
              </span>
            )}
          </div>
          <div
            dir="ltr"
            className={`mt-0.5 font-black tabular-nums leading-tight max-w-full ${
              totals.net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
            } ${amountTextClass(totals.net)}`}
          >
            {fmtAmt(Math.abs(totals.net))}
          </div>
          <div className="text-[9px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">{unitLabel}</div>
        </div>
      </div>

      {/* Accounting Nature Helper Note */}
      <div className="no-print glass-subtle border-b border-slate-900/10 dark:border-white/10 px-2.5 sm:px-6 py-1.5 text-[9.5px] sm:text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-1">
        <span>
          دفاتر حسابداری: واریز = <strong className="text-emerald-600 dark:text-emerald-400">بدهکار</strong> · برداشت = <strong className="text-rose-600 dark:text-rose-400">بستانکار</strong> · موجودی مثبت = <strong className="text-emerald-600 dark:text-emerald-400">بد</strong>
        </span>
        <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
          واحد: {unitLabel} · {toPersianDigits(ledgerRows.length)} تراکنش
        </span>
      </div>

      {/* Per-Sub-Account Breakdown Strip (for multi-account banks like Refah with 3 accounts) */}
      {subAccountBreakdown.length >= 2 && (
        <div className="no-print px-2 sm:px-6 py-2 border-b border-slate-900/10 dark:border-white/10 overflow-x-auto no-scrollbar shrink-0">
          <div className="flex items-stretch gap-2 min-w-max">
            {subAccountBreakdown.map((acc) => {
              const active = selectedAccountNumber === acc.accountNumber;
              return (
                <button
                  key={acc.accountNumber}
                  type="button"
                  onClick={() =>
                    setSelectedAccountNumber(active ? 'all' : acc.accountNumber)
                  }
                  className={`text-right px-3 py-1.5 rounded-xl border transition-all min-w-[165px] ${
                    active
                      ? 'bg-teal-600/15 dark:bg-[#b4f434]/15 border-teal-500 dark:border-[#b4f434]'
                      : 'glass-card border-slate-900/10 dark:border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span dir="ltr" className="font-mono text-[10.5px] font-black text-slate-900 dark:text-white">
                      {acc.accountNumber}
                    </span>
                    <span className="text-[9px] text-slate-500 dark:text-slate-400">
                      {toPersianDigits(acc.count)} سند
                    </span>
                  </div>
                  {acc.label && (
                    <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                      {acc.label}
                    </div>
                  )}
                  <div className="flex items-center gap-2 mt-0.5 text-[9.5px] tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                      +{fmtAmt(acc.debit)}
                    </span>
                    <span className="text-rose-700 dark:text-rose-400 font-bold">
                      −{fmtAmt(acc.credit)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Full-Screen Responsive Ledger Table: 100% Width, Zero Horizontal Scroll */}
      <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain p-1.5 sm:p-4">
        <div className="w-full rounded-2xl glass-card overflow-hidden">
          <table className="w-full table-fixed text-right border-collapse text-xs">
            <colgroup>
              <col className="w-[12%]" />
              <col className="w-[24%]" />
              <col className="w-[21%]" />
              <col className="w-[21%]" />
              <col className="w-[22%]" />
            </colgroup>
            <thead>
              <tr className="bg-slate-900/95 dark:bg-slate-950/95 text-white text-[10px] sm:text-[11px] select-none">
                <th className="py-2.5 px-0.5 sm:px-1 font-bold border-l border-white/10 text-center">
                  تاریخ
                </th>
                <th className="py-2.5 px-1.5 sm:px-2 font-bold border-l border-white/10">
                  شرح و بابت
                </th>
                <th className="py-2.5 px-0.5 sm:px-1 text-center font-bold bg-emerald-950/75 border-l border-white/10 text-emerald-300">
                  <div>بدهکار</div>
                  <div className="text-[8.5px] font-normal text-emerald-400/80">واریز ({unitLabel})</div>
                </th>
                <th className="py-2.5 px-0.5 sm:px-1 text-center font-bold bg-rose-950/75 border-l border-white/10 text-rose-300">
                  <div>بستانکار</div>
                  <div className="text-[8.5px] font-normal text-rose-400/80">برداشت ({unitLabel})</div>
                </th>
                <th className="py-2.5 px-0.5 sm:px-1 text-center font-bold">
                  <div>مانده</div>
                  <div className="text-[8.5px] font-normal text-slate-400">{unitLabel} / نوع</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
              {ledgerRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400 text-xs">
                    هیچ تراکنشی مطابق فیلترهای انتخابی یافت نشد.
                  </td>
                </tr>
              ) : (
                ledgerRows.map((r, idx) => (
                  <tr
                    key={r.tx.id}
                    className={`transition-colors ${
                      idx % 2 === 0
                        ? 'bg-transparent'
                        : 'bg-slate-900/[0.025] dark:bg-white/[0.03]'
                    }`}
                  >
                    {/* Date */}
                    <td className="py-2 px-0.5 sm:px-1 text-center border-l border-slate-900/10 dark:border-white/10 overflow-hidden">
                      <div className="flex flex-col items-center justify-center leading-tight">
                        <span className="text-[10px] sm:text-xs font-bold tabular-nums text-slate-800 dark:text-slate-200">
                          {formatJalaliNumeric(r.tx.date).slice(5)}
                        </span>
                        <span className="text-[8.5px] text-slate-400 tabular-nums mt-0.5">
                          {toPersianDigits(r.tx.date.slice(11, 16))}
                        </span>
                      </div>
                    </td>

                    {/* Description / Bank */}
                    <td className="py-2 px-1 sm:px-2 border-l border-slate-900/10 dark:border-white/10 min-w-0 overflow-hidden">
                      <div className="font-extrabold text-slate-900 dark:text-white text-[10px] sm:text-xs leading-snug line-clamp-2 break-words">
                        {r.catName}
                      </div>
                      {r.tx.partyName && (
                        <div className="text-[9px] font-bold text-teal-700 dark:text-[#b4f434] truncate mt-0.5">
                          طرف‌حساب: {r.tx.partyName}
                        </div>
                      )}
                      <div className="text-[9px] sm:text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {r.bankName}
                        {r.tx.accountNumber ? ` (${r.tx.accountNumber})` : ''}
                        {r.tx.note ? ` · ${r.tx.note}` : ''}
                      </div>
                    </td>

                    {/* Debit (Deposit / واریز) */}
                    <td className="py-2 px-0.5 sm:px-1.5 text-center border-l border-slate-900/10 dark:border-white/10 text-emerald-700 dark:text-emerald-400 bg-emerald-500/[0.04] overflow-hidden">
                      {r.debit > 0 ? (
                        <span
                          dir="ltr"
                          className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                            r.debit
                          )}`}
                        >
                          {fmtAmt(r.debit)}
                        </span>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600 font-bold text-xs">—</span>
                      )}
                    </td>

                    {/* Credit (Withdrawal / برداشت) */}
                    <td className="py-2 px-0.5 sm:px-1.5 text-center border-l border-slate-900/10 dark:border-white/10 text-rose-700 dark:text-rose-400 bg-rose-500/[0.04] overflow-hidden">
                      {r.credit > 0 ? (
                        <span
                          dir="ltr"
                          className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                            r.credit
                          )}`}
                        >
                          {fmtAmt(r.credit)}
                        </span>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-600 font-bold text-xs">—</span>
                      )}
                    </td>

                    {/* Running Balance */}
                    <td className="py-2 px-0.5 sm:px-1.5 text-center overflow-hidden">
                      {r.running === 0 ? (
                        <span className="text-slate-400 dark:text-slate-500 font-bold text-xs">۰</span>
                      ) : (
                        <div className="flex flex-col items-center justify-center min-w-0">
                          <span
                            dir="ltr"
                            className={`inline-block max-w-full font-black tabular-nums leading-tight text-slate-900 dark:text-white ${amountTextClass(
                              r.running
                            )}`}
                          >
                            {fmtAmt(Math.abs(r.running))}
                          </span>
                          <span
                            className={`text-[8.5px] font-black px-1.5 py-0.2 rounded mt-0.5 ${
                              r.running > 0
                                ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                : 'bg-rose-500/20 text-rose-800 dark:text-rose-300'
                            }`}
                          >
                            {r.running > 0 ? 'بد' : 'بس'}
                          </span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {ledgerRows.length > 0 && (
              <tfoot>
                <tr className="bg-slate-900/[0.05] dark:bg-white/[0.06] border-t-2 border-slate-900/15 dark:border-white/15 font-black">
                  <td colSpan={2} className="py-2.5 px-1.5 sm:px-2 text-[10px] sm:text-xs text-slate-900 dark:text-white border-l border-slate-900/15 dark:border-white/15 overflow-hidden">
                    جمع کل ({toPersianDigits(ledgerRows.length)})
                  </td>
                  <td className="py-2.5 px-0.5 sm:px-1.5 text-center text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-l border-slate-900/15 dark:border-white/15 overflow-hidden">
                    <span
                      dir="ltr"
                      className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                        totals.totalDebit
                      )}`}
                    >
                      {fmtAmt(totals.totalDebit)}
                    </span>
                  </td>
                  <td className="py-2.5 px-0.5 sm:px-1.5 text-center text-rose-700 dark:text-rose-400 bg-rose-500/10 border-l border-slate-900/15 dark:border-white/15 overflow-hidden">
                    <span
                      dir="ltr"
                      className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                        totals.totalCredit
                      )}`}
                    >
                      {fmtAmt(totals.totalCredit)}
                    </span>
                  </td>
                  <td className="py-2.5 px-0.5 sm:px-1.5 text-center text-slate-900 dark:text-white overflow-hidden">
                    {totals.net === 0 ? (
                      <span className="text-slate-400 font-bold text-xs">۰</span>
                    ) : (
                      <div className="flex flex-col items-center justify-center min-w-0">
                        <span
                          dir="ltr"
                          className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                            totals.net
                          )}`}
                        >
                          {fmtAmt(Math.abs(totals.net))}
                        </span>
                        <span
                          className={`text-[8.5px] font-black px-1.5 py-0.2 rounded mt-0.5 ${
                            totals.net > 0
                              ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                              : 'bg-rose-500/20 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {totals.net > 0 ? 'بد' : 'بس'}
                        </span>
                      </div>
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </main>
    </div>
  );
};
