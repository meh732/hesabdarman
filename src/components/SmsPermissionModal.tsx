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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center text-teal-700 dark:text-teal-300 shrink-0">
              <MessageSquareText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                اجازه دسترسی به پیامک‌ها
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                مجوز اندروید: android.permission.READ_SMS
              </p>
            </div>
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

        <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            اپلیکیشن <strong>«حسابداری کوچک من»</strong> برای ثبت خودکار واریز و برداشت‌های بانکی نیاز به بررسی پیامک‌های دریافتی از فرستنده‌های مجاز شما دارد.
          </p>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
              <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>حریم خصوصی شما محفوظ است</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              فقط پیامک‌های ارسالی از شماره‌ها یا نام‌های مشخص‌شده توسط شما (مانند BankMellat یا BLUBANK) بررسی می‌شوند و تمام داده‌ها به‌صورت آفلاین روی گوشی خودتان نگهداری می‌شود.
            </p>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            نکته فنی: در مرورگر وب، پس از تایید این مجوز می‌توانید پیامک‌های بانکی را با چسباندن (Paste) فوری، شبیه‌ساز زنده، یا اتصال پل اندرویدی (Tasker / APK) دریافت کنید.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onDeny}
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {currentStatus === 'denied' ? 'بستن' : 'اجازه نده'}
          </button>
          <button
            type="button"
            onClick={onAllow}
            className="h-11 rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 active:scale-[0.98] transition-all"
          >
            اجازه دسترسی بده
          </button>
        </div>
      </div>
    </div>
  );
};
