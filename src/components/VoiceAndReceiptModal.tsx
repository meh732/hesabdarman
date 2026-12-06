import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Briefcase,
  Camera,
  Check,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Plus,
  User,
  UserPlus,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  TransactionCategory,
  TransactionScope,
  TransactionSource,
  TransactionType,
} from '../types';
import { getTodayIsoLocal, toEnglishDigits } from '../utils/jalali';
import { isRunningInAndroidApk } from '../utils/notifications';
import { parsePersianVoiceTextOffline } from '../utils/persianVoiceParser';
import { extractSmsPatternSuggestion } from '../utils/smsParser';

interface VoiceAndReceiptModalProps {
  open: boolean;
  initialTab: 'voice' | 'receipt';
  banks: BankAccount[];
  categories: TransactionCategory[];
  parties: PartyAccount[];
  displayCurrency: DisplayCurrency;
  defaultBankId?: string;
  connectedSiteUrl?: string;
  onAddCategory: (cat: Omit<TransactionCategory, 'id'>) => TransactionCategory;
  onAddParty: (party: Omit<PartyAccount, 'id'>) => PartyAccount;
  onSaveTransaction: (payload: {
    bankId: string;
    type: TransactionType;
    amountToman: number;
    categoryId: string;
    scope: TransactionScope;
    note: string;
    date: string;
    source: TransactionSource;
    partyId?: string;
    partyName?: string;
  }) => void;
  onClose: () => void;
}

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal?: boolean;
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

function resolveAiEndpoint(path: string, connectedSiteUrl?: string): string | null {
  const cleanSite = (connectedSiteUrl || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(cleanSite)) {
    return `${cleanSite}${path}`;
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    if (protocol === 'file:' || hostname === 'appassets.androidplatform.net') {
      return null;
    }
  }
  return path;
}

