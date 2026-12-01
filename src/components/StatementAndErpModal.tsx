import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Download,
  FileDown,
  FileText,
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
  toPersianDigits,
} from '../utils/jalali';
import { downloadTextFile, isRunningInAndroidApk } from '../utils/notifications';
import { MobileStatementFrame } from './MobileStatementFrame';

interface StatementAndErpModalProps {
  open: boolean;
  initialMode: 'report' | 'accountant';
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
  const [busyAction, setBusyAction] = useState<'pdf' | 'share' | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setShareFeedback(null);
      setBusyAction(null);
    }
  }, [open, initialMode]);

  const statementTx = useMemo(() => {
    const base =
      mode === 'accountant'
        ? transactions.filter((t) => t.scope === 'company')
        : transactions;
    return [...base].sort((a, b) => a.date.localeCompare(b.date));
  }, [transactions, mode]);

  // Compute running balance & separate Debit (بدهکار / برداشت) and Credit (بستانکار / واریز) columns
  const ledgerRows = useMemo(() => {
    let running = 0;
    return statementTx.map((tx, idx) => {
      const debit = tx.type === 'withdrawal' ? tx.amount : 0; // بدهکار / برداشت
      const credit = tx.type === 'deposit' ? tx.amount : 0; // بستانکار / واریز
      running += credit - debit;
      const bankName = banks.find((b) => b.id === tx.bankId)?.name || '—';
      const catName =
        tx.categoryId === null
          ? 'تعیین‌نشده'
          : categories.find((c) => c.id === tx.categoryId)?.name || 'سایر';
      return {
        tx,
        rowNumber: idx + 1,
        bankName,
        catName,
        debit,
        credit,
        running,
      };
    });
  }, [statementTx, banks, categories]);

  const totals = useMemo(() => {
    const totalCredit = ledgerRows.reduce((s, r) => s + r.credit, 0);
    const totalDebit = ledgerRows.reduce((s, r) => s + r.debit, 0);
    const unreimbursed = statementTx
      .filter((t) => t.scope === 'company' && t.type === 'withdrawal' && !t.reimbursed)
      .reduce((s, t) => s + t.amount, 0);
    const unreimbursedIds = statementTx
      .filter((t) => t.scope === 'company' && t.type === 'withdrawal' && !t.reimbursed)
      .map((t) => t.id);
    return {
      totalCredit,
      totalDebit,
      net: totalCredit - totalDebit,
      unreimbursed,
      unreimbursedIds,
    };
  }, [ledgerRows, statementTx]);

  if (!open) return null;

  const todayStr = formatJalaliDate(new Date().toISOString());
  const ownerTitle =
    [profile.businessName, profile.fullName || 'حسابداری کوچک من'].filter(Boolean).join(' · ');

  const buildPdfSpec = (): PrintableDocumentSpec => {
    const docTitle =
      mode === 'accountant'
        ? 'صورت اسناد تنخواه و هزینه‌های شرکتی'
        : `صورت‌حساب بانکی و گردش مالی (${periodLabel})`;

    return {
      title: docTitle,
      subtitle: ownerTitle,
      metaRightLines: [
        `صاحب حساب / مجموعه: ${ownerTitle}`,
        profile.phone ? `شماره تماس: ${toPersianDigits(profile.phone)}` : 'واحد مالی و حسابداری',
      ],
      metaLeftLines: [
        `دوره گزارش: ${periodLabel}`,
        `تاریخ صدور: ${todayStr}`,
        `تعداد ردیف: ${toPersianDigits(ledgerRows.length)}`,
      ],
      kpis: [
        {
          label: 'جمع بدهکار (برداشت)',
          value: formatCurrency(totals.totalDebit, displayCurrency),
          tone: 'rose',
        },
        {
          label: 'جمع بستانکار (واریز)',
          value: formatCurrency(totals.totalCredit, displayCurrency),
          tone: 'emerald',
        },
        {
          label: mode === 'accountant' ? 'مانده تنخواه تسویه‌نشده' : 'تراز / مانده خالص',
          value: formatCurrency(
            mode === 'accountant' ? totals.unreimbursed : totals.net,
            displayCurrency
          ),
          tone: totals.net >= 0 ? 'emerald' : 'amber',
        },
      ],
      columns: [
        { header: 'تاریخ', widthWeight: 13, align: 'right' },
        { header: 'بانک / حساب', widthWeight: 16, align: 'right' },
        { header: 'شرح و بابت', widthWeight: 27, align: 'right' },
        { header: 'بدهکار (برداشت)', widthWeight: 15, align: 'center' },
        { header: 'بستانکار (واریز)', widthWeight: 15, align: 'center' },
        { header: 'مانده', widthWeight: 14, align: 'left' },
      ],
      rows: ledgerRows.map((r) => [
        { text: formatJalaliNumeric(r.tx.date) },
        { text: r.bankName },
        {
          text: r.catName,
          subText: r.tx.note || undefined,
          tone: 'bold',
        },
        {
          text: r.debit > 0 ? formatCurrency(r.debit, displayCurrency) : '—',
          tone: r.debit > 0 ? 'rose' : 'slate',
          align: 'center',
        },
        {
          text: r.credit > 0 ? formatCurrency(r.credit, displayCurrency) : '—',
          tone: r.credit > 0 ? 'emerald' : 'slate',
          align: 'center',
        },
        {
          text:
            r.running === 0
              ? '۰'
              : `${formatCurrency(Math.abs(r.running), displayCurrency)} ${
                  r.running >= 0 ? 'بس' : 'بد'
                }`,
          tone: r.running >= 0 ? 'emerald' : 'rose',
          align: 'left',
        },
      ]),
      footerSummaryRow: [
        { text: 'جمع کل دوره', tone: 'bold' },
        { text: `${toPersianDigits(ledgerRows.length)} سند` },
        { text: '' },
        {
          text: formatCurrency(totals.totalDebit, displayCurrency),
          tone: 'rose',
          align: 'center',
        },
        {
          text: formatCurrency(totals.totalCredit, displayCurrency),
          tone: 'emerald',
          align: 'center',
        },
        {
          text: `${formatCurrency(Math.abs(totals.net), displayCurrency)} ${
            totals.net >= 0 ? 'بس' : 'بد'
          }`,
          tone: totals.net >= 0 ? 'emerald' : 'rose',
          align: 'left',
        },
      ],
      rightSignatureLabel: `تنظیم‌کننده: ${profile.fullName || '...........................'}`,
      leftSignatureLabel: 'تایید و امضای واحد مالی: ...........................',
    };
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    setShareFeedback(null);
    try {
      const spec = buildPdfSpec();
      const fileName = `${
        mode === 'accountant' ? 'soorat-tankhah' : 'soorat-hesab-bank'
      }-${new Date().toISOString().slice(0, 10)}.pdf`;
      const ok = await exportAndDownloadPdf(spec, fileName);
      setShareFeedback(
        ok
          ? 'فایل PDF با موفقیت ساخته و در پوشه دانلودها (Downloads) ذخیره شد.'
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
      }-${new Date().toISOString().slice(0, 10)}.pdf`;
      const title =
        mode === 'accountant'
          ? `صورت تنخواه شرکتی — ${ownerTitle}`
          : `صورت‌حساب مالی — ${periodLabel}`;
      const caption = `${title}\nجمع بدهکار: ${formatCurrency(
        totals.totalDebit,
        displayCurrency
      )} | جمع بستانکار: ${formatCurrency(totals.totalCredit, displayCurrency)}`;

      const res = await exportAndSharePdfFile(spec, fileName, title, caption);
      if (res.ok) {
        setShareFeedback(
          res.method === 'download_fallback'
            ? 'فایل PDF ساخته و دانلود شد و آماده ارسال است.'
            : 'پنجره اشتراک‌گذاری فایل PDF باز شد؛ برنامه مورد نظر خود را انتخاب کنید.'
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
      'حوزه',
      'بابت',
      'بدهکار - برداشت (تومان)',
      'بستانکار - واریز (تومان)',
      'مانده (تومان)',
      'وضعیت تسویه تنخواه',
      'شرح سند',
    ].join(',');
    const rows = ledgerRows.map((r) => {
      const t = r.tx;
      const scopeLabel = t.scope === 'company' ? 'تنخواه شرکتی' : 'جیب شخصی';
      const reimbLabel =
        t.scope === 'company' && t.type === 'withdrawal'
          ? t.reimbursed
            ? 'تسویه‌شده'
            : 'در انتظار تسویه'
          : '—';
      return [
        r.rowNumber,
        formatJalaliNumeric(t.date),
        `"${r.bankName}"`,
        scopeLabel,
        `"${r.catName}"`,
        r.debit,
        r.credit,
        r.running,
        reimbLabel,
        `"${(t.note || '').replace(/"/g, '""')}"`,
      ].join(',');
    });
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    downloadTextFile(
      `${mode === 'accountant' ? 'tankhah-sherkat' : 'soorat-hesab'}-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    setShareFeedback('فایل اکسل دو ستونی (بدهکار / بستانکار) دانلود شد.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="print-only-sheet w-full sm:max-w-3xl max-h-[95vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Controls (Hidden in Print) */}
        <div className="no-print space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                صورت‌حساب دو ستونی (بدهکار / بستانکار) · خروجی PDF و اشتراک فایل
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                نمایش در قاب مخصوص موبایل با قابلیت زوم دو انگشتی، خروجی پی‌دی‌اف و ارسال مستقیم فایل
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-2xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
              aria-label="بستن"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('report')}
                className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  mode === 'report'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>صورت‌حساب بانک / مالی</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('accountant')}
                className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  mode === 'accountant'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>تنخواه حسابدار شرکت</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleSharePdfFile()}
                className="h-10 px-4 rounded-xl bg-teal-600 text-white text-xs font-extrabold hover:bg-teal-700 disabled:opacity-60 shadow-sm flex items-center gap-1.5"
              >
                <Share2 className="w-4 h-4" />
                <span>
                  {busyAction === 'share'
                    ? 'در حال آماده‌سازی فایل...'
                    : 'خروجی پی‌دی‌اف و ارسال'}
                </span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleDownloadPdf()}
                className="h-10 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-60 flex items-center gap-1.5"
              >
                <FileDown className="w-4 h-4 text-amber-400" />
                <span>{busyAction === 'pdf' ? 'در حال ساخت PDF...' : 'دانلود خروجی پی‌دی‌اف'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportAccountantCsv}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5 text-teal-600" />
                <span>اکسل</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPage}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1"
                title="چاپ مستقیم"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">چاپ</span>
              </button>
            </div>
          </div>

          {shareFeedback && (
            <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-3.5 py-2 text-xs text-teal-800 dark:text-teal-200 font-medium">
              {shareFeedback}
            </div>
          )}

          {mode === 'accountant' && totals.unreimbursedIds.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-amber-900 font-medium">
                {toPersianDigits(totals.unreimbursedIds.length)} سند تنخواه شرکتی هنوز تسویه نشده است.
              </span>
              <button
                type="button"
                onClick={() => onMarkCompanyReimbursed(totals.unreimbursedIds)}
                className="h-8 px-3 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 whitespace-nowrap"
              >
                ثبت تسویه تنخواه
              </button>
            </div>
          )}
        </div>

        {/* Chic Mobile Frame with Two-Finger Pinch-to-Zoom */}
        <MobileStatementFrame badgeText="قاب موبایل · با دو انگشت روی صورت‌حساب زوم کنید">
          <div className="p-4 sm:p-5 space-y-4">
            {/* Official Header inside Mobile Sheet */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
              <div>
                <div className="text-sm sm:text-base font-extrabold text-slate-900">
                  {mode === 'accountant'
                    ? 'صورت اسناد تنخواه شرکتی'
                    : 'صورت‌حساب بانکی و گردش مالی'}
                </div>
                <div className="text-[11px] text-slate-600 mt-1 font-medium">{ownerTitle}</div>
              </div>
              <div className="text-left text-[11px] text-slate-600 space-y-0.5 shrink-0">
                <div className="font-bold text-slate-800">{periodLabel}</div>
                <div>صدور: {todayStr}</div>
                <div>تعداد: {toPersianDigits(ledgerRows.length)} ردیف</div>
              </div>
            </div>

            {/* 3 KPI Boxes: Debit | Credit | Net Balance */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5">
                <div className="text-[10px] text-rose-700 font-semibold">جمع بدهکار (برداشت)</div>
                <div className="text-xs font-extrabold text-rose-700 tabular-nums mt-1">
                  {formatCurrency(totals.totalDebit, displayCurrency)}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                <div className="text-[10px] text-emerald-700 font-semibold">جمع بستانکار (واریز)</div>
                <div className="text-xs font-extrabold text-emerald-700 tabular-nums mt-1">
                  {formatCurrency(totals.totalCredit, displayCurrency)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] text-slate-500 font-semibold">
                  {mode === 'accountant'
                    ? 'تنخواه تسویه‌نشده'
                    : totals.net >= 0
                    ? 'تراز خالص (مثبت)'
                    : 'تراز خالص (منفی)'}
                </div>
                <div
                  className={`text-xs font-extrabold tabular-nums mt-1 ${
                    mode === 'accountant'
                      ? 'text-amber-700'
                      : totals.net >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-700'
                  }`}
                >
                  {formatCurrency(
                    mode === 'accountant' ? totals.unreimbursed : Math.abs(totals.net),
                    displayCurrency
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
              <strong className="text-slate-800">راهنمای سریع: </strong>
              ستون <strong className="text-rose-700">بدهکار</strong> نشان‌دهنده برداشت/خروج وجه از حساب و ستون{' '}
              <strong className="text-emerald-700">بستانکار</strong> نشان‌دهنده واریز/ورود وجه به حساب است.
            </div>

            {/* Side-by-Side Two-Column Debit (بدهکار) & Credit (بستانکار) Ledger Table */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-right text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="py-2 px-2 font-bold border-l border-slate-700">تاریخ</th>
                    <th className="py-2 px-2 font-bold border-l border-slate-700">شرح / حساب</th>
                    <th className="py-2 px-2 font-bold text-center bg-rose-950/60 border-l border-slate-700">
                      بدهکار (برداشت)
                    </th>
                    <th className="py-2 px-2 font-bold text-center bg-emerald-950/60 border-l border-slate-700">
                      بستانکار (واریز)
                    </th>
                    <th className="py-2 px-2 font-bold text-left">مانده</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ledgerRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        هیچ تراکنشی در این بازه ثبت نشده است.
                      </td>
                    </tr>
                  ) : (
                    ledgerRows.map((r, idx) => (
                      <tr
                        key={r.tx.id}
                        className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                      >
                        <td className="py-2 px-2 tabular-nums whitespace-nowrap border-l border-slate-200 text-slate-700">
                          {formatJalaliNumeric(r.tx.date)}
                        </td>
                        <td className="py-2 px-2 border-l border-slate-200">
                          <div className="font-bold text-slate-900">{r.catName}</div>
                          <div className="text-[10px] text-slate-500">
                            {r.bankName}
                            {r.tx.note ? ` · ${r.tx.note}` : ''}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center font-extrabold tabular-nums whitespace-nowrap border-l border-slate-200 text-rose-700 bg-rose-50/30">
                          {r.debit > 0 ? formatCurrency(r.debit, displayCurrency) : '—'}
                        </td>
                        <td className="py-2 px-2 text-center font-extrabold tabular-nums whitespace-nowrap border-l border-slate-200 text-emerald-700 bg-emerald-50/30">
                          {r.credit > 0 ? formatCurrency(r.credit, displayCurrency) : '—'}
                        </td>
                        <td className="py-2 px-2 text-left font-bold tabular-nums whitespace-nowrap text-slate-800">
                          {r.running === 0
                            ? '۰'
                            : `${formatCurrency(Math.abs(r.running), displayCurrency)} ${
                                r.running >= 0 ? 'بس' : 'بد'
                              }`}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {ledgerRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-[11px]">
                      <td colSpan={2} className="py-2.5 px-2 border-l border-slate-300 text-slate-900">
                        جمع کل ({toPersianDigits(ledgerRows.length)} ردیف)
                      </td>
                      <td className="py-2.5 px-2 text-center tabular-nums border-l border-slate-300 text-rose-700 bg-rose-100/50">
                        {formatCurrency(totals.totalDebit, displayCurrency)}
                      </td>
                      <td className="py-2.5 px-2 text-center tabular-nums border-l border-slate-300 text-emerald-700 bg-emerald-100/50">
                        {formatCurrency(totals.totalCredit, displayCurrency)}
                      </td>
                      <td className="py-2.5 px-2 text-left tabular-nums text-slate-900">
                        {formatCurrency(Math.abs(totals.net), displayCurrency)}{' '}
                        {totals.net >= 0 ? 'بس' : 'بد'}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Official Signature Footer */}
            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200 text-[11px] text-slate-500">
              <div>تنظیم‌کننده: {profile.fullName || '...........................'}</div>
              <div className="text-left">تایید واحد مالی: ...........................</div>
            </div>
          </div>
        </MobileStatementFrame>
      </div>
    </div>
  );
};
