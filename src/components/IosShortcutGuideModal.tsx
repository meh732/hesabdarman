import React, { useState } from 'react';
import { Check, ClipboardPaste, Copy, Smartphone, X } from 'lucide-react';

interface IosShortcutGuideModalProps {
  open: boolean;
  onReadClipboardSms: () => void;
  onClose: () => void;
}

export const IosShortcutGuideModal: React.FC<IosShortcutGuideModalProps> = ({
  open,
  onReadClipboardSms,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://your-domain.com/';
  const shortcutTemplateUrl = `${baseUrl}?sms_sender=Bank&sms_text=`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shortcutTemplateUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-slate-900 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                ثبت خودکار پیامک بانکی در آیفون (iOS)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                بدون محدودیت iOS از طریق اپلیکیشن Shortcuts اپل و کلیپ‌بورد هوشمند
              </p>
            </div>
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

        {/* Method 1: Instant Clipboard Paste */}
        <div className="rounded-2xl border border-teal-200 dark:border-teal-800/80 bg-teal-50/60 dark:bg-teal-950/30 p-4 space-y-2.5">
          <div className="text-xs font-extrabold text-slate-900 dark:text-white">
            روش سریع ۱: تشخیص هوشمند کلیپ‌بورد
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            هر پیامک بانکی را در آیفون کپی کنید و فقط روی دکمه زیر بزنید تا بانک، مبلغ و نوع واریز/برداشت بلافاصله ثبت شود.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onReadClipboardSms();
            }}
            className="h-10 px-4 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 flex items-center gap-1.5"
          >
            <ClipboardPaste className="w-4 h-4" />
            <span>خواندن پیامک کپی‌شده از کلیپ‌بورد</span>
          </button>
        </div>

        {/* Method 2: iOS Shortcuts Automation */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="text-xs font-extrabold text-slate-900 dark:text-white">
            روش حرفه‌ای ۲: اتصال خودکار با Apple Shortcuts (فقط یک‌بار تنظیم کنید)
          </div>

          <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal pr-4">
            <li>
              در آیفون وارد برنامه <strong>Shortcuts</strong> شوید و از پایین بخش{' '}
              <strong>Automation</strong> را انتخاب کرده و <strong>New Automation</strong> بزنید.
            </li>
            <li>
              گزینه <strong>Message</strong> را انتخاب کنید، نام فرستنده بانک (مثلاً{' '}
              <span dir="ltr" className="font-bold">BankMellat</span> یا{' '}
              <span dir="ltr" className="font-bold">BLUBANK</span>) را وارد کرده و روی{' '}
              <strong>Run Immediately</strong> بگذارید.
            </li>
            <li>
              اکشن <strong>Open URLs</strong> را اضافه کنید، آدرس زیر را کپی کرده و در انتهای آن متغیر{' '}
              <strong>Shortcut Input (Message Content)</strong> را قرار دهید:
            </li>
          </ol>

          <div className="flex items-center gap-2 pt-1">
            <code
              dir="ltr"
              className="flex-1 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-200 overflow-x-auto whitespace-nowrap"
            >
              {shortcutTemplateUrl}[Shortcut Input]
            </code>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="h-10 px-3.5 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-bold flex items-center gap-1.5 shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'کپی شد' : 'کپی لینک'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
