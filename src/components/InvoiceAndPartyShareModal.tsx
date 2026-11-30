import React, { useState } from 'react';
import { Printer, Share2, X } from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  TradeRecord,
  UserProfile,
} from '../types';
import {
  formatCurrency,
  formatJalaliDate,
  formatJalaliDateTime,
  formatJalaliNumeric,
  toPersianDigits,
} from '../utils/jalali';
import type { PartyLedgerSummary } from '../utils/portfolioMath';

interface InvoiceAndPartyShareModalProps {
  open: boolean;
  mode: 'invoice' | 'party_statement';
  trade?: TradeRecord | null;
  party?: PartyAccount | null;
  ledger?: PartyLedgerSummary | null;
  profile: UserProfile;
  banks: BankAccount[];
  displayCurrency: DisplayCurrency;
  onClose: () => void;
}

export const InvoiceAndPartyShareModal: React.FC<InvoiceAndPartyShareModalProps> = ({
  open,
  mode,
  trade,
  party,
  ledger,
  profile,
  banks,
  displayCurrency,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;
  if (mode === 'invoice' && !trade) return null;
  if (mode === 'party_statement' && !ledger) return null;

  const todayStr = formatJalaliDate(new Date().toISOString());

  const handlePrintPdf = () => {
    window.print();
  };

  const handleShare = async () => {
    let title = '';
    let text = '';

    if (mode === 'invoice' && trade) {
      const isSale = trade.type === 'sale';
      const paid =
        typeof trade.paidAmount === 'number'
          ? trade.paidAmount
          : trade.paymentMode === 'credit'
          ? 0
          : trade.totalAmount;
      const remaining = Math.max(0, trade.totalAmount - paid);

      title = `${isSale ? 'فاکتور فروش' : 'فاکتور خرید'} — ${trade.partyName}`;
      const lines = [
        `🧾 ${isSale ? 'فاکتور فروش' : 'فاکتور خرید'} — ${
          profile.businessName || profile.fullName || 'حسابداری کوچک من'
        }`,
        `👤 طرف حساب: ${trade.partyName}${party?.phone ? ` (${toPersianDigits(party.phone)})` : ''}`,
        `📅 تاریخ: ${formatJalaliDateTime(trade.date)}`,
        `━━━━━━━━━━━━━━`,
        ...trade.items.map(
          (it, idx) =>
            `${toPersianDigits(idx + 1)}. ${it.productName} (${toPersianDigits(it.quantity)} ${
              it.unit
            } × ${formatCurrency(it.unitPrice, displayCurrency)}) = ${formatCurrency(
              it.lineTotal,
              displayCurrency
            )}`
        ),
        `━━━━━━━━━━━━━━`,
        trade.discount > 0 ? `تخفیف: ${formatCurrency(trade.discount, displayCurrency)}` : '',
        `💰 جمع کل فاکتور: ${formatCurrency(trade.totalAmount, displayCurrency)}`,
        `✅ پرداخت‌شده: ${formatCurrency(paid, displayCurrency)}`,
        remaining > 0 ? `⏳ مانده نسیه: ${formatCurrency(remaining, displayCurrency)}` : '✨ وضعیت: تسویه کامل',
        trade.note ? `📝 توضیحات: ${trade.note}` : '',
      ].filter(Boolean);
      text = lines.join('\n');
    } else if (mode === 'party_statement' && ledger) {
      const statusText =
        ledger.status === 'debtor'
          ? `بدهکار به ما (${formatCurrency(ledger.balance, displayCurrency)})`
          : ledger.status === 'creditor'
          ? `طلبکار از ما (${formatCurrency(Math.abs(ledger.balance), displayCurrency)})`
          : 'تسویه کامل';

      title = `صورت‌حساب مشتری — ${ledger.party.name}`;
      const lines = [
        `📒 صورت‌حساب مشتری — ${profile.businessName || profile.fullName || 'حسابداری کوچک من'}`,
        `👤 طرف حساب: ${ledger.party.name}${
          ledger.party.phone ? ` (${toPersianDigits(ledger.party.phone)})` : ''
        }`,
        `📅 تاریخ صدور: ${todayStr}`,
        `━━━━━━━━━━━━━━`,
        `وضعیت فعلی: ${statusText}`,
        ledger.totalSales > 0
          ? `جمع فاکتورهای فروش: ${formatCurrency(ledger.totalSales, displayCurrency)}`
          : '',
        ledger.totalReceived > 0
          ? `جمع دریافتی‌ها: ${formatCurrency(ledger.totalReceived, displayCurrency)}`
          : '',
        ledger.totalPurchases > 0
          ? `جمع خریدها: ${formatCurrency(ledger.totalPurchases, displayCurrency)}`
          : '',
        ledger.totalPaid > 0
          ? `جمع پرداختی‌ها: ${formatCurrency(ledger.totalPaid, displayCurrency)}`
          : '',
        `━━━━━━━━━━━━━━`,
        ...ledger.entries.slice(-10).map((e) => {
          const dt = e.date ? formatJalaliNumeric(e.date) : 'اول دوره';
          const amt =
            e.debit > 0
              ? `بدهکار ${formatCurrency(e.debit, displayCurrency)}`
              : `بستانکار ${formatCurrency(e.credit, displayCurrency)}`;
          return `• ${dt} | ${e.title}: ${amt}`;
        }),
      ].filter(Boolean);
      text = lines.join('\n');
    }

    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        setFeedback('برای ارسال در واتساپ یا ایتا آماده شد.');
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      setFeedback('متن شیک فاکتور / صورت‌حساب کپی شد؛ در واتساپ یا ایتا Paste کنید.');
    } catch {
      setFeedback('از دکمه «چاپ / ذخیره PDF» برای ارسال فایل استفاده کنید.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="print-only-sheet w-full sm:max-w-2xl max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header (Hidden in Print) */}
        <div className="no-print space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {mode === 'invoice'
                  ? 'پیش‌نمایش و ارسال فاکتور تکی'
                  : 'صورت‌حساب کامل مشتری / طرف‌حساب'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                آماده ذخیره به صورت PDF یا ارسال مستقیم در واتساپ و ایتا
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="h-10 px-4 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>چاپ / ذخیره PDF</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold hover:bg-slate-800 flex items-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              <span>ارسال در واتساپ / ایتا</span>
            </button>
          </div>

          {feedback && (
            <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-3.5 py-2 text-xs text-teal-800 dark:text-teal-200 font-medium">
              {feedback}
            </div>
          )}
        </div>

        {/* Printable Sheet */}
        {mode === 'invoice' && trade && (() => {
          const isSale = trade.type === 'sale';
          const paid =
            typeof trade.paidAmount === 'number'
              ? trade.paidAmount
              : trade.paymentMode === 'credit'
              ? 0
              : trade.totalAmount;
          const remaining = Math.max(0, trade.totalAmount - paid);
          const bankName = banks.find((b) => b.id === trade.bankId)?.name || '—';

          return (
            <div className="rounded-2xl border border-slate-200 bg-white text-slate-900 p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-base font-extrabold text-slate-900">
                    {isSale ? 'فاکتور فروش کالا' : 'فاکتور خرید کالا'}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    {profile.businessName ? `${profile.businessName} · ` : ''}
                    {profile.fullName || 'حسابداری کوچک من'}
                    {profile.phone ? ` · ${toPersianDigits(profile.phone)}` : ''}
                  </div>
                </div>
                <div className="text-left text-xs text-slate-600 space-y-0.5 shrink-0">
                  <div>تاریخ: {formatJalaliDateTime(trade.date)}</div>
                  <div className="tabular-nums">
                    شماره سند: {toPersianDigits(trade.id.slice(-6))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs">
                <div>
                  <span className="text-slate-500">
                    {isSale ? 'خریدار / مشتری: ' : 'فروشنده / تامین‌کننده: '}
                  </span>
                  <strong className="text-slate-900">{trade.partyName}</strong>
                </div>
                {party?.phone && (
                  <div className="sm:text-left tabular-nums">
                    <span className="text-slate-500">تلفن: </span>
                    <strong dir="ltr">{toPersianDigits(party.phone)}</strong>
                  </div>
                )}
                <div>
                  <span className="text-slate-500">روش تسویه: </span>
                  <strong>
                    {remaining === 0 ? 'نقدی / تسویه کامل' : paid === 0 ? 'نسیه کامل' : 'پرداخت جزئی (نسیه)'}
                  </strong>
                </div>
                {paid > 0 && (
                  <div className="sm:text-left">
                    <span className="text-slate-500">حساب مرتبط: </span>
                    <strong>{bankName}</strong>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-2 px-2 font-bold">ردیف</th>
                      <th className="py-2 px-2 font-bold">شرح کالا</th>
                      <th className="py-2 px-2 font-bold">تعداد</th>
                      <th className="py-2 px-2 font-bold">فی واحد</th>
                      <th className="py-2 px-2 font-bold text-left">مبلغ کل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {trade.items.map((it, idx) => (
                      <tr key={`${it.productId}-${idx}`}>
                        <td className="py-2.5 px-2 tabular-nums">{toPersianDigits(idx + 1)}</td>
                        <td className="py-2.5 px-2 font-semibold">{it.productName}</td>
                        <td className="py-2.5 px-2 tabular-nums whitespace-nowrap">
                          {toPersianDigits(it.quantity)} {it.unit}
                        </td>
                        <td className="py-2.5 px-2 tabular-nums whitespace-nowrap">
                          {formatCurrency(it.unitPrice, displayCurrency)}
                        </td>
                        <td className="py-2.5 px-2 text-left font-bold tabular-nums whitespace-nowrap">
                          {formatCurrency(it.lineTotal, displayCurrency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                {trade.discount > 0 && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>تخفیف:</span>
                    <span className="tabular-nums font-semibold">
                      − {formatCurrency(trade.discount, displayCurrency)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm font-extrabold text-slate-900">
                  <span>جمع کل فاکتور:</span>
                  <span className="tabular-nums">
                    {formatCurrency(trade.totalAmount, displayCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-emerald-700 font-bold">
                  <span>مبلغ پرداخت‌شده:</span>
                  <span className="tabular-nums">{formatCurrency(paid, displayCurrency)}</span>
                </div>
                {remaining > 0 && (
                  <div className="flex items-center justify-between text-rose-700 font-extrabold pt-1 border-t border-slate-200">
                    <span>مانده نسیه قابل تسویه:</span>
                    <span className="tabular-nums">
                      {formatCurrency(remaining, displayCurrency)}
                    </span>
                  </div>
                )}
              </div>

              {trade.note && (
                <div className="text-xs text-slate-600">
                  <strong>توضیحات: </strong>
                  {trade.note}
                </div>
              )}

              <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-200 text-xs text-slate-500">
                <div>مهر و امضای فروشنده: ...........................</div>
                <div className="text-left">امضای خریدار: ...........................</div>
              </div>
            </div>
          );
        })()}

        {mode === 'party_statement' && ledger && (
          <div className="rounded-2xl border border-slate-200 bg-white text-slate-900 p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="text-base font-extrabold text-slate-900">
                  صورت‌حساب مشتری / طرف‌حساب
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  {profile.businessName ? `${profile.businessName} · ` : ''}
                  {profile.fullName || 'حسابداری کوچک من'}
                </div>
              </div>
              <div className="text-left text-xs text-slate-600 space-y-0.5 shrink-0">
                <div>طرف حساب: {ledger.party.name}</div>
                {ledger.party.phone && (
                  <div className="tabular-nums">تلفن: {toPersianDigits(ledger.party.phone)}</div>
                )}
                <div>تاریخ صدور: {todayStr}</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">جمع فروش / بدهکار</div>
                <div className="text-xs sm:text-sm font-extrabold text-slate-900 tabular-nums mt-1">
                  {formatCurrency(ledger.totalSales + ledger.totalPaid, displayCurrency)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">جمع دریافتی / بستانکار</div>
                <div className="text-xs sm:text-sm font-extrabold text-emerald-700 tabular-nums mt-1">
                  {formatCurrency(ledger.totalReceived + ledger.totalPurchases, displayCurrency)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[11px] text-slate-500">
                  {ledger.status === 'debtor'
                    ? 'مانده بدهکار (طلب ما)'
                    : ledger.status === 'creditor'
                    ? 'مانده طلبکار (بدهی ما)'
                    : 'وضعیت حساب'}
                </div>
                <div
                  className={`text-xs sm:text-sm font-extrabold tabular-nums mt-1 ${
                    ledger.status === 'debtor'
                      ? 'text-amber-700'
                      : ledger.status === 'creditor'
                      ? 'text-rose-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {ledger.status === 'settled'
                    ? 'تسویه کامل'
                    : formatCurrency(Math.abs(ledger.balance), displayCurrency)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-slate-600">
                    <th className="py-2 px-2 font-bold">تاریخ</th>
                    <th className="py-2 px-2 font-bold">شرح گردش</th>
                    <th className="py-2 px-2 font-bold">بدهکار</th>
                    <th className="py-2 px-2 font-bold">بستانکار</th>
                    <th className="py-2 px-2 font-bold text-left">مانده</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ledger.entries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        گردشی برای این طرف‌حساب ثبت نشده است.
                      </td>
                    </tr>
                  ) : (
                    ledger.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 px-2 tabular-nums whitespace-nowrap">
                          {entry.date ? formatJalaliNumeric(entry.date) : 'اول دوره'}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="font-semibold text-slate-900">{entry.title}</div>
                          {entry.note && (
                            <div className="text-[10px] text-slate-500">{entry.note}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 tabular-nums whitespace-nowrap text-slate-800">
                          {entry.debit > 0 ? formatCurrency(entry.debit, displayCurrency) : '—'}
                        </td>
                        <td className="py-2.5 px-2 tabular-nums whitespace-nowrap text-emerald-700">
                          {entry.credit > 0 ? formatCurrency(entry.credit, displayCurrency) : '—'}
                        </td>
                        <td className="py-2.5 px-2 text-left font-bold tabular-nums whitespace-nowrap">
                          {entry.runningBalance === 0
                            ? 'تسویه'
                            : `${formatCurrency(Math.abs(entry.runningBalance), displayCurrency)} ${
                                entry.runningBalance > 0 ? 'بد' : 'بس'
                              }`}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-200 text-xs text-slate-500">
              <div>تنظیم‌کننده: {profile.fullName || '...........................'}</div>
              <div className="text-left">تایید طرف حساب: ...........................</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
