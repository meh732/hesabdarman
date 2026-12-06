import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Building2,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Inbox,
  ScanSearch,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { BankAccount, SmsPermissionStatus, SmsSenderRule } from '../types';
import { formatCurrency, toEnglishDigits, toPersianDigits } from '../utils/jalali';
import { isRunningInAndroidApk, registerChildBackHandler } from '../utils/notifications';
import {
  discoverBanksAndAccountsFromSmsList,
  SAMPLE_INBOX_DISCOVERY_MESSAGES,
  type DiscoveredSenderBankGroup,
  type RawInboxSmsItem,
} from '../utils/smsParser';

export interface SmsDiscoveryApplyPayload {
  mappings: Array<{
    senderIdentifier: string;
    detectedBankName: string;
    accentColor: string;
    smsUnit: 'rial' | 'toman';
    targetBankId: string; // '' means create new bank with detectedBankName
    accounts: Array<{
      accountNumber: string;
      monitored: boolean;
    }>;
    importMessages: Array<{
      sender: string;
      body: string;
      dateIso: string;
      type: 'deposit' | 'withdrawal';
      amountToman: number;
      balanceToman?: number;
      accountNumber?: string;
    }>;
  }>;
  alsoImportTransactions: boolean;
}

interface SmsDiscoveryModalProps {
  open: boolean;
  banks: BankAccount[];
  senderRules: SmsSenderRule[];
  smsPermission: SmsPermissionStatus;
  appInstallTimestamp?: number;
  onRequestSmsPermission: () => void;
  onApplyDiscovery: (payload: SmsDiscoveryApplyPayload) => void;
  onClose: () => void;
}

function parsePastedBatchText(raw: string): RawInboxSmsItem[] {
  const blocks = raw
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block) => {
    const lines = block.split(/\r?\n/);
    const first = lines[0]?.trim() || '';
    // Support optional "Sender | Message" or "فرستنده: ..." prefix
    if (first.includes('|')) {
      const [senderPart, ...rest] = first.split('|');
      return {
        sender: senderPart.trim(),
        body: [rest.join('|').trim(), ...lines.slice(1)].filter(Boolean).join('\n'),
      };
    }
    const senderPrefix = first.match(/^(?:فرستنده|از|sender)\s*[:：]\s*(.+)$/i);
    if (senderPrefix?.[1]) {
      return {
        sender: senderPrefix[1].trim(),
        body: lines.slice(1).join('\n'),
      };
    }
    return {
      sender: '',
      body: block,
    };
  });
}

