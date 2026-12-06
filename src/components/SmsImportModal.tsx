import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  CreditCard,
  MessageSquarePlus,
  ScanSearch,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { BankAccount, SmsPermissionStatus, SmsSenderRule } from '../types';
import { formatCurrency, toPersianDigits } from '../utils/jalali';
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
    createBankFromCatalog?: {
      name: string;
      accentColor: string;
      accountNumber?: string;
    };
    type: 'deposit' | 'withdrawal';
    amountToman: number;
    balanceToman?: number;
    accountNumber?: string;
    addSenderRule?: boolean;
    smsUnit?: 'rial' | 'toman';
  }) => void;
  onToggleAccountMonitoring?: (bankId: string, accountNumber: string, monitored: boolean) => void;
  onClose: () => void;
}

export const SmsImportModal: React.FC<SmsImportModalProps> = ({
  open,
  banks,
  senderRules,
  smsPermission,
  onRequestPermission,
  onImportSms,
  onToggleAccountMonitoring,
  onClose,
}) => {
  const [sender, setSender] = useState(SAMPLE_BANK_SMS[0].sender);
  const [rawText, setRawText] = useState(SAMPLE_BANK_SMS[0].text);
  const [overrideBankId, setOverrideBankId] = useState<string>('');
  const [saveNewSenderRule, setSaveNewSenderRule] = useState(true);

  useEffect(() => {
    if (open) {
      setOverrideBankId('');
    }
  }, [open]);

  const parsed = useMemo(
    () => parseBankSms(rawText, sender, senderRules, banks),
    [rawText, sender, senderRules, banks]
  );

  if (!open) return null;

  const isCreateNewSelected = overrideBankId === '__create_detected__';
  const effectiveBankId =
    overrideBankId && !isCreateNewSelected
      ? overrideBankId
      : parsed.bankId || (parsed.detectedBankCatalog ? '__create_detected__' : banks[0]?.id || '');

  const willCreateBank =
    effectiveBankId === '__create_detected__' && !!parsed.detectedBankCatalog;
  const selectedBank = willCreateBank
    ? undefined
    : banks.find((b) => b.id === effectiveBankId);
  const isSenderAllowed = !!parsed.matchedRule;

  const canSubmit =
    !parsed.isPersonal &&
    !parsed.isAccountIgnored &&
    parsed.amountToman > 0 &&
    (willCreateBank || !!effectiveBankId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    onImportSms({
      sender: sender.trim() || 'نامشخص',
      rawText,
      bankId: willCreateBank ? '' : effectiveBankId,
      createBankFromCatalog:
        willCreateBank && parsed.detectedBankCatalog
          ? {
              name: parsed.detectedBankCatalog.name,
              accentColor: parsed.detectedBankCatalog.accentColor,
              accountNumber: parsed.extractedAccountNumber || undefined,
            }
          : undefined,
      type: parsed.type,
      amountToman: parsed.amountToman,
      balanceToman: parsed.balanceToman,
      accountNumber: parsed.extractedAccountNumber || undefined,
      addSenderRule: !isSenderAllowed && saveNewSenderRule && sender.trim().length > 0,
      smsUnit: parsed.detectedUnit,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl glass-modal p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-900/20 dark:bg-white/25 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              خواندن و پردازش هوشمند پیامک بانکی
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تشخیص خودکار بانک، سرشماره و شماره حساب (پیام اشخاص رد می‌شود)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-2xl glass-subtle text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {smsPermission !== 'granted' && (
          <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 backdrop-blur-md p-3.5 flex items-center justify-between gap-3">
            <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              دسترسی پیامک هنوز فعال نشده است. برای دریافت و تشخیص خودکار از صندوق پیامک، مجوز پیامک را فعال کنید.
            </div>
            <button
              type="button"
              onClick={onRequestPermission}
              className="px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold whitespace-nowrap shrink-0 hover:bg-amber-700 transition-colors"
            >
              تایید دسترسی
            </button>
          </div>
        )}

        <div className="mb-4">
          <div className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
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
                className="px-2.5 py-1.5 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500/50 dark:hover:border-[#b4f434]/50 hover:text-teal-700 dark:hover:text-[#b4f434] transition-colors"
              >
                {tpl.title}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              سرشماره یا نام ارسال‌کننده پیامک
            </label>
            <input
              type="text"
              dir="ltr"
              value={sender}
              onChange={(e) => {
                setSender(e.target.value);
                setOverrideBankId('');
              }}
              placeholder="مثلاً RefahBank، BankMellat یا 9830009494"
              className="w-full h-11 px-3.5 rounded-2xl glass-input text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              متن پیامک بانکی
            </label>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="متن پیامک واریز یا برداشت را اینجا وارد کنید..."
              className="w-full p-3.5 rounded-2xl glass-input text-sm text-slate-900 dark:text-slate-100 leading-relaxed"
            />
          </div>

          {/* Personal SMS Rejection Banner */}
          {parsed.isPersonal && (rawText.trim() || sender.trim()) && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 backdrop-blur-md p-3.5 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                <strong>پیامک شخصی شناسایی و رد شد:</strong> شماره‌های موبایل شخصی (۰۹...) و پیام‌های غیربانکی هرگز به عنوان تراکنش بانکی پیشنهاد یا ثبت نمی‌شوند.
              </div>
            </div>
          )}

          {/* Account Ignored Warning */}
          {!parsed.isPersonal && parsed.isAccountIgnored && parsed.extractedAccountNumber && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 backdrop-blur-md p-3.5 space-y-2">
              <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <Ban className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  شماره حساب <strong dir="ltr">{toPersianDigits(parsed.extractedAccountNumber)}</strong> در لیست{' '}
                  <strong>«عدم پایش»</strong> قرار دارد؛ بنابراین برداشت و واریز این حساب از پیامک‌ها فراخوانی نمی‌شود.
                </div>
              </div>
              {selectedBank && onToggleAccountMonitoring && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleAccountMonitoring(
                      selectedBank.id,
                      parsed.extractedAccountNumber!,
                      true
                    )
                  }
                  className="h-8 px-3 rounded-xl bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700"
                >
                  فعال‌سازی مجدد پایش برای حساب {toPersianDigits(parsed.extractedAccountNumber)}
                </button>
              )}
            </div>
          )}

          {/* Live Parse Preview */}
          {!parsed.isPersonal && (
            <div className="rounded-2xl glass-subtle p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <ScanSearch className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434]" />
                  نتیجه تشخیص هوشمند
                </span>
                {isSenderAllowed ? (
                  <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    سرشماره متصل ({parsed.matchedRule?.label})
                  </span>
                ) : parsed.detectedBankCatalog ? (
                  <span className="text-teal-700 dark:text-[#b4f434] flex items-center gap-1 font-bold">
                    <Building2 className="w-3.5 h-3.5" />
                    تشخیص {parsed.detectedBy === 'sender' ? 'از سرشماره' : 'از متن'}:{' '}
                    {parsed.detectedBankCatalog.name}
                  </span>
                ) : (
                  <span className="text-amber-700 dark:text-amber-400 flex items-center gap-1 font-bold">
                    <AlertCircle className="w-3.5 h-3.5" />
                    سرشماره جدید — بانک را انتخاب کنید
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-slate-900/10 dark:border-white/10">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[11px]">نوع</span>
                  <span
                    className={`font-bold mt-0.5 block ${
                      parsed.type === 'deposit'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {parsed.type === 'deposit' ? 'واریز (+)' : 'برداشت (−)'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[11px]">مبلغ</span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                    {parsed.amountToman > 0 ? formatCurrency(parsed.amountToman, 'toman') : 'نامشخص'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
                    شماره حساب
                  </span>
                  <span
                    dir="ltr"
                    className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5 flex items-center gap-1"
                  >
                    <CreditCard className="w-3 h-3 text-teal-600 dark:text-[#b4f434] shrink-0" />
                    <span className="truncate">
                      {parsed.extractedAccountNumber
                        ? toPersianDigits(parsed.extractedAccountNumber)
                        : 'نامشخص'}
                    </span>
                  </span>
                </div>
              </div>

              <div className="pt-1">
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  اتصال سرشماره <span dir="ltr" className="font-mono font-bold">{sender}</span> به بانک:
                </label>
                <select
                  value={effectiveBankId}
                  onChange={(e) => setOverrideBankId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl glass-input text-xs font-bold text-slate-900 dark:text-slate-100"
                >
                  {parsed.detectedBankCatalog && !parsed.bankId && (
                    <option value="__create_detected__" className="dark:bg-slate-900">
                      + ساخت خودکار «{parsed.detectedBankCatalog.name}» و اتصال این سرشماره
                    </option>
                  )}
                  {banks.map((b) => (
                    <option key={b.id} value={b.id} className="dark:bg-slate-900">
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
                    className="rounded border-slate-300 text-teal-600 dark:text-[#b4f434] focus:ring-teal-500"
                  />
                  <span>
                    سرشماره <strong dir="ltr">{sender}</strong> به عنوان فرستنده رسمی{' '}
                    {willCreateBank ? parsed.detectedBankCatalog?.name : selectedBank?.name} ذخیره شود
                  </span>
                </label>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full h-12 rounded-2xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-sm font-extrabold hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all shadow-lg"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>ثبت در لیست بانک و تعیین «بابت چی بوده»</span>
          </button>
        </form>
      </div>
    </div>
  );
};
