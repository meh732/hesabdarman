import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  Landmark,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  FinancialObligation,
  ObligationKind,
  TransactionScope,
} from '../types';
import {
  formatCurrency,
  formatJalaliDate,
  getLocalDateYmd,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/jalali';
import { calculateLoanMetrics } from '../utils/accounting';
import { registerChildBackHandler } from '../utils/notifications';
import { JalaliDateInput } from './JalaliDateInput';

interface ObligationsViewProps {
  obligations: FinancialObligation[];
  banks: BankAccount[];
  displayCurrency: DisplayCurrency;
  onAddObligation: (obligation: Omit<FinancialObligation, 'id' | 'status'>) => void;
  onAddObligationsBatch: (
    obligations: Array<Omit<FinancialObligation, 'id' | 'status'>>,
    summaryTitle: string
  ) => void;
  onSettleObligation: (obligationId: string, logBankTransaction: boolean) => void;
  onDeleteObligation: (obligationId: string) => void;
}

type FilterTab = 'active' | 'sayadi_check' | 'installment' | 'lc' | 'debt_rec' | 'settled';

const KIND_LABELS: Record<ObligationKind, string> = {
  sayadi_check: 'چک صیادی',
  installment: 'تسهیلات و اقساط',
  lc: 'ال‌سی (LC)',
  debt: 'بدهی',
  receivable: 'طلب',
};

function getDaysUntil(isoDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function addMonthsToIso(baseIso: string, monthsToAdd: number): string {
  const [y, m, d] = baseIso.slice(0, 10).split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1 + monthsToAdd, d || 1);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export const ObligationsView: React.FC<ObligationsViewProps> = ({
  obligations,
  banks,
  displayCurrency,
  onAddObligation,
  onAddObligationsBatch,
  onSettleObligation,
  onDeleteObligation,
}) => {
  const [filterTab, setFilterTab] = useState<FilterTab>('active');
  const [showAddForm, setShowAddForm] = useState(false);

  React.useEffect(() => {
    return registerChildBackHandler(() => {
      if (showAddForm) {
        setShowAddForm(false);
        return true;
      }
      return false;
    });
  }, [showAddForm]);

  const [kind, setKind] = useState<ObligationKind>('sayadi_check');
  const [direction, setDirection] = useState<'payable' | 'receivable'>('payable');
  const [title, setTitle] = useState('');
  const [partyName, setPartyName] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [dueDate, setDueDate] = useState(() => getLocalDateYmd(7));
  const [sayadiCode, setSayadiCode] = useState('');
  const [lcNumber, setLcNumber] = useState('');
  const [issuingBank, setIssuingBank] = useState('');
  const [bankId, setBankId] = useState(banks[0]?.id || '');
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [note, setNote] = useState('');

  // Auto-Generated Bank Facility Installments Schedule State
  const [installmentMode, setInstallmentMode] = useState<'single' | 'schedule'>('schedule');
  const [installmentCountInput, setInstallmentCountInput] = useState('12');
  const [installmentStartIndexInput, setInstallmentStartIndexInput] = useState('1');
  const [loanPrincipalInput, setLoanPrincipalInput] = useState('');

  const summary = useMemo(() => {
    const active = obligations.filter((o) => o.status === 'upcoming');
    const payableTotal = active
      .filter((o) => o.direction === 'payable')
      .reduce((s, o) => s + o.amount, 0);
    const receivableTotal = active
      .filter((o) => o.direction === 'receivable')
      .reduce((s, o) => s + o.amount, 0);
    const urgentList = active.filter((o) => getDaysUntil(o.dueDate) <= 3);
    const activeLcCount = active.filter((o) => o.kind === 'lc').length;
    return {
      payableTotal,
      receivableTotal,
      urgentCount: urgentList.length,
      activeCount: active.length,
      activeLcCount,
    };
  }, [obligations]);

  // Group bank facilities with loanGroupId to show progress cards
  const loanGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        loanGroupId: string;
        loanTitle: string;
        issuingBank: string;
        totalInstallments: number;
        paidCount: number;
        remainingAmount: number;
        nextDueDate?: string;
      }
    >();

    for (const obl of obligations) {
      if (obl.kind !== 'installment' || !obl.loanGroupId) continue;
      const existing = map.get(obl.loanGroupId) || {
        loanGroupId: obl.loanGroupId,
        loanTitle: obl.loanTitle || obl.title,
        issuingBank: obl.issuingBank || obl.partyName,
        totalInstallments: obl.installmentTotal || 0,
        paidCount: 0,
        remainingAmount: 0,
        nextDueDate: undefined,
      };
      if (obl.installmentTotal && obl.installmentTotal > existing.totalInstallments) {
        existing.totalInstallments = obl.installmentTotal;
      }
      if (obl.status === 'settled') {
        existing.paidCount += 1;
      } else {
        existing.remainingAmount += obl.amount;
        if (!existing.nextDueDate || obl.dueDate < existing.nextDueDate) {
          existing.nextDueDate = obl.dueDate;
        }
      }
      map.set(obl.loanGroupId, existing);
    }

    return Array.from(map.values()).filter((g) => g.remainingAmount > 0);
  }, [obligations]);

  const filteredList = useMemo(() => {
    return obligations
      .filter((o) => {
        if (filterTab === 'settled') return o.status === 'settled';
        if (o.status !== 'upcoming') return false;
        if (filterTab === 'active') return true;
        if (filterTab === 'sayadi_check') return o.kind === 'sayadi_check';
        if (filterTab === 'installment') return o.kind === 'installment';
        if (filterTab === 'lc') return o.kind === 'lc';
        return o.kind === 'debt' || o.kind === 'receivable';
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [obligations, filterTab]);

  const handleKindChange = (newKind: ObligationKind) => {
    setKind(newKind);
    if (newKind === 'receivable') setDirection('receivable');
    else if (newKind === 'installment' || newKind === 'debt') setDirection('payable');
    if (newKind === 'lc') setScope('company');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(toEnglishDigits(amountInput).replace(/[^0-9]/g, '')) || 0;
    const amountToman = displayCurrency === 'rial' ? Math.round(numeric / 10) : numeric;
    if (!title.trim() || amountToman <= 0) return;

    // Auto-generated Bank Facility Installment Schedule
    if (kind === 'installment' && installmentMode === 'schedule') {
      const count = Math.min(
        60,
        Math.max(2, Number(toEnglishDigits(installmentCountInput).replace(/[^0-9]/g, '')) || 12)
      );
      const startIdx = Math.max(
        1,
        Number(toEnglishDigits(installmentStartIndexInput).replace(/[^0-9]/g, '')) || 1
      );
      const totalNumber = startIdx + count - 1;
      const loanGroupId = `loan-${Date.now()}`;
      const cleanLoanTitle = title.trim();
      const bankLabel = issuingBank.trim() || partyName.trim() || 'بانک';

      const batch: Array<Omit<FinancialObligation, 'id' | 'status'>> = [];
      for (let i = 0; i < count; i++) {
        const idx = startIdx + i;
        batch.push({
          kind: 'installment',
          direction: 'payable',
          title: `${cleanLoanTitle} (قسط ${toPersianDigits(idx)} از ${toPersianDigits(totalNumber)})`,
          partyName: bankLabel,
          issuingBank: bankLabel,
          loanGroupId,
          loanTitle: cleanLoanTitle,
          installmentIndex: idx,
          installmentTotal: totalNumber,
          amount: amountToman,
          dueDate: addMonthsToIso(dueDate, i),
          bankId: bankId || banks[0]?.id,
          scope,
          note: note.trim() || `قسط ماهانه خودکار ${cleanLoanTitle}`,
        });
      }

      onAddObligationsBatch(batch, cleanLoanTitle);
      setTitle('');
      setPartyName('');
      setIssuingBank('');
      setAmountInput('');
      setNote('');
      setShowAddForm(false);
      return;
    }

    const cleanSayadi = toEnglishDigits(sayadiCode).replace(/[^0-9]/g, '').slice(0, 16);

    onAddObligation({
      kind,
      direction:
        kind === 'receivable'
          ? 'receivable'
          : kind === 'debt' || kind === 'installment'
          ? 'payable'
          : direction,
      title: title.trim(),
      partyName: partyName.trim() || issuingBank.trim() || 'نامشخص',
      amount: amountToman,
      dueDate,
      sayadiCode: kind === 'sayadi_check' && cleanSayadi ? cleanSayadi : undefined,
      lcNumber: kind === 'lc' && lcNumber.trim() ? lcNumber.trim() : undefined,
      issuingBank:
        (kind === 'lc' || kind === 'installment') && issuingBank.trim()
          ? issuingBank.trim()
          : undefined,
      bankId: bankId || banks[0]?.id,
      scope,
      note: note.trim(),
    });

    setTitle('');
    setPartyName('');
    setAmountInput('');
    setSayadiCode('');
    setLcNumber('');
    setIssuingBank('');
    setNote('');
    setShowAddForm(false);
  };

  const formatDueBadge = (iso: string, isSettled: boolean) => {
    if (isSettled) return { text: 'تسویه‌شده', tone: 'text-emerald-700 dark:text-emerald-400' };
    const days = getDaysUntil(iso);
    if (days < 0)
      return {
        text: `${toPersianDigits(Math.abs(days))} روز گذشته از سررسید`,
        tone: 'text-rose-700 dark:text-rose-400 font-bold',
      };
    if (days === 0)
      return { text: 'سررسید امروز', tone: 'text-rose-700 dark:text-rose-400 font-bold' };
    if (days <= 3)
      return {
        text: `${toPersianDigits(days)} روز تا سررسید`,
        tone: 'text-amber-700 dark:text-amber-400 font-bold',
      };
    return {
      text: `${toPersianDigits(days)} روز مانده`,
      tone: 'text-slate-500 dark:text-slate-400',
    };
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Add Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
            مدیریت چک صیادی، تسهیلات بانکی، ال‌سی (LC) و بدهی / طلب
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            تولید خودکار جدول اقساط تسهیلات، پیگیری ال‌سی و نوتیف یادآور سررسید ۳ روز قبل
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="h-11 px-4 rounded-2xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 active:scale-[0.98] transition-all flex items-center gap-1.5 shadow-sm whitespace-nowrap"
        >
          {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showAddForm ? 'بستن فرم' : 'ثبت چک / تسهیلات / ال‌سی'}</span>
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="rounded-3xl glass-card p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            تعهدات پرداختنی فعال (چک، قسط و ال‌سی)
          </div>
          <div className="text-lg font-extrabold text-rose-700 dark:text-rose-400 tabular-nums mt-1.5">
            {formatCurrency(summary.payableTotal, displayCurrency)}
          </div>
        </div>

        <div className="rounded-3xl glass-card p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            مطالبات و چک‌ها / ال‌سی دریافتنی
          </div>
          <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1.5">
            {formatCurrency(summary.receivableTotal, displayCurrency)}
          </div>
        </div>

        <div className="rounded-3xl glass-card p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            سررسید نزدیک (۳ روز آینده)
          </div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-1.5 flex items-center gap-2">
            <span>{toPersianDigits(summary.urgentCount)} مورد</span>
            {summary.urgentCount > 0 && (
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            )}
          </div>
        </div>
      </div>

      {/* Active Bank Facilities Progress Strip */}
      {loanGroups.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {loanGroups.map((lg) => {
            const pct =
              lg.totalInstallments > 0
                ? Math.min(100, Math.round((lg.paidCount / lg.totalInstallments) * 100))
                : 0;
            return (
              <div
                key={lg.loanGroupId}
                className="rounded-3xl glass-card p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-2xl bg-teal-500/15 text-teal-700 dark:text-[#b4f434] flex items-center justify-center shrink-0">
                      <Landmark className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {lg.loanTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {lg.issuingBank} · {toPersianDigits(lg.paidCount)} از{' '}
                        {toPersianDigits(lg.totalInstallments)} قسط پرداخت شده
                      </div>
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                      مانده: {formatCurrency(lg.remainingAmount, displayCurrency)}
                    </div>
                    {lg.nextDueDate && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        قسط بعدی: {formatJalaliDate(lg.nextDueDate)}
                      </div>
                    )}
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-teal-600 dark:bg-[#b4f434] rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Expandable Add Form */}
      <AnimatePresence initial={false}>
        {showAddForm && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            onSubmit={handleSubmit}
            className="rounded-3xl glass-panel p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                ثبت تعهد، تسهیلات یا ال‌سی جدید
              </h3>

              {/* Kind Selector */}
              <div className="flex items-center gap-1 p-1 glass-subtle rounded-xl overflow-x-auto no-scrollbar max-w-full">
                {(
                  ['sayadi_check', 'installment', 'lc', 'debt', 'receivable'] as ObligationKind[]
                ).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleKindChange(k)}
                    className={`h-8 px-3 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                      kind === k
                        ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {KIND_LABELS[k]}
                  </button>
                ))}
              </div>
            </div>

            {(kind === 'sayadi_check' || kind === 'lc') && (
              <div className="grid grid-cols-2 gap-2 p-1 glass-subtle rounded-xl max-w-sm">
                <button
                  type="button"
                  onClick={() => setDirection('payable')}
                  className={`h-9 rounded-lg text-xs font-bold transition-all ${
                    direction === 'payable'
                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {kind === 'lc' ? 'ال‌سی پرداختنی (گشایش‌شده)' : 'چک پرداختنی (بدهکارم)'}
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('receivable')}
                  className={`h-9 rounded-lg text-xs font-bold transition-all ${
                    direction === 'receivable'
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {kind === 'lc' ? 'ال‌سی دریافتنی (ذی‌نفع)' : 'چک دریافتنی (طلبکارم)'}
                </button>
              </div>
            )}

            {/* Installment Single vs Auto-Schedule Switcher */}
            {kind === 'installment' && (
              <div className="grid grid-cols-2 gap-2 p-1 glass-subtle rounded-xl max-w-md">
                <button
                  type="button"
                  onClick={() => setInstallmentMode('schedule')}
                  className={`h-9 rounded-lg text-xs font-bold transition-all ${
                    installmentMode === 'schedule'
                      ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  تولید خودکار جدول اقساط وام
                </button>
                <button
                  type="button"
                  onClick={() => setInstallmentMode('single')}
                  className={`h-9 rounded-lg text-xs font-bold transition-all ${
                    installmentMode === 'single'
                      ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  ثبت تک‌قسط
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {kind === 'installment'
                    ? 'نام تسهیلات / وام'
                    : kind === 'lc'
                    ? 'عنوان قرارداد / ال‌سی'
                    : 'عنوان تعهد / چک'}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    kind === 'installment'
                      ? 'مثلاً تسهیلات سرمایه در گردش'
                      : kind === 'lc'
                      ? 'مثلاً ال‌سی خرید مواد اولیه فولاد'
                      : 'مثلاً چک خرید جنس'
                  }
                  className="w-full h-11 px-3.5 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {kind === 'lc'
                    ? 'ذی‌نفع / طرف قرارداد'
                    : kind === 'installment'
                    ? 'بانک اعطاکننده تسهیلات'
                    : 'طرف حساب (شخص / شرکت / بانک)'}
                </label>
                <input
                  type="text"
                  value={kind === 'installment' ? issuingBank : partyName}
                  onChange={(e) =>
                    kind === 'installment'
                      ? setIssuingBank(e.target.value)
                      : setPartyName(e.target.value)
                  }
                  placeholder={
                    kind === 'installment'
                      ? 'مثلاً بانک ملت یا بانک سامان'
                      : 'مثلاً شرکت پخش پارس'
                  }
                  className="w-full h-11 px-3.5 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {kind === 'installment' && installmentMode === 'schedule'
                    ? `مبلغ هر قسط (${displayCurrency === 'rial' ? 'ریال' : 'تومان'})`
                    : `مبلغ (${displayCurrency === 'rial' ? 'ریال' : 'تومان'})`}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="6500000"
                  className="w-full h-11 px-3.5 rounded-xl glass-input text-sm font-bold tabular-nums text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <JalaliDateInput
                  value={dueDate}
                  onChange={setDueDate}
                  withTime={false}
                  label={
                    kind === 'installment' && installmentMode === 'schedule'
                      ? `تاریخ اولین قسط (${formatJalaliDate(dueDate)})`
                      : `تاریخ سررسید (${formatJalaliDate(dueDate)})`
                  }
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  حساب بانکی مرتبط
                </label>
                <select
                  value={bankId}
                  onChange={(e) => setBankId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
                >
                  {banks.map((b) => (
                    <option key={b.id} value={b.id} className="dark:bg-slate-900">
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  حوزه حسابداری
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 glass-subtle rounded-xl h-11 items-center">
                  <button
                    type="button"
                    onClick={() => setScope('personal')}
                    className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1 ${
                      scope === 'personal'
                        ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    شخصی
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('company')}
                    className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1 ${
                      scope === 'company'
                        ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    شرکتی
                  </button>
                </div>
              </div>
            </div>

            {/* Auto-Schedule Fields for Bank Facilities */}
            {kind === 'installment' && installmentMode === 'schedule' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl glass-subtle p-3.5">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                    تعداد اقساط باقی‌مانده (ماهانه)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={installmentCountInput}
                      onChange={(e) => setInstallmentCountInput(e.target.value)}
                      className="w-20 h-9 px-2.5 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                    />
                    {[6, 12, 24].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setInstallmentCountInput(String(preset))}
                        className="h-9 px-2.5 rounded-xl glass-subtle text-xs font-bold hover:border-teal-500 tabular-nums text-slate-800 dark:text-slate-100"
                      >
                        {toPersianDigits(preset)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                    شروع از قسط شماره
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={installmentStartIndexInput}
                    onChange={(e) => setInstallmentStartIndexInput(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-3 pt-2 border-t border-slate-900/10 dark:border-white/10 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                    <div>
                      <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                        مبلغ اصل وام برای محاسبه سود و درصد ({displayCurrency === 'rial' ? 'ریال' : 'تومان'} — اختیاری)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={loanPrincipalInput}
                        onChange={(e) => setLoanPrincipalInput(e.target.value)}
                        placeholder={displayCurrency === 'rial' ? 'مثلاً 1000000000' : 'مثلاً 100000000'}
                        className="w-full h-9 px-3 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      همه اقساط به صورت ماهانه ایجاد شده و ۳ روز قبل از هر سررسید نوتیف یادآوری می‌دهند.
                    </div>
                  </div>
                  {(() => {
                    const pRaw = Number(toEnglishDigits(loanPrincipalInput).replace(/[^\d]/g, '')) || 0;
                    const iRaw = Number(toEnglishDigits(amountInput).replace(/[^\d]/g, '')) || 0;
                    const pToman = displayCurrency === 'rial' ? Math.round(pRaw / 10) : pRaw;
                    const iToman = displayCurrency === 'rial' ? Math.round(iRaw / 10) : iRaw;
                    const cnt = Math.min(60, Math.max(2, Number(toEnglishDigits(installmentCountInput).replace(/[^\d]/g, '')) || 12));
                    const metrics = calculateLoanMetrics(pToman, iToman, cnt);
                    if (!metrics) return null;
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-teal-500/10 dark:bg-[#b4f434]/10 border border-teal-500/25 p-2.5 text-[11px]">
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">بازپرداخت کل</span>
                          <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {formatCurrency(metrics.totalRepayment, displayCurrency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">سود کل</span>
                          <span className="font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
                            {formatCurrency(metrics.totalInterest, displayCurrency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">درصد سود کل</span>
                          <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {toPersianDigits(Math.max(0, metrics.totalInterestPercent).toFixed(1))}٪
                          </span>
                        </div>
                        <div>
                          <span className="text-teal-700 dark:text-[#b4f434] block font-bold">نرخ سود سالانه</span>
                          <span className="font-black text-teal-900 dark:text-[#b4f434] text-xs tabular-nums">
                            {toPersianDigits(metrics.annualNominalRate.toFixed(1))}٪
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Specific Extra Fields: Sayadi Check or LC */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {kind === 'sayadi_check' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    شناسه ۱۶ رقمی صیادی (اختیاری)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={16}
                    value={sayadiCode}
                    onChange={(e) => setSayadiCode(e.target.value)}
                    placeholder="4829104857392014"
                    className="w-full h-11 px-3.5 rounded-xl glass-input text-xs font-bold tabular-nums tracking-widest text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {kind === 'lc' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      شماره اعتبار اسنادی (LC Number)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={lcNumber}
                      onChange={(e) => setLcNumber(e.target.value)}
                      placeholder="LC-1404-8821"
                      className="w-full h-11 px-3.5 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      بانک گشایش‌کننده / کارگزار
                    </label>
                    <input
                      type="text"
                      value={issuingBank}
                      onChange={(e) => setIssuingBank(e.target.value)}
                      placeholder="مثلاً بانک تجارت — شعبه مرکزی"
                      className="w-full h-11 px-3.5 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              )}

              <div className={kind === 'sayadi_check' ? '' : 'sm:col-span-2'}>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  توضیحات تکمیلی (اختیاری)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="مثلاً ثبت در سامانه صیاد انجام شد یا شرایط تسویه ال‌سی..."
                  className="w-full h-11 px-3.5 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="h-10 px-4 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="h-10 px-6 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 transition-all"
              >
                {kind === 'installment' && installmentMode === 'schedule'
                  ? `تولید خودکار ${toPersianDigits(installmentCountInput || '12')} قسط`
                  : 'ذخیره در دفتر تعهدات'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'active', label: `همه فعال (${toPersianDigits(summary.activeCount)})` },
            { id: 'sayadi_check', label: 'چک صیادی' },
            { id: 'installment', label: 'تسهیلات و اقساط' },
            {
              id: 'lc',
              label:
                summary.activeLcCount > 0
                  ? `ال‌سی (${toPersianDigits(summary.activeLcCount)})`
                  : 'ال‌سی (LC)',
            },
            { id: 'debt_rec', label: 'بدهی و طلب' },
            { id: 'settled', label: 'تسویه‌شده‌ها' },
          ] as { id: FilterTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`h-9 px-4 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
              filterTab === tab.id
                ? 'bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 shadow-xs'
                : 'glass-card text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Obligations List */}
      {filteredList.length === 0 ? (
        <div className="rounded-3xl glass-card p-10 text-center space-y-2">
          <FileCheck2 className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            موردی در این بخش ثبت نشده است
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            چک‌های صیادی، اقساط تسهیلات و ال‌سی‌ها را ثبت کنید تا ۳ روز قبل روی گوشی یادآوری شوند.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredList.map((obl) => {
            const isReceivable = obl.direction === 'receivable';
            const isSettled = obl.status === 'settled';
            const bankName = banks.find((b) => b.id === obl.bankId)?.name || 'حساب بانکی';
            const dueInfo = formatDueBadge(obl.dueDate, isSettled);
            const days = getDaysUntil(obl.dueDate);
            const isUrgent = !isSettled && days <= 3;

            return (
              <div
                key={obl.id}
                className={`rounded-3xl glass-card p-4 sm:p-5 transition-all ${
                  isUrgent
                    ? 'ring-1 ring-amber-400/70 dark:ring-amber-500/60'
                    : ''
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                        isSettled
                          ? 'glass-subtle text-slate-500'
                          : obl.kind === 'lc'
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          : isReceivable
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isSettled ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : obl.kind === 'lc' ? (
                        <Building2 className="w-5 h-5" />
                      ) : isReceivable ? (
                        <ArrowDownLeft className="w-5 h-5" />
                      ) : (
                        <ArrowUpRight className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {obl.title}
                        </h3>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                          {KIND_LABELS[obl.kind]}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {obl.scope === 'company' ? 'شرکتی' : 'شخصی'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>طرف حساب: {obl.partyName}</span>
                        {obl.issuingBank && obl.issuingBank !== obl.partyName && (
                          <>
                            <span>·</span>
                            <span>بانک گشایش/تسهیلات: {obl.issuingBank}</span>
                          </>
                        )}
                        <span>·</span>
                        <span>{bankName}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5" />
                          سررسید: {formatJalaliDate(obl.dueDate)}
                        </span>
                        <span>·</span>
                        <span className={dueInfo.tone}>{dueInfo.text}</span>
                      </div>

                      {obl.sayadiCode && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums pt-0.5">
                          شناسه صیادی:{' '}
                          <span dir="ltr" className="font-bold tracking-wider">
                            {toPersianDigits(obl.sayadiCode)}
                          </span>
                        </div>
                      )}

                      {obl.lcNumber && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums pt-0.5">
                          شماره ال‌سی (LC):{' '}
                          <span dir="ltr" className="font-bold tracking-wider">
                            {obl.lcNumber}
                          </span>
                        </div>
                      )}

                      {obl.note && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">{obl.note}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2.5 shrink-0 border-t sm:border-t-0 border-slate-900/10 dark:border-white/10 pt-3 sm:pt-0">
                    <div
                      className={`text-base font-extrabold tabular-nums ${
                        isSettled
                          ? 'text-slate-500 line-through'
                          : isReceivable
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {isReceivable ? '+' : '−'} {formatCurrency(obl.amount, displayCurrency)}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!isSettled && (
                        <button
                          type="button"
                          onClick={() => onSettleObligation(obl.id, true)}
                          className="h-9 px-3.5 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 active:scale-[0.97] transition-all whitespace-nowrap flex items-center gap-1.5"
                          title="تسویه شود و تراکنش آن در حساب بانکی ثبت گردد"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>پاس / تسویه شد</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteObligation(obl.id)}
                        className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                        title="حذف"
                        aria-label="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
