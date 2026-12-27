import type { AppData, PortfolioRates, TransactionCategory } from '../types';

function daysOffsetIso(daysDelta: number, hour = 11, minute = 30): string {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function daysOffsetDate(daysDelta: number): string {
  return daysOffsetIso(daysDelta).slice(0, 10);
}

export const DEFAULT_PORTFOLIO_RATES: PortfolioRates = {
  gold18k: 26005360,
  gold_melted: 26005355,
  coin_emami: 265000000,
  coin_half: 141000000,
  coin_quarter: 75500000,
  coin_gram: 38000000,
  usd: 299900,
  eur: 325000,
  aed: 82000,
};

export const DEFAULT_CATEGORIES: TransactionCategory[] = [
  { id: 'cat-food', name: 'خوراک و سوپرمارکت', type: 'expense' },
  { id: 'cat-transport', name: 'حمل‌ونقل و سوخت', type: 'expense' },
  { id: 'cat-bills', name: 'قبض، شارژ و اینترنت', type: 'expense' },
  { id: 'cat-rent', name: 'اجاره و هزینه‌های خانه', type: 'expense' },
  { id: 'cat-health', name: 'درمان و دارو', type: 'expense' },
  { id: 'cat-personal', name: 'خرید شخصی و پوشاک', type: 'expense' },
  { id: 'cat-gold-invest', name: 'خرید و فروش طلا و سکه', type: 'both' },
  { id: 'cat-loan', name: 'وام و تسهیلات بانکی', type: 'both' },
  { id: 'cat-company-petty', name: 'تنخواه و هزینه شرکتی', type: 'expense' },
  { id: 'cat-biz-buy', name: 'خرید کالا (کاسبی)', type: 'expense' },
  { id: 'cat-salary', name: 'حقوق و دستمزد', type: 'income' },
  { id: 'cat-biz-sell', name: 'فروش کالا (کاسبی)', type: 'income' },
  { id: 'cat-service', name: 'درآمد خدمات و پروژه', type: 'income' },
  { id: 'cat-party-settlement', name: 'تسویه / حساب شخص (بدون هزینه/درآمد)', type: 'both' },
  { id: 'cat-transfer', name: 'انتقال بین حساب‌های خودم', type: 'both' },
  { id: 'cat-other', name: 'متفرقه', type: 'both' },
];

export interface BankPreset {
  id: string;
  name: string;
  accentColor: string;
  senderIdentifier: string;
  smsUnit: 'rial' | 'toman';
  isCash?: boolean;
}

export const POPULAR_BANK_PRESETS: BankPreset[] = [
  {
    id: 'preset-refah',
    name: 'بانک رفاه کارگران',
    accentColor: '#16A34A',
    senderIdentifier: 'RefahBank',
    smsUnit: 'rial',
  },
  {
    id: 'preset-mellat',
    name: 'بانک ملت',
    accentColor: '#DC2626',
    senderIdentifier: 'BankMellat',
    smsUnit: 'rial',
  },
  {
    id: 'preset-blu',
    name: 'بلوبانک (سامان)',
    accentColor: '#0284C7',
    senderIdentifier: 'BLUBANK',
    smsUnit: 'rial',
  },
  {
    id: 'preset-melli',
    name: 'بانک ملی',
    accentColor: '#D97706',
    senderIdentifier: '9830009494',
    smsUnit: 'rial',
  },
  {
    id: 'preset-sepah',
    name: 'بانک سپه',
    accentColor: '#0F766E',
    senderIdentifier: 'BankSepah',
    smsUnit: 'rial',
  },
  {
    id: 'preset-saderat',
    name: 'بانک صادرات',
    accentColor: '#1D4ED8',
    senderIdentifier: 'BSI',
    smsUnit: 'rial',
  },
  {
    id: 'preset-tejarat',
    name: 'بانک تجارت',
    accentColor: '#4338CA',
    senderIdentifier: 'Tejarat',
    smsUnit: 'rial',
  },
  {
    id: 'preset-keshavarzi',
    name: 'بانک کشاورزی',
    accentColor: '#15803D',
    senderIdentifier: 'BKI',
    smsUnit: 'rial',
  },
  {
    id: 'preset-maskan',
    name: 'بانک مسکن',
    accentColor: '#EA580C',
    senderIdentifier: 'BankMaskan',
    smsUnit: 'rial',
  },
  {
    id: 'preset-pasargad',
    name: 'بانک پاسارگاد',
    accentColor: '#B45309',
    senderIdentifier: 'Pasargad',
    smsUnit: 'rial',
  },
  {
    id: 'preset-saman',
    name: 'بانک سامان',
    accentColor: '#0369A1',
    senderIdentifier: 'SamanBank',
    smsUnit: 'toman',
  },
  {
    id: 'preset-parsian',
    name: 'بانک پارسیان',
    accentColor: '#9333EA',
    senderIdentifier: 'Parsian',
    smsUnit: 'rial',
  },
  {
    id: 'preset-cash',
    name: 'صندوق نقدی',
    accentColor: '#0D9488',
    senderIdentifier: '',
    smsUnit: 'toman',
    isCash: true,
  },
];

/**
 * Clean, raw initial database for fresh users.
 * Zero pre-filled transactions, banks, obligations, products, or customers.
 */
export function createInitialData(): AppData {
  return {
    profile: {
      fullName: '',
      businessName: '',
      phone: '',
      completed: false,
    },
    reminders: {
      enabled: true,
      time: '21:00',
      notifyOnSms: true,
      notifyOnObligations: true,
    },
    connection: {
      mode: 'standalone',
      siteUrl: '',
      adsEnabled: false,
      githubRepo: 'meh732/hesabdarman',
    },
    assetRates: {
      usdToman: DEFAULT_PORTFOLIO_RATES.usd,
      gold18kToman: DEFAULT_PORTFOLIO_RATES.gold18k,
      updatedAt: daysOffsetDate(0),
      displayUnit: 'toman',
    },
    portfolioRates: { ...DEFAULT_PORTFOLIO_RATES },
    portfolioTrades: [],
    obligations: [],
    erpLeads: [],
    banks: [],
    senderRules: [],
    categories: [...DEFAULT_CATEGORIES],
    transactions: [],
    products: [],
    parties: [],
    partySettlements: [],
    trades: [],
    smsPermission: 'prompt',
    displayCurrency: 'toman',
    theme: 'dark',
    app_install_timestamp: Date.now(),
  };
}

/**
 * Optional demo dataset ONLY loaded if the user explicitly clicks "Load Sample Data" in Settings.
 */
export function createSampleDemoData(): AppData {
  const base = createInitialData();
  return {
    ...base,
    profile: {
      fullName: 'کاربر نمونه',
      businessName: 'فروشگاه پارس',
      phone: '09120000000',
      completed: true,
    },
    banks: [
      {
        id: 'bank-mellat',
        name: 'بانک ملت',
        cardLast4: '4821',
        initialBalance: 14500000,
        accentColor: '#DC2626',
      },
      {
        id: 'bank-blu',
        name: 'بلوبانک (سامان)',
        cardLast4: '3309',
        initialBalance: 6200000,
        accentColor: '#0284C7',
      },
      {
        id: 'cash-wallet',
        name: 'صندوق نقدی',
        cardLast4: 'نقد',
        initialBalance: 1850000,
        accentColor: '#0D9488',
        isCash: true,
      },
    ],
    senderRules: [
      {
        id: 'rule-mellat',
        senderIdentifier: 'BankMellat',
        label: 'پیامک رسمی بانک ملت',
        matchMode: 'contains',
        bankId: 'bank-mellat',
        smsUnit: 'rial',
        enabled: true,
      },
      {
        id: 'rule-blu',
        senderIdentifier: 'BLUBANK',
        label: 'بلوبانک',
        matchMode: 'contains',
        bankId: 'bank-blu',
        smsUnit: 'rial',
        enabled: true,
      },
    ],
    portfolioTrades: [
      {
        id: 'pt-1',
        assetType: 'gold18k',
        side: 'buy',
        quantity: 5.5,
        unitPrice: 4120000,
        fee: 450000,
        date: daysOffsetIso(-30, 12, 15),
        note: 'خرید پس‌انداز طلای ۱۸ عیار',
      },
    ],
    obligations: [
      {
        id: 'obl-check-1',
        kind: 'sayadi_check',
        direction: 'payable',
        title: 'چک صیادی تامین کالا',
        partyName: 'پخش مرکزی پارس',
        amount: 6500000,
        dueDate: daysOffsetDate(2),
        sayadiCode: '4829104857392014',
        bankId: 'bank-mellat',
        scope: 'company',
        status: 'upcoming',
        note: 'ثبت در سامانه صیاد',
      },
    ],
    transactions: [
      {
        id: 'tx-1',
        bankId: 'bank-mellat',
        type: 'deposit',
        amount: 2000000,
        date: daysOffsetIso(-1, 17, 20),
        categoryId: 'cat-biz-sell',
        note: 'پیش‌پرداخت فروش به آقای کریمی',
        source: 'trade',
        scope: 'company',
        linkedTradeId: 'trade-1',
        createdAt: daysOffsetIso(-1, 17, 20),
      },
      {
        id: 'tx-2',
        bankId: 'bank-blu',
        type: 'withdrawal',
        amount: 420000,
        date: daysOffsetIso(-2, 13, 10),
        categoryId: 'cat-food',
        note: 'خرید سوپرمارکت هفتگی',
        source: 'sms',
        scope: 'personal',
        smsSender: 'BLUBANK',
        createdAt: daysOffsetIso(-2, 13, 10),
      },
    ],
    products: [
      {
        id: 'prod-1',
        name: 'کابل شارژ تایپ‌سی اصلی',
        sku: 'CB-101',
        category: 'لوازم جانبی',
        unit: 'عدد',
        buyPrice: 180000,
        sellPrice: 290000,
        stock: 24,
        minStock: 5,
      },
    ],
    parties: [
      {
        id: 'party-karimi',
        name: 'آقای کریمی',
        phone: '09123456789',
        openingBalance: 0,
        note: 'مشتری نمونه',
      },
    ],
    trades: [
      {
        id: 'trade-1',
        type: 'sale',
        date: daysOffsetIso(-1, 17, 20),
        partyId: 'party-karimi',
        partyName: 'آقای کریمی',
        bankId: 'bank-mellat',
        items: [
          {
            productId: 'prod-1',
            productName: 'کابل شارژ تایپ‌سی اصلی',
            unit: 'عدد',
            quantity: 10,
            unitPrice: 290000,
            costPriceAtTrade: 180000,
            lineTotal: 2900000,
          },
        ],
        discount: 0,
        totalAmount: 2900000,
        paymentMode: 'partial',
        paidAmount: 2000000,
        grossProfit: 1100000,
        note: '۲ میلیون نقد و ۹۰۰ هزار نسیه',
        linkedTransactionId: 'tx-1',
      },
    ],
  };
}
