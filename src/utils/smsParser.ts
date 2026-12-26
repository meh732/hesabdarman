import type { BankAccount, IgnoredSmsRule, SmsSenderRule, TransactionType } from '../types';
import { getTodayIsoLocal, toEnglishDigits } from './jalali';

export interface IranianBankCatalogEntry {
  id: string;
  name: string;
  accentColor: string;
  defaultUnit: 'rial' | 'toman';
  senderPatterns: string[];
  textKeywords: string[];
}

export const IRANIAN_BANKS_CATALOG: IranianBankCatalogEntry[] = [
  {
    id: 'refah',
    name: 'بانک رفاه کارگران',
    accentColor: '#16A34A',
    defaultUnit: 'rial',
    senderPatterns: ['refah', 'refahbank', 'bankrefah', '983000700', '3000700', '982000700'],
    textKeywords: ['بانک رفاه', 'رفاه کارگران', 'رفاه'],
  },
  {
    id: 'mellat',
    name: 'بانک ملت',
    accentColor: '#DC2626',
    defaultUnit: 'rial',
    senderPatterns: ['mellat', 'bankmellat', '9820003', '98300033', '200033'],
    textKeywords: ['بانک ملت', 'ملت'],
  },
  {
    id: 'blu',
    name: 'بلوبانک (سامان)',
    accentColor: '#0284C7',
    defaultUnit: 'toman',
    senderPatterns: ['blubank', 'blu', 'blujr'],
    textKeywords: ['بلوبانک', 'بلو بانک', 'blubank'],
  },
  {
    id: 'melli',
    name: 'بانک ملی ایران',
    accentColor: '#D97706',
    defaultUnit: 'rial',
    senderPatterns: ['bmi', 'melli', 'bankmelli', 'baam', '9830009494', '30009494', '98100060'],
    textKeywords: ['بانک ملی', 'ملی ایران', 'بام ملی', 'سامانه بام'],
  },
  {
    id: 'sepah',
    name: 'بانک سپه',
    accentColor: '#0F766E',
    defaultUnit: 'rial',
    senderPatterns: ['sepah', 'banksepah', 'omidbank', 'ansar', 'ghavamin', 'hekmat', 'kosar', 'mehreghtesad'],
    textKeywords: ['بانک سپه', 'سپه', 'امیدبانک', 'امید بانک'],
  },
  {
    id: 'saderat',
    name: 'بانک صادرات ایران',
    accentColor: '#1D4ED8',
    defaultUnit: 'rial',
    senderPatterns: ['bsi', 'saderat', 'banksaderat', 'sepehr'],
    textKeywords: ['بانک صادرات', 'صادرات'],
  },
  {
    id: 'tejarat',
    name: 'بانک تجارت',
    accentColor: '#4338CA',
    defaultUnit: 'rial',
    senderPatterns: ['tejarat', 'banktejarat', 'tejaratbank', 'bajet'],
    textKeywords: ['بانک تجارت', 'تجارت', 'باجت'],
  },
  {
    id: 'keshavarzi',
    name: 'بانک کشاورزی',
    accentColor: '#15803D',
    defaultUnit: 'rial',
    senderPatterns: ['bki', 'keshavarzi', 'agri', 'agribank'],
    textKeywords: ['بانک کشاورزی', 'کشاورزی'],
  },
  {
    id: 'maskan',
    name: 'بانک مسکن',
    accentColor: '#EA580C',
    defaultUnit: 'rial',
    senderPatterns: ['maskan', 'bankmaskan', 'bank-maskan'],
    textKeywords: ['بانک مسکن', 'مسکن'],
  },
  {
    id: 'pasargad',
    name: 'بانک پاسارگاد',
    accentColor: '#B45309',
    defaultUnit: 'rial',
    senderPatterns: ['pasargad', 'bpi', 'bankpasargad', 'wepod'],
    textKeywords: ['بانک پاسارگاد', 'پاسارگاد', 'ویپاد', 'wepod'],
  },
  {
    id: 'saman',
    name: 'بانک سامان',
    accentColor: '#0369A1',
    defaultUnit: 'toman',
    senderPatterns: ['saman', 'samanbank', 'sb24'],
    textKeywords: ['بانک سامان', 'سامان'],
  },
  {
    id: 'parsian',
    name: 'بانک پارسیان',
    accentColor: '#9333EA',
    defaultUnit: 'rial',
    senderPatterns: ['parsian', 'pec', 'parsianbank'],
    textKeywords: ['بانک پارسیان', 'پارسیان'],
  },
  {
    id: 'enbank',
    name: 'بانک اقتصاد نوین',
    accentColor: '#7C3AED',
    defaultUnit: 'rial',
    senderPatterns: ['enbank', 'eghtesad', 'eghtesadnovin'],
    textKeywords: ['اقتصاد نوین', 'اقتصادنوین'],
  },
  {
    id: 'shahr',
    name: 'بانک شهر',
    accentColor: '#BE123C',
    defaultUnit: 'rial',
    senderPatterns: ['shahr', 'shahrbank', 'citybank'],
    textKeywords: ['بانک شهر', 'شهرنت'],
  },
  {
    id: 'ayandeh',
    name: 'بانک آینده',
    accentColor: '#854D0E',
    defaultUnit: 'rial',
    senderPatterns: ['ayandeh', 'ba24', 'abplus', 'abank', 'kiloo'],
    textKeywords: ['بانک آینده', 'آینده', 'آبانک'],
  },
  {
    id: 'sina',
    name: 'بانک سینا',
    accentColor: '#0D9488',
    defaultUnit: 'rial',
    senderPatterns: ['sina', 'sinabank'],
    textKeywords: ['بانک سینا', 'سینا'],
  },
  {
    id: 'sarmayeh',
    name: 'بانک سرمایه',
    accentColor: '#475569',
    defaultUnit: 'rial',
    senderPatterns: ['sarmayeh', 'sarmaye'],
    textKeywords: ['بانک سرمایه'],
  },
  {
    id: 'karafarin',
    name: 'بانک کارآفرین',
    accentColor: '#047857',
    defaultUnit: 'rial',
    senderPatterns: ['karafarin'],
    textKeywords: ['بانک کارآفرین', 'کارآفرین'],
  },
  {
    id: 'dey',
    name: 'بانک دی',
    accentColor: '#0E7490',
    defaultUnit: 'rial',
    senderPatterns: ['dey', 'daybank', 'bankdey', 'day24'],
    textKeywords: ['بانک دی'],
  },
  {
    id: 'postbank',
    name: 'پست بانک ایران',
    accentColor: '#166534',
    defaultUnit: 'rial',
    senderPatterns: ['postbank', 'post'],
    textKeywords: ['پست بانک', 'پست‌بانک'],
  },
  {
    id: 'resalat',
    name: 'بانک قرض‌الحسنه رسالت',
    accentColor: '#0284C7',
    defaultUnit: 'rial',
    senderPatterns: ['resalat', 'rqbank', 'mresalat'],
    textKeywords: ['بانک رسالت', 'قرض الحسنه رسالت', 'قرض‌الحسنه رسالت', 'رسالت'],
  },
  {
    id: 'mehr',
    name: 'بانک قرض‌الحسنه مهر ایران',
    accentColor: '#059669',
    defaultUnit: 'rial',
    senderPatterns: ['mehriran', 'qmb', 'mehrbank'],
    textKeywords: ['مهر ایران', 'مهرایران', 'قرض الحسنه مهر', 'کیوبانک'],
  },
];

