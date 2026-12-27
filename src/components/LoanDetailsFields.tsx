import React from 'react';
import { Calculator, Landmark } from 'lucide-react';
import type { DisplayCurrency } from '../types';
import {
  addMonthsToIsoDate,
  calculateLoanMetrics,
  type LoanMetrics,
} from '../utils/accounting';
import { formatCurrency, getLocalDateYmd, toEnglishDigits, toPersianDigits } from '../utils/jalali';
import { JalaliDateInput } from './JalaliDateInput';

export interface LoanDraft {
  title: string;
  installmentAmountInput: string;
  installmentCountInput: string;
  firstDueDate: string;
  createSchedule: boolean;
}

export interface LoanResolved {
  title: string;
  principalToman: number;
  installmentToman: number;
  count: number;
  firstDueDate: string;
  createSchedule: boolean;
  metrics: LoanMetrics;
}

export function createDefaultLoanDraft(): LoanDraft {
  return {
    title: '',
    installmentAmountInput: '',
    installmentCountInput: '12',
    firstDueDate: addMonthsToIsoDate(getLocalDateYmd(), 1),
    createSchedule: true,
  };
}

export function resolveLoanDraft(
  draft: LoanDraft,
  principalToman: number,
  displayCurrency: DisplayCurrency,
  fallbackTitle = 'وام بانکی'
): LoanResolved | null {
  const rawInst = Number(toEnglishDigits(draft.installmentAmountInput).replace(/[^\d]/g, '')) || 0;
  const installmentToman = displayCurrency === 'rial' ? Math.round(rawInst / 10) : rawInst;
  const count = Math.min(
    240,
    Math.max(0, Number(toEnglishDigits(draft.installmentCountInput).replace(/[^\d]/g, '')) || 0)
  );
  if (principalToman <= 0 || installmentToman <= 0 || count < 1) return null;
  const metrics = calculateLoanMetrics(principalToman, installmentToman, count);
  if (!metrics) return null;
  return {
    title: draft.title.trim() || fallbackTitle,
    principalToman,
    installmentToman,
    count,
    firstDueDate: draft.firstDueDate || addMonthsToIsoDate(getLocalDateYmd(), 1),
    createSchedule: draft.createSchedule,
    metrics,
  };
}

interface LoanDetailsFieldsProps {
  draft: LoanDraft;
  onChange: (next: LoanDraft) => void;
  principalToman: number;
  displayCurrency: DisplayCurrency;
  bankName?: string;
}

function fmtPct(val: number): string {
  return toPersianDigits(val.toFixed(val >= 10 ? 1 : 2).replace(/\.0+$/, ''));
}

