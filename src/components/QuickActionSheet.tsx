import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Camera,
  ChevronLeft,
  FileCheck2,
  MessageSquarePlus,
  Mic,
  PlusCircle,
  ShoppingBag,
  Tag,
  X,
} from 'lucide-react';
import { toPersianDigits } from '../utils/jalali';

interface QuickActionSheetProps {
  open: boolean;
  pendingCount: number;
  onClose: () => void;
  onOpenVoice: () => void;
  onOpenReceipt: () => void;
  onOpenSmsImport: () => void;
  onOpenManualTx: () => void;
  onOpenBankTransfer: () => void;
  onOpenObligations: () => void;
  onOpenBusiness: () => void;
  onOpenConverter: () => void;
  onCategorizeNextPending: () => void;
}

export const QuickActionSheet: React.FC<QuickActionSheetProps> = ({
  open,
  pendingCount,
  onClose,
  onOpenVoice,
  onOpenReceipt,
  onOpenSmsImport,
  onOpenManualTx,
  onOpenBankTransfer,
  onOpenObligations,
  onOpenBusiness,
  onOpenConverter,
  onCategorizeNextPending,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0.8 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 pb-7 sm:pb-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">ثبت سریع سند</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  صوتی بگویید، عکس رسید بگیرید یا پیامک بانکی را وارد کنید
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-2xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="بستن"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Top Hero Dual Smart Entry Tiles: Voice & Receipt */}
            <div className="grid grid-cols-2 gap-2.5 mb-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenVoice();
                }}
                className="p-3.5 rounded-2xl bg-teal-600 text-white text-right hover:bg-teal-700 active:scale-[0.97] transition-all flex flex-col gap-2 shadow-[0_6px_18px_-6px_rgba(13,148,136,0.55)]"
              >
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                  <Mic className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-extrabold">ثبت صوتی فارسی</div>
                  <div className="text-[11px] text-teal-100 mt-0.5">بگویید تا ثبت شود</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReceipt();
                }}
                className="p-3.5 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white text-right hover:bg-slate-800 active:scale-[0.97] transition-all flex flex-col gap-2"
              >
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-teal-300">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-extrabold">اسکن رسید کارت‌خوان</div>
                  <div className="text-[11px] text-slate-300 mt-0.5">خواندن خودکار مبلغ</div>
                </div>
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSmsImport();
                }}
                className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between gap-3 text-right hover:bg-slate-100/80 dark:hover:bg-slate-800 active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
                    <MessageSquarePlus className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      خواندن پیامک بانکی
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      تشخیص خودکار بانک، مبلغ و واریز/برداشت
                    </div>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenManualTx();
                }}
                className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between gap-3 text-right hover:bg-slate-100/80 dark:hover:bg-slate-800 active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                    <PlusCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      ثبت هزینه یا درآمد دستی
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      شخصی یا تنخواه شرکتی با انتخاب حساب و شخص
                    </div>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBankTransfer();
                }}
                className="w-full p-3.5 rounded-2xl border border-teal-200/80 dark:border-teal-800/70 bg-teal-50/50 dark:bg-teal-950/30 flex items-center justify-between gap-3 text-right hover:bg-teal-100/60 dark:hover:bg-teal-950/50 active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-teal-200/80 dark:border-teal-800 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
                    <ArrowLeftRight className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      انتقال بین بانک‌های خودم
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      جابجایی وجه بین کارت‌ها و صندوق‌ها بدون ثبت هزینه
                    </div>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenObligations();
                  }}
                  className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center gap-2.5 text-right hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98] transition-all"
                >
                  <FileCheck2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    چک صیادی / قسط
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBusiness();
                  }}
                  className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center gap-2.5 text-right hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98] transition-all"
                >
                  <ShoppingBag className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    فاکتور کاسبی
                  </span>
                </button>
              </div>

              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCategorizeNextPending();
                  }}
                  className="w-full p-3.5 rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 flex items-center justify-between gap-3 text-right hover:bg-amber-100/60 dark:hover:bg-amber-950/50 active:scale-[0.98] transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                      <Tag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-950 dark:text-amber-200">
                        تعیین بابت {toPersianDigits(pendingCount)} پیامک منتظر
                      </div>
                      <div className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                        سریع مشخص کنید این واریز/برداشت بابت چی بوده
                      </div>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenConverter();
                }}
                className="w-full p-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 flex items-center justify-between gap-3 text-right hover:bg-slate-100/80 dark:hover:bg-slate-800 active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                    <ArrowLeftRight className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      تبدیل واحدها و نمرات نخ
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      تبدیل وزن، دما، گرماژ و ۹ سیستم نمره نخ
                    </div>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