export interface ParsedSmsResult {
  matchedRule: SmsSenderRule | null;
  bankId: string | null;
  sender: string;
  type: TransactionType;
  amountToman: number;
  balanceToman?: number;
  detectedUnit: 'rial' | 'toman';
  rawText: string;
  dateIso: string;
  confidence: 'high' | 'medium' | 'low';
  reason?: string;
  isPersonal: boolean;
  detectedBankCatalog: IranianBankCatalogEntry | null;
  detectedBy?: 'sender' | 'text' | 'rule';
  extractedAccountNumber: string;
  isAccountIgnored: boolean;
}

export interface RawInboxSmsItem {
  sender: string;
  body: string;
  date?: number;
}

export interface DiscoveredAccountItem {
  accountNumber: string;
  monitored: boolean;
  messageCount: number;
  sampleBalanceToman?: number;
}

export interface DiscoveredSenderBankGroup {
  key: string;
  senderIdentifier: string;
  detectedBankName: string;
  accentColor: string;
  detectedUnit: 'rial' | 'toman';
  matchedBy: 'sender' | 'text';
  suggestedBankId: string;
  accounts: DiscoveredAccountItem[];
  messages: Array<{
    sender: string;
    body: string;
    dateIso: string;
    parsed: ParsedSmsResult;
  }>;
}

const DEPOSIT_KEYWORDS = [
  'واریز',
  'به حسابت',
  'به حساب شما',
  'به کارتت',
  'انتقال به حسابت',
  'انتقال به حساب شما',
  'انتقال به کارت شما',
  'سود',
  'افزایش',
  'برگشت',
  'دریافت',
  'نشست',
  'بستانکار',
  'credit',
  '+',
];

const WITHDRAWAL_KEYWORDS = [
  'برداشت',
  'از حسابت',
  'از حساب شما',
  'از کارتت',
  'خرید',
  'انتقال از',
  'کسر',
  'پرداخت',
  'کارت به کارت',
  'بدهکار',
  'قبض',
  'debit',
  '-',
];

const NON_TRANSACTION_SMS_KEYWORDS = [
  'رمز پویا',
  'رمزپویا',
  'رمز دوم',
  'رمزدوم',
  'رمز یکبار',
  'رمز یک بار',
  'یکبار مصرف',
  'یک بار مصرف',
  'یکبارمصرف',
  'رمز انتقال',
  'رمز جابجایی',
  'رمز جابه جایی',
  'رمز تراکنش',
  'رمز خرید',
  'رمز کارت',
  'رمز ورود',
  'رمز عبور',
  'رمز ثابت',
  'رمز شما',
  'درخواست رمز',
  'صدور رمز',
  'تغییر رمز',
  'کد تایید',
  'کد تائید',
  'کد تاییدیه',
  'کد ارسالی',
  'کد ورود',
  'کد فعالسازی',
  'کد فعال سازی',
  'کد امنیتی',
  'کد احراز',
  'کد اعتبارسنجی',
  'کد انتقال',
  'کد جابجایی',
  'کد جابه جایی',
  'کد تراکنش',
  'کد یکبار',
  'کد یک بار',
  'کد شناسایی',
  'کد دوعاملی',
  'کد دو عاملی',
  'کد دو مرحله',
  'کد شما',
  'مدت اعتبار',
  'ثانیه معتبر',
  'دقیقه معتبر',
  'معتبر است',
  'محرمانه',
  'در اختیار دیگران',
  'در اختیار کسی',
  'به کسی ندهید',
  'cvv2',
  'ناموفق',
  'عدم موفقیت',
  'موفق نبود',
  'موجودی کافی نیست',
  'تراکنش لغو',
  'لغو شد',
  'ورود موفق',
  'ورود به سامانه',
  'جشنواره',
  'قرعه کشی',
  'بدون ضامن',
];

export function normalizeArabicLetters(text: string): string {
  return toEnglishDigits(text)
    .replace(/[\u00A0\u2000-\u200A\u202F]/g, ' ')
    .replace(/[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u064B-\u065F\u0670]/g, '')
    .replace(/[\u064A\u0649\u0626]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/[\u0623\u0625\u0671]/g, 'ا')
    .replace(/\u0624/g, 'و')
    .replace(/[\u0629\u06C0]/g, 'ه');
}

