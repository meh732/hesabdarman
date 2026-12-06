import React from 'react';
import { MessageSquareText, ShieldCheck, X } from 'lucide-react';
import type { SmsPermissionStatus } from '../types';

interface SmsPermissionModalProps {
  open: boolean;
  currentStatus: SmsPermissionStatus;
  onAllow: () => void;
  onDeny: () => void;
  onClose: () => void;
}

export const SmsPermissionModal: React.FC<SmsPermissionModalProps> = ({
  open,
  currentStatus,
  onAllow,
  onDeny,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl glass-modal p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-400/40 dark:bg-white/20 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl glass-subtle border-teal-500/25 flex items-center justify-center text-teal-700 dark:text-[#b4f434] shrink-0">
              <MessageSquareText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                فعال‌سازی دریافت خودکار پیامک و اعلان بانکی
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                مجوز استاندارد اندروید: دسترسی به اعلان‌های بانکی (Notification Access)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            اپلیکیشن <strong>«حسابداری کوچک من»</strong> علاوه بر <strong>پیامک‌های بانکی</strong>، <strong>اعلان (Notification) اپلیکیشن‌های بانکی مانند بلوبانک، ویپاد، بام و همراه‌بانک‌ها</strong> را نیز به‌صورت خودکار تشخیص می‌دهد.
          </p>
          <div className="rounded-2xl glass-subtle p-3.5 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
              <span>حریم خصوصی و حذف خودکار رمز پویا</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              پیامک‌های شخصی، کدهای رمز پویا / یک‌بارمصرف و کدهای تایید انتقال وجه هرگز به عنوان تراکنش ثبت نمی‌شوند. همچنین با گزینه «اشتراک‌گذاری / Share» می‌توانید هر پیامک را مستقیم به برنامه بفرستید.
            </p>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            با لمس دکمه زیر، صفحه تنظیمات دسترسی اعلان اندروید باز می‌شود؛ گزینه «حسابداری کوچک من» را روشن کنید و به برنامه برگردید.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onDeny}
            className="h-11 rounded-2xl glass-subtle text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            {currentStatus === 'denied' ? 'بستن' : 'اجازه نده'}
          </button>
          <button
            type="button"
            onClick={onAllow}
            className="h-11 rounded-2xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-sm font-bold hover:opacity-95 active:scale-[0.98] transition-all"
          >
            اجازه دسترسی بده
          </button>
        </div>
      </div>
    </div>
  );
};
