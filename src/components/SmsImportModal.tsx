import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, MessageSquarePlus, Sparkles, X } from 'lucide-react';
import type { BankAccount, SmsPermissionStatus, SmsSenderRule } from '../types';
import { formatCurrency } from '../utils/jalali';
import { parseBankSms, SAMPLE_BANK_SMS } from '../utils/smsParser';

interface SmsImportModalProps {
  open: boolean;
  banks: BankAccount[];
  senderRules: SmsSenderRule[];
  smsPermission: SmsPermissionStatus;
  onRequestPermission: () => void;
  onImportSms: (payload: {
    sender: string;
    rawText: string;
    bankId: string;
    type: 'deposit' | 'withdrawal';
    amountToman: number;
    balanceToman?: number;
    addSenderRule?: boolean;
    smsUnit?: 'rial' | 'toman';
  }) => void;
  onClose: () => void;
}

export const SmsImportModal: React.FC<SmsImportModalProps> = ({
  open,
  banks,
  senderRules,
  smsPermission,
  onRequestPermission,
  onImportSms,
  onClose,
}) => {
  const [sender, setSender] = useState('BankMellat');
  const [rawText, setRawText] = useState(SAMPLE_BANK_SMS[0].text);
  const [overrideBankId, setOverrideBankId] = useState<string>('');
  const [saveNewSenderRule, setSaveNewSenderRule] = useState(true);

  const parsed = useMemo(
    () => parseBankSms(rawText, sender, senderRules, banks),
    [rawText, sender, senderRules, banks]
  );

  if (!open) return null;

  const effectiveBankId = overrideBankId || parsed.bankId || banks[0]?.id || '';
  const selectedBank = banks.find((b) => b.id === effectiveBankId);
  const isSenderAllowed = !!parsed.matchedRule;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveBankId || parsed.amountToman <= 0) return;
    onImportSms({
      sender: sender.trim() || 'نامشخص',
      rawText,
      bankId: effectiveBankId,
      type: parsed.type,
      amountToman: parsed.amountToman,
      balanceToman: parsed.balanceToman,
      addSenderRule: !isSenderAllowed && saveNewSenderRule && sender.trim().length > 0,
      smsUnit: parsed.detectedUnit,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              خواندن و پردازش پیامک بانکی
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              پیامک واقعی بانک را بچسبانید یا یک پیامک نمونه را تست کنید
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {smsPermission !== 'granted' && (
          <div className="mb-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex items-center justify-between gap-3">
            <div className="text-xs text-amber-900 dark:text-amber-200">
              دسترسی پیامک هنوز فعال نشده است. برای دریافت خودکار، مجوز پیامک را فعال کنید.
            </div>
            <button
              type="button"
              onClick={onRequestPermission}
              className="px-3 py-2 rounded-lg bg-amber-600 text-white text-xs font-medium whitespace-nowrap shrink-0 hover:bg-amber-700"
            >
              تایید دسترسی
            </button>
          </div>
        )}

        <div className="mb-4">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
            نمونه پیامک‌های آماده برای تست سریع:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_BANK_SMS.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setSender(tpl.sender);
                  setRawText(tpl.text);
                  setOverrideBankId('');
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
              >
                {tpl.title}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              شماره یا نام ارسال‌کننده پیامک
            </label>
            <input
              type="text"
              dir="ltr"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="مثلاً BankMellat یا 9830009494"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              متن پیامک بانکی
            </label>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="متن پیامک واریز یا برداشت را اینجا وارد کنید..."
              className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Live Parse Preview */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                نتیجه تشخیص هوشمند
              </span>
              {isSenderAllowed ? (
                <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  فرستنده مجاز ({parsed.matchedRule?.label})
                </span>
              ) : (
                <span className="text-amber-700 dark:text-amber-400 flex items-center gap-1 font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  فرستنده جدید
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-1 border-t border-slate-200 dark:border-slate-700">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">نوع تراکنش</span>
                <span
                  className={`font-bold mt-0.5 block ${
                    parsed.type === 'deposit'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {parsed.type === 'deposit' ? 'واریز به حساب (+)' : 'برداشت از حساب (−)'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">مبلغ استخراج‌شده</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                  {parsed.amountToman > 0 ? formatCurrency(parsed.amountToman, 'toman') : 'نامشخص'}
                </span>
              </div>
            </div>

            <div className="pt-1">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                ثبت در لیست بانک:
              </label>
              <select
                value={effectiveBankId}
                onChange={(e) => setOverrideBankId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.cardLast4 ? `(${b.cardLast4})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {!isSenderAllowed && sender.trim() && (
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveNewSenderRule}
                  onChange={(e) => setSaveNewSenderRule(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                <span>
                  فرستنده <strong dir="ltr">{sender}</strong> به لیست ارسال‌کننده‌های مجاز {selectedBank?.name} اضافه شود
                </span>
              </label>
            )}
          </div>

          <button
            type="submit"
            disabled={parsed.amountToman <= 0 || !effectiveBankId}
            className="w-full h-12 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>ثبت در لیست بانک و تعیین «بابت چی بوده»</span>
          </button>
        </form>
      </div>
    </div>
  );
};
