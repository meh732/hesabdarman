import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Briefcase,
  Camera,
  Check,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Upload,
  User,
  X,
} from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  TransactionCategory,
  TransactionScope,
  TransactionSource,
  TransactionType,
} from '../types';
import { getTodayIsoLocal, toEnglishDigits } from '../utils/jalali';
import { parsePersianVoiceTextOffline } from '../utils/persianVoiceParser';

interface VoiceAndReceiptModalProps {
  open: boolean;
  initialTab: 'voice' | 'receipt';
  banks: BankAccount[];
  categories: TransactionCategory[];
  displayCurrency: DisplayCurrency;
  defaultBankId?: string;
  onSaveTransaction: (payload: {
    bankId: string;
    type: TransactionType;
    amountToman: number;
    categoryId: string;
    scope: TransactionScope;
    note: string;
    date: string;
    source: TransactionSource;
  }) => void;
  onClose: () => void;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SAMPLE_VOICE_PHRASES = [
  '۴۵۰ تومن ناهار جلسه شرکت از کارت ملت',
  '۲۸۰ هزار تومان بنزین از بلوبانک',
  '۲ میلیون و ۵۰۰ هزار تومان فروش به مشتری واریز به ملت',
];

export const VoiceAndReceiptModal: React.FC<VoiceAndReceiptModalProps> = ({
  open,
  initialTab,
  banks,
  categories,
  displayCurrency,
  defaultBankId,
  onSaveTransaction,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'voice' | 'receipt'>(initialTab);
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);

  // Editable confirmed fields
  const [amountInput, setAmountInput] = useState('');
  const [type, setType] = useState<TransactionType>('withdrawal');
  const [bankId, setBankId] = useState(defaultBankId || banks[0]?.id || '');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [note, setNote] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setErrorMsg(null);
      setStatusMsg(null);
      setBankId(defaultBankId || banks[0]?.id || '');
    } else {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
  }, [open, initialTab, defaultBankId, banks]);

  const applyParsedFields = (parsed: {
    amountToman?: number;
    type?: TransactionType;
    bankId?: string;
    categoryId?: string;
    scope?: TransactionScope;
    note?: string;
  }) => {
    if (typeof parsed.amountToman === 'number' && parsed.amountToman > 0) {
      const displayVal =
        displayCurrency === 'rial' ? parsed.amountToman * 10 : parsed.amountToman;
      setAmountInput(String(displayVal));
    }
    if (parsed.type === 'deposit' || parsed.type === 'withdrawal') {
      setType(parsed.type);
    }
    if (parsed.bankId && banks.some((b) => b.id === parsed.bankId)) {
      setBankId(parsed.bankId);
    }
    if (parsed.categoryId && categories.some((c) => c.id === parsed.categoryId)) {
      setCategoryId(parsed.categoryId);
    }
    if (parsed.scope === 'personal' || parsed.scope === 'company') {
      setScope(parsed.scope);
    }
    if (typeof parsed.note === 'string' && parsed.note.trim()) {
      setNote(parsed.note.trim());
    }
  };

  const handleOfflineVoiceParse = (text: string) => {
    const result = parsePersianVoiceTextOffline(text, banks, categories);
    applyParsedFields(result);
    setStatusMsg('متن گفتاری به صورت آفلاین و آنی تحلیل شد. در صورت نیاز اصلاح و ذخیره کنید.');
  };

  const handleAiVoiceParse = async (textOverride?: string, audioBase64?: string, mimeType?: string) => {
    const cleanText = (textOverride ?? transcript).trim();
    if (!cleanText && !audioBase64) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/ai/parse-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript: cleanText || undefined,
          audioBase64,
          mimeType,
          banks: banks.map((b) => ({ id: b.id, name: b.name })),
          categories: categories.map((c) => ({ id: c.id, name: c.name, type: c.type })),
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        transcript?: string;
        result?: {
          amountToman?: number;
          type?: TransactionType;
          suggestedBankId?: string;
          suggestedCategoryId?: string;
          scope?: TransactionScope;
          note?: string;
        };
        error?: string;
      };
      if (!resp.ok || !json.ok || !json.result) {
        throw new Error(json.error || 'خطا در تحلیل هوشمند صوت');
      }
      if (json.transcript) setTranscript(json.transcript);
      applyParsedFields({
        amountToman: json.result.amountToman,
        type: json.result.type,
        bankId: json.result.suggestedBankId,
        categoryId: json.result.suggestedCategoryId,
        scope: json.result.scope,
        note: json.result.note,
      });
      setStatusMsg('تراکنش با دقت هوشمند استخراج شد. پس از بررسی روی ذخیره بزنید.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تحلیل آنلاین در دسترس نیست. می‌توانید از تحلیل آفلاین استفاده کنید.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const toggleVoiceCapture = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        tempStream.getTracks().forEach((t) => t.stop());
      }
    } catch {
      setErrorMsg('دسترسی به میکروفون داده نشد. لطفاً دسترسی میکروفون را در تنظیمات مرورگر یا گوشی فعال کنید.');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      if (isListening) {
        recognitionRef.current?.stop();
        setIsListening(false);
        return;
      }
      try {
        const rec = new SpeechRec();
        rec.lang = 'fa-IR';
        rec.continuous = false;
        rec.interimResults = true;
        rec.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0].transcript + ' ';
          }
          const finalStr = combined.trim();
          setTranscript(finalStr);
          handleOfflineVoiceParse(finalStr);
        };
        rec.onerror = () => {
          setIsListening(false);
          setErrorMsg('خطا در تشخیص گفتار. لطفاً جمله را تایپ کنید.');
        };
        rec.onend = () => {
          setIsListening(false);
        };
        recognitionRef.current = rec;
        setIsListening(true);
        setStatusMsg('در حال گوش دادن به صحبت شما...');
        rec.start();
      } catch {
        setIsListening(false);
        setErrorMsg('راه‌اندازی تشخیص گفتار ممکن نشد.');
      }
      return;
    }

    // Fallback: record audio via MediaRecorder and send to /api/ai/parse-voice
    if (isRecordingAudio) {
      mediaRecorderRef.current?.stop();
      setIsRecordingAudio(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = String(reader.result || '');
          void handleAiVoiceParse(undefined, base64, blob.type || 'audio/webm');
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingAudio(true);
      setStatusMsg('در حال ضبط صوت...');
    } catch {
      setErrorMsg('دسترسی میکروفون رد شد یا مرورگر شما از ضبط صوت پشتیبانی نمی‌کند.');
    }
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      setReceiptPreview(dataUrl);
      setIsAnalyzing(true);
      try {
        const resp = await fetch('/api/ai/parse-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: file.type || 'image/jpeg',
            banks: banks.map((b) => ({ id: b.id, name: b.name })),
            categories: categories.map((c) => ({ id: c.id, name: c.name, type: c.type })),
          }),
        });
        const json = (await resp.json()) as {
          ok?: boolean;
          result?: {
            amountToman?: number;
            type?: TransactionType;
            merchantName?: string;
            suggestedBankId?: string;
            suggestedCategoryId?: string;
            scope?: TransactionScope;
            note?: string;
          };
          error?: string;
        };
        if (!resp.ok || !json.ok || !json.result) {
          throw new Error(json.error || 'خطا در خواندن تصویر رسید کارت‌خوان');
        }
        const mergedNote = [json.result.merchantName, json.result.note]
          .filter(Boolean)
          .join(' — ');
        applyParsedFields({
          amountToman: json.result.amountToman,
          type: json.result.type,
          bankId: json.result.suggestedBankId,
          categoryId: json.result.suggestedCategoryId,
          scope: json.result.scope,
          note: mergedNote || json.result.note,
        });
        setStatusMsg('اطلاعات رسید کارت‌خوان استخراج و به تومان تبدیل شد.');
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'امکان اسکن هوشمند رسید وجود نداشت. مبلغ را دستی وارد کنید.'
        );
      } finally {
        setIsAnalyzing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const numericAmount = Number(toEnglishDigits(amountInput).replace(/[^0-9]/g, '')) || 0;
  const amountToman = displayCurrency === 'rial' ? Math.round(numericAmount / 10) : numericAmount;

  const filteredCats = categories.filter(
    (c) => c.type === 'both' || c.type === (type === 'deposit' ? 'income' : 'expense')
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankId || amountToman <= 0) return;
    const validCatId =
      filteredCats.find((c) => c.id === categoryId)?.id || filteredCats[0]?.id || categories[0]?.id;
    onSaveTransaction({
      bankId,
      type,
      amountToman,
      categoryId: validCatId,
      scope,
      note: note.trim(),
      date: getTodayIsoLocal(),
      source: activeTab === 'voice' ? 'voice' : 'receipt',
    });
    setTranscript('');
    setAmountInput('');
    setNote('');
    setReceiptPreview(null);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 36, opacity: 0.85 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  ثبت فوق‌سریع (صوتی و اسکن رسید)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  بگویید یا عکس رسید کارت‌خوان را بگیرید؛ بقیه کار با اپ است
                </p>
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

            {/* Dual Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl mb-4">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('voice');
                  setErrorMsg(null);
                  setStatusMsg(null);
                }}
                className={`h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'voice'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Mic className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>ثبت صوتی فارسی</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('receipt');
                  setErrorMsg(null);
                  setStatusMsg(null);
                }}
                className={`h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'receipt'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Camera className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>اسکن رسید کارت‌خوان</span>
              </button>
            </div>

            {/* Voice Mode Area */}
            {activeTab === 'voice' && (
              <div className="space-y-3 mb-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={toggleVoiceCapture}
                    className={`w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-lg active:scale-95 ${
                      isListening || isRecordingAudio
                        ? 'bg-rose-600 text-white ring-4 ring-rose-200 dark:ring-rose-900/60'
                        : 'bg-teal-600 text-white hover:bg-teal-700'
                    }`}
                    aria-label={isListening ? 'توقف ضبط صدا' : 'شروع صحبت'}
                  >
                    {isListening || isRecordingAudio ? (
                      <MicOff className="w-7 h-7" />
                    ) : (
                      <Mic className="w-7 h-7" />
                    )}
                  </button>
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 text-center">
                    {isListening || isRecordingAudio
                      ? 'در حال شنیدن صدای شما... برای پایان دوباره بزنید'
                      : 'لمس کنید و به فارسی بگویید (مثلاً: ۴۵۰ تومن ناهار جلسه شرکت)'}
                  </div>
                </div>

                <div className="space-y-2">
                  <textarea
                    rows={2}
                    value={transcript}
                    onChange={(e) => {
                      setTranscript(e.target.value);
                      if (e.target.value.trim().length > 3) {
                        handleOfflineVoiceParse(e.target.value);
                      }
                    }}
                    placeholder="یا جمله مالی خود را اینجا بنویسید..."
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs leading-relaxed"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {SAMPLE_VOICE_PHRASES.map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          onClick={() => {
                            setTranscript(phrase);
                            handleOfflineVoiceParse(phrase);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 hover:border-teal-500"
                        >
                          نمونه: {phrase.slice(0, 22)}...
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={!transcript.trim() || isAnalyzing}
                      onClick={() => void handleAiVoiceParse()}
                      className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[11px] font-bold disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {isAnalyzing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>تحلیل هوشمند دقیق</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Receipt Scan Mode Area */}
            {activeTab === 'receipt' && (
              <div className="space-y-3 mb-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleReceiptFileChange}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isAnalyzing}
                  className="w-full rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-5 flex flex-col items-center justify-center gap-2.5 hover:border-teal-500 transition-colors"
                >
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="w-7 h-7 text-teal-600 animate-spin" />
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        در حال خواندن مبلغ و نام پذیرنده از تصویر رسید...
                      </span>
                    </>
                  ) : receiptPreview ? (
                    <div className="flex items-center gap-3 w-full">
                      <img
                        src={receiptPreview}
                        alt="رسید بارگذاری‌شده"
                        className="w-16 h-20 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="text-right min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          تصویر رسید آماده است
                        </div>
                        <div className="text-[11px] text-teal-600 dark:text-teal-400 mt-1">
                          برای تعویض تصویر یا گرفتن عکس جدید لمس کنید
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        گرفتن عکس از رسید کارت‌خوان (POS) یا انتخاب از گالری
                      </div>
                      <div className="text-[11px] text-slate-500">
                        مبالغ ریالی روی رسید به صورت خودکار به تومان تبدیل می‌شوند
                      </div>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Status / Error Feedback */}
            {statusMsg && (
              <div className="mb-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 px-3.5 py-2.5 text-xs text-teal-800 dark:text-teal-200 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="mb-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Editable Confirmation Form */}
            <form onSubmit={handleSave} className="space-y-3.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-2">
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setType('withdrawal')}
                    className={`h-9 rounded-lg text-xs font-bold ${
                      type === 'withdrawal'
                        ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    هزینه
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('deposit')}
                    className={`h-9 rounded-lg text-xs font-bold ${
                      type === 'deposit'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    درآمد
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setScope('personal')}
                    className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1 ${
                      scope === 'personal'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    شخصی
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('company')}
                    className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1 ${
                      scope === 'company'
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    شرکتی
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  مبلغ ({displayCurrency === 'rial' ? 'ریال' : 'تومان'})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="مثلاً 450000"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base font-extrabold tabular-nums"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    حساب / بانک
                  </label>
                  <select
                    value={bankId}
                    onChange={(e) => setBankId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                  >
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    بابت (دسته‌بندی)
                  </label>
                  <select
                    value={
                      filteredCats.some((c) => c.id === categoryId)
                        ? categoryId
                        : filteredCats[0]?.id
                    }
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium"
                  >
                    {filteredCats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  شرح سند
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="توضیحات تراکنش..."
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={amountToman <= 0}
                className="w-full h-12 rounded-2xl bg-teal-600 text-white text-sm font-bold hover:bg-teal-700 disabled:opacity-40 transition-colors"
              >
                تایید و ثبت در حسابداری
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