export function isNonTransactionalBankSms(text: string): boolean {
  const norm = normalizeArabicLetters(text).replace(/[ \t]+/g, ' ').toLowerCase();
  if (/\b(?:otp|pin|passcode|verification\s*code)\b/i.test(norm)) return true;

  // Strip safe receipt tracking/terminal codes so "کد پیگیری: 123456" is NOT flagged as an OTP
  const strippedReceiptCodes = norm.replace(
    /کد\s*(?:پیگیری|رهگیری|ارجاع|شعبه|ملی|پایانه|پذیرنده|ترمینال|پستی|مرجع)\s*[:：\-]?\s*\d*/g,
    ' '
  );

  if (NON_TRANSACTION_SMS_KEYWORDS.some((kw) => strippedReceiptCodes.includes(normalizeArabicLetters(kw)))) {
    return true;
  }

  // Catch OTP / card-to-card dynamic password patterns like "رمز 08194", "رمز:08194", "رمز\n08194", "رمز08194"
  if (
    /(?:^|[\s\n:：\-=.,،؛])رمز(?:[\s\n]+[^\s\n]{1,20}){0,4}[\s\n:：\-=]*\d{4,12}(?!\d)/.test(
      strippedReceiptCodes
    )
  ) {
    return true;
  }
  if (/(?:^|[\s\n:：\-=.,،؛])رمز\d{4,12}(?!\d)/.test(strippedReceiptCodes)) {
    return true;
  }

  // Reject any message containing standalone "رمز" unless it's clearly a settled receipt with balance/confirmation and not an outgoing transfer OTP
  if (/(?:^|[\s\n:：\-=.,،؛])رمز(?:$|[\s\n:：\-=.,،؛])/.test(strippedReceiptCodes)) {
    const hasSettlementConfirmation = /(?:مانده|موجودی|واریز\s*شد|برداشت\s*شد|بستانکار|بدهکار)/.test(
      strippedReceiptCodes
    );
    if (!hasSettlementConfirmation || /انتقال\s*به|کارت\s*به\s*کارت/.test(strippedReceiptCodes)) {
      return true;
    }
  }

  if (/(?:^|[\s\n:：\-=])کد(?:\s+\S+){0,2}\s*[:：\-=]\s*\d{4,12}(?!\d)/.test(strippedReceiptCodes)) {
    return true;
  }
  if (
    /(?:^|[\s\n])کد\s*(?:تایید|تائید|ارسالی|ورود|امنیتی|انتقال|جابجایی|جابه\s*جایی|یک\s*بار|پویا|دوم|کارت)/.test(
      strippedReceiptCodes
    )
  ) {
    return true;
  }

  // Filter organizational/ERP payment-order notifications (e.g. "دستور پرداخت جدید", "درخواست‌کننده: ...", "ذینفع: ...")
  // unless the text clearly includes a real bank settlement line (مانده / موجودی / واریز: / برداشت:)
  const isOrgPaymentOrder =
    /(?:دستور\s*پرداخت|درخواست\s*پرداخت|درخواست\s*کننده|درخواست‌کننده|فرم\s*درخواست|تایید\s*پرداخت|ذینفع\s*[:：])/.test(
      strippedReceiptCodes
    );
  if (isOrgPaymentOrder) {
    const hasRealBankSettlement =
      /(?:مانده|موجودی|واریز\s*[:：]|برداشت\s*[:：]|واریز\s*شد|برداشت\s*شد|بستانکار|بدهکار)/.test(
        strippedReceiptCodes
      );
    if (!hasRealBankSettlement) {
      return true;
    }
  }

  return false;
}