export const LoanDetailsFields: React.FC<LoanDetailsFieldsProps> = ({
  draft,
  onChange,
  principalToman,
  displayCurrency,
  bankName,
}) => {
  const rawInst = Number(toEnglishDigits(draft.installmentAmountInput).replace(/[^\d]/g, '')) || 0;
  const installmentToman = displayCurrency === 'rial' ? Math.round(rawInst / 10) : rawInst;
  const count = Math.min(
    240,
    Math.max(0, Number(toEnglishDigits(draft.installmentCountInput).replace(/[^\d]/g, '')) || 0)
  );
  const metrics = calculateLoanMetrics(principalToman, installmentToman, count);
  const unitLabel = displayCurrency === 'rial' ? 'ریال' : 'تومان';

  return (
    <div className="rounded-2xl glass-subtle border border-teal-500/30 dark:border-[#b4f434]/30 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-teal-800 dark:text-[#b4f434]">
          <Landmark className="w-4 h-4 shrink-0" />
          <span>محاسبه سود و اقساط وام</span>
        </div>
        <span className="text-[10px] text-slate-500 dark:text-slate-400">
          خارج از سود و زیان ماهانه
        </span>
      </div>

      <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between bg-black/5 dark:bg-white/5 rounded-xl px-3 py-2">
        <span>مبلغ اصل وام:</span>
        <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
          {principalToman > 0 ? formatCurrency(principalToman, displayCurrency) : 'مبلغ را وارد کنید'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
            مبلغ هر قسط ({unitLabel})
          </label>
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={draft.installmentAmountInput}
            onChange={(e) => onChange({ ...draft, installmentAmountInput: e.target.value })}
            placeholder={displayCurrency === 'rial' ? 'مثلاً 50000000' : 'مثلاً 5000000'}
            className="w-full h-10 px-3 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
            تعداد اقساط (ماه)
          </label>
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={draft.installmentCountInput}
            onChange={(e) => onChange({ ...draft, installmentCountInput: e.target.value })}
            placeholder="مثلاً 24"
            className="w-full h-10 px-3 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {metrics && (
        <div className="rounded-xl bg-teal-500/10 dark:bg-[#b4f434]/10 border border-teal-500/25 dark:border-[#b4f434]/25 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-teal-800 dark:text-[#b4f434]">
            <Calculator className="w-3.5 h-3.5" />
            <span>نتیجه محاسبه وام</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg bg-white/50 dark:bg-black/25 px-2.5 py-2">
              <div className="text-slate-500 dark:text-slate-400">جمع کل بازپرداخت</div>
              <div className="font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatCurrency(metrics.totalRepayment, displayCurrency)}
              </div>
            </div>
            <div className="rounded-lg bg-white/50 dark:bg-black/25 px-2.5 py-2">
              <div className="text-slate-500 dark:text-slate-400">سود / کارمزد کل</div>
              <div
                className={`font-extrabold tabular-nums mt-0.5 ${
                  metrics.totalInterest > 0
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {metrics.totalInterest >= 0
                  ? formatCurrency(metrics.totalInterest, displayCurrency)
                  : `− ${formatCurrency(Math.abs(metrics.totalInterest), displayCurrency)}`}
              </div>
            </div>
            <div className="rounded-lg bg-white/50 dark:bg-black/25 px-2.5 py-2">
              <div className="text-slate-500 dark:text-slate-400">درصد کل سود</div>
              <div className="font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {fmtPct(Math.max(0, metrics.totalInterestPercent))}٪
              </div>
            </div>
            <div className="rounded-lg bg-teal-600/15 dark:bg-[#b4f434]/20 px-2.5 py-2 border border-teal-500/30 dark:border-[#b4f434]/35">
              <div className="text-teal-800 dark:text-[#b4f434] font-semibold">نرخ سود سالانه وام</div>
              <div className="font-black text-teal-900 dark:text-[#b4f434] text-sm tabular-nums mt-0.5">
                {fmtPct(metrics.annualNominalRate)}٪
              </div>
            </div>
          </div>

          {metrics.totalInterest > 0 && metrics.annualEffectiveRate > metrics.annualNominalRate + 0.1 && (
            <p className="text-[10px] text-slate-600 dark:text-slate-300">
              نرخ مؤثر سالانه مرکب: <strong>{fmtPct(metrics.annualEffectiveRate)}٪</strong>
            </p>
          )}
          {metrics.totalInterest < 0 && (
            <p className="text-[10px] font-bold text-rose-600 dark:text-rose-300">
              جمع اقساط از اصل وام کمتر است؛ مبلغ هر قسط یا تعداد اقساط را بررسی کنید.
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
            عنوان وام (اختیاری)
          </label>
          <input
            type="text"
            value={draft.title}
            onChange={(e) => onChange({ ...draft, title: e.target.value })}
            placeholder={bankName ? `مثلاً وام ${bankName}` : 'مثلاً وام مسکن یا مرابحه'}
            className="w-full h-10 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <JalaliDateInput
            label="سررسید اولین قسط"
            value={draft.firstDueDate}
            onChange={(v) => onChange({ ...draft, firstDueDate: v })}
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer pt-0.5">
        <input
          type="checkbox"
          checked={draft.createSchedule}
          onChange={(e) => onChange({ ...draft, createSchedule: e.target.checked })}
          className="w-4 h-4 rounded accent-teal-600 dark:accent-[#b4f434]"
        />
        <span>ایجاد خودکار سررسید اقساط در بخش «چک‌ها و تعهدات»</span>
      </label>
    </div>
  );
};
