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
            className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl glass-modal p-5 pb-7 sm:pb-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-400/40 dark:bg-white/25 rounded-full mx-auto mb-4 sm:hidden" />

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
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-2xl text-slate-500 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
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
                className="p-3.5 rounded-2xl bg-teal-600 dark:bg-gradient-to-br dark:from-[#c4f946] dark:to-[#84cc16] text-white dark:text-slate-950 text-right hover:opacity-95 active:scale-[0.97] transition-all flex flex-col gap-2 shadow-[0_8px_22px_-6px_rgba(163,230,53,0.5)]"
              >
                <div className="w-10 h-10 rounded-xl bg-white/18 dark:bg-slate-950/15 flex items-center justify-center">
                  <Mic className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-extrabold">ثبت صوتی فارسی</div>
                  <div className="text-[11px] opacity-80 mt-0.5">بگویید تا ثبت شود</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReceipt();
                }}
                className="p-3.5 rounded-2xl glass-card text-slate-900 dark:text-white text-right hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.97] transition-all flex flex-col gap-2"
              >
                <div className="w-10 h-10 rounded-xl glass-subtle flex items-center justify-center text-teal-600 dark:text-[#b4f434]">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-extrabold">اسکن رسید کارت‌خوان</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">خواندن خودکار مبلغ</div>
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
                className="w-full p-3.5 rounded-2xl glass-subtle flex items-center justify-between gap-3 text-right hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl glass-card flex items-center justify-center text-teal-600 dark:text-[#b4f434] shrink-0">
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
                className="w-full p-3.5 rounded-2xl glass-subtle flex items-center justify-between gap-3 text-right hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl glass-card flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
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
                className="w-full p-3.5 rounded-2xl glass-subtle border-teal-500/25 dark:border-[#b4f434]/25 flex items-center justify-between gap-3 text-right hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl glass-card flex items-center justify-center text-teal-600 dark:text-[#b4f434] shrink-0">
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
                <ChevronLeft className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenObligations();
                  }}
                  className="p-3 rounded-2xl glass-subtle flex items-center gap-2.5 text-right hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all"
                >
                  <FileCheck2 className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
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
                  className="p-3 rounded-2xl glass-subtle flex items-center gap-2.5 text-right hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all"
                >
                  <ShoppingBag className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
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
                  className="w-full p-3.5 rounded-2xl glass-subtle border-amber-400/35 flex items-center justify-between gap-3 text-right hover:bg-amber-500/10 active:scale-[0.98] transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                      <Tag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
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
                className="w-full p-3 rounded-2xl border border-dashed border-slate-400/40 dark:border-white/15 glass-subtle flex items-center justify-between gap-3 text-right hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl glass-card flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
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