function normalizeForIgnoreMatch(text: string): string {
  return normalizeArabicLetters(text).replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function matchesIgnoredSmsRule(
  rawText: string,
  sender: string,
  ignoredRules?: IgnoredSmsRule[]
): IgnoredSmsRule | null {
  if (!ignoredRules?.length) return null;
  const normText = normalizeForIgnoreMatch(rawText);
  const normSender = normalizeForIgnoreMatch(sender);

  for (const rule of ignoredRules) {
    const pat = normalizeForIgnoreMatch(rule.pattern);
    if (!pat || pat.length < 2) continue;
    if (rule.target === 'sender') {
      if (normSender && normSender.includes(pat)) return rule;
    } else if (rule.target === 'text') {
      if (normText && normText.includes(pat)) return rule;
    } else {
      if ((normSender && normSender.includes(pat)) || (normText && normText.includes(pat))) {
        return rule;
      }
    }
  }
  return null;
}

export function suggestIgnorePatterns(
  sender: string,
  rawText: string
): { senderPattern: string; textPattern: string } {
  // Remove emojis, trailing #1234 order numbers, and extra whitespace from sender
  const cleanSender = normalizeArabicLetters(sender || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/#\s*\d+/g, '')
    .replace(/\b\d{3,}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const normText = normalizeArabicLetters(rawText || '').replace(/\u200c/g, ' ').trim();
  let textPattern = '';

  if (normText.includes('درخواست کننده')) {
    textPattern = 'درخواست کننده';
  } else if (normText.includes('دستور پرداخت')) {
    textPattern = 'دستور پرداخت';
  } else if (normText.includes('ذینفع:')) {
    textPattern = 'ذینفع:';
  } else if (normText.includes('|')) {
    const firstPart = normText.split('|')[0]?.trim() || '';
    const colonIdx = firstPart.indexOf(':');
    textPattern = colonIdx > 0 && colonIdx <= 24 ? firstPart.slice(0, colonIdx + 1).trim() : firstPart.slice(0, 28).trim();
  } else {
    const firstLine = normText.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length >= 3) || '';
    textPattern = firstLine.replace(/\d[\d,٬./\-:]*/g, '').replace(/\s+/g, ' ').trim().slice(0, 28);
  }

  return {
    senderPattern: cleanSender.slice(0, 40),
    textPattern: textPattern.slice(0, 40),
  };
}

const BANK_TRANSACTION_KEYWORDS = [
  'واریز',
  'برداشت',
  'موجودی',
  'مانده',
  'حساب',
  'کارت',
  'خرید',
  'انتقال',
  'ریال',
  'تومان',
  'تراکنش',
  'مبلغ',
  'بستانکار',
  'بدهکار',
  'پایا',
  'ساتنا',
  'شبا',
  'سپرده',
  'قسط',
  'سود',
  'دریافت',
  'پرداخت',
  'کسر',
  'نشست',
  'تومانی',
  'ریالی',
];

export function normalizeAccountToken(acc: string): string {
  return toEnglishDigits(acc)
    .replace(/[\s*\-_.#:/\\]+/g, '')
    .replace(/^0+/, '')
    .trim()
    .toLowerCase();
}

/**
 * Strictly identifies personal mobile numbers (09xxxxxxxxx, +989xxxxxxxxx, 989xxxxxxxxx, 00989...)
 * so personal SMS messages are never suggested or imported as bank alerts.
 */
export function isPersonalSender(sender: string): boolean {
  const clean = toEnglishDigits(sender).replace(/[\s\-()]+/g, '').trim();
  if (!clean) return false;
  if (/^(?:\+?98|0098)?(?:3000|2000|1000|5000)\d{4,}$/.test(clean)) return false;
  if (/^(?:\+?98|0098|0)?9\d{9}$/.test(clean)) return true;
  // Also catch landline personal/business numbers like 021xxxxxxx if 10-11 digits starting with 0
  if (/^(?:\+?98|0098)?0\d{9,10}$/.test(clean) && !clean.startsWith('983000') && !clean.startsWith('982000') && !clean.startsWith('981000')) {
    return true;
  }
  return false;
}

export function hasBankTransactionContent(text: string): boolean {
  const norm = normalizeArabicLetters(text).toLowerCase();
  const keywordHits = BANK_TRANSACTION_KEYWORDS.filter((kw) => norm.includes(kw)).length;
  const hasMoneyNumber = /\d[\d,٬.]{2,}/.test(norm);
  return keywordHits >= 2 && hasMoneyNumber;
}

export function detectBankFromSenderAndText(
  sender: string,
  text: string
): { bank: IranianBankCatalogEntry; by: 'sender' | 'text' } | null {
  const normSender = toEnglishDigits(sender).trim().toLowerCase();
  const compactSender = normSender.replace(/[^a-z0-9]/g, '');

  if (normSender && !isPersonalSender(normSender)) {
    for (const bank of IRANIAN_BANKS_CATALOG) {
      for (const pat of bank.senderPatterns) {
        const cleanPat = pat.toLowerCase();
        if (normSender.includes(cleanPat) || compactSender.includes(cleanPat.replace(/[^a-z0-9]/g, ''))) {
          return { bank, by: 'sender' };
        }
      }
    }
  }

  const normText = normalizeArabicLetters(text).toLowerCase();
  for (const bank of IRANIAN_BANKS_CATALOG) {
    if (bank.textKeywords.some((kw) => normText.includes(normalizeArabicLetters(kw).toLowerCase()))) {
      return { bank, by: 'text' };
    }
  }

  return null;
}

export function extractAccountNumberFromSms(text: string): string {
  const norm = normalizeArabicLetters(text);

  // 1. IBAN (Sheba) check
  const shebaMatch = norm.match(/\b(IR\d{2}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{2,4})\b/i);
  if (shebaMatch?.[1]) {
    return shebaMatch[1].replace(/\s+/g, '');
  }

  // 2. Explicit labeled patterns: حساب / سپرده / کارت / شبا
  const labeledPatterns: RegExp[] = [
    /(?:شماره\s*)?(?:حساب|سپرده|کارت|شبا)\s*(?:شما)?\s*[:：\-]?\s*([*\d][*\d.\-/\s]{3,26}\d)/i,
    /(?:از|به)\s*(?:حساب|سپرده|کارت)\s*[:：\-]?\s*([*\d][*\d.\-/\s]{3,26}\d)/i,
    /(?:حساب|سپرده)\s+(\*[0-9]{2,8}|[0-9]{2,6}[-./][0-9]{2,10}(?:[-./][0-9]{1,6})?|[0-9]{4,19})/i,
    /(?:کارت|شماره\s*کارت)\s*[:：\-]?\s*(\*[0-9]{4}|[0-9]{4}[-*\s]{1,12}[0-9]{4})/i,
  ];

  for (const rx of labeledPatterns) {
    const match = norm.match(rx);
    if (match?.[1]) {
      const candidate = match[1].replace(/\s+/g, '').replace(/\.+$/, '');
      const digitsOnly = candidate.replace(/\D/g, '');
      if (digitsOnly.length >= 4 && digitsOnly.length <= 19) {
        return candidate;
      }
    }
  }

  // 3. 16-digit card number format
  const cardMatch = norm.match(/\b(\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4})\b/);
  if (cardMatch?.[1]) {
    return cardMatch[1].replace(/\s+/g, '');
  }

  // 4. Hyphenated/dotted bank account format like 101-800-45123-1
  const structuredMatch = norm.match(/\b(\d{2,5}[-./]\d{2,8}(?:[-./]\d{1,6})+)\b/);
  if (structuredMatch?.[1]) {
    const candidate = structuredMatch[1];
    if (!/^(?:13|14)\d{2}[-./]\d{1,2}[-./]\d{1,2}$/.test(candidate)) {
      return candidate;
    }
  }

  // 5. Masked *1234 or **1234
  const maskedMatch = norm.match(/(\*{1,4}\d{3,6})/);
  if (maskedMatch?.[1]) {
    return maskedMatch[1];
  }

  return '';
}

export function isBankAccountMonitored(
  bank: BankAccount | null | undefined,
  rule: SmsSenderRule | null | undefined,
  accountNumber: string
): boolean {
  if (bank && bank.monitored === false) return false;
  if (!accountNumber) return true;

  const targetNorm = normalizeAccountToken(accountNumber);
  if (!targetNorm) return true;

  if (rule?.ignoredAccounts?.length) {
    const isIgnoredInRule = rule.ignoredAccounts.some((acc) => {
      const n = normalizeAccountToken(acc);
      return n === targetNorm || (n.length >= 4 && targetNorm.endsWith(n)) || (targetNorm.length >= 4 && n.endsWith(targetNorm));
    });
    if (isIgnoredInRule) return false;
  }

  if (bank?.subAccounts?.length) {
    const sub = bank.subAccounts.find((s) => {
      const n = normalizeAccountToken(s.accountNumber);
      return n === targetNorm || (n.length >= 4 && targetNorm.endsWith(n)) || (targetNorm.length >= 4 && n.endsWith(targetNorm));
    });
    if (sub && sub.monitored === false) return false;
  }

  return true;
}

export function matchSenderRule(sender: string, rules: SmsSenderRule[]): SmsSenderRule | null {
  const normalizedSender = toEnglishDigits(sender).trim().toLowerCase();
  if (!normalizedSender) return null;

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const rawIdentifiers = toEnglishDigits(rule.senderIdentifier)
      .split(/[,،;\n|]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    for (const ruleId of rawIdentifiers) {
      if (rule.matchMode === 'exact') {
        if (normalizedSender === ruleId) return rule;
      } else {
        if (normalizedSender.includes(ruleId) || ruleId.includes(normalizedSender)) {
          return rule;
        }
      }
    }
  }
  return null;
}

function guessBankFromText(
  text: string,
  banks: BankAccount[],
  catalogMatch: IranianBankCatalogEntry | null
): BankAccount | null {
  const norm = toEnglishDigits(text).toLowerCase();
  for (const bank of banks) {
    if (bank.isCash) continue;
    const shortName = bank.name.replace('بانک', '').trim().toLowerCase();
    if (norm.includes(bank.name.toLowerCase()) || (shortName.length >= 2 && norm.includes(shortName))) {
      return bank;
    }
    if (bank.cardLast4 && norm.includes(bank.cardLast4)) {
      return bank;
    }
    if (bank.accountNumber && norm.includes(toEnglishDigits(bank.accountNumber))) {
      return bank;
    }
  }
  if (catalogMatch) {
    const shortCat = catalogMatch.name.replace('بانک', '').trim().toLowerCase();
    for (const bank of banks) {
      if (bank.isCash) continue;
      const bName = bank.name.toLowerCase();
      if (bName.includes(shortCat) || catalogMatch.textKeywords.some((kw) => bName.includes(kw.toLowerCase()))) {
        return bank;
      }
    }
  }
  return null;
}

function stripNonAmountTokens(line: string): string {
  return toEnglishDigits(line)
    .replace(/\b(?:13|14)\d{2}[/-]\d{1,2}[/-]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\bIR\d{22,26}\b/gi, ' ')
    .replace(/\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g, ' ')
    .replace(/(?:شماره\s*)?(?:حساب|سپرده|کارت|شبا)\s*(?:شما)?\s*[:：\-]?\s*[*\d][*\d.\-/\s]{2,26}\d/gi, ' ')
    .replace(/\*{1,4}\d{3,6}/g, ' ')
    .replace(/(?:شماره\s*)?(?:پیگیری|ارجاع|مرجع|شناسه|رمز(?:\s*پویا|\s*دوم)?|کد\s*(?:تایید|امنیتی|پیگیری|رهگیری)?)\s*[:：\-]?\s*\d+/gi, ' ');
}

function extractNumericTokens(line: string): number[] {
  const normalized = stripNonAmountTokens(line);
  const matches = normalized.match(/\d[\d,٬.]{2,}/g) || [];
  return matches
    .map((m) => Number(m.replace(/[,٬.]/g, '')))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function stripChannelAndMetaForTypeScan(text: string): string {
  return normalizeArabicLetters(text)
    .toLowerCase()
    .replace(/(?:^|\s)از\s*طریق\s*[:：\-]?[^\n]*/g, ' ')
    .replace(/پرداخت\s*لحظه\s*ای|درگاه\s*پرداخت|پرداخت\s*یار|پرداخت\s*الکترونیک|سامانه\s*پل|شاپرک|پرداخت\s*خودکار/g, ' ')
    .replace(/\b(?:13|14)\d{2}[/-]\d{1,2}[/-]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\bIR\d{22,26}\b/gi, ' ')
    .replace(/\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g, ' ')
    .replace(/((?:شماره\s*)?(?:حساب|سپرده|کارت|شبا)\s*(?:شما)?)\s*[:：\-]?\s*[*\d][*\d.\-/\s]{2,26}\d/gi, '$1 ')
    .replace(/\b\d{2,6}[-./]\d{2,10}(?:[-./]\d{1,6})+\b/g, ' ');
}

const EXPLICIT_DEPOSIT_LINE_RX =
  /^(?:\*|•|·|\-|–|\s)*(?:واریز(?:\s*به\s*(?:حساب|سپرده|کارت)(?:ت|\s*شما)?)?|بستانکار|افزایش\s*موجودی|انتقال\s*به\s*(?:حساب|کارت)(?:ت|\s*شما)|دریافت\s*(?:وجه|مبلغ)?)(?:\s*[:：\-=]|(?:\s+\d)|\s*$)/;
const EXPLICIT_WITHDRAWAL_LINE_RX =
  /^(?:\*|•|·|\-|–|\s)*(?:برداشت(?:\s*از\s*(?:حساب|سپرده|کارت)(?:ت|\s*شما)?)?|بدهکار|کاهش\s*موجودی|خرید(?:\s*از)?|انتقال\s*از\s*(?:حساب|سپرده|کارت)(?:ت|\s*شما)?|کسر(?:\s*از\s*حساب)?|پرداخت\s*(?:قبض|قسط|کارمزد)?)(?:\s*[:：\-=]|(?:\s+\d)|\s*$)/;

const EXPLICIT_DEPOSIT_INLINE_RX =
  /(?:(?:^|[\s:：\-])(?:واریز|بستانکار|افزایش\s*موجودی)\s*[:：]|(?:به\s*(?:حساب|کارت)(?:ت|\s*شما)\s*(?:واریز|منتقل|نشست))|واریز\s*شد|بستانکار\s*شد|افزایش\s*یافت)/;
const EXPLICIT_WITHDRAWAL_INLINE_RX =
  /(?:(?:^|[\s:：\-])(?:برداشت|بدهکار|کاهش\s*موجودی|خرید)\s*[:：]|(?:از\s*(?:حساب|کارت)(?:ت|\s*شما)\s*(?:برداشت|کسر|منتقل))|برداشت\s*شد|بدهکار\s*شد|کاهش\s*یافت)/;

export function detectExplicitSmsType(rawText: string): TransactionType | null {
  const cleanText = normalizeArabicLetters(rawText).trim();
  if (!cleanText) return null;
  const lines = cleanText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  let explicitDeposit = false;
  let explicitWithdrawal = false;

  for (const rawLine of lines) {
    if (rawLine.includes('مانده') || rawLine.includes('موجودی')) continue;
    const line = stripChannelAndMetaForTypeScan(rawLine).trim();
    if (!line) continue;

    if (EXPLICIT_DEPOSIT_LINE_RX.test(line) || EXPLICIT_DEPOSIT_INLINE_RX.test(line)) {
      explicitDeposit = true;
    }
    if (EXPLICIT_WITHDRAWAL_LINE_RX.test(line) || EXPLICIT_WITHDRAWAL_INLINE_RX.test(line)) {
      explicitWithdrawal = true;
    }
  }

  if (explicitDeposit && !explicitWithdrawal) return 'deposit';
  if (explicitWithdrawal && !explicitDeposit) return 'withdrawal';
  return null;
}

export interface BankAccountChoice {
  accountNumber: string;
  label?: string;
  monitored: boolean;
}

export function getBankDistinctAccounts(bank: BankAccount | null | undefined): BankAccountChoice[] {
  if (!bank) return [];
  const seen = new Set<string>();
  const result: BankAccountChoice[] = [];

  const pushAccount = (rawNumber: string | undefined, label?: string, monitored = true) => {
    const clean = (rawNumber || '').trim();
    if (!clean) return;
    const key = normalizeAccountToken(clean) || clean;
    if (seen.has(key)) return;
    seen.add(key);
    result.push({ accountNumber: clean, label: label?.trim() || undefined, monitored });
  };

  if (bank.subAccounts?.length) {
    for (const sub of bank.subAccounts) {
      pushAccount(sub.accountNumber, sub.label, sub.monitored !== false);
    }
  }
  pushAccount(bank.accountNumber, undefined, bank.monitored !== false);

  return result;
}

export function parseBankSms(
  rawText: string,
  sender: string,
  rules: SmsSenderRule[],
  banks: BankAccount[],
  ignoredRules?: IgnoredSmsRule[]
): ParsedSmsResult {
  const cleanSender = normalizeArabicLetters(sender).trim();
  const cleanText = normalizeArabicLetters(rawText).trim();
  const matchedIgnoreRule = matchesIgnoredSmsRule(rawText, sender, ignoredRules);
  const senderIsPersonal = isPersonalSender(cleanSender);
  const nonTransactional = Boolean(matchedIgnoreRule) || isNonTransactionalBankSms(cleanText);
  const matchedRule = senderIsPersonal || matchedIgnoreRule ? null : matchSenderRule(cleanSender, rules);
  const catalogDetection =
    senderIsPersonal || matchedIgnoreRule
      ? null
      : detectBankFromSenderAndText(cleanSender, cleanText);

  const isBankContent = hasBankTransactionContent(cleanText);
  const isPersonal =
    senderIsPersonal ||
    nonTransactional ||
    (!matchedRule && !catalogDetection && !isBankContent);

  const extractedAccountNumber = isPersonal ? '' : extractAccountNumberFromSms(cleanText);

  const guessedBank = matchedRule
    ? banks.find((b) => b.id === matchedRule.bankId) || null
    : isPersonal
    ? null
    : guessBankFromText(cleanText, banks, catalogDetection?.bank || null);

  // Also check if extracted account number explicitly belongs to one of user's banks subAccounts
  const bankBySubAccount =
    !guessedBank && extractedAccountNumber
      ? banks.find((b) =>
          (b.subAccounts || []).some(
            (s) =>
              normalizeAccountToken(s.accountNumber) ===
              normalizeAccountToken(extractedAccountNumber)
          )
        ) || null
      : null;

  const resolvedBank = guessedBank || bankBySubAccount;
  const isAccountIgnored =
    !isPersonal && !isBankAccountMonitored(resolvedBank, matchedRule, extractedAccountNumber);

  // Detect type (prefer explicit labeled headers & custom user rule keywords, ignore channel phrases like پرداخت لحظه ای)
  let type: TransactionType = 'withdrawal';
  const lines = cleanText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const customDeposits = (matchedRule?.depositKeywords || []).map((k) => normalizeArabicLetters(k).toLowerCase().trim()).filter(Boolean);
  const customWithdrawals = (matchedRule?.withdrawalKeywords || []).map((k) => normalizeArabicLetters(k).toLowerCase().trim()).filter(Boolean);

  let foundCustomDeposit = false;
  let foundCustomWithdrawal = false;
  let foundDeposit = false;
  let foundWithdrawal = false;
  let foundPlusAmount = false;
  let foundMinusAmount = false;

  const safeDepositKws = DEPOSIT_KEYWORDS.filter((kw) => kw !== '+');
  const safeWithdrawalKws = WITHDRAWAL_KEYWORDS.filter((kw) => kw !== '-' && kw !== 'کارت به کارت');

  for (const line of lines) {
    if (line.includes('مانده') || line.includes('موجودی')) continue;
    const sanitized = stripChannelAndMetaForTypeScan(line).trim();
    if (!sanitized) continue;

    if (customDeposits.some((kw) => sanitized.includes(kw))) foundCustomDeposit = true;
    if (customWithdrawals.some((kw) => sanitized.includes(kw))) foundCustomWithdrawal = true;
    if (safeDepositKws.some((kw) => sanitized.includes(kw))) foundDeposit = true;
    if (safeWithdrawalKws.some((kw) => sanitized.includes(kw))) foundWithdrawal = true;

    const amountSanitized = stripNonAmountTokens(sanitized);
    if (/\+\s*\d[\d,٬.]{2,}|\d[\d,٬.]{2,}\s*\+/.test(amountSanitized)) {
      foundPlusAmount = true;
    }
    if (/-\s*\d[\d,٬.]{2,}|\d[\d,٬.]{2,}\s*-/.test(amountSanitized)) {
      foundMinusAmount = true;
    }
  }

  const explicitType = detectExplicitSmsType(cleanText);
  if (foundCustomDeposit && !foundCustomWithdrawal) {
    type = 'deposit';
  } else if (foundCustomWithdrawal && !foundCustomDeposit) {
    type = 'withdrawal';
  } else if (explicitType) {
    type = explicitType;
  } else if (foundDeposit && !foundWithdrawal) {
    type = 'deposit';
  } else if (foundWithdrawal && !foundDeposit) {
    type = 'withdrawal';
  } else if (foundPlusAmount && !foundMinusAmount) {
    type = 'deposit';
  } else if (foundMinusAmount && !foundPlusAmount) {
    type = 'withdrawal';
  } else if (foundDeposit && foundWithdrawal && foundPlusAmount) {
    type = 'deposit';
  }

  // Detect unit
  let detectedUnit: 'rial' | 'toman' =
    matchedRule?.smsUnit || resolvedBank?.smsUnit || catalogDetection?.bank.defaultUnit || 'rial';
  if (cleanText.includes('تومان') || cleanText.includes('تومانی')) {
    detectedUnit = 'toman';
  } else if (
    cleanText.includes('ریال') ||
    cleanText.includes('ريال') ||
    cleanText.includes('ریالی')
  ) {
    detectedUnit = 'rial';
  }

  // Extract amount & balance (skip non-transactional messages, OTPs, and account/tracking numbers)
  let rawAmount = 0;
  let rawBalance: number | undefined;
  const normAccountDigits = extractedAccountNumber.replace(/\D/g, '').replace(/^0+/, '');

  if (!isPersonal && !nonTransactional) {
    for (const line of lines) {
      const nums = extractNumericTokens(line).filter(
        (n) => !normAccountDigits || String(n).replace(/^0+/, '') !== normAccountDigits
      );
      if (nums.length === 0) continue;

      if (line.includes('مانده') || line.includes('موجودی')) {
        rawBalance = nums[nums.length - 1];
        continue;
      }

      if (
        line.includes('مبلغ') ||
        line.includes('واریز') ||
        line.includes('برداشت') ||
        line.includes('خرید') ||
        line.includes('انتقال') ||
        line.includes('پرداخت') ||
        line.includes('دریافت') ||
        line.includes('کسر') ||
        line.includes('تومان') ||
        line.includes('ریال') ||
        line.includes('+') ||
        line.includes('-') ||
        customDeposits.some((kw) => line.toLowerCase().includes(kw)) ||
        customWithdrawals.some((kw) => line.toLowerCase().includes(kw))
      ) {
        if (rawAmount === 0) {
          const candidates = nums.filter((n) => n >= 1000);
          if (candidates.length > 0) {
            rawAmount = candidates[0];
          }
        }
      }
    }

    if (rawAmount === 0 && (foundDeposit || foundWithdrawal || cleanText.includes('مبلغ'))) {
      const allNums = extractNumericTokens(cleanText).filter(
        (n) => n >= 1000 && n !== rawBalance && (!normAccountDigits || String(n) !== normAccountDigits)
      );
      if (allNums.length > 0) {
        rawAmount = allNums[0];
      }
    }
  }

  const amountToman = detectedUnit === 'rial' ? Math.round(rawAmount / 10) : Math.round(rawAmount);
  const balanceToman =
    rawBalance !== undefined
      ? detectedUnit === 'rial'
        ? Math.round(rawBalance / 10)
        : Math.round(rawBalance)
      : undefined;

  const bankId = matchedRule?.bankId || resolvedBank?.id || null;
  const confidence = isPersonal
    ? 'low'
    : matchedRule && amountToman > 0
    ? 'high'
    : (bankId || catalogDetection) && amountToman > 0
    ? 'medium'
    : 'low';

  const detectedBy: ParsedSmsResult['detectedBy'] = matchedRule
    ? 'rule'
    : catalogDetection?.by;

  let reason: string | undefined;
  if (matchedIgnoreRule) {
    reason = `طبق قانون نادیده‌گیری «${matchedIgnoreRule.pattern}» فیلتر شد`;
  } else if (isPersonal) {
    reason = 'پیامک شماره شخصی یا غیربانکی است و پیشنهاد نمی‌شود';
  } else if (isAccountIgnored) {
    reason = `شماره حساب ${extractedAccountNumber} در حالت عدم پایش قرار دارد`;
  } else if (!matchedRule && cleanSender) {
    reason = 'فرستنده در لیست ارسال‌کننده‌های مجاز نیست';
  }

  return {
    matchedRule,
    bankId,
    sender: cleanSender || 'نامشخص',
    type,
    amountToman,
    balanceToman,
    detectedUnit,
    rawText: rawText.trim(),
    dateIso: getTodayIsoLocal(),
    confidence,
    reason,
    isPersonal,
    detectedBankCatalog: catalogDetection?.bank || null,
    detectedBy,
    extractedAccountNumber,
    isAccountIgnored,
  };
}

function msToIsoLocal(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) return getTodayIsoLocal();
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

/**
 * Scans a batch of SMS inbox messages, strictly drops personal phone numbers and non-bank texts,
 * groups by bank + sender headcode, detects all account numbers per bank, and preserves existing monitoring state.
 */
export function discoverBanksAndAccountsFromSmsList(
  messages: RawInboxSmsItem[],
  banks: BankAccount[],
  rules: SmsSenderRule[],
  appInstallTimestamp?: number
): {
  groups: DiscoveredSenderBankGroup[];
  bankMessagesCount: number;
  rejectedPersonalCount: number;
} {
  let bankMessagesCount = 0;
  let rejectedPersonalCount = 0;

  const groupMap = new Map<
    string,
    {
      senderIdentifier: string;
      detectedBankName: string;
      accentColor: string;
      detectedUnit: 'rial' | 'toman';
      matchedBy: 'sender' | 'text';
      suggestedBankId: string;
      accountsMap: Map<
        string,
        {
          accountNumber: string;
          monitored: boolean;
          messageCount: number;
          sampleBalanceToman?: number;
        }
      >;
      messages: Array<{
        sender: string;
        body: string;
        dateIso: string;
        parsed: ParsedSmsResult;
      }>;
    }
  >();

  for (const item of messages) {
    const sender = (item.sender || '').trim();
    const body = (item.body || '').trim();
    if (!body) continue;
    if (appInstallTimestamp && item.date && item.date < appInstallTimestamp) {
      continue;
    }

    const parsed = parseBankSms(body, sender, rules, banks);
    if (parsed.isPersonal || parsed.amountToman <= 0) {
      rejectedPersonalCount += 1;
      continue;
    }

    bankMessagesCount += 1;

    const existingBank = parsed.bankId ? banks.find((b) => b.id === parsed.bankId) || null : null;
    const detectedBankName =
      parsed.detectedBankCatalog?.name ||
      existingBank?.name ||
      parsed.matchedRule?.detectedBankName ||
      (sender ? `بانک (${sender})` : 'بانک شناسایی‌شده');
    const accentColor =
      parsed.detectedBankCatalog?.accentColor || existingBank?.accentColor || '#0D9488';
    const senderIdentifier =
      sender || parsed.detectedBankCatalog?.senderPatterns[0] || detectedBankName;
    const groupKey = `${senderIdentifier.toLowerCase()}::${detectedBankName}`;

    if (!groupMap.has(groupKey)) {
      groupMap.set(groupKey, {
        senderIdentifier,
        detectedBankName,
        accentColor,
        detectedUnit: parsed.detectedUnit,
        matchedBy: parsed.detectedBy === 'text' ? 'text' : 'sender',
        suggestedBankId: existingBank?.id || '',
        accountsMap: new Map(),
        messages: [],
      });
    }

    const group = groupMap.get(groupKey)!;
    const dateIso = msToIsoLocal(item.date);
    group.messages.push({
      sender: senderIdentifier,
      body,
      dateIso,
      parsed,
    });

    const accLabel = parsed.extractedAccountNumber || 'حساب اصلی (بدون شماره)';
    const normKey = normalizeAccountToken(accLabel) || accLabel;
    const prevAcc = group.accountsMap.get(normKey);
    const currentlyMonitored = parsed.extractedAccountNumber
      ? isBankAccountMonitored(existingBank, parsed.matchedRule, parsed.extractedAccountNumber)
      : true;

    if (prevAcc) {
      prevAcc.messageCount += 1;
      if (parsed.balanceToman !== undefined && prevAcc.sampleBalanceToman === undefined) {
        prevAcc.sampleBalanceToman = parsed.balanceToman;
      }
    } else {
      group.accountsMap.set(normKey, {
        accountNumber: accLabel,
        monitored: currentlyMonitored,
        messageCount: 1,
        sampleBalanceToman: parsed.balanceToman,
      });
    }
  }

  const groups: DiscoveredSenderBankGroup[] = Array.from(groupMap.entries()).map(([key, g]) => ({
    key,
    senderIdentifier: g.senderIdentifier,
    detectedBankName: g.detectedBankName,
    accentColor: g.accentColor,
    detectedUnit: g.detectedUnit,
    matchedBy: g.matchedBy,
    suggestedBankId: g.suggestedBankId,
    accounts: Array.from(g.accountsMap.values()),
    messages: g.messages,
  }));

  return {
    groups,
    bankMessagesCount,
    rejectedPersonalCount,
  };
}

export interface SmsPatternSuggestion {
  bankName: string;
  senderIdentifier: string;
  accountNumber: string;
  cardLast4: string;
  smsUnit: 'rial' | 'toman';
  accentColor: string;
  detectedType: TransactionType;
  amountToman: number;
  balanceToman?: number;
  depositKeywordsText: string;
  withdrawalKeywordsText: string;
}

/**
 * Parses a single sample SMS (and optional sender) to give an editable rough guess
 * for bank name, sender headcode, account number, unit, and deposit/withdrawal keywords.
 */
export function extractSmsPatternSuggestion(
  sampleSms: string,
  sampleSender = ''
): SmsPatternSuggestion {
  const parsed = parseBankSms(sampleSms, sampleSender, [], []);
  const normText = normalizeArabicLetters(sampleSms);
  const firstLine = normText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 2 && l.length <= 45) || '';

  const bankName =
    parsed.detectedBankCatalog?.name ||
    (firstLine.includes('بانک') ? firstLine : '') ||
    (sampleSender ? `بانک (${sampleSender.trim()})` : '');

  const senderIdentifier =
    sampleSender.trim() ||
    parsed.detectedBankCatalog?.senderPatterns[0] ||
    '';

  const digits = parsed.extractedAccountNumber.replace(/\D/g, '');
  const cardLast4 = digits.length >= 4 ? digits.slice(-4) : '';

  const sanitizedForKeywords = stripChannelAndMetaForTypeScan(normText);
  const matchedDep = DEPOSIT_KEYWORDS.filter((k) => k !== '+' && sanitizedForKeywords.includes(k));
  const matchedWith = WITHDRAWAL_KEYWORDS.filter(
    (k) => k !== '-' && k !== 'کارت به کارت' && sanitizedForKeywords.includes(k)
  );

  return {
    bankName,
    senderIdentifier,
    accountNumber: parsed.extractedAccountNumber || '',
    cardLast4,
    smsUnit: parsed.detectedUnit,
    accentColor: parsed.detectedBankCatalog?.accentColor || '#0D9488',
    detectedType: parsed.type,
    amountToman: parsed.amountToman,
    balanceToman: parsed.balanceToman,
    depositKeywordsText: (matchedDep.length > 0 ? matchedDep : ['واریز', 'بستانکار', 'افزایش']).join('، '),
    withdrawalKeywordsText: (matchedWith.length > 0 ? matchedWith : ['برداشت', 'خرید', 'انتقال از']).join('، '),
  };
}

export interface SampleSmsTemplate {
  id: string;
  title: string;
  sender: string;
  text: string;
}

export const SAMPLE_BANK_SMS: SampleSmsTemplate[] = [
  {
    id: 's-refah',
    title: 'برداشت حساب رفاه — بانک رفاه',
    sender: 'RefahBank',
    text: 'بانک رفاه کارگران\nبرداشت از حساب: 0104589214002\nمبلغ: 6,500,000 ریال\nمانده: 94,200,000 ریال',
  },
  {
    id: 's1',
    title: 'برداشت خرید کارت — بانک ملت',
    sender: 'BankMellat',
    text: 'بانک ملت\nبرداشت: 4,850,000 ریال\nحساب: *4821\nخرید از پایانه فروش\nمانده: 142,300,000 ریال',
  },
  {
    id: 's2',
    title: 'نوتیف واریز — بلوبانک',
    sender: 'BLUBANK',
    text: 'بلوبانک\nواریز پول\n۱,۲۵۰,۰۰۰ تومان به حسابت واریز شد',
  },
  {
    id: 's3',
    title: 'کارت به کارت خروجی — بانک ملی',
    sender: '9830009494',
    text: 'بانک ملی ایران\nانتقال از حساب *7712\nمبلغ: 3,200,000- ریال\nمانده: 54,100,000 ریال',
  },
  {
    id: 's4',
    title: 'واریز سود یا تسویه — بانک سامان',
    sender: 'SamanBank',
    text: 'بانک سامان\nواریز: 2,400,000 تومان\nحساب *1190\nمانده: 28,900,000 تومان',
  },
];

export const SAMPLE_INBOX_DISCOVERY_MESSAGES: RawInboxSmsItem[] = [
  {
    sender: 'RefahBank',
    body: 'بانک رفاه کارگران\nواریز به حساب: 0104589214002\nمبلغ: 18,500,000 ریال\nمانده: 112,700,000 ریال',
    date: Date.now() - 3600 * 1000 * 2,
  },
  {
    sender: 'RefahBank',
    body: 'بانک رفاه کارگران\nبرداشت از حساب: 0109988776655\nمبلغ: 4,200,000 ریال\nمانده: 45,800,000 ریال',
    date: Date.now() - 3600 * 1000 * 5,
  },
  {
    sender: 'RefahBank',
    body: 'بانک رفاه کارگران\nبرداشت از حساب: 0203344556677\nمبلغ: 9,000,000 ریال\nمانده: 15,000,000 ریال',
    date: Date.now() - 3600 * 1000 * 8,
  },
  {
    sender: 'BankMellat',
    body: 'بانک ملت\nبرداشت: 4,850,000 ریال\nحساب: *4821\nخرید از پایانه فروش\nمانده: 142,300,000 ریال',
    date: Date.now() - 3600 * 1000 * 12,
  },
  {
    sender: '9830009494',
    body: 'بانک ملی ایران\nواریز به حساب *7712\nمبلغ: 25,000,000 ریال\nمانده: 79,100,000 ریال',
    date: Date.now() - 3600 * 1000 * 16,
  },
  {
    sender: '+989123456789',
    body: 'سلام مهندس، مبلغ ۵ میلیون تومان رو برات کارت به کارت کردم لطفاً چک کن.',
    date: Date.now() - 3600 * 1000 * 3,
  },
  {
    sender: '09351112233',
    body: 'شماره حساب من 0104589214002 هست، فردا صبح هماهنگ می‌کنیم.',
    date: Date.now() - 3600 * 1000 * 6,
  },
];
