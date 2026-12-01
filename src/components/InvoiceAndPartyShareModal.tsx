import React, { useState } from 'react';
import { FileDown, Printer, Share2, X } from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  TradeRecord,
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
  formatJalaliDateTime,
  formatJalaliNumeric,
  toPersianDigits,
} from '../utils/jalali';
import { isRunningInAndroidApk } from '../utils/notifications';
import type { PartyLedgerSummary } from '../utils/portfolioMath';
import { MobileStatementFrame } from './MobileStatementFrame';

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
  const [busyAction, setBusyAction] = useState<'pdf' | 'share' | null>(null);

  React.useEffect(() => {
    if (open) {
      setFeedback(null);
      setBusyAction(null);
    }
  }, [open, mode, trade?.id, ledger?.party.id]);

  if (!open) return null;
  if (mode === 'invoice' && !trade) return null;
  if (mode === 'party_statement' && !ledger) return null;

  const todayStr = formatJalaliDate(new Date().toISOString());
  const ownerTitle =
    [profile.businessName, profile.fullName || 'حسابداری کوچک من'].filter(Boolean).join(' · ');

  const buildPdfSpec = (): {
    spec: PrintableDocumentSpec;
    fileName: string;
    shareTitle: string;
    shareCaption: string;
  } => {
    if (mode === 'invoice' && trade) {
      const isSale = trade.type === 'sale';
      const paid =
        typeof trade.paidAmount === 'number'
          ? trade.paidAmount
          : trade.paymentMode === 'credit'
          ? 0
          : trade.totalAmount;
      const remaining = Math.max(0, trade.totalAmount - paid);
      const bankName = banks.find((b) => b.id === trade.bankId)?.name || '—';
      const docTitle = isSale ? 'فاکتور رسمی فروش کالا' : 'فاکتور خرید کالا';

      // Sale: invoice total is Debit (بدهکار - customer owes us), payment is Credit (بستانکار)
      // Purchase: invoice total is Credit (بستانکار - we owe supplier), our payment is Debit (بدهکار)
      const invoiceTotalDebit = isSale ? trade.totalAmount : 0;
      const invoiceTotalCredit = isSale ? 0 : trade.totalAmount;
      const paidDebit = isSale ? 0 : paid;
      const paidCredit = isSale ? paid : 0;

      const balanceStatusText =
        remaining === 0
          ? 'تسویه کامل'
          : isSale
          ? `${formatCurrency(remaining, displayCurrency)} بدهکار (طلب ما)`
          : `${formatCurrency(remaining, displayCurrency)} بستانکار (بدهی به فروشنده)`;

      const spec: PrintableDocumentSpec = {
        title: docTitle,
        subtitle: ownerTitle,
        metaRightLines: [
          `${isSale ? 'خریدار / مشتری' : 'فروشنده / تامین‌کننده'}: ${trade.partyName}`,
          party?.phone ? `تلفن طرف حساب: ${toPersianDigits(party.phone)}` : `حساب مرتبط: ${bankName}`,
        ],
        metaLeftLines: [
          `تاریخ فاکتور: ${formatJalaliDateTime(trade.date)}`,
          `شماره فاکتور: #${toPersianDigits(trade.id.slice(-6))}`,
        ],
        kpis: [
          {
            label: isSale ? 'بدهکار مشتری (مبلغ فاکتور)' : 'بستانکار فروشنده (مبلغ فاکتور)',
            value: formatCurrency(trade.totalAmount, displayCurrency),
            tone: 'amber',
          },
          {
            label: isSale ? 'بستانکار (دریافت‌شده از مشتری)' : 'بدهکار (پرداخت‌شده به فروشنده)',
            value: formatCurrency(paid, displayCurrency),
            tone: 'emerald',
          },
          {
            label:
              remaining > 0
                ? isSale
                  ? 'مانده طلب ما از مشتری (نسیه)'
                  : 'مانده بدهی ما به فروشنده (نسیه)'
                : 'وضعیت حساب فاکتور',
            value: remaining > 0 ? formatCurrency(remaining, displayCurrency) : 'تسویه کامل',
            tone: remaining > 0 ? 'rose' : 'emerald',
          },
        ],
        columns: [
          { header: 'ردیف', widthWeight: 8, align: 'center' },
          { header: 'شرح کالا / خدمات', widthWeight: 32, align: 'right' },
          { header: 'تعداد', widthWeight: 12, align: 'center' },
          { header: 'فی واحد', widthWeight: 16, align: 'center' },
          { header: 'بدهکار', widthWeight: 16, align: 'center' },
          { header: 'بستانکار', widthWeight: 16, align: 'left' },
        ],
        rows: [
          ...trade.items.map((it, idx) => [
            { text: toPersianDigits(idx + 1), align: 'center' as const },
            { text: it.productName, tone: 'bold' as const },
            {
              text: `${toPersianDigits(it.quantity)} ${it.unit}`,
              align: 'center' as const,
            },
            {
              text: formatCurrency(it.unitPrice, displayCurrency),
              align: 'center' as const,
            },
            {
              text: isSale ? formatCurrency(it.lineTotal, displayCurrency) : '—',
              tone: isSale ? ('rose' as const) : ('slate' as const),
              align: 'center' as const,
            },
            {
              text: !isSale ? formatCurrency(it.lineTotal, displayCurrency) : '—',
              tone: !isSale ? ('emerald' as const) : ('slate' as const),
              align: 'left' as const,
            },
          ]),
          ...(paid > 0
            ? [
                [
                  { text: '—', align: 'center' as const },
                  {
                    text: `${isSale ? 'دریافت وجه از مشتری' : 'پرداخت وجه به فروشنده'} (${bankName})`,
                    tone: 'emerald' as const,
                  },
                  { text: '—', align: 'center' as const },
                  { text: '—', align: 'center' as const },
                  {
                    text: paidDebit > 0 ? formatCurrency(paidDebit, displayCurrency) : '—',
                    tone: paidDebit > 0 ? ('rose' as const) : ('slate' as const),
                    align: 'center' as const,
                  },
                  {
                    text: paidCredit > 0 ? formatCurrency(paidCredit, displayCurrency) : '—',
                    tone: paidCredit > 0 ? ('emerald' as const) : ('slate' as const),
                    align: 'left' as const,
                  },
                ],
              ]
            : []),
        ],
        footerSummaryRow: [
          { text: '', align: 'center' },
          {
            text: `جمع کل (${balanceStatusText})`,
            tone: 'bold',
          },
          { text: '', align: 'center' },
          {
            text:
              trade.discount > 0
                ? `تخفیف: ${formatCurrency(trade.discount, displayCurrency)}`
                : '',
            align: 'center',
          },
          {
            text: formatCurrency(isSale ? invoiceTotalDebit : paidDebit, displayCurrency),
            tone: 'rose',
            align: 'center',
          },
          {
            text: formatCurrency(isSale ? paidCredit : invoiceTotalCredit, displayCurrency),
            tone: 'emerald',
            align: 'left',
          },
        ],
        extraNotes: trade.note ? [`توضیحات فاکتور: ${trade.note}`] : undefined,
        rightSignatureLabel: isSale
          ? `مهر و امضای فروشنده (${profile.fullName || '................'})`
          : `مهر و امضای فروشنده (${trade.partyName})`,
        leftSignatureLabel: isSale
          ? `امضای خریدار (${trade.partyName})`
          : `امضای خریدار (${profile.fullName || '................'})`,
      };

      const fileName = `faktor-${trade.id.slice(-6)}.pdf`;
      const shareTitle = `${docTitle} — ${trade.partyName}`;
      const shareCaption = `${shareTitle}\nمبلغ کل: ${formatCurrency(
        trade.totalAmount,
        displayCurrency
      )} | ${isSale ? 'دریافت‌شده' : 'پرداخت‌شده'}: ${formatCurrency(paid, displayCurrency)}${
        remaining > 0 ? ` | مانده نسیه: ${formatCurrency(remaining, displayCurrency)}` : ' | تسویه کامل'
      }`;
      return { spec, fileName, shareTitle, shareCaption };
    }

    // Party Statement (صورت‌حساب مشتری / طرف‌حساب)
    const l = ledger!;
    const totalDebit = l.entries.reduce((s, e) => s + e.debit, 0);
    const totalCredit = l.entries.reduce((s, e) => s + e.credit, 0);
    const statusLabel =
      l.status === 'debtor'
        ? `${formatCurrency(Math.abs(l.balance), displayCurrency)} بدهکار`
        : l.status === 'creditor'
        ? `${formatCurrency(Math.abs(l.balance), displayCurrency)} بستانکار`
        : 'تسویه کامل';

    const spec: PrintableDocumentSpec = {
      title: `صورت‌حساب مشتری / طرف‌حساب — ${l.party.name}`,
      subtitle: ownerTitle,
      metaRightLines: [
        `نام طرف حساب: ${l.party.name}`,
        l.party.phone ? `شماره تماس: ${toPersianDigits(l.party.phone)}` : 'دفتر معین اشخاص',
      ],
      metaLeftLines: [
        `تاریخ صدور صورت‌حساب: ${todayStr}`,
        `تعداد گردش: ${toPersianDigits(l.entries.length)} ردیف`,
      ],
      kpis: [
        {
          label: 'جمع ستون بدهکار',
          value: formatCurrency(totalDebit, displayCurrency),
          tone: 'rose',
        },
        {
          label: 'جمع ستون بستانکار',
          value: formatCurrency(totalCredit, displayCurrency),
          tone: 'emerald',
        },
        {
          label:
            l.status === 'debtor'
              ? 'مانده نهایی (بدهکار به ما)'
              : l.status === 'creditor'
              ? 'مانده نهایی (طلبکار از ما)'
              : 'وضعیت حساب',
          value: statusLabel,
          tone: l.status === 'debtor' ? 'amber' : l.status === 'creditor' ? 'rose' : 'emerald',
        },
      ],
      columns: [
        { header: 'تاریخ', widthWeight: 14, align: 'right' },
        { header: 'شرح گردش و سند', widthWeight: 32, align: 'right' },
        { header: 'بدهکار', widthWeight: 18, align: 'center' },
        { header: 'بستانکار', widthWeight: 18, align: 'center' },
        { header: 'مانده', widthWeight: 18, align: 'left' },
      ],
      rows: l.entries.map((entry) => [
        { text: entry.date ? formatJalaliNumeric(entry.date) : 'اول دوره' },
        {
          text: entry.title,
          subText: entry.note || undefined,
          tone: 'bold',
        },
        {
          text: entry.debit > 0 ? formatCurrency(entry.debit, displayCurrency) : '—',
          tone: entry.debit > 0 ? 'rose' : 'slate',
          align: 'center',
        },
        {
          text: entry.credit > 0 ? formatCurrency(entry.credit, displayCurrency) : '—',
          tone: entry.credit > 0 ? 'emerald' : 'slate',
          align: 'center',
        },
        {
          text:
            entry.runningBalance === 0
              ? 'تسویه'
              : `${formatCurrency(Math.abs(entry.runningBalance), displayCurrency)} ${
                  entry.runningBalance > 0 ? 'بد' : 'بس'
                }`,
          tone:
            entry.runningBalance > 0
              ? 'rose'
              : entry.runningBalance < 0
              ? 'emerald'
              : 'slate',
          align: 'left',
        },
      ]),
      footerSummaryRow: [
        { text: 'جمع کل', tone: 'bold' },
        { text: `${toPersianDigits(l.entries.length)} ردیف گردش` },
        {
          text: formatCurrency(totalDebit, displayCurrency),
          tone: 'rose',
          align: 'center',
        },
        {
          text: formatCurrency(totalCredit, displayCurrency),
          tone: 'emerald',
          align: 'center',
        },
        {
          text: statusLabel,
          tone: l.status === 'debtor' ? 'rose' : l.status === 'creditor' ? 'emerald' : 'bold',
          align: 'left',
        },
      ],
      rightSignatureLabel: `تنظیم‌کننده: ${profile.fullName || '...........................'}`,
      leftSignatureLabel: `تایید طرف حساب (${l.party.name}): ...........................`,
    };

    const fileName = `soorat-hesab-moshtari-${l.party.id.slice(-5)}.pdf`;
    const shareTitle = `صورت‌حساب مشتری — ${l.party.name}`;
    const shareCaption = `${shareTitle}\nجمع بدهکار: ${formatCurrency(
      totalDebit,
      displayCurrency
    )} | جمع بستانکار: ${formatCurrency(totalCredit, displayCurrency)} | مانده: ${statusLabel}`;

    return { spec, fileName, shareTitle, shareCaption };
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    setFeedback(null);
    try {
      const { spec, fileName } = buildPdfSpec();
      const ok = await exportAndDownloadPdf(spec, fileName);
      setFeedback(
        ok
          ? 'فایل PDF با موفقیت ساخته و در پوشه دانلودها (Downloads) ذخیره شد.'
          : 'خطا در ساخت فایل PDF.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSharePdfFile = async () => {
    setBusyAction('share');
    setFeedback(null);
    try {
      const { spec, fileName, shareTitle, shareCaption } = buildPdfSpec();
      const res = await exportAndSharePdfFile(spec, fileName, shareTitle, shareCaption);
      if (res.ok) {
        setFeedback(
          res.method === 'download_fallback'
            ? 'فایل PDF ساخته و دانلود شد و آماده ارسال است.'
            : 'پنجره اشتراک‌گذاری فایل PDF باز شد؛ برنامه مورد نظر خود را انتخاب کنید.'
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrint = () => {
    if (isRunningInAndroidApk() && window.AndroidBridge?.printCurrentPage) {
      window.AndroidBridge.printCurrentPage('Hesabdari_Invoice');
      return;
    }
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="print-only-sheet w-full sm:max-w-2xl max-h-[95vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header (Hidden in Print) */}
        <div className="no-print space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {mode === 'invoice'
                  ? 'فاکتور رسمی در قاب موبایل · خروجی PDF و ارسال فایل'
                  : 'صورت‌حساب دو ستونی مشتری (بدهکار / بستانکار)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                با دو انگشت روی برگه زوم کنید، خروجی پی‌دی‌اف بگیرید و مستقیم فایل را ارسال کنید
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
              className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-60 flex items-center gap-1.5"
            >
              <FileDown className="w-4 h-4 text-amber-400" />
              <span>{busyAction === 'pdf' ? 'در حال ساخت PDF...' : 'دانلود خروجی پی‌دی‌اف'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>چاپ</span>
            </button>
          </div>

          {feedback && (
            <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-3.5 py-2 text-xs text-teal-800 dark:text-teal-200 font-medium">
              {feedback}
            </div>
          )}
        </div>

        {/* Mobile Statement Frame with Pinch-to-Zoom */}
        <MobileStatementFrame
          badgeText={
            mode === 'invoice'
              ? 'قاب موبایل فاکتور · با دو انگشت زوم کنید'
              : 'قاب موبایل صورت‌حساب مشتری · با دو انگشت زوم کنید'
          }
        >
          {mode === 'invoice' &&
            trade &&
            (() => {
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
                <div className="p-4 sm:p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
                    <div>
                      <div className="text-sm sm:text-base font-extrabold text-slate-900">
                        {isSale ? 'فاکتور فروش کالا' : 'فاکتور خرید کالا'}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1 font-medium">
                        {ownerTitle}
                      </div>
                    </div>
                    <div className="text-left text-[11px] text-slate-600 space-y-0.5 shrink-0">
                      <div>تاریخ: {formatJalaliDateTime(trade.date)}</div>
                      <div className="tabular-nums font-bold text-slate-800">
                        شماره: #{toPersianDigits(trade.id.slice(-6))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px]">
                    <div>
                      <span className="text-slate-500">
                        {isSale ? 'مشتری: ' : 'تامین‌کننده: '}
                      </span>
                      <strong className="text-slate-900">{trade.partyName}</strong>
                    </div>
                    {party?.phone ? (
                      <div className="text-left tabular-nums">
                        <span className="text-slate-500">تلفن: </span>
                        <strong dir="ltr">{toPersianDigits(party.phone)}</strong>
                      </div>
                    ) : (
                      <div className="text-left">
                        <span className="text-slate-500">حساب: </span>
                        <strong>{bankName}</strong>
                      </div>
                    )}
                  </div>

                  {/* Invoice Items Table */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-right text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-900 text-white">
                          <th className="py-2 px-2 font-bold border-l border-slate-700 text-center">
                            #
                          </th>
                          <th className="py-2 px-2 font-bold border-l border-slate-700">
                            شرح کالا
                          </th>
                          <th className="py-2 px-2 font-bold border-l border-slate-700 text-center">
                            تعداد
                          </th>
                          <th className="py-2 px-2 font-bold border-l border-slate-700 text-center">
                            فی واحد
                          </th>
                          <th className="py-2 px-2 font-bold text-left">مبلغ کل</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {trade.items.map((it, idx) => (
                          <tr
                            key={`${it.productId}-${idx}`}
                            className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                          >
                            <td className="py-2 px-2 tabular-nums text-center border-l border-slate-200">
                              {toPersianDigits(idx + 1)}
                            </td>
                            <td className="py-2 px-2 font-bold border-l border-slate-200 text-slate-900">
                              {it.productName}
                            </td>
                            <td className="py-2 px-2 tabular-nums text-center whitespace-nowrap border-l border-slate-200">
                              {toPersianDigits(it.quantity)} {it.unit}
                            </td>
                            <td className="py-2 px-2 tabular-nums text-center whitespace-nowrap border-l border-slate-200">
                              {formatCurrency(it.unitPrice, displayCurrency)}
                            </td>
                            <td className="py-2 px-2 text-left font-extrabold tabular-nums whitespace-nowrap text-slate-900">
                              {formatCurrency(it.lineTotal, displayCurrency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Side-by-Side Two-Column Debit (بدهکار) & Credit (بستانکار) Settlement Box */}
                  <div className="rounded-xl border border-slate-300 overflow-hidden">
                    <table className="w-full text-right text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-slate-800">
                          <th className="py-2 px-2.5 font-extrabold border-l border-slate-300">
                            شرح تسویه فاکتور
                          </th>
                          <th className="py-2 px-2.5 font-extrabold text-center border-l border-slate-300 text-rose-700 bg-rose-50">
                            بدهکار
                          </th>
                          <th className="py-2 px-2.5 font-extrabold text-center border-l border-slate-300 text-emerald-700 bg-emerald-50">
                            بستانکار
                          </th>
                          <th className="py-2 px-2.5 font-extrabold text-left">مانده</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        <tr>
                          <td className="py-2 px-2.5 font-semibold border-l border-slate-200">
                            جمع کل فاکتور {trade.discount > 0 ? `(پس از تخفیف ${formatCurrency(trade.discount, displayCurrency)})` : ''}
                          </td>
                          <td className="py-2 px-2.5 text-center font-extrabold tabular-nums border-l border-slate-200 text-rose-700 bg-rose-50/40">
                            {isSale ? formatCurrency(trade.totalAmount, displayCurrency) : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-center font-extrabold tabular-nums border-l border-slate-200 text-emerald-700 bg-emerald-50/40">
                            {!isSale ? formatCurrency(trade.totalAmount, displayCurrency) : '—'}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-left font-bold tabular-nums ${
                              isSale ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatCurrency(trade.totalAmount, displayCurrency)} {isSale ? 'بد' : 'بس'}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 px-2.5 font-semibold border-l border-slate-200">
                            {isSale ? 'دریافت‌شده از مشتری' : 'پرداخت‌شده به فروشنده'} ({bankName})
                          </td>
                          <td className="py-2 px-2.5 text-center font-extrabold tabular-nums border-l border-slate-200 text-rose-700 bg-rose-50/40">
                            {!isSale ? (paid > 0 ? formatCurrency(paid, displayCurrency) : '۰') : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-center font-extrabold tabular-nums border-l border-slate-200 text-emerald-700 bg-emerald-50/40">
                            {isSale ? (paid > 0 ? formatCurrency(paid, displayCurrency) : '۰') : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-left font-extrabold tabular-nums">
                            {remaining === 0
                              ? 'تسویه کامل'
                              : `${formatCurrency(remaining, displayCurrency)} ${isSale ? 'بد' : 'بس'}`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Plain-Persian Summary Strip so Users Never Get Confused */}
                  <div
                    className={`rounded-xl px-3 py-2 text-[11px] font-semibold border ${
                      remaining === 0
                        ? 'bg-emerald-50/80 border-emerald-200 text-emerald-800'
                        : isSale
                        ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                        : 'bg-rose-50/80 border-rose-200 text-rose-900'
                    }`}
                  >
                    {remaining === 0
                      ? 'وضعیت فاکتور: این فاکتور به‌صورت کامل تسویه شده و مانده‌ای ندارد.'
                      : isSale
                      ? `نتیجه حساب: مشتری مبلغ ${formatCurrency(remaining, displayCurrency)} بابت این فاکتور به شما بدهکار است.`
                      : `نتیجه حساب: شما مبلغ ${formatCurrency(remaining, displayCurrency)} بابت این فاکتور به فروشنده بدهکار هستید.`}
                  </div>

                  {trade.note && (
                    <div className="text-[11px] text-slate-600 bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                      <strong>توضیحات: </strong>
                      {trade.note}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200 text-[11px] text-slate-500">
                    <div>
                      مهر و امضای فروشنده ({isSale ? profile.fullName || 'ما' : trade.partyName}):
                      .................
                    </div>
                    <div className="text-left">
                      امضای خریدار ({isSale ? trade.partyName : profile.fullName || 'ما'}):
                      .................
                    </div>
                  </div>
                </div>
              );
            })()}

          {mode === 'party_statement' &&
            ledger &&
            (() => {
              const totalDebit = ledger.entries.reduce((s, e) => s + e.debit, 0);
              const totalCredit = ledger.entries.reduce((s, e) => s + e.credit, 0);

              return (
                <div className="p-4 sm:p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
                    <div>
                      <div className="text-sm sm:text-base font-extrabold text-slate-900">
                        صورت‌حساب مشتری / طرف‌حساب
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1 font-medium">
                        {ownerTitle}
                      </div>
                    </div>
                    <div className="text-left text-[11px] text-slate-600 space-y-0.5 shrink-0">
                      <div className="font-bold text-slate-900">طرف حساب: {ledger.party.name}</div>
                      {ledger.party.phone && (
                        <div className="tabular-nums">
                          تلفن: {toPersianDigits(ledger.party.phone)}
                        </div>
                      )}
                      <div>تاریخ صدور: {todayStr}</div>
                    </div>
                  </div>

                  {/* 3 KPI Boxes: Total Debit | Total Credit | Final Balance */}
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5">
                      <div className="text-[10px] text-rose-700 font-semibold">جمع بدهکار</div>
                      <div className="text-xs font-extrabold text-rose-700 tabular-nums mt-1">
                        {formatCurrency(totalDebit, displayCurrency)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                      <div className="text-[10px] text-emerald-700 font-semibold">جمع بستانکار</div>
                      <div className="text-xs font-extrabold text-emerald-700 tabular-nums mt-1">
                        {formatCurrency(totalCredit, displayCurrency)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <div className="text-[10px] text-slate-500 font-semibold">
                        {ledger.status === 'debtor'
                          ? 'مانده نهایی (طلب ما)'
                          : ledger.status === 'creditor'
                          ? 'مانده نهایی (بدهی ما)'
                          : 'وضعیت حساب'}
                      </div>
                      <div
                        className={`text-xs font-extrabold tabular-nums mt-1 ${
                          ledger.status === 'debtor'
                            ? 'text-rose-700'
                            : ledger.status === 'creditor'
                            ? 'text-emerald-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {ledger.status === 'settled'
                          ? 'تسویه کامل'
                          : formatCurrency(Math.abs(ledger.balance), displayCurrency)}
                      </div>
                    </div>
                  </div>

                  {/* Clear Plain-Persian Guide for Customer Statement */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
                    <strong className="text-slate-800">راهنمای خواندن صورت‌حساب: </strong>
                    ستون <strong className="text-rose-700">بدهکار (بد)</strong> یعنی فاکتور فروش یا افزایش بدهی مشتری به شما ·
                    ستون <strong className="text-emerald-700">بستانکار (بس)</strong> یعنی مبلغ دریافتی از مشتری یا خرید از ایشان.
                  </div>

                  {/* Side-by-Side Two-Column Debit (بدهکار) & Credit (بستانکار) Ledger Table */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <table className="w-full text-right text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-900 text-white">
                          <th className="py-2 px-2 font-bold border-l border-slate-700">تاریخ</th>
                          <th className="py-2 px-2 font-bold border-l border-slate-700">
                            شرح گردش
                          </th>
                          <th className="py-2 px-2 font-bold text-center bg-rose-950/60 border-l border-slate-700">
                            بدهکار
                          </th>
                          <th className="py-2 px-2 font-bold text-center bg-emerald-950/60 border-l border-slate-700">
                            بستانکار
                          </th>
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
                          ledger.entries.map((entry, idx) => (
                            <tr
                              key={entry.id}
                              className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                            >
                              <td className="py-2 px-2 tabular-nums whitespace-nowrap border-l border-slate-200 text-slate-700">
                                {entry.date ? formatJalaliNumeric(entry.date) : 'اول دوره'}
                              </td>
                              <td className="py-2 px-2 border-l border-slate-200">
                                <div className="font-bold text-slate-900">{entry.title}</div>
                                {entry.note && (
                                  <div className="text-[10px] text-slate-500">{entry.note}</div>
                                )}
                              </td>
                              <td className="py-2 px-2 text-center font-extrabold tabular-nums whitespace-nowrap border-l border-slate-200 text-rose-700 bg-rose-50/30">
                                {entry.debit > 0
                                  ? formatCurrency(entry.debit, displayCurrency)
                                  : '—'}
                              </td>
                              <td className="py-2 px-2 text-center font-extrabold tabular-nums whitespace-nowrap border-l border-slate-200 text-emerald-700 bg-emerald-50/30">
                                {entry.credit > 0
                                  ? formatCurrency(entry.credit, displayCurrency)
                                  : '—'}
                              </td>
                              <td className="py-2 px-2 text-left font-bold tabular-nums whitespace-nowrap text-slate-900">
                                {entry.runningBalance === 0
                                  ? 'تسویه'
                                  : `${formatCurrency(
                                      Math.abs(entry.runningBalance),
                                      displayCurrency
                                    )} ${entry.runningBalance > 0 ? 'بد' : 'بس'}`}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                      {ledger.entries.length > 0 && (
                        <tfoot>
                          <tr className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-[11px]">
                            <td
                              colSpan={2}
                              className="py-2.5 px-2 border-l border-slate-300 text-slate-900"
                            >
                              جمع کل ({toPersianDigits(ledger.entries.length)} ردیف)
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums border-l border-slate-300 text-rose-700 bg-rose-100/50">
                              {formatCurrency(totalDebit, displayCurrency)}
                            </td>
                            <td className="py-2.5 px-2 text-center tabular-nums border-l border-slate-300 text-emerald-700 bg-emerald-100/50">
                              {formatCurrency(totalCredit, displayCurrency)}
                            </td>
                            <td className="py-2.5 px-2 text-left tabular-nums text-slate-900">
                              {ledger.status === 'settled'
                                ? 'تسویه'
                                : `${formatCurrency(
                                    Math.abs(ledger.balance),
                                    displayCurrency
                                  )} ${ledger.balance > 0 ? 'بد' : 'بس'}`}
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200 text-[11px] text-slate-500">
                    <div>تنظیم‌کننده: {profile.fullName || '...........................'}</div>
                    <div className="text-left">تایید طرف حساب: ...........................</div>
                  </div>
                </div>
              );
            })()}
        </MobileStatementFrame>
      </div>
    </div>
  );
};