async function compressImageFileToJpegDataUrl(file: File, maxDim = 1400): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خطا در خواندن فایل تصویر'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined') return rawDataUrl;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          resolve(rawDataUrl);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        resolve(compressed && compressed.startsWith('data:image/') ? compressed : rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export const VoiceAndReceiptModal: React.FC<VoiceAndReceiptModalProps> = ({
  open,
  initialTab,
  banks,
  categories,
  parties,
  displayCurrency,
  defaultBankId,
  connectedSiteUrl,
  onAddCategory,
  onAddParty,
  onSaveTransaction,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'voice' | 'receipt'>(initialTab);
  const [transcript, setTranscript] = useState('');
  const [receiptTextFallback, setReceiptTextFallback] = useState('');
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
  const [partyId, setPartyId] = useState('');
  const [scope, setScope] = useState<TransactionScope>('personal');
  const [note, setNote] = useState('');

  // Inline micro-forms
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [showNewParty, setShowNewParty] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  const stopAllAudioCapture = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // Ignore
    }
    mediaRecorderRef.current = null;
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((t) => t.stop());
      activeStreamRef.current = null;
    }
    setIsListening(false);
    setIsRecordingAudio(false);
  }, []);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setActiveTab(initialTab);
      setErrorMsg(null);
      setStatusMsg(null);
      setBankId(defaultBankId || banks[0]?.id || '');
      setCategoryId(categories[0]?.id || '');
      setPartyId('');
      setShowNewCat(false);
      setNewCatName('');
      setShowNewParty(false);
      setNewPartyName('');
      setNewPartyPhone('');
    } else if (!open && wasOpenRef.current) {
      stopAllAudioCapture();
    }
    wasOpenRef.current = open;
  }, [open, initialTab, defaultBankId, banks, categories, stopAllAudioCapture]);

  // Ensure bankId stays valid if banks list changes while modal is open
  useEffect(() => {
    if (!open) return;
    if (banks.length > 0 && !banks.some((b) => b.id === bankId)) {
      setBankId(defaultBankId || banks[0].id);
    }
  }, [open, banks, bankId, defaultBankId]);

  const applyParsedFields = useCallback(
    (parsed: {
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
    },
    [banks, categories, displayCurrency]
  );

  const handleOfflineVoiceParse = useCallback(
    (text: string) => {
      const result = parsePersianVoiceTextOffline(text, banks, categories);
      applyParsedFields(result);
      setStatusMsg('متن گفتاری به صورت آفلاین و آنی تحلیل شد. در صورت نیاز اصلاح و ذخیره کنید.');
    },
    [applyParsedFields, banks, categories]
  );

  // Listen to Android Native Speech Recognizer results when open inside APK
  useEffect(() => {
    if (!open) return;
    window.onAndroidVoiceResult = (spokenText: string) => {
      setIsListening(false);
      setErrorMsg(null);
      setTranscript(spokenText);
      handleOfflineVoiceParse(spokenText);
    };
    window.onAndroidVoiceError = (message: string) => {
      setIsListening(false);
      setErrorMsg(message || 'تشخیص صوت انجام نشد؛ می‌توانید جمله را تایپ کنید.');
    };
    return () => {
      delete window.onAndroidVoiceResult;
      delete window.onAndroidVoiceError;
    };
  }, [open, handleOfflineVoiceParse]);

  const handleAiVoiceParse = async (
    textOverride?: string,
    audioBase64?: string,
    mimeType?: string
  ) => {
    const cleanText = (textOverride ?? transcript).trim();
    if (!cleanText && !audioBase64) return;

    const endpoint = resolveAiEndpoint('/api/ai/parse-voice', connectedSiteUrl);
    if (!endpoint) {
      if (cleanText) {
        handleOfflineVoiceParse(cleanText);
      } else {
        setErrorMsg(
          'در حالت آفلاین اپلیکیشن، سرویس آنلاین تحلیل صوت در دسترس نیست؛ لطفاً جمله خود را تایپ کنید یا از تشخیص گفتار گوشی استفاده نمایید.'
        );
      }
      return;
    }

    setIsAnalyzing(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const resp = await fetch(endpoint, {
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
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('پاسخ معتبری از سرور دریافت نشد؛ از تحلیل آفلاین استفاده کنید.');
      }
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
      if (cleanText) {
        handleOfflineVoiceParse(cleanText);
        setErrorMsg(
          err instanceof Error
            ? `${err.message} (با موتور آفلاین تحلیل شد)`
            : 'تحلیل آنلاین در دسترس نیست؛ با موتور آفلاین تحلیل شد.'
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'تحلیل آنلاین در دسترس نیست. لطفاً جمله را تایپ کنید.'
        );
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const toggleVoiceCapture = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    // 1. Native Android Speech Recognizer (most reliable inside Android WebView APK)
    if (isRunningInAndroidApk() && window.AndroidBridge?.startNativeVoiceRecognition) {
      const started = window.AndroidBridge.startNativeVoiceRecognition();
      if (started) {
        setIsListening(true);
        setStatusMsg('پنجره گفتار فارسی اندروید باز شد؛ صحبت کنید...');
        return;
      }
    }

    // 2. Web SpeechRecognition API (do NOT pre-open getUserMedia so Android Chrome mic is not locked)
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
          if (finalStr) {
            setTranscript(finalStr);
            handleOfflineVoiceParse(finalStr);
          }
        };
        rec.onerror = (ev) => {
          setIsListening(false);
          const code = ev?.error || '';
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setErrorMsg('دسترسی به میکروفون داده نشد. لطفاً دسترسی میکروفون را در تنظیمات مرورگر فعال کنید.');
          } else if (code === 'no-speech') {
            setErrorMsg('صدایی شنیده نشد؛ لطفاً نزدیک‌تر به میکروفون صحبت کنید یا جمله را تایپ نمایید.');
          } else {
            setErrorMsg('تشخیص گفتار آنلاین مرورگر در دسترس نیست؛ می‌توانید جمله را تایپ کنید تا آنی تحلیل شود.');
          }
        };
        rec.onend = () => {
          setIsListening(false);
        };
        recognitionRef.current = rec;
        setIsListening(true);
        setStatusMsg('در حال گوش دادن به صحبت شما...');
        rec.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    // 3. Fallback: MediaRecorder audio capture -> server transcription
    if (isRecordingAudio) {
      mediaRecorderRef.current?.stop();
      setIsRecordingAudio(false);
      return;
    }

    const aiEndpoint = resolveAiEndpoint('/api/ai/parse-voice', connectedSiteUrl);
    if (!aiEndpoint) {
      setErrorMsg(
        'سرویس تبدیل گفتار به متن روی این دستگاه در دسترس نیست؛ جمله مالی خود را در کادر زیر بنویسید تا فوراً مبلغ و دسته‌بندی استخراج شود.'
      );
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('مرورگر شما از ضبط صوت پشتیبانی نمی‌کند؛ لطفاً جمله را در کادر زیر تایپ کنید.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        activeStreamRef.current = null;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setErrorMsg('صدایی ضبط نشد؛ دوباره تلاش کنید.');
          return;
        }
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
      setStatusMsg('در حال ضبط صوت... برای پایان و تحلیل دوباره لمس کنید');
    } catch {
      setErrorMsg('دسترسی میکروفون رد شد یا در این دستگاه قابل استفاده نیست.');
    }
  };

  const handleReceiptTextExtract = (rawTextInput: string) => {
    setReceiptTextFallback(rawTextInput);
    if (rawTextInput.trim().length < 4) return;
    const smsGuess = extractSmsPatternSuggestion(rawTextInput, '');
    const voiceGuess = parsePersianVoiceTextOffline(rawTextInput, banks, categories);
    applyParsedFields({
      amountToman: smsGuess.amountToman > 0 ? smsGuess.amountToman : voiceGuess.amountToman,
      type: smsGuess.amountToman > 0 ? smsGuess.detectedType : voiceGuess.type,
      bankId:
        banks.find((b) => smsGuess.bankName && b.name.includes(smsGuess.bankName.replace('بانک', '').trim()))
          ?.id || voiceGuess.bankId,
      categoryId: voiceGuess.categoryId,
      scope: voiceGuess.scope,
      note: rawTextInput.trim().slice(0, 80),
    });
    setStatusMsg('اطلاعات از متن رسید استخراج شد؛ پس از بررسی ذخیره کنید.');
  };

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so picking the same image again still triggers onChange
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setStatusMsg(null);
    setIsAnalyzing(true);

    try {
      const compressedDataUrl = await compressImageFileToJpegDataUrl(file);
      setReceiptPreview(compressedDataUrl);

      const endpoint = resolveAiEndpoint('/api/ai/parse-receipt', connectedSiteUrl);
      if (!endpoint) {
        setErrorMsg(
          'اسکن هوشمند تصویر نیازمند اتصال به سرور آنلاین است. تصویر رسید ذخیره و نمایش داده شد؛ مبلغ را در کادر زیر وارد کنید یا متن پیامک/رسید را بچسبانید.'
        );
        return;
      }

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: compressedDataUrl,
          mimeType: 'image/jpeg',
          banks: banks.map((b) => ({ id: b.id, name: b.name })),
          categories: categories.map((c) => ({ id: c.id, name: c.name, type: c.type })),
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('سرویس اسکن تصویر روی سرور پاسخ‌گو نیست. مبلغ را دستی وارد کنید.');
      }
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

  const numericAmount = Number(toEnglishDigits(amountInput).replace(/[^0-9]/g, '')) || 0;
  const amountToman = displayCurrency === 'rial' ? Math.round(numericAmount / 10) : numericAmount;

  const filteredCats = categories.filter(
    (c) => c.type === 'both' || c.type === (type === 'deposit' ? 'income' : 'expense')
  );

  const handleCreateInlineCategory = () => {
    const clean = newCatName.trim();
    if (!clean) return;
    const created = onAddCategory({
      name: clean,
      type: type === 'deposit' ? 'income' : 'expense',
    });
    setCategoryId(created.id);
    setNewCatName('');
    setShowNewCat(false);
  };

  const handleCreateInlineParty = () => {
    const clean = newPartyName.trim();
    if (!clean) return;
    const created = onAddParty({
      name: clean,
      phone: toEnglishDigits(newPartyPhone.trim()),
      openingBalance: 0,
      note: '',
    });
    setPartyId(created.id);
    setNewPartyName('');
    setNewPartyPhone('');
    setShowNewParty(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (amountToman <= 0) return;
    const validBankId = bankId || banks[0]?.id || '';
    const validCatId =
      filteredCats.find((c) => c.id === categoryId)?.id || filteredCats[0]?.id || categories[0]?.id;
    const selectedParty = partyId ? parties.find((p) => p.id === partyId) : undefined;
    onSaveTransaction({
      bankId: validBankId,
      type,
      amountToman,
      categoryId: validCatId,
      scope,
      note: note.trim(),
      date: getTodayIsoLocal(),
      source: activeTab === 'voice' ? 'voice' : 'receipt',
      partyId: selectedParty?.id,
      partyName: selectedParty?.name,
    });
    setTranscript('');
    setReceiptTextFallback('');
    setAmountInput('');
    setNote('');
    setPartyId('');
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 36, opacity: 0.85 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto overflow-x-hidden rounded-t-3xl sm:rounded-3xl glass-modal p-4 sm:p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-900/20 dark:bg-white/25 rounded-full mx-auto mb-4 sm:hidden" />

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
                className="min-h-[40px] min-w-[40px] rounded-2xl glass-subtle text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
                aria-label="بستن"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Dual Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 glass-subtle rounded-2xl mb-4">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('voice');
                  setErrorMsg(null);
                  setStatusMsg(null);
                }}
                className={`h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'voice'
                    ? 'glass-card text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Mic className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
                <span>ثبت صوتی فارسی</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('receipt');
                  setErrorMsg(null);
                  setStatusMsg(null);
                }}
                className={`h-10 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'receipt'
                    ? 'glass-card text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Camera className="w-4 h-4 text-teal-600 dark:text-[#b4f434]" />
                <span>اسکن رسید کارت‌خوان</span>
              </button>
            </div>

            {/* Voice Mode Area */}
            {activeTab === 'voice' && (
              <div className="space-y-3 mb-4">
                <div className="rounded-2xl glass-card p-4 flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void toggleVoiceCapture()}
                    className={`w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-lg active:scale-95 ${
                      isListening || isRecordingAudio
                        ? 'bg-rose-600 text-white ring-4 ring-rose-500/30'
                        : 'bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 hover:opacity-95'
                    }`}
                    aria-label={isListening || isRecordingAudio ? 'توقف ضبط صدا' : 'شروع صحبت'}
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
                    className="w-full p-3 rounded-2xl glass-input text-xs leading-relaxed text-slate-900 dark:text-white"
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
                          className="px-2.5 py-1 rounded-xl glass-subtle text-[11px] text-slate-600 dark:text-slate-300 hover:border-teal-500/50 dark:hover:border-[#b4f434]/50 transition-colors"
                        >
                          نمونه: {phrase.slice(0, 22)}...
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={!transcript.trim() || isAnalyzing}
                      onClick={() => void handleAiVoiceParse()}
                      className="h-8 px-3 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-[11px] font-extrabold disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap transition-opacity"
                    >
                      {isAnalyzing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Zap className="w-3.5 h-3.5" />
                      )}
                      <span>تحلیل سریع و دقیق</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Receipt Scan Mode Area */}
            {activeTab === 'receipt' && (
              <div className="space-y-3 mb-4">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handleReceiptFileChange(e)}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleReceiptFileChange(e)}
                  className="hidden"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isAnalyzing}
                    className="rounded-2xl border-2 border-dashed border-teal-500/40 dark:border-[#b4f434]/40 bg-teal-500/10 dark:bg-[#b4f434]/10 backdrop-blur-md p-4 flex flex-col items-center justify-center gap-2 hover:border-teal-500 dark:hover:border-[#b4f434] transition-colors disabled:opacity-50"
                  >
                    <div className="w-10 h-10 rounded-xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 flex items-center justify-center shadow-sm">
                      <Camera className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-extrabold text-teal-900 dark:text-slate-100">
                      عکس با دوربین
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={isAnalyzing}
                    className="rounded-2xl border-2 border-dashed border-slate-900/15 dark:border-white/15 glass-subtle p-4 flex flex-col items-center justify-center gap-2 hover:border-teal-500/50 dark:hover:border-[#b4f434]/50 transition-colors disabled:opacity-50"
                  >
                    <div className="w-10 h-10 rounded-xl glass-card text-slate-800 dark:text-white flex items-center justify-center">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                      انتخاب از گالری
                    </span>
                  </button>
                </div>

                {isAnalyzing && (
                  <div className="rounded-2xl border border-teal-500/30 dark:border-[#b4f434]/30 bg-teal-500/10 dark:bg-[#b4f434]/10 backdrop-blur-md p-3 flex items-center gap-2.5">
                    <Loader2 className="w-5 h-5 text-teal-600 dark:text-[#b4f434] animate-spin shrink-0" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      در حال بهینه‌سازی و خواندن مبلغ و نام پذیرنده از تصویر رسید...
                    </span>
                  </div>
                )}

                {receiptPreview && !isAnalyzing && (
                  <div className="rounded-2xl glass-card p-3 flex items-center gap-3">
                    <img
                      src={receiptPreview}
                      alt="رسید بارگذاری‌شده"
                      className="w-16 h-20 object-cover rounded-xl border border-slate-900/10 dark:border-white/10 shrink-0"
                    />
                    <div className="text-right min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        تصویر رسید بارگذاری شد
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        مبالغ ریالی روی رسید به صورت خودکار به تومان تبدیل می‌شوند.
                      </div>
                    </div>
                  </div>
                )}

                <details className="rounded-2xl glass-subtle p-3">
                  <summary className="text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer flex items-center gap-1.5">
                    <Wand2 className="w-3.5 h-3.5 text-teal-600 dark:text-[#b4f434] inline ml-1" />
                    <span>یا چسباندن متن رسید / پیامک برای استخراج آفلاین</span>
                  </summary>
                  <div className="mt-2">
                    <textarea
                      rows={2}
                      value={receiptTextFallback}
                      onChange={(e) => handleReceiptTextExtract(e.target.value)}
                      placeholder="متن کپی‌شده از رسید یا پیامک خرید را اینجا بچسبانید..."
                      className="w-full p-2.5 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </details>
              </div>
            )}

            {/* Status / Error Feedback */}
            {statusMsg && (
              <div className="mb-3 rounded-2xl bg-teal-500/10 dark:bg-[#b4f434]/10 border border-teal-500/25 dark:border-[#b4f434]/25 px-3.5 py-2.5 text-xs text-teal-800 dark:text-slate-100 flex items-center gap-2 backdrop-blur-md">
                <Check className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="mb-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2 backdrop-blur-md">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Editable Confirmation Form */}
            <form onSubmit={handleSave} className="space-y-3.5 pt-3 border-t border-slate-900/10 dark:border-white/10">
              <div className="grid grid-cols-2 gap-2">
                <div className="grid grid-cols-2 gap-1 p-1 glass-subtle rounded-xl">
                  <button
                    type="button"
                    onClick={() => setType('withdrawal')}
                    className={`h-9 rounded-lg text-xs font-bold transition-all ${
                      type === 'withdrawal'
                        ? 'glass-card text-rose-600 dark:text-rose-400 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    هزینه
                  </button>
                  <button
                    type="button"
                    onClick={() => setType('deposit')}
                    className={`h-9 rounded-lg text-xs font-bold transition-all ${
                      type === 'deposit'
                        ? 'glass-card text-emerald-600 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    درآمد
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 glass-subtle rounded-xl">
                  <button
                    type="button"
                    onClick={() => setScope('personal')}
                    className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                      scope === 'personal'
                        ? 'glass-card text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    شخصی
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('company')}
                    className={`h-9 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                      scope === 'company'
                        ? 'glass-card text-teal-700 dark:text-[#b4f434] shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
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
                  className="w-full h-11 px-3.5 rounded-xl glass-input text-base font-extrabold tabular-nums text-slate-900 dark:text-white"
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
                    className="w-full h-10 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {banks.length === 0 ? (
                      <option value="" className="dark:bg-slate-900">
                        حساب اصلی / صندوق (ساخت خودکار)
                      </option>
                    ) : (
                      banks.map((b) => (
                        <option key={b.id} value={b.id} className="dark:bg-slate-900">
                          {b.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      سرفصل / بابت
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewCat((v) => !v)}
                      className="text-[11px] font-bold text-teal-600 dark:text-[#b4f434] flex items-center gap-0.5 hover:underline"
                    >
                      <Plus className="w-3 h-3" />
                      <span>سرفصل جدید</span>
                    </button>
                  </div>
                  <select
                    value={
                      filteredCats.some((c) => c.id === categoryId)
                        ? categoryId
                        : filteredCats[0]?.id
                    }
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {filteredCats.map((c) => (
                      <option key={c.id} value={c.id} className="dark:bg-slate-900">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {showNewCat && (
                <div className="rounded-xl border border-teal-500/30 dark:border-[#b4f434]/30 bg-teal-500/10 dark:bg-[#b4f434]/10 backdrop-blur-md p-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateInlineCategory();
                      }
                    }}
                    placeholder={`نام سرفصل ${type === 'deposit' ? 'درآمد' : 'هزینه'} جدید...`}
                    className="flex-1 h-9 px-3 rounded-lg glass-input text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleCreateInlineCategory}
                    disabled={!newCatName.trim()}
                    className="h-9 px-3 rounded-lg bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold disabled:opacity-40 flex items-center gap-1 shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>ثبت</span>
                  </button>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {type === 'withdrawal'
                      ? 'پرداخت به شخص / طرف‌حساب (اختیاری)'
                      : 'دریافت از شخص / طرف‌حساب (اختیاری)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewParty((v) => !v)}
                    className="text-[11px] font-bold text-teal-600 dark:text-[#b4f434] flex items-center gap-0.5 hover:underline"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>شخص جدید</span>
                  </button>
                </div>
                <select
                  value={partyId}
                  onChange={(e) => setPartyId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl glass-input text-xs font-medium text-slate-900 dark:text-white"
                >
                  <option value="" className="dark:bg-slate-900">
                    بدون شخص خاص (عمومی)
                  </option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id} className="dark:bg-slate-900">
                      {p.name}
                      {p.phone ? ` (${p.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {showNewParty && (
                <div className="rounded-xl border border-teal-500/30 dark:border-[#b4f434]/30 bg-teal-500/10 dark:bg-[#b4f434]/10 backdrop-blur-md p-3 space-y-2">
                  <div className="text-[11px] font-bold text-teal-800 dark:text-[#b4f434]">
                    تعریف فوری شخص / طرف‌حساب
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newPartyName}
                      onChange={(e) => setNewPartyName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateInlineParty();
                        }
                      }}
                      placeholder="نام شخص یا شرکت..."
                      className="h-9 px-3 rounded-lg glass-input text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      inputMode="tel"
                      value={newPartyPhone}
                      onChange={(e) => setNewPartyPhone(e.target.value)}
                      placeholder="شماره تماس (اختیاری)"
                      className="h-9 px-3 rounded-lg glass-input text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewParty(false)}
                      className="h-8 px-3 rounded-lg glass-subtle text-xs text-slate-600 dark:text-slate-300"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateInlineParty}
                      disabled={!newPartyName.trim()}
                      className="h-8 px-3.5 rounded-lg bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-xs font-extrabold disabled:opacity-40 flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>ذخیره شخص</span>
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  شرح سند
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="توضیحات تراکنش..."
                  className="w-full h-10 px-3.5 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={amountToman <= 0}
                className="w-full h-12 rounded-2xl bg-teal-600 text-white dark:bg-[#b4f434] dark:text-slate-950 text-sm font-extrabold hover:opacity-90 disabled:opacity-40 transition-all shadow-lg"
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