export const SmsDiscoveryModal: React.FC<SmsDiscoveryModalProps> = ({
  open,
  banks,
  senderRules,
  smsPermission,
  appInstallTimestamp,
  onRequestSmsPermission,
  onApplyDiscovery,
  onClose,
}) => {
  const [rawMessages, setRawMessages] = useState<RawInboxSmsItem[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [scanSourceLabel, setScanSourceLabel] = useState<string>('');
  const [alsoImportTransactions, setAlsoImportTransactions] = useState(true);

  // User editable mapping state per discovered group key
  const [selectedBankMap, setSelectedBankMap] = useState<Record<string, string>>({});
  const [accountMonitoredMap, setAccountMonitoredMap] = useState<Record<string, boolean>>({});
  const [customBankNameMap, setCustomBankNameMap] = useState<Record<string, string>>({});
  const [customSenderMap, setCustomSenderMap] = useState<Record<string, string>>({});
  const [customUnitMap, setCustomUnitMap] = useState<Record<string, 'rial' | 'toman'>>({});

  useEffect(() => {
    if (!open) return;
    return registerChildBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

  const isNative = isRunningInAndroidApk();

  const runDeviceInboxScan = () => {
    if (!isNative || !window.AndroidBridge?.readRecentBankSmsInbox) {
      setScanSourceLabel('نسخه وب/PWA: از چسباندن پیامک‌ها یا نمونه چندحسابی استفاده کنید.');
      return;
    }
    if (!window.AndroidBridge.hasSmsPermission?.()) {
      onRequestSmsPermission();
      return;
    }
    try {
      const jsonStr = window.AndroidBridge.readRecentBankSmsInbox(250);
      const parsed = JSON.parse(jsonStr) as RawInboxSmsItem[];
      setRawMessages(Array.isArray(parsed) ? parsed : []);
      setScanSourceLabel(
        parsed.length > 0
          ? `${toPersianDigits(parsed.length)} اعلان بانکی پس از نصب اسکن شد (پیام‌های شخصی و کدهای پویا حذف شدند).`
          : 'اعلان بانکی جدیدی پس از نصب ثبت نشده؛ پیامک نمونه را بچسبانید یا با Share ارسال کنید.'
      );
    } catch {
      setScanSourceLabel('خطا در خواندن اعلان‌های بانکی گوشی.');
    }
  };

  useEffect(() => {
    if (!open) return;
    if (isNative && window.AndroidBridge?.hasSmsPermission?.()) {
      runDeviceInboxScan();
    } else if (rawMessages.length === 0) {
      setRawMessages(SAMPLE_INBOX_DISCOVERY_MESSAGES);
      setScanSourceLabel(
        'حالت پیش‌نمایش و تست هوشمند (شامل ۳ حساب بانک رفاه + ملت + ملی + ۲ پیام شخصی)'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const discovery = useMemo(
    () => discoverBanksAndAccountsFromSmsList(rawMessages, banks, senderRules, appInstallTimestamp),
    [rawMessages, banks, senderRules, appInstallTimestamp]
  );

  // Initialize selection maps whenever discovered groups change
  useEffect(() => {
    const nextBankMap: Record<string, string> = {};
    const nextAccMap: Record<string, boolean> = {};
    const nextNameMap: Record<string, string> = {};
    const nextSenderMap: Record<string, string> = {};
    const nextUnitMap: Record<string, 'rial' | 'toman'> = {};
    for (const g of discovery.groups) {
      nextBankMap[g.key] = g.suggestedBankId;
      nextNameMap[g.key] = g.detectedBankName;
      nextSenderMap[g.key] = g.senderIdentifier;
      nextUnitMap[g.key] = g.detectedUnit;
      for (const acc of g.accounts) {
        const accKey = `${g.key}::${acc.accountNumber}`;
        nextAccMap[accKey] = acc.monitored;
      }
    }
    setSelectedBankMap(nextBankMap);
    setAccountMonitoredMap(nextAccMap);
    setCustomBankNameMap(nextNameMap);
    setCustomSenderMap(nextSenderMap);
    setCustomUnitMap(nextUnitMap);
  }, [discovery]);

  if (!open) return null;

  const toggleAccountMonitor = (groupKey: string, accountNumber: string) => {
    const accKey = `${groupKey}::${accountNumber}`;
    setAccountMonitoredMap((prev) => ({
      ...prev,
      [accKey]: !(prev[accKey] ?? true),
    }));
  };

  const handleScanPasted = () => {
    if (!pastedText.trim()) return;
    const parsedBatch = parsePastedBatchText(pastedText);
    setRawMessages(parsedBatch);
    setScanSourceLabel(`${toPersianDigits(parsedBatch.length)} پیامک واردشده تحلیل شد.`);
  };

  const handleLoadSampleInbox = () => {
    setRawMessages(SAMPLE_INBOX_DISCOVERY_MESSAGES);
    setScanSourceLabel(
      'نمونه صندوق پیامک بارگذاری شد (۳ حساب رفاه + ملت + ملی + ۲ پیام شخصی که خودکار رد می‌شوند).'
    );
  };

  const handleConfirmApply = () => {
    const mappings: SmsDiscoveryApplyPayload['mappings'] = discovery.groups.map(
      (g: DiscoveredSenderBankGroup) => {
        const targetBankId = selectedBankMap[g.key] ?? g.suggestedBankId;
        const accounts = g.accounts.map((acc) => ({
          accountNumber: acc.accountNumber,
          monitored: accountMonitoredMap[`${g.key}::${acc.accountNumber}`] ?? acc.monitored,
        }));
        const monitoredSet = new Set(
          accounts.filter((a) => a.monitored).map((a) => a.accountNumber)
        );

        const importMessages = g.messages
          .filter((m) => {
            const acc = m.parsed.extractedAccountNumber || 'حساب اصلی (بدون شماره)';
            return monitoredSet.has(acc);
          })
          .map((m) => ({
            sender: m.sender,
            body: m.body,
            dateIso: m.dateIso,
            type: m.parsed.type,
            amountToman: m.parsed.amountToman,
            balanceToman: m.parsed.balanceToman,
            accountNumber: m.parsed.extractedAccountNumber || undefined,
          }));

        const editedName = (customBankNameMap[g.key] ?? g.detectedBankName).trim() || g.detectedBankName;
        const editedSender = toEnglishDigits(customSenderMap[g.key] ?? g.senderIdentifier).trim() || g.senderIdentifier;
        const editedUnit = customUnitMap[g.key] ?? g.detectedUnit;

        return {
          senderIdentifier: editedSender,
          detectedBankName: editedName,
          accentColor: g.accentColor,
          smsUnit: editedUnit,
          targetBankId,
          accounts,
          importMessages,
        };
      }
    );

    onApplyDiscovery({
      mappings,
      alsoImportTransactions,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl glass-modal p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-900/20 dark:bg-white/25 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <ScanSearch className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
              <span>اسکن هوشمند بانک‌ها، سرشماره‌ها و شماره‌حساب‌ها</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تشخیص خودکار بانک از سرشماره/متن، تفکیک شماره‌حساب‌های هر بانک و حذف خودکار پیام اشخاص
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-2xl glass-subtle text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Strip: Scan Native Inbox / Load Sample / Paste Batch */}
        <div className="flex flex-wrap items-center gap-2">
          {isNative && (
            <button
              type="button"
              onClick={runDeviceInboxScan}
              className="h-10 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold hover:opacity-95 flex items-center gap-1.5 transition-all"
            >
              <Inbox className="w-4 h-4" />
              <span>
                {smsPermission === 'granted'
                  ? 'اسکن مجدد صندوق پیامک گوشی'
                  : 'اعطای مجوز و اسکن صندوق پیامک'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLoadSampleInbox}
            className="h-10 px-3.5 rounded-xl glass-subtle text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-teal-500/50 dark:hover:border-[#b4f434]/50 transition-colors"
          >
            تست با نمونه چندحسابی (۳ حساب رفاه + پیام شخصی)
          </button>
        </div>

        {/* Optional Paste Multiple SMS Box */}
        <details className="rounded-2xl glass-subtle p-3">
          <summary className="text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
            چسباندن دسته‌ای پیامک‌های بانکی (برای وب، آیفون یا تست متن دلخواه)
          </summary>
          <div className="mt-2.5 space-y-2">
            <textarea
              rows={4}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder={`پیامک‌ها را با یک خط خالی بینشان وارد کنید (می‌توانید سرشماره را هم بنویسید: RefahBank | متن پیامک)`}
              className="w-full p-3 rounded-xl glass-input text-xs leading-relaxed text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleScanPasted}
              className="h-9 px-4 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold hover:opacity-95 transition-opacity"
            >
              تحلیل پیامک‌های واردشده
            </button>
          </div>
        </details>

        {/* Scan Summary Strip */}
        <div className="rounded-2xl bg-teal-500/10 dark:bg-[#b4f434]/10 border border-teal-500/25 dark:border-[#b4f434]/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs backdrop-blur-md">
          <div className="flex items-center gap-2 text-teal-900 dark:text-slate-100 font-semibold">
            <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
            <span>{scanSourceLabel || 'آماده تشخیص خودکار بانک‌ها'}</span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-bold">
            <span className="text-emerald-700 dark:text-emerald-400">
              {toPersianDigits(discovery.bankMessagesCount)} پیامک بانکی
            </span>
            {discovery.rejectedPersonalCount > 0 && (
              <span className="text-rose-700 dark:text-rose-400 flex items-center gap-1">
                <Ban className="w-3.5 h-3.5" />
                {toPersianDigits(discovery.rejectedPersonalCount)} پیام شخصی رد شد
              </span>
            )}
          </div>
        </div>

        {/* Discovered Banks & Accounts List */}
        {discovery.groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-900/20 dark:border-white/20 glass-subtle p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            پیامک بانکی معتبری یافت نشد. توجه کنید که پیام‌های اشخاص (۰۹...) خودکار حذف می‌شوند.
          </div>
        ) : (
          <div className="space-y-3.5">
            {discovery.groups.map((group) => {
              const targetBankId = selectedBankMap[group.key] ?? group.suggestedBankId;
              return (
                <div
                  key={group.key}
                  className="rounded-2xl glass-card p-4 space-y-3"
                >
                  {/* Sender Headcode -> Bank Mapping Header */}
                  <div className="space-y-3 pb-3 border-b border-slate-900/10 dark:border-white/10">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
                          style={{ backgroundColor: group.accentColor }}
                        >
                          <Building2 className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {customBankNameMap[group.key] ?? group.detectedBankName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            تشخیص {group.matchedBy === 'sender' ? 'از سرشماره' : 'از متن پیامک'} ·{' '}
                            {toPersianDigits(group.messages.length)} پیامک ·{' '}
                            {toPersianDigits(group.accounts.length)} شماره حساب
                          </div>
                        </div>
                      </div>

                      <div className="sm:w-56 shrink-0">
                        <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                          اتصال سرشماره به کدام بانک شما؟
                        </label>
                        <select
                          value={targetBankId}
                          onChange={(e) =>
                            setSelectedBankMap((prev) => ({
                              ...prev,
                              [group.key]: e.target.value,
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-xl glass-input text-xs font-bold text-slate-900 dark:text-white"
                        >
                          <option value="" className="dark:bg-slate-900">
                            + ساخت خودکار «{customBankNameMap[group.key] ?? group.detectedBankName}»
                          </option>
                          {banks.map((b) => (
                            <option key={b.id} value={b.id} className="dark:bg-slate-900">
                              {b.name} {b.cardLast4 ? `(${b.cardLast4})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">نام بانک (قابل اصلاح)</label>
                        <input
                          type="text"
                          value={customBankNameMap[group.key] ?? group.detectedBankName}
                          onChange={(e) =>
                            setCustomBankNameMap((prev) => ({ ...prev, [group.key]: e.target.value }))
                          }
                          className="w-full h-8 px-2.5 rounded-lg glass-input text-xs font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">سرشماره پیامک (قابل اصلاح)</label>
                        <input
                          type="text"
                          dir="ltr"
                          value={customSenderMap[group.key] ?? group.senderIdentifier}
                          onChange={(e) =>
                            setCustomSenderMap((prev) => ({ ...prev, [group.key]: e.target.value }))
                          }
                          className="w-full h-8 px-2.5 rounded-lg glass-input text-xs font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-1">واحد پیامک</label>
                        <select
                          value={customUnitMap[group.key] ?? group.detectedUnit}
                          onChange={(e) =>
                            setCustomUnitMap((prev) => ({
                              ...prev,
                              [group.key]: e.target.value === 'toman' ? 'toman' : 'rial',
                            }))
                          }
                          className="w-full h-8 px-2 rounded-lg glass-input text-xs font-bold text-slate-900 dark:text-white"
                        >
                          <option value="rial" className="dark:bg-slate-900">ریال</option>
                          <option value="toman" className="dark:bg-slate-900">تومان</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Per-Account Monitoring Switches */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      شماره‌حساب‌های شناسایی‌شده این بانک (انتخاب حساب‌های تحت پایش):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {group.accounts.map((acc) => {
                        const accKey = `${group.key}::${acc.accountNumber}`;
                        const monitored = accountMonitoredMap[accKey] ?? acc.monitored;
                        return (
                          <button
                            key={acc.accountNumber}
                            type="button"
                            onClick={() => toggleAccountMonitor(group.key, acc.accountNumber)}
                            className={`p-3 rounded-xl border text-right transition-all flex items-center justify-between gap-2 ${
                              monitored
                                ? 'glass-nav-active border-teal-500/40 dark:border-[#b4f434]/40'
                                : 'border-rose-500/30 bg-rose-500/10 opacity-85'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                                <CreditCard className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434] shrink-0" />
                                <span dir="ltr" className="tabular-nums font-mono">
                                  {toPersianDigits(acc.accountNumber)}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                                {toPersianDigits(acc.messageCount)} پیامک
                                {acc.sampleBalanceToman !== undefined
                                  ? ` · مانده: ${formatCurrency(acc.sampleBalanceToman, 'toman')}`
                                  : ''}
                              </div>
                            </div>

                            <span
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 shrink-0 ${
                                monitored
                                  ? 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950'
                                  : 'bg-rose-600 text-white'
                              }`}
                            >
                              {monitored ? (
                                <>
                                  <Eye className="w-3 h-3" />
                                  <span>پایش فعال</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  <span>عدم پایش</span>
                                </>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer Confirm */}
        {discovery.groups.length > 0 && (
          <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 space-y-3">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoImportTransactions}
                onChange={(e) => setAlsoImportTransactions(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 dark:text-[#b4f434] focus:ring-teal-500"
              />
              <span>
                تراکنش‌های جدید مربوط به شماره‌حساب‌های <strong>«پایش فعال»</strong> هم همین الان ثبت شوند (حساب‌های غیرفعال نادیده گرفته می‌شوند)
              </span>
            </label>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-11 px-4 rounded-xl glass-subtle text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmApply}
                className="h-11 px-5 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold hover:opacity-95 flex items-center gap-1.5 transition-opacity shadow-md"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>ثبت بانک‌ها، سرشماره‌ها و تنظیمات پایش حساب</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
