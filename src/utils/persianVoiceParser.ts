import type {
  BankAccount,
  TransactionCategory,
  TransactionScope,
  TransactionType,
} from '../types';
import { toEnglishDigits } from './jalali';

export interface VoiceParseResult {
  amountToman: number;
  type: TransactionType;
  bankId: string;
  categoryId: string;
  scope: TransactionScope;
  note: string;
}

const PERSIAN_NUMBER_WORDS: Record<string, number> = {
  یک: 1,
  یه: 1,
  دو: 2,
  سه: 3,
  چهار: 4,
  پنج: 5,
  شش: 6,
  شیش: 6,
  هفت: 7,
  هشت: 8,
  نه: 9,
  ده: 10,
  یازده: 11,
  دوازده: 12,
  سیزده: 13,
  چهارده: 14,
  پانزده: 15,
  پونزده: 15,
  شانزده: 16,
  هفده: 17,
  هجده: 18,
  نوزده: 19,
  بیست: 20,
  سی: 30,
  چهل: 40,
  پنجاه: 50,
  شصت: 60,
  هفتاد: 70,
  هشتاد: 80,
  نود: 90,
  صد: 100,
  یکصد: 100,
  دویست: 200,
  سیصد: 300,
  چهارصد: 400,
  پانصد: 500,
  پونصد: 500,
  ششصد: 600,
  هفتصد: 700,
  هشتصد: 800,
  نهصد: 900,
};

function parsePersianSpokenAmount(text: string): number {
  const normalized = toEnglishDigits(text)
    .replace(/[,٬]/g, '')
    .replace(/تومان|تومن/g, ' تومان ')
    .replace(/ریال|ريال/g, ' ریال ');

  // 1. Check explicit digits + multiplier (e.g. "450 هزار", "1.5 میلیون", "250000")
  const millionDigit = normalized.match(/(\d+(?:\.\d+)?)\s*(?:میلیون|ملیون|میل)/);
  if (millionDigit) {
    let base = Math.round(parseFloat(millionDigit[1]) * 1_000_000);
    const extraThousand = normalized.match(/(?:میلیون|ملیون|میل)\s*(?:و)?\s*(\d+)\s*(?:هزار|تومن|تومان)?/);
    if (extraThousand) {
      const extra = Number(extraThousand[1]);
      base += extra < 1000 ? extra * 1000 : extra;
    }
    if (normalized.includes('و نیم')) base += 500_000;
    return base;
  }

  const thousandDigit = normalized.match(/(\d+(?:\.\d+)?)\s*هزار/);
  if (thousandDigit) {
    return Math.round(parseFloat(thousandDigit[1]) * 1_000);
  }

  const plainDigit = normalized.match(/\b(\d{3,11})\b/);
  if (plainDigit) {
    const val = Number(plainDigit[1]);
    if (normalized.includes('ریال')) return Math.round(val / 10);
    // In everyday Persian speech, "450 تومن" usually means 450,000 Toman when < 1000
    if (val < 1000 && normalized.includes('تومان')) return val * 1000;
    return val;
  }

  // 2. Parse Persian word numbers (e.g. "دویست و پنجاه هزار", "یک میلیون و نیم")
  const tokens = normalized.split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === 'و') continue;
    if (tok === 'نیم') {
      if (total >= 1_000_000) total += 500_000;
      else if (current > 0) current += 0.5;
      continue;
    }
    if (tok in PERSIAN_NUMBER_WORDS) {
      current += PERSIAN_NUMBER_WORDS[tok];
    } else if (tok === 'هزار') {
      total += (current || 1) * 1_000;
      current = 0;
    } else if (tok === 'میلیون' || tok === 'ملیون') {
      total += (current || 1) * 1_000_000;
      current = 0;
    }
  }
  total += current;

  if (total > 0 && total < 1000 && normalized.includes('تومان')) {
    return Math.round(total * 1000);
  }
  return Math.round(total);
}

export function parsePersianVoiceTextOffline(
  spokenText: string,
  banks: BankAccount[],
  categories: TransactionCategory[]
): VoiceParseResult {
  const clean = spokenText.trim();
  const lower = toEnglishDigits(clean).toLowerCase();

  const amountToman = parsePersianSpokenAmount(clean);

  // Detect deposit vs withdrawal
  const incomeKeywords = ['دریافت', 'واریز', 'حقوق', 'فروش', 'درآمد', 'گرفتم', 'ریخت', 'تسویه'];
  const type: TransactionType = incomeKeywords.some((k) => lower.includes(k))
    ? 'deposit'
    : 'withdrawal';

  // Detect personal vs company scope
  const companyKeywords = ['شرکت', 'تنخواه', 'دفتر', 'مشتری', 'فاکتور', 'کاسبی', 'مغازه', 'انبار', 'کارگاه'];
  const scope: TransactionScope = companyKeywords.some((k) => lower.includes(k))
    ? 'company'
    : 'personal';

  // Match bank
  let bankId = banks[0]?.id || '';
  for (const bank of banks) {
    const shortName = bank.name.replace('بانک', '').replace('(سامان)', '').trim().toLowerCase();
    if (
      lower.includes(bank.name.toLowerCase()) ||
      (shortName.length >= 2 && lower.includes(shortName)) ||
      (bank.isCash && (lower.includes('نقد') || lower.includes('جیب') || lower.includes('صندوق')))
    ) {
      bankId = bank.id;
      break;
    }
  }

  // Match category by keywords
  const categoryHints: { id: string; keywords: string[] }[] = [
    { id: 'cat-food', keywords: ['غذا', 'ناهار', 'شام', 'صبحانه', 'نان', 'سوپر', 'میوه', 'رستوران', 'کافه', 'خوراک', 'گوشت', 'مرغ'] },
    { id: 'cat-transport', keywords: ['بنزین', 'اسنپ', 'تاکسی', 'تپسی', 'مترو', 'تعمیر', 'ماشین', 'پارکینگ', 'پیک', 'کرایه'] },
    { id: 'cat-bills', keywords: ['قبض', 'برق', 'آب', 'گاز', 'اینترنت', 'شارژ', 'تلفن', 'موبایل'] },
    { id: 'cat-rent', keywords: ['اجاره', 'خانه', 'منزل', 'ساختمان'] },
    { id: 'cat-health', keywords: ['دکتر', 'دارو', 'داروخانه', 'پزشک', 'درمان', 'بیمارستان', 'دندان'] },
    { id: 'cat-company-petty', keywords: ['تنخواه', 'شرکت', 'جلسه', 'دفتر', 'پذیرایی'] },
    { id: 'cat-biz-sell', keywords: ['فروش', 'مشتری'] },
    { id: 'cat-biz-buy', keywords: ['خرید کالا', 'عمده', 'تامین'] },
    { id: 'cat-salary', keywords: ['حقوق', 'دستمزد'] },
    { id: 'cat-service', keywords: ['پروژه', 'مشاوره', 'خدمات'] },
  ];

  let categoryId =
    scope === 'company' && type === 'withdrawal'
      ? 'cat-company-petty'
      : type === 'deposit'
      ? 'cat-service'
      : 'cat-other';

  for (const hint of categoryHints) {
    if (hint.keywords.some((kw) => lower.includes(kw))) {
      if (categories.some((c) => c.id === hint.id)) {
        categoryId = hint.id;
        break;
      }
    }
  }

  return {
    amountToman,
    type,
    bankId,
    categoryId,
    scope,
    note: clean,
  };
}
