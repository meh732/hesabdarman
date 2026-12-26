export type TransactionType = 'deposit' | 'withdrawal';
export type TransactionSource =
  | 'sms'
  | 'manual'
  | 'trade'
  | 'voice'
  | 'receipt'
  | 'ios_shortcut'
  | 'portfolio'
  | 'settlement';
export type TransactionScope = 'personal' | 'company';
export type DisplayCurrency = 'toman' | 'rial';
export type BalanceDisplayUnit = 'toman' | 'usd' | 'gold';
export type SmsPermissionStatus = 'prompt' | 'granted' | 'denied';
export type ThemeMode = 'light' | 'dark';

export interface UserProfile {
  fullName: string;
  businessName: string;
  phone: string;
  completed: boolean;
}

export interface ReminderSettings {
  enabled: boolean;
  time: string; // HH:mm e.g. "21:00"
  notifyOnSms: boolean;
  notifyOnObligations?: boolean;
  lastTriggeredDate?: string; // YYYY-MM-DD
  lastObligationAlertDate?: string; // YYYY-MM-DD
}

export interface ConnectionSettings {
  mode: 'standalone' | 'connected';
  siteUrl: string;
  adsEnabled: boolean;
  githubRepo?: string;
  telegramChannelUrl?: string;
  telegramGroupUrl?: string;
}

export interface AssetRates {
  usdToman: number; // Toman per USD
  gold18kToman: number; // Toman per 1g 18k gold
  updatedAt: string; // ISO date
  displayUnit: BalanceDisplayUnit;
}

export type PortfolioAssetType =
  | 'gold18k'
  | 'gold_melted'
  | 'coin_emami'
  | 'coin_half'
  | 'coin_quarter'
  | 'coin_gram'
  | 'usd'
  | 'eur'
  | 'aed';

export type PortfolioRates = Record<PortfolioAssetType, number>;

export interface PortfolioTrade {
  id: string;
  assetType: PortfolioAssetType;
  side: 'buy' | 'sell';
  quantity: number; // Grams for gold, pieces for coins, dollars for USD
  unitPrice: number; // Toman per unit
  fee: number; // Ojrat / commission in Toman
  date: string; // ISO datetime YYYY-MM-DDTHH:mm
  bankId?: string;
  linkedTransactionId?: string;
  note: string;
}

export type ObligationKind = 'sayadi_check' | 'installment' | 'lc' | 'debt' | 'receivable';
export type ObligationDirection = 'payable' | 'receivable';
export type ObligationStatus = 'upcoming' | 'settled';

export interface FinancialObligation {
  id: string;
  kind: ObligationKind;
  direction: ObligationDirection;
  title: string;
  partyName: string;
  amount: number; // Toman
  dueDate: string; // ISO date YYYY-MM-DD
  sayadiCode?: string; // 16-digit Sayadi identifier
  lcNumber?: string; // Letter of Credit number (شماره ال‌سی)
  issuingBank?: string; // Issuing bank for LC / Facility
  loanGroupId?: string; // Groups auto-generated bank facility installments
  loanTitle?: string;
  installmentIndex?: number;
  installmentTotal?: number;
  bankId?: string;
  scope: TransactionScope;
  status: ObligationStatus;
  note: string;
  settledTransactionId?: string;
}

export interface ErpLeadRequest {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  teamSize: string;
  focusArea: string;
  createdAt: string;
}

export interface BankSubAccount {
  accountNumber: string;
  label?: string;
  monitored: boolean;
}

export interface BankAccount {
  id: string;
  name: string;
  cardLast4: string;
  accountNumber?: string;
  accountHolderName?: string;
  monitored?: boolean;
  subAccounts?: BankSubAccount[];
  initialBalance: number; // stored in Toman
  accentColor: string;
  isCash?: boolean;
  smsUnit?: 'rial' | 'toman';
  smsPatternHint?: string;
}

export interface SmsSenderRule {
  id: string;
  senderIdentifier: string;
  label: string;
  matchMode: 'contains' | 'exact';
  bankId: string;
  smsUnit: 'rial' | 'toman';
  enabled: boolean;
  detectedBankName?: string;
  ignoredAccounts?: string[];
  depositKeywords?: string[];
  withdrawalKeywords?: string[];
}

export interface TransactionCategory {
  id: string;
  name: string;
  type: 'income' | 'expense' | 'both';
}

export interface Transaction {
  id: string;
  bankId: string;
  type: TransactionType;
  amount: number; // always stored internally in Toman
  date: string; // ISO string YYYY-MM-DDTHH:mm
  categoryId: string | null;
  note: string;
  source: TransactionSource;
  scope: TransactionScope; // 'personal' (جیب شخصی) or 'company' (تنخواه شرکتی)
  reimbursed?: boolean; // Whether company petty cash expense has been reimbursed
  smsRaw?: string;
  smsSender?: string;
  accountNumber?: string;
  smsBalanceAfter?: number;
  linkedTradeId?: string;
  partyId?: string;
  partyName?: string;
  isInternalTransfer?: boolean;
  transferGroupId?: string;
  transferCounterpartyBankId?: string;
  transferCounterpartyBankName?: string;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  buyPrice: number; // Toman
  sellPrice: number; // Toman
  stock: number;
  minStock: number;
}

export interface TradeItem {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number; // Toman
  costPriceAtTrade: number; // Toman
  lineTotal: number; // Toman
}

export type TradePaymentMode = 'cash' | 'credit' | 'partial';

export interface TradeRecord {
  id: string;
  type: 'sale' | 'purchase';
  date: string; // ISO string YYYY-MM-DDTHH:mm
  partyId?: string;
  partyName: string;
  bankId: string;
  items: TradeItem[];
  discount: number; // Toman
  totalAmount: number; // Toman
  paymentMode?: TradePaymentMode;
  paidAmount?: number; // Toman paid upfront (defaults to totalAmount for legacy cash trades)
  grossProfit: number; // Toman (for sales)
  note: string;
  linkedTransactionId: string;
}

export interface PartyAccount {
  id: string;
  name: string;
  phone: string;
  openingBalance: number; // > 0 means بدهکار (owes us), < 0 means طلبکار (we owe them)
  note: string;
}

export interface PartySettlement {
  id: string;
  partyId: string;
  direction: 'receive' | 'pay'; // receive = دریافت از مشتری, pay = پرداخت به مشتری
  amount: number; // Toman
  date: string; // ISO datetime
  bankId: string;
  note: string;
  linkedTransactionId?: string;
}

export interface IgnoredSmsRule {
  id: string;
  pattern: string;
  target: 'sender' | 'text' | 'any';
  createdAt: string;
}

export interface AppData {
  profile: UserProfile;
  reminders: ReminderSettings;
  connection: ConnectionSettings;
  assetRates: AssetRates;
  portfolioRates: PortfolioRates;
  portfolioTrades: PortfolioTrade[];
  obligations: FinancialObligation[];
  erpLeads: ErpLeadRequest[];
  banks: BankAccount[];
  senderRules: SmsSenderRule[];
  ignoredSmsRules?: IgnoredSmsRule[];
  categories: TransactionCategory[];
  transactions: Transaction[];
  products: Product[];
  trades: TradeRecord[];
  parties: PartyAccount[];
  partySettlements: PartySettlement[];
  smsPermission: SmsPermissionStatus;
  displayCurrency: DisplayCurrency;
  theme: ThemeMode;
  app_install_timestamp?: number;
}

export type NavTab = 'dashboard' | 'banks' | 'obligations' | 'reports' | 'business' | 'settings';
