import type { BankAccount, SmsSenderRule, TransactionType } from '../types';
import { getTodayIsoLocal, toEnglishDigits } from './jalali';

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
}

const DEPOSIT_KEYWORDS = [
  'واریز',
  'انتقال به',
  'سود',
  'افزایش',
  'برگشت',
  'دریافت',
  'بستانکار',
  'credit',
  '+',
];

const WITHDRAWAL_KEYWORDS = [
  'برداشت',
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

export function matchSenderRule(sender: string, rules: SmsSenderRule[]): SmsSenderRule | null {
  const normalizedSender = toEnglishDigits(sender).trim().toLowerCase();
  if (!normalizedSender) return null;

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const ruleId = toEnglishDigits(rule.senderIdentifier).trim().toLowerCase();
    if (!ruleId) continue;
    if (rule.matchMode === 'exact') {
      if (normalizedSender === ruleId) return rule;
    } else {
      if (normalizedSender.includes(ruleId) || ruleId.includes(normalizedSender)) {
        return rule;
      }
    }
  }
  return null;
}

function guessBankFromText(text: string, banks: BankAccount[]): BankAccount | null {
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
  }
  return null;
}

function extractNumericTokens(line: string): number[] {
  const normalized = toEnglishDigits(line);
  const matches = normalized.match(/\d[\d,٬.]{2,}/g) || [];
  return matches
    .map((m) => Number(m.replace(/[,٬.]/g, '')))
    .filter((n) => Number.isFinite(n) && n > 0);
}

export function parseBankSms(
  rawText: string,
  sender: string,
  rules: SmsSenderRule[],
  banks: BankAccount[]
): ParsedSmsResult {
  const cleanText = toEnglishDigits(rawText).trim();
  const matchedRule = matchSenderRule(sender, rules);
  const guessedBank = matchedRule
    ? banks.find((b) => b.id === matchedRule.bankId) || null
    : guessBankFromText(cleanText, banks);

  // Detect type
  let type: TransactionType = 'withdrawal';
  const lines = cleanText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  let foundDeposit = false;
  let foundWithdrawal = false;

  for (const line of lines) {
    if (line.includes('مانده') || line.includes('موجودی')) continue;
    if (DEPOSIT_KEYWORDS.some((kw) => line.toLowerCase().includes(kw))) {
      foundDeposit = true;
    }
    if (WITHDRAWAL_KEYWORDS.some((kw) => line.toLowerCase().includes(kw))) {
      foundWithdrawal = true;
    }
  }

  if (foundDeposit && !foundWithdrawal) {
    type = 'deposit';
  } else if (foundWithdrawal && !foundDeposit) {
    type = 'withdrawal';
  } else if (cleanText.includes('+')) {
    type = 'deposit';
  }

  // Detect unit
  let detectedUnit: 'rial' | 'toman' = matchedRule?.smsUnit || 'rial';
  if (cleanText.includes('تومان')) {
    detectedUnit = 'toman';
  } else if (cleanText.includes('ریال') || cleanText.includes('ريال')) {
    detectedUnit = 'rial';
  }

  // Extract amount & balance
  let rawAmount = 0;
  let rawBalance: number | undefined;

  for (const line of lines) {
    const nums = extractNumericTokens(line);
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
      line.includes('+') ||
      line.includes('-')
    ) {
      if (rawAmount === 0) {
        // Take the largest plausible money number on that line (avoid 4-digit card last digits or short dates)
        const candidates = nums.filter((n) => n >= 1000);
        if (candidates.length > 0) {
          rawAmount = candidates[0];
        }
      }
    }
  }

  if (rawAmount === 0) {
    // Fallback: pick first number >= 1000 that isn't the balance
    const allNums = extractNumericTokens(cleanText).filter((n) => n >= 1000 && n !== rawBalance);
    if (allNums.length > 0) {
      rawAmount = allNums[0];
    }
  }

  const amountToman = detectedUnit === 'rial' ? Math.round(rawAmount / 10) : Math.round(rawAmount);
  const balanceToman =
    rawBalance !== undefined
      ? detectedUnit === 'rial'
        ? Math.round(rawBalance / 10)
        : Math.round(rawBalance)
      : undefined;

  const bankId = matchedRule?.bankId || guessedBank?.id || null;
  const confidence =
    matchedRule && amountToman > 0 ? 'high' : bankId && amountToman > 0 ? 'medium' : 'low';

  return {
    matchedRule,
    bankId,
    sender: sender.trim() || 'نامشخص',
    type,
    amountToman,
    balanceToman,
    detectedUnit,
    rawText: rawText.trim(),
    dateIso: getTodayIsoLocal(),
    confidence,
    reason: !matchedRule && sender.trim() ? 'فرستنده در لیست ارسال‌کننده‌های مجاز نیست' : undefined,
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
    id: 's1',
    title: 'برداشت خرید کارت — بانک ملت',
    sender: 'BankMellat',
    text: 'بانک ملت\nبرداشت: 4,850,000 ریال\nحساب: *4821\nخرید از پایانه فروش\nمانده: 142,300,000 ریال',
  },
  {
    id: 's2',
    title: 'واریز به حساب — بلوبانک',
    sender: 'BLUBANK',
    text: 'بلوبانک\nواریز به حساب شما\nمبلغ: 12,500,000 ریال\nموجودی فعلی: 68,400,000 ریال',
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
