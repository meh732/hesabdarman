import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Download,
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
  formatCurrency,
  formatJalaliDate,
  formatJalaliNumeric,
  toPersianDigits,
} from '../utils/jalali';
import { downloadTextFile } from '../utils/notifications';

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
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setShareFeedback(null);
    }
  }, [open, initialMode]);

  const statementTx = useMemo(() => {
    const base =
      mode === 'accountant'
        ? transactions.filter((t) => t.scope === 'company')
        : transactions;
    return [...base].sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, mode]);

  const totals = useMemo(() => {
    const income = statementTx
      .filter((t) => t.type === 'deposit')
      .reduce((s, t) => s + t.amount, 0);
    const expense = statementTx
      .filter((t) => t.type === 'withdrawal')
      .reduce((s, t) => s + t.amount, 0);
    const unreimbursed = statementTx
      .filter((t) => t.scope === 'company' && t.type === 'withdrawal' && !t.reimbursed)
      .reduce((s, t) => s + t.amount, 0);
    const unreimbursedIds = statementTx
      .filter((t) => t.scope === 'company' && t.type === 'withdrawal' && !t.reimbursed)
      .map((t) => t.id);
    return { income, expense, net: income - expense, unreimbursed, unreimbursedIds };
  }, [statementTx]);

  if (!open) return null;

  const todayStr = formatJalaliDate(new Date().toISOString());

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportAccountantCsv = () => {
    const header = [
      'تاریخ شمسی',
      'حساب / بانک',
      'حوزه',
      'نوع',
      'بابت',
      'مبلغ (تومان)',
      'وضعیت تسویه تنخواه',
      'شرح سند',
    ].join(',');
    const rows = statementTx.map((t) => {
      const bankName = banks.find((b) => b.id === t.bankId)?.name || '—';
      const catName =
        t.categoryId === null
          ? 'تعیین‌نشده'
          : categories.find((c) => c.id === t.categoryId)?.name || 'سایر';
      const scopeLabel = t.scope === 'company' ? 'تنخواه شرکتی' : 'جیب شخصی';
      const reimbLabel =
        t.scope === 'company' && t.type === 'withdrawal'
          ? t.reimbursed
            ? 'تسویه‌شده'
            : 'در انتظار تسویه'
          : '—';
      return [
        formatJalaliNumeric(t.date),
        `"${bankName}"`,
        scopeLabel,
        t.type === 'deposit' ? 'واریز' : 'برداشت',
        `"${catName}"`,
        t.amount,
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
    setShareFeedback('فایل اکسل رسمی برای ارسال به حسابدار دانلود شد.');
  };

  const handleShareWhatsAppEitaa = async () => {
    const title =
      mode === 'accountant'
        ? `صورت تنخواه و هزینه‌های شرکتی — ${profile.businessName || profile.fullName || 'حسابداری کوچک من'}`
        : `گزارش مالی — ${periodLabel}`;

    const lines = [
      `📊 ${title}`,
      `📅 تاریخ صدور: ${todayStr}`,
      `━━━━━━━━━━━━━━`,
      `✅ جمع واریزی: ${formatCurrency(totals.income, displayCurrency)}`,
      `🔻 جمع برداشت/هزینه: ${formatCurrency(totals.expense, displayCurrency)}`,
      `⚖️ تراز خالص: ${formatCurrency(totals.net, displayCurrency)}`,
      mode === 'accountant'
        ? `💼 تنخواه تسویه‌نشده (قابل دریافت از شرکت): ${formatCurrency(
            totals.unreimbursed,
            displayCurrency
          )}`
        : '',
      `━━━━━━━━━━━━━━`,
      ...statementTx.slice(0, 8).map((t) => {
        const cat = categories.find((c) => c.id === t.categoryId)?.name || 'متفرقه';
        return `• ${formatJalaliNumeric(t.date)} | ${cat}: ${
          t.type === 'deposit' ? '+' : '−'
        } ${formatCurrency(t.amount, displayCurrency)}${t.note ? ` (${t.note})` : ''}`;
      }),
      statementTx.length > 8
        ? `... و ${toPersianDigits(statementTx.length - 8)} ردیف دیگر در فایل PDF/اکسل`
        : '',
    ].filter(Boolean);

    const shareText = lines.join('\n');

    if (navigator.share) {
      try {
        await navigator.share({ title, text: shareText });
        setShareFeedback('متن صورت‌حساب برای ارسال در واتساپ / ایتا آماده شد.');
        return;
      } catch {
        // User cancelled or share unavailable -> fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setShareFeedback('متن شیک صورت‌حساب کپی شد؛ در واتساپ یا ایتا Paste کنید.');
    } catch {
      setShareFeedback('از دکمه «چاپ / ذخیره PDF» یا «اکسل» برای ارسال فایل استفاده کنید.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="print-only-sheet w-full sm:max-w-3xl max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Controls (Hidden in Print) */}
        <div className="no-print space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                خروجی رسمی PDF، ارسال در واتساپ / ایتا و گزارش حسابدار
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                آماده چاپ A4، ذخیره به صورت PDF یا ارسال مستقیم برای حسابدار شرکت
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-2xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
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
                className={`h-9 px-3.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  mode === 'report'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>صورت‌حساب کامل</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('accountant')}
                className={`h-9 px-3.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                  mode === 'accountant'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>صورت تنخواه برای حسابدار شرکت</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="h-9 px-3.5 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>چاپ / ذخیره PDF</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareWhatsAppEitaa()}
                className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold hover:bg-slate-800 flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>ارسال واتساپ / ایتا</span>
              </button>
              <button
                type="button"
                onClick={handleExportAccountantCsv}
                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-teal-600" />
                <span>اکسل حسابدار</span>
              </button>
            </div>
          </div>

          {shareFeedback && (
            <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-3.5 py-2 text-xs text-teal-800 dark:text-teal-200 font-medium">
              {shareFeedback}
            </div>
          )}
        </div>

        {/* Printable Official RTL A4 Sheet Preview */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white text-slate-900 p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="text-base font-extrabold text-slate-900">
                {mode === 'accountant'
                  ? 'صورت اسناد تنخواه و هزینه‌های شرکتی'
                  : 'صورت‌حساب و گزارش مالی رسمی'}
              </div>
              <div className="text-xs text-slate-600 mt-1">
                {profile.businessName ? `${profile.businessName} · ` : ''}
                {profile.fullName || 'حسابداری کوچک من'}
                {profile.phone ? ` · ${toPersianDigits(profile.phone)}` : ''}
              </div>
            </div>
            <div className="text-left text-xs text-slate-600 space-y-0.5 shrink-0">
              <div>دوره: {periodLabel}</div>
              <div>تاریخ صدور: {todayStr}</div>
              <div>تعداد ردیف: {toPersianDigits(statementTx.length)}</div>
            </div>
          </div>

          {/* Statement KPIs */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">جمع واریزی‌ها</div>
              <div className="text-sm font-extrabold text-emerald-700 tabular-nums mt-1">
                {formatCurrency(totals.income, displayCurrency)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">جمع هزینه‌ها</div>
              <div className="text-sm font-extrabold text-rose-700 tabular-nums mt-1">
                {formatCurrency(totals.expense, displayCurrency)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">
                {mode === 'accountant' ? 'طلب تنخواه تسویه‌نشده' : 'تراز خالص'}
              </div>
              <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-1">
                {formatCurrency(
                  mode === 'accountant' ? totals.unreimbursed : totals.net,
                  displayCurrency
                )}
              </div>
            </div>
          </div>

          {mode === 'accountant' && totals.unreimbursedIds.length > 0 && (
            <div className="no-print rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-amber-900 font-medium">
                {toPersianDigits(totals.unreimbursedIds.length)} سند تنخواه شرکتی از کارت شخصی پرداخت شده و هنوز با شرکت تسویه نشده است.
              </span>
              <button
                type="button"
                onClick={() => onMarkCompanyReimbursed(totals.unreimbursedIds)}
                className="h-8 px-3 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 whitespace-nowrap"
              >
                ثبت تسویه تنخواه با شرکت
              </button>
            </div>
          )}

          {/* Printable Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-300 text-slate-600">
                  <th className="py-2 px-2 font-bold">تاریخ</th>
                  <th className="py-2 px-2 font-bold">حساب</th>
                  <th className="py-2 px-2 font-bold">موضوع / بابت</th>
                  <th className="py-2 px-2 font-bold">شرح</th>
                  <th className="py-2 px-2 font-bold text-left">مبلغ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {statementTx.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      سندی در این بخش ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  statementTx.map((tx) => {
                    const bankName = banks.find((b) => b.id === tx.bankId)?.name || '—';
                    const catName =
                      tx.categoryId === null
                        ? 'تعیین‌نشده'
                        : categories.find((c) => c.id === tx.categoryId)?.name || 'سایر';
                    return (
                      <tr key={tx.id}>
                        <td className="py-2.5 px-2 tabular-nums whitespace-nowrap">
                          {formatJalaliNumeric(tx.date)}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">{bankName}</td>
                        <td className="py-2.5 px-2 font-semibold whitespace-nowrap">{catName}</td>
                        <td className="py-2.5 px-2 text-slate-600">
                          {tx.note || '—'}
                          {tx.scope === 'company' && tx.type === 'withdrawal' && (
                            <span className="mr-1.5 text-[10px] text-slate-500">
                              ({tx.reimbursed ? 'تسویه‌شده' : 'تنخواه باز'})
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-2.5 px-2 text-left font-bold tabular-nums whitespace-nowrap ${
                            tx.type === 'deposit' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {tx.type === 'deposit' ? '+' : '−'}{' '}
                          {formatCurrency(tx.amount, displayCurrency)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Official Signature Footer for Print */}
          <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-200 text-xs text-slate-500">
            <div>تنظیم‌کننده / مدیر: {profile.fullName || '...........................'}</div>
            <div className="text-left">تایید واحد حسابداری: ...........................</div>
          </div>
        </div>
      </div>
    </div>
  );
};
