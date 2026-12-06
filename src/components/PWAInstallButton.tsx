import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { isRunningInAndroidApk } from '../utils/notifications';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isAndroidApp, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || isAndroidApp || isRunningInAndroidApk()) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center justify-center gap-2 rounded-2xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 font-bold hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 ${
          compact ? 'h-10 px-3 text-xs' : 'w-full h-11 px-4 text-xs'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>نصب روی گوشی</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`flex items-center justify-center gap-2 rounded-2xl glass-subtle text-slate-800 dark:text-slate-100 font-bold hover:bg-black/5 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'h-10 px-3 text-xs' : 'w-full h-11 px-4 text-xs'
        }`}
      >
        <Smartphone className="w-4 h-4 shrink-0 text-teal-600 dark:text-[#b4f434]" />
        <span>نصب نسخه موبایل</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl glass-modal p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                نصب «حسابداری کوچک من» روی گوشی
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                aria-label="بستن"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>۱. در مرورگر Safari دکمه <strong>Share</strong> (مربع و فلش رو به بالا) را لمس کنید.</p>
                <p>۲. گزینه <strong>Add to Home Screen</strong> را انتخاب و تایید کنید.</p>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>۱. در مرورگر کروم اندروید منوی سه‌نقطه (بالا سمت راست) را باز کنید.</p>
                <p>۲. گزینه <strong>Install app</strong> یا <strong>Add to Home screen</strong> را بزنید تا اپ با آیکون اختصاصی و عملکرد آفلاین روی گوشی نصب شود.</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full h-11 rounded-2xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-sm font-bold hover:opacity-95 transition-opacity"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </>
  );
};
