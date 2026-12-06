import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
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
  formatNumber,
  getCurrentJalali,
  getLocalDateYmd,
  jalaliToGregorian,
  toPersianDigits,
} from '../utils/jalali';
import { downloadTextFile, isRunningInAndroidApk } from '../utils/notifications';
import type { PartyLedgerEntry, PartyLedgerSummary } from '../utils/portfolioMath';
import { JalaliDateInput } from './JalaliDateInput';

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
  const unitLabel = displayCurrency === 'rial' ? 'ریال' : 'تومان';
  const fmtAmt = (valToman: number) =>
    formatNumber(displayCurrency === 'rial' ? valToman * 10 : valToman);
  const amountTextClass = (valToman: number) => {
    const len = fmtAmt(Math.abs(valToman)).length;
    if (len >= 12) return 'text-[8.5px] min-[400px]:text-[9.5px] sm:text-xs';
    if (len >= 9) return 'text-[9.5px] min-[400px]:text-[10.5px] sm:text-xs';
    return 'text-[10.5px] min-[400px]:text-[11.5px] sm:text-sm';
  };

  // Date filter for party statement
  const [dateFilterMode, setDateFilterMode] = useState<'all' | 'today' | 'month' | '30days' | 'custom'>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [showFilters, setShowFilters] = useState(false);

  const todayIso = useMemo(() => getLocalDateYmd(), []);
  const todayStr = useMemo(() => formatJalaliDate(todayIso), [todayIso]);
  const ownerTitle = useMemo(
    () => [profile.businessName, profile.fullName || 'حسابداری کوچک من'].filter(Boolean).join(' · '),
    [profile.businessName, profile.fullName]
  );

  React.useEffect(() => {
    if (open) {
      setFeedback(null);
      setBusyAction(null);
      setDateFilterMode('all');
      setShowFilters(false);
    }
  }, [open, mode, trade?.id, ledger?.party.id]);

  // Filter entries for customer statement
  const filteredEntries = useMemo(() => {
    if (!ledger) return [];
    if (dateFilterMode === 'all') return ledger.entries;

    let minDate = '';
    let maxDate = '';

    if (dateFilterMode === 'today') {
      minDate = todayIso;
      maxDate = todayIso;
    } else if (dateFilterMode === 'month') {
      const curJ = getCurrentJalali();
      const gStart = jalaliToGregorian(curJ.jy, curJ.jm, 1);
      minDate = `${gStart.gy}-${String(gStart.gm).padStart(2, '0')}-${String(gStart.gd).padStart(2, '0')}`;
      maxDate = todayIso;
    } else if (dateFilterMode === '30days') {
      minDate = getLocalDateYmd(-30);
      maxDate = todayIso;
    } else if (dateFilterMode === 'custom') {
      minDate = startDate || '1970-01-01';
      maxDate = endDate || '2099-12-31';
    }

    return ledger.entries.filter((e) => {
      if (!e.date) return true; // keep opening balance
      const d = e.date.slice(0, 10);
      return d >= minDate && d <= maxDate;
    });
  }, [ledger, dateFilterMode, startDate, endDate, todayIso]);

  const totalDebit = useMemo(
    () => filteredEntries.reduce((s, e) => s + e.debit, 0),
    [filteredEntries]
  );
  const totalCredit = useMemo(
    () => filteredEntries.reduce((s, e) => s + e.credit, 0),
    [filteredEntries]
  );
  const lastEntryBalance = useMemo(() => {
    if (filteredEntries.length === 0) return 0;
    return filteredEntries[filteredEntries.length - 1].runningBalance;
  }, [filteredEntries]);

  if (!open) return null;
  if (mode === 'invoice' && !trade) return null;
  if (mode === 'party_statement' && !ledger) return null;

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

    // Party Statement
    const l = ledger!;
    const statusLabel =
      lastEntryBalance > 0
        ? `${formatCurrency(Math.abs(lastEntryBalance), displayCurrency)} بدهکار`
        : lastEntryBalance < 0
        ? `${formatCurrency(Math.abs(lastEntryBalance), displayCurrency)} بستانکار`
        : 'تسویه کامل';

    const spec: PrintableDocumentSpec = {
      title: `صورت‌حساب طرف‌حساب — ${l.party.name}`,
      subtitle: ownerTitle,
      metaRightLines: [
        `نام طرف حساب: ${l.party.name}`,
        l.party.phone ? `شماره تماس: ${toPersianDigits(l.party.phone)}` : 'دفتر معین اشخاص',
      ],
      metaLeftLines: [
        `تاریخ صدور صورت‌حساب: ${todayStr}`,
        `تعداد گردش: ${toPersianDigits(filteredEntries.length)} ردیف`,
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
            lastEntryBalance > 0
              ? 'مانده نهایی (بدهکار به ما)'
              : lastEntryBalance < 0
              ? 'مانده نهایی (طلبکار از ما)'
              : 'وضعیت حساب',
          value: statusLabel,
          tone: lastEntryBalance > 0 ? 'rose' : lastEntryBalance < 0 ? 'emerald' : 'slate',
        },
      ],
      columns: [
        { header: 'تاریخ', widthWeight: 16, align: 'right' },
        { header: 'شرح گردش و سند', widthWeight: 36, align: 'right' },
        { header: 'بدهکار', widthWeight: 16, align: 'center' },
        { header: 'بستانکار', widthWeight: 16, align: 'center' },
        { header: 'مانده', widthWeight: 16, align: 'left' },
      ],
      rows: filteredEntries.map((entry) => [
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
        { text: `${toPersianDigits(filteredEntries.length)} ردیف گردش` },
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
          tone: lastEntryBalance > 0 ? 'rose' : lastEntryBalance < 0 ? 'emerald' : 'bold',
          align: 'left',
        },
      ],
      rightSignatureLabel: `تنظیم‌کننده: ${profile.fullName || '...........................'}`,
      leftSignatureLabel: `تایید طرف حساب (${l.party.name}): ...........................`,
    };

    const fileName = `soorat-hesab-${l.party.name}-${l.party.id.slice(-5)}.pdf`;
    const shareTitle = `صورت‌حساب طرف‌حساب — ${l.party.name}`;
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
          ? 'فایل PDF با موفقیت ساخته و در پوشه دانلودها ذخیره شد.'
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
            : 'پنجره اشتراک‌گذاری فایل PDF باز شد؛ برنامه مورد نظر را انتخاب کنید.'
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = () => {
    if (!ledger) return;
    const header = ['ردیف', 'تاریخ', 'شرح گردش و سند', 'توضیحات', 'بدهکار', 'بستانکار', 'مانده'];
    const rows = filteredEntries.map((e, idx) => [
      String(idx + 1),
      e.date ? formatJalaliNumeric(e.date) : 'اول دوره',
      `"${(e.title || '').replace(/"/g, '""')}"`,
      `"${(e.note || '').replace(/"/g, '""')}"`,
      String(e.debit || 0),
      String(e.credit || 0),
      `${Math.abs(e.runningBalance)} ${e.runningBalance > 0 ? 'بد' : e.runningBalance < 0 ? 'بس' : 'تسویه'}`,
    ]);
    const csvContent = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadTextFile(
      csvContent,
      `soorat-hesab-${ledger.party.name}-${formatJalaliNumeric(getLocalDateYmd())}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const handlePrint = () => {
    if (isRunningInAndroidApk() && window.AndroidBridge?.printCurrentPage) {
      window.AndroidBridge.printCurrentPage('Hesabdari_Document');
      return;
    }
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/60 backdrop-blur-sm p-0 sm:p-3 overflow-hidden"
      onClick={onClose}
    >
      <div
        className="w-full h-full min-h-0 max-w-4xl mx-auto glass-modal flex flex-col overflow-hidden sm:rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Compact Header Bar: Zero Wasted Top Space */}
        <header className="no-print glass-header px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl glass-subtle hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition-colors"
              aria-label="بستن"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-black truncate text-slate-900 dark:text-white">
                {mode === 'invoice'
                  ? `فاکتور رسمی — ${trade?.partyName || 'طرف‌حساب'}`
                  : `صورت‌حساب طرف‌حساب: ${ledger?.party.name || 'مشتری'}`}
              </h2>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {ownerTitle} · ۴ ستونی (شرح، بدهکار، بستانکار، مانده)
              </div>
            </div>
          </div>

          {/* Action Buttons: Direct & Visible */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSharePdfFile()}
              className="h-8 px-2.5 sm:px-3 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-black flex items-center gap-1.5 transition-opacity hover:opacity-95 shadow-sm"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">
                {busyAction === 'share' ? 'آماده‌سازی…' : 'ارسال PDF'}
              </span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleDownloadPdf()}
              className="h-8 px-2 sm:px-2.5 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 text-xs font-bold flex items-center gap-1 transition-colors"
              title="دانلود فایل PDF"
            >
              <FileDown className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span className="hidden sm:inline">دانلود</span>
            </button>

            {mode === 'party_statement' && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="h-8 px-2 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 text-xs font-bold flex items-center gap-1 transition-colors"
                title="دانلود اکسل"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">اکسل</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="h-8 w-8 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
              title="چاپ"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* 2. Feedback Notification */}
        {feedback && (
          <div className="no-print bg-teal-500/10 dark:bg-[#b4f434]/10 border-b border-teal-500/25 dark:border-[#b4f434]/25 px-3 py-1.5 text-xs text-teal-800 dark:text-[#b4f434] flex items-center justify-between shrink-0 backdrop-blur-md">
            <span className="truncate font-semibold">{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-teal-700 dark:text-[#b4f434] hover:underline shrink-0 text-[10px] mr-2 font-bold"
            >
              بستن
            </button>
          </div>
        )}

        {/* 3. Fast Filter Strip (For Customer Statement) */}
        {mode === 'party_statement' && (
          <div className="no-print glass-subtle border-b border-slate-900/10 dark:border-white/10 px-3 sm:px-6 py-2 shrink-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <span>بازه تاریخی:</span>
                <span className="text-teal-600 dark:text-[#b4f434]">
                  {dateFilterMode === 'all'
                    ? 'همه گردش‌ها'
                    : dateFilterMode === 'month'
                    ? 'ماه جاری'
                    : dateFilterMode === '30days'
                    ? '۳۰ روز اخیر'
                    : dateFilterMode === 'today'
                    ? 'امروز'
                    : 'بازه انتخابی'}
                </span>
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

            {/* Expandable Jalali Date Filter */}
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
          </div>
        )}

        {/* 4. Scrollable Document Area: Fills Full Screen, STRICTLY ZERO Horizontal Scroll */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain p-3 sm:p-6 space-y-4">
          {mode === 'party_statement' && ledger && (
            <>
              {/* Document Meta Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 pb-3">
                <div>
                  <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    صورت‌حساب مشتری و طرف‌حساب
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    طرف‌حساب: <strong className="text-slate-900 dark:text-white">{ledger.party.name}</strong>
                    {ledger.party.phone && ` · تلفن: ${toPersianDigits(ledger.party.phone)}`}
                  </p>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 sm:text-left">
                  <div>تاریخ صدور: {todayStr}</div>
                  <div>تعداد گردش: {toPersianDigits(filteredEntries.length)} ردیف</div>
                </div>
              </div>

              {/* 3 KPI Summary Cards */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                <div className="min-w-0 overflow-hidden rounded-xl border border-rose-500/25 bg-rose-500/10 backdrop-blur-md px-1.5 py-2 text-center flex flex-col items-center justify-center">
                  <div className="text-[9.5px] sm:text-[11px] text-rose-700 dark:text-rose-300 font-bold truncate max-w-full">
                    جمع بدهکار (طلب)
                  </div>
                  <div
                    dir="ltr"
                    className={`mt-0.5 font-black text-rose-700 dark:text-rose-300 tabular-nums leading-tight max-w-full ${amountTextClass(
                      totalDebit
                    )}`}
                  >
                    {fmtAmt(totalDebit)}
                  </div>
                  <div className="text-[9px] text-rose-600/80 dark:text-rose-400/80 mt-0.5">
                    {unitLabel}
                  </div>
                </div>

                <div className="min-w-0 overflow-hidden rounded-xl border border-emerald-500/25 bg-emerald-500/10 backdrop-blur-md px-1.5 py-2 text-center flex flex-col items-center justify-center">
                  <div className="text-[9.5px] sm:text-[11px] text-emerald-700 dark:text-emerald-300 font-bold truncate max-w-full">
                    جمع بستانکار (پرداختی)
                  </div>
                  <div
                    dir="ltr"
                    className={`mt-0.5 font-black text-emerald-700 dark:text-emerald-300 tabular-nums leading-tight max-w-full ${amountTextClass(
                      totalCredit
                    )}`}
                  >
                    {fmtAmt(totalCredit)}
                  </div>
                  <div className="text-[9px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                    {unitLabel}
                  </div>
                </div>

                <div className="min-w-0 overflow-hidden rounded-xl glass-card px-1.5 py-2 text-center flex flex-col items-center justify-center">
                  <div className="flex items-center justify-center gap-1 max-w-full">
                    <span className="text-[9.5px] sm:text-[11px] text-slate-600 dark:text-slate-300 font-bold truncate">
                      {lastEntryBalance > 0
                        ? 'مانده (طلب ما)'
                        : lastEntryBalance < 0
                        ? 'مانده (بدهی ما)'
                        : 'وضعیت حساب'}
                    </span>
                    {lastEntryBalance !== 0 && (
                      <span
                        className={`text-[8.5px] font-black px-1 py-0.2 rounded shrink-0 ${
                          lastEntryBalance > 0
                            ? 'bg-rose-500/20 text-rose-800 dark:text-rose-300'
                            : 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {lastEntryBalance > 0 ? 'بد' : 'بس'}
                      </span>
                    )}
                  </div>
                  <div
                    dir="ltr"
                    className={`mt-0.5 font-black tabular-nums leading-tight max-w-full ${
                      lastEntryBalance > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : lastEntryBalance < 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                    } ${amountTextClass(lastEntryBalance)}`}
                  >
                    {lastEntryBalance === 0 ? 'تسویه' : fmtAmt(Math.abs(lastEntryBalance))}
                  </div>
                  <div className="text-[9px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {lastEntryBalance === 0 ? 'کامل' : unitLabel}
                  </div>
                </div>
              </div>

              {/* Quick Guide Strip */}
              <div className="rounded-xl glass-subtle px-3 py-1.5 text-[9.5px] sm:text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-1.5">
                <span>
                  ستون <strong className="text-rose-600 dark:text-rose-400">بدهکار</strong>: فاکتور و طلب ما · ستون <strong className="text-emerald-600 dark:text-emerald-400">بستانکار</strong>: دریافتی و تسویه
                </span>
                <span className="font-bold text-slate-500 dark:text-slate-400 shrink-0">
                  واحد: {unitLabel} · {toPersianDigits(filteredEntries.length)} ردیف
                </span>
              </div>

              {/* Customer Statement Table: STRICTLY ZERO HORIZONTAL SCROLL (table-fixed w-full) */}
              <div className="rounded-2xl glass-card overflow-hidden">
                <table className="table-fixed w-full border-collapse text-right text-xs">
                  <colgroup>
                    <col className="w-[12%]" />
                    <col className="w-[24%]" />
                    <col className="w-[21%]" />
                    <col className="w-[21%]" />
                    <col className="w-[22%]" />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-900/95 dark:bg-slate-950/95 text-white text-[10px] sm:text-[11px]">
                      <th className="py-2.5 px-0.5 sm:px-1 font-bold border-l border-white/10 text-center">
                        تاریخ
                      </th>
                      <th className="py-2.5 px-1.5 sm:px-2 font-bold border-l border-white/10">
                        شرح گردش
                      </th>
                      <th className="py-2.5 px-0.5 sm:px-1 font-bold border-l border-white/10 text-center bg-rose-950/75 text-rose-300">
                        <div>بدهکار</div>
                        <div className="text-[8.5px] font-normal text-rose-300/80">طلب ({unitLabel})</div>
                      </th>
                      <th className="py-2.5 px-0.5 sm:px-1 font-bold border-l border-white/10 text-center bg-emerald-950/75 text-emerald-300">
                        <div>بستانکار</div>
                        <div className="text-[8.5px] font-normal text-emerald-300/80">دریافتی ({unitLabel})</div>
                      </th>
                      <th className="py-2.5 px-0.5 sm:px-1 font-bold text-center">
                        <div>مانده</div>
                        <div className="text-[8.5px] font-normal text-slate-400">{unitLabel} / نوع</div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                    {filteredEntries.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                          گردشی در این بازه تاریخی برای این طرف‌حساب یافت نشد.
                        </td>
                      </tr>
                    ) : (
                      filteredEntries.map((e, idx) => (
                        <tr
                          key={e.id || idx}
                          className={idx % 2 === 0 ? 'bg-transparent' : 'bg-slate-900/[0.025] dark:bg-white/[0.03]'}
                        >
                          {/* Date */}
                          <td className="py-2 px-0.5 sm:px-1 text-center tabular-nums text-[9.5px] sm:text-[11px] text-slate-600 dark:text-slate-400 border-l border-slate-900/10 dark:border-white/10 overflow-hidden">
                            {e.date ? formatJalaliNumeric(e.date).slice(5) : 'اول دوره'}
                          </td>

                          {/* Description */}
                          <td className="py-2 px-1 sm:px-2 border-l border-slate-900/10 dark:border-white/10 break-words overflow-hidden">
                            <div className="font-bold text-slate-900 dark:text-slate-100 text-[10px] sm:text-xs leading-snug line-clamp-2">
                              {e.title}
                            </div>
                            {e.note && (
                              <div className="text-[9px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {e.note}
                              </div>
                            )}
                          </td>

                          {/* Debit */}
                          <td className="py-2 px-0.5 sm:px-1.5 text-center border-l border-slate-900/10 dark:border-white/10 text-rose-600 dark:text-rose-400 bg-rose-500/[0.04] overflow-hidden">
                            {e.debit > 0 ? (
                              <span
                                dir="ltr"
                                className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                                  e.debit
                                )}`}
                              >
                                {fmtAmt(e.debit)}
                              </span>
                            ) : (
                              <span className="text-slate-300 dark:text-slate-600 font-bold text-xs">—</span>
                            )}
                          </td>

                          {/* Credit */}
                          <td className="py-2 px-0.5 sm:px-1.5 text-center border-l border-slate-900/10 dark:border-white/10 text-emerald-600 dark:text-emerald-400 bg-emerald-500/[0.04] overflow-hidden">
                            {e.credit > 0 ? (
                              <span
                                dir="ltr"
                                className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                                  e.credit
                                )}`}
                              >
                                {fmtAmt(e.credit)}
                              </span>
                            ) : (
                              <span className="text-slate-300 dark:text-slate-600 font-bold text-xs">—</span>
                            )}
                          </td>

                          {/* Running Balance */}
                          <td className="py-2 px-0.5 sm:px-1.5 text-center overflow-hidden">
                            {e.runningBalance === 0 ? (
                              <span className="text-slate-400 dark:text-slate-500 font-bold text-[10px]">تسویه</span>
                            ) : (
                              <div className="flex flex-col items-center justify-center min-w-0">
                                <span
                                  dir="ltr"
                                  className={`inline-block max-w-full font-black tabular-nums leading-tight ${
                                    e.runningBalance > 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  } ${amountTextClass(e.runningBalance)}`}
                                >
                                  {fmtAmt(Math.abs(e.runningBalance))}
                                </span>
                                <span
                                  className={`text-[8.5px] font-black px-1.5 py-0.2 rounded mt-0.5 ${
                                    e.runningBalance > 0
                                      ? 'bg-rose-500/20 text-rose-800 dark:text-rose-300'
                                      : 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                  }`}
                                >
                                  {e.runningBalance > 0 ? 'بد' : 'بس'}
                                </span>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {filteredEntries.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-900/[0.05] dark:bg-white/[0.06] border-t-2 border-slate-900/15 dark:border-white/15 font-extrabold">
                        <td colSpan={2} className="py-2.5 px-1.5 sm:px-2 border-l border-slate-900/15 dark:border-white/15 text-[10px] sm:text-xs text-slate-900 dark:text-white overflow-hidden">
                          جمع کل ({toPersianDigits(filteredEntries.length)})
                        </td>
                        <td className="py-2.5 px-0.5 sm:px-1.5 text-center border-l border-slate-900/15 dark:border-white/15 text-rose-700 dark:text-rose-300 bg-rose-500/10 overflow-hidden">
                          <span
                            dir="ltr"
                            className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                              totalDebit
                            )}`}
                          >
                            {fmtAmt(totalDebit)}
                          </span>
                        </td>
                        <td className="py-2.5 px-0.5 sm:px-1.5 text-center border-l border-slate-900/15 dark:border-white/15 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 overflow-hidden">
                          <span
                            dir="ltr"
                            className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                              totalCredit
                            )}`}
                          >
                            {fmtAmt(totalCredit)}
                          </span>
                        </td>
                        <td className="py-2.5 px-0.5 sm:px-1.5 text-center text-slate-900 dark:text-white overflow-hidden">
                          {lastEntryBalance === 0 ? (
                            <span className="text-slate-500 font-bold text-[10px]">تسویه</span>
                          ) : (
                            <div className="flex flex-col items-center justify-center min-w-0">
                              <span
                                dir="ltr"
                                className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                                  lastEntryBalance
                                )}`}
                              >
                                {fmtAmt(Math.abs(lastEntryBalance))}
                              </span>
                              <span
                                className={`text-[8.5px] font-black px-1.5 py-0.2 rounded mt-0.5 ${
                                  lastEntryBalance > 0
                                    ? 'bg-rose-500/20 text-rose-800 dark:text-rose-300'
                                    : 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                }`}
                              >
                                {lastEntryBalance > 0 ? 'بد' : 'بس'}
                              </span>
                            </div>
                          )}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-900/10 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
                <div>تنظیم‌کننده: {profile.fullName || '...........................'}</div>
                <div className="text-left">تایید طرف‌حساب ({ledger.party.name}): ...........................</div>
              </div>
            </>
          )}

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
              <>
                {/* Invoice Meta Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-black px-2.5 py-0.5 rounded-lg border ${
                          isSale
                            ? 'bg-teal-500/15 border-teal-500/25 text-teal-800 dark:text-[#b4f434]'
                            : 'bg-indigo-500/15 border-indigo-500/25 text-indigo-800 dark:text-indigo-200'
                        }`}
                      >
                        {isSale ? 'فاکتور فروش کالا' : 'فاکتور خرید کالا'}
                      </span>
                      <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                        {trade.partyName}
                      </h1>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {ownerTitle} · حساب مرتبط: {bankName}
                    </p>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5 sm:text-left">
                    <div>تاریخ: {formatJalaliDateTime(trade.date)}</div>
                    <div className="tabular-nums font-bold">
                      شماره: #{toPersianDigits(trade.id.slice(-6))}
                    </div>
                  </div>
                </div>

                {/* Items Table: ZERO Horizontal Scroll (table-fixed w-full) */}
                <div className="rounded-2xl glass-card overflow-hidden">
                  <table className="table-fixed w-full border-collapse text-right text-xs">
                    <colgroup>
                      <col className="w-[7%]" />
                      <col className="w-[33%]" />
                      <col className="w-[16%]" />
                      <col className="w-[22%]" />
                      <col className="w-[22%]" />
                    </colgroup>
                    <thead>
                      <tr className="bg-slate-900/90 dark:bg-slate-950/90 text-white text-[10px] sm:text-[11px]">
                        <th className="py-2.5 px-1 font-bold border-l border-white/10 text-center">#</th>
                        <th className="py-2.5 px-1.5 sm:px-2 font-bold border-l border-white/10">شرح کالا</th>
                        <th className="py-2.5 px-1 font-bold border-l border-white/10 text-center">تعداد</th>
                        <th className="py-2.5 px-1 font-bold border-l border-white/10 text-center">
                          <div>فی واحد</div>
                          <div className="text-[8.5px] font-normal text-slate-400">{unitLabel}</div>
                        </th>
                        <th className="py-2.5 px-1 font-bold text-center">
                          <div>مبلغ کل</div>
                          <div className="text-[8.5px] font-normal text-slate-400">{unitLabel}</div>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                      {trade.items.map((it, idx) => (
                        <tr
                          key={`${it.productId}-${idx}`}
                          className={
                            idx % 2 === 0
                              ? 'bg-white/40 dark:bg-white/[0.02]'
                              : 'bg-slate-900/[0.03] dark:bg-white/[0.05]'
                          }
                        >
                          <td className="py-2 px-0.5 text-center tabular-nums text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 border-l border-slate-900/10 dark:border-white/10 overflow-hidden">
                            {toPersianDigits(idx + 1)}
                          </td>
                          <td className="py-2 px-1.5 sm:px-2 border-l border-slate-900/10 dark:border-white/10 font-bold text-slate-900 dark:text-slate-100 text-[10px] sm:text-[11px] break-words overflow-hidden">
                            {it.productName}
                          </td>
                          <td className="py-2 px-0.5 sm:px-1 text-center tabular-nums text-[10px] sm:text-[11px] text-slate-700 dark:text-slate-300 border-l border-slate-900/10 dark:border-white/10 overflow-hidden">
                            {toPersianDigits(it.quantity)} {it.unit}
                          </td>
                          <td className="py-2 px-0.5 sm:px-1 text-center text-slate-700 dark:text-slate-300 border-l border-slate-900/10 dark:border-white/10 overflow-hidden">
                            <span
                              dir="ltr"
                              className={`inline-block max-w-full font-bold tabular-nums leading-tight ${amountTextClass(
                                it.unitPrice
                              )}`}
                            >
                              {fmtAmt(it.unitPrice)}
                            </span>
                          </td>
                          <td className="py-2 px-0.5 sm:px-1.5 text-center text-slate-900 dark:text-slate-100 overflow-hidden">
                            <span
                              dir="ltr"
                              className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(
                                it.lineTotal
                              )}`}
                            >
                              {fmtAmt(it.lineTotal)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Standard 4-Column Accounting Settlement Table (شرح، بدهکار، بستانکار، مانده) */}
                <div className="rounded-2xl glass-card overflow-hidden">
                  <table className="table-fixed w-full border-collapse text-right text-xs">
                    <colgroup>
                      <col className="w-[34%]" />
                      <col className="w-[22%]" />
                      <col className="w-[22%]" />
                      <col className="w-[22%]" />
                    </colgroup>
                    <thead>
                      <tr className="glass-subtle text-slate-800 dark:text-slate-200 border-b border-slate-900/10 dark:border-white/10 text-[10px] sm:text-[11px]">
                        <th className="py-2 px-1.5 sm:px-2 font-bold border-l border-slate-900/10 dark:border-white/10">شرح تسویه فاکتور</th>
                        <th className="py-2 px-0.5 sm:px-1 font-bold text-center border-l border-slate-900/10 dark:border-white/10 text-rose-700 dark:text-rose-300 bg-rose-500/15">
                          <div>بدهکار</div>
                          <div className="text-[8.5px] font-normal opacity-80">{unitLabel}</div>
                        </th>
                        <th className="py-2 px-0.5 sm:px-1 font-bold text-center border-l border-slate-900/10 dark:border-white/10 text-emerald-700 dark:text-emerald-300 bg-emerald-500/15">
                          <div>بستانکار</div>
                          <div className="text-[8.5px] font-normal opacity-80">{unitLabel}</div>
                        </th>
                        <th className="py-2 px-0.5 sm:px-1 font-bold text-center">
                          <div>مانده</div>
                          <div className="text-[8.5px] font-normal text-slate-500 dark:text-slate-400">{unitLabel}</div>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/10 dark:divide-white/10">
                      <tr>
                        <td className="py-2 px-1.5 sm:px-2 font-bold text-[10px] sm:text-[11px] border-l border-slate-900/10 dark:border-white/10 break-words overflow-hidden text-slate-900 dark:text-slate-100">
                          مبلغ فاکتور {trade.discount > 0 ? `(تخفیف: ${formatCurrency(trade.discount, displayCurrency)})` : ''}
                        </td>
                        <td className="py-2 px-0.5 sm:px-1 text-center border-l border-slate-900/10 dark:border-white/10 text-rose-600 dark:text-rose-400 bg-rose-500/[0.06] overflow-hidden">
                          {isSale ? (
                            <span dir="ltr" className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(trade.totalAmount)}`}>
                              {fmtAmt(trade.totalAmount)}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="py-2 px-0.5 sm:px-1 text-center border-l border-slate-900/10 dark:border-white/10 text-emerald-600 dark:text-emerald-400 bg-emerald-500/[0.06] overflow-hidden">
                          {!isSale ? (
                            <span dir="ltr" className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(trade.totalAmount)}`}>
                              {fmtAmt(trade.totalAmount)}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="py-2 px-0.5 sm:px-1 text-center overflow-hidden text-slate-900 dark:text-slate-100">
                          <div className="flex flex-col items-center justify-center">
                            <span dir="ltr" className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(trade.totalAmount)}`}>
                              {fmtAmt(trade.totalAmount)}
                            </span>
                            <span className="text-[8.5px] font-black text-slate-500 dark:text-slate-400">{isSale ? 'بد' : 'بس'}</span>
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-1.5 sm:px-2 font-bold text-[10px] sm:text-[11px] border-l border-slate-900/10 dark:border-white/10 break-words overflow-hidden text-slate-900 dark:text-slate-100">
                          {isSale ? 'دریافتی از مشتری' : 'پرداختی به فروشنده'}
                        </td>
                        <td className="py-2 px-0.5 sm:px-1 text-center border-l border-slate-900/10 dark:border-white/10 text-rose-600 dark:text-rose-400 bg-rose-500/[0.06] overflow-hidden">
                          {!isSale ? (
                            <span dir="ltr" className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(paid)}`}>
                              {fmtAmt(paid)}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="py-2 px-0.5 sm:px-1 text-center border-l border-slate-900/10 dark:border-white/10 text-emerald-600 dark:text-emerald-400 bg-emerald-500/[0.06] overflow-hidden">
                          {isSale ? (
                            <span dir="ltr" className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(paid)}`}>
                              {fmtAmt(paid)}
                            </span>
                          ) : '—'}
                        </td>
                        <td className="py-2 px-0.5 sm:px-1 text-center overflow-hidden text-slate-900 dark:text-slate-100">
                          {remaining === 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-black text-[10px]">تسویه</span>
                          ) : (
                            <div className="flex flex-col items-center justify-center">
                              <span dir="ltr" className={`inline-block max-w-full font-black tabular-nums leading-tight ${amountTextClass(remaining)}`}>
                                {fmtAmt(remaining)}
                              </span>
                              <span className="text-[8.5px] font-black text-slate-500 dark:text-slate-400">{isSale ? 'بد' : 'بس'}</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Plain Persian Summary Box */}
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-bold border backdrop-blur-md flex items-center gap-2 ${
                    remaining === 0
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                      : isSale
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {remaining === 0
                      ? 'وضعیت: این فاکتور به‌طور کامل تسویه شده و مانده‌ای ندارد.'
                      : isSale
                      ? `نتیجه حساب: مشتری مبلغ ${formatCurrency(remaining, displayCurrency)} بابت این فاکتور به شما بدهکار است.`
                      : `نتیجه حساب: شما مبلغ ${formatCurrency(remaining, displayCurrency)} بابت این فاکتور به فروشنده بدهکار هستید.`}
                  </span>
                </div>

                {trade.note && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 glass-subtle rounded-xl p-2.5">
                    <strong>توضیحات: </strong>
                    {trade.note}
                  </div>
                )}

                {/* Signatures */}
                <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-900/10 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
                  <div>
                    مهر و امضای فروشنده ({isSale ? profile.fullName || 'ما' : trade.partyName}):
                    .................
                  </div>
                  <div className="text-left">
                    امضای خریدار ({isSale ? trade.partyName : profile.fullName || 'ما'}):
                    .................
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
