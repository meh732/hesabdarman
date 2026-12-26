import type { TradeRecord, Transaction } from '../types';

export const INTERNAL_TRANSFER_CAT_ID = 'cat-transfer';
export const PARTY_SETTLEMENT_CAT_ID = 'cat-party-settlement';
export const GOLD_INVEST_CAT_ID = 'cat-gold-invest';

export type AccountingClass =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'party_settlement'
  | 'asset_conversion'
  | 'uncategorized';

/**
 * Single source of truth for classifying transactions between:
 * - Profit & Loss (درآمد / هزینه واقعی)
 * - Balance Sheet movements (انتقال داخلی، تسویه اشخاص، تبدیل دارایی طلا/ارز)
 * - Pending/Uncategorized SMS items (منتظر تعیین بابت)
 *
 * NOTE: Bank balances always include ALL cash movements (deposits - withdrawals),
 * whereas P&L reports ("مجموع درآمد", "مجموع هزینه", "تراز خالص دوره") ONLY include
 * confirmed 'income' and 'expense' entries so balances never get distorted.
 */
export function classifyTransaction(t: Transaction): AccountingClass {
  if (t.isInternalTransfer || t.categoryId === INTERNAL_TRANSFER_CAT_ID) {
    return 'transfer';
  }
  if (t.categoryId === null) {
    return 'uncategorized';
  }
  if (t.categoryId === PARTY_SETTLEMENT_CAT_ID || t.source === 'settlement') {
    return 'party_settlement';
  }
  if (t.categoryId === GOLD_INVEST_CAT_ID || t.source === 'portfolio') {
    return 'asset_conversion';
  }
  return t.type === 'deposit' ? 'income' : 'expense';
}

export function isInternalTransferTx(t: Transaction): boolean {
  return classifyTransaction(t) === 'transfer';
}

export function isPartySettlementTx(t: Transaction): boolean {
  return classifyTransaction(t) === 'party_settlement';
}

export function isAssetConversionTx(t: Transaction): boolean {
  return classifyTransaction(t) === 'asset_conversion';
}

export function isPnlTransaction(t: Transaction): boolean {
  const cls = classifyTransaction(t);
  return cls === 'income' || cls === 'expense';
}

export interface PeriodAccountingSummary {
  income: number;
  expense: number;
  net: number;
  businessProfit: number;
  transferCount: number;
  transferVolume: number;
  partySettlementCount: number;
  partySettlementPaid: number;
  partySettlementReceived: number;
  assetCount: number;
  assetBought: number;
  assetSold: number;
  uncategorizedCount: number;
  uncategorizedDeposit: number;
  uncategorizedWithdrawal: number;
  cashInflowExcludingTransfers: number;
  cashOutflowExcludingTransfers: number;
  netCashFlow: number;
}

export function computePeriodAccountingSummary(
  txList: Transaction[],
  tradesList: TradeRecord[] = []
): PeriodAccountingSummary {
  let income = 0;
  let expense = 0;
  let transferCount = 0;
  let transferVolume = 0;
  let partySettlementCount = 0;
  let partySettlementPaid = 0;
  let partySettlementReceived = 0;
  let assetCount = 0;
  let assetBought = 0;
  let assetSold = 0;
  let uncategorizedCount = 0;
  let uncategorizedDeposit = 0;
  let uncategorizedWithdrawal = 0;

  for (const t of txList) {
    const cls = classifyTransaction(t);
    switch (cls) {
      case 'income':
        income += t.amount;
        break;
      case 'expense':
        expense += t.amount;
        break;
      case 'transfer':
        transferCount += 1;
        if (t.type === 'withdrawal') transferVolume += t.amount;
        break;
      case 'party_settlement':
        partySettlementCount += 1;
        if (t.type === 'deposit') partySettlementReceived += t.amount;
        else partySettlementPaid += t.amount;
        break;
      case 'asset_conversion':
        assetCount += 1;
        if (t.type === 'deposit') assetSold += t.amount;
        else assetBought += t.amount;
        break;
      case 'uncategorized':
        uncategorizedCount += 1;
        if (t.type === 'deposit') uncategorizedDeposit += t.amount;
        else uncategorizedWithdrawal += t.amount;
        break;
    }
  }

  const businessProfit = tradesList
    .filter((tr) => tr.type === 'sale')
    .reduce((s, tr) => s + tr.grossProfit, 0);

  const cashInflowExcludingTransfers = income + partySettlementReceived + assetSold + uncategorizedDeposit;
  const cashOutflowExcludingTransfers = expense + partySettlementPaid + assetBought + uncategorizedWithdrawal;

  return {
    income,
    expense,
    net: income - expense,
    businessProfit,
    transferCount,
    transferVolume,
    partySettlementCount,
    partySettlementPaid,
    partySettlementReceived,
    assetCount,
    assetBought,
    assetSold,
    uncategorizedCount,
    uncategorizedDeposit,
    uncategorizedWithdrawal,
    cashInflowExcludingTransfers,
    cashOutflowExcludingTransfers,
    netCashFlow: cashInflowExcludingTransfers - cashOutflowExcludingTransfers,
  };
}
