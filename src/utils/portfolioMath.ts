import type {
  PartyAccount,
  PartySettlement,
  PortfolioAssetType,
  PortfolioRates,
  PortfolioTrade,
  TradeRecord,
} from '../types';

export interface PortfolioAssetMeta {
  id: PortfolioAssetType;
  label: string;
  shortLabel: string;
  unit: string;
  step: string;
  color: string;
  defaultRate: number;
}

export const PORTFOLIO_ASSETS: PortfolioAssetMeta[] = [
  {
    id: 'gold18k',
    label: 'طلای ۱۸ عیار (گرمی)',
    shortLabel: 'طلای ۱۸ عیار',
    unit: 'گرم',
    step: '0.01',
    color: '#D97706',
    defaultRate: 26005360,
  },
  {
    id: 'gold_melted',
    label: 'طلای آب‌شده (گرمی)',
    shortLabel: 'طلای آب‌شده',
    unit: 'گرم',
    step: '0.01',
    color: '#B45309',
    defaultRate: 26005355,
  },
  {
    id: 'coin_emami',
    label: 'سکه امامی (تمام)',
    shortLabel: 'سکه امامی',
    unit: 'عدد',
    step: '1',
    color: '#0D9488',
    defaultRate: 265000000,
  },
  {
    id: 'coin_half',
    label: 'نیم‌سکه بهار آزادی',
    shortLabel: 'نیم‌سکه',
    unit: 'عدد',
    step: '1',
    color: '#0284C7',
    defaultRate: 141000000,
  },
  {
    id: 'coin_quarter',
    label: 'ربع‌سکه بهار آزادی',
    shortLabel: 'ربع‌سکه',
    unit: 'عدد',
    step: '1',
    color: '#0F172A',
    defaultRate: 75500000,
  },
  {
    id: 'coin_gram',
    label: 'سکه یک گرمی',
    shortLabel: 'سکه گرمی',
    unit: 'عدد',
    step: '1',
    color: '#475569',
    defaultRate: 38000000,
  },
  {
    id: 'usd',
    label: 'دلار آمریکا',
    shortLabel: 'دلار',
    unit: 'دلار',
    step: '1',
    color: '#059669',
    defaultRate: 299900,
  },
  {
    id: 'eur',
    label: 'یورو اروپا',
    shortLabel: 'یورو',
    unit: 'یورو',
    step: '1',
    color: '#3B82F6',
    defaultRate: 325000,
  },
  {
    id: 'aed',
    label: 'درهم امارات',
    shortLabel: 'درهم',
    unit: 'درهم',
    step: '1',
    color: '#8B5CF6',
    defaultRate: 82000,
  },
];

export function getAssetMeta(assetType: PortfolioAssetType): PortfolioAssetMeta {
  return PORTFOLIO_ASSETS.find((a) => a.id === assetType) || PORTFOLIO_ASSETS[0];
}

export interface PortfolioHoldingRow {
  assetType: PortfolioAssetType;
  meta: PortfolioAssetMeta;
  quantity: number;
  avgBuyPrice: number; // Weighted average cost per unit (Toman)
  costBasis: number; // Remaining cost basis (Toman)
  marketRate: number; // Current unit rate (Toman)
  currentValue: number; // quantity * marketRate
  unrealizedPnl: number; // currentValue - costBasis
  unrealizedPnlPct: number;
  realizedPnl: number; // Cumulative P&L from closed sales
  totalBoughtQty: number;
  totalSoldQty: number;
  allocationPct: number;
}

export interface PortfolioSummary {
  holdings: PortfolioHoldingRow[];
  activeHoldings: PortfolioHoldingRow[];
  totalCurrentValue: number;
  totalCostBasis: number;
  totalUnrealizedPnl: number;
  totalUnrealizedPnlPct: number;
  totalRealizedPnl: number;
  totalNetPnl: number;
  totalGoldEquivalentGrams: number;
}

export function computePortfolioSummary(
  trades: PortfolioTrade[],
  rates: PortfolioRates
): PortfolioSummary {
  const sorted = [...trades].sort((a, b) => a.date.localeCompare(b.date));

  const stateMap = new Map<
    PortfolioAssetType,
    {
      qty: number;
      costBasis: number;
      realizedPnl: number;
      totalBoughtQty: number;
      totalSoldQty: number;
    }
  >();

  for (const meta of PORTFOLIO_ASSETS) {
    stateMap.set(meta.id, {
      qty: 0,
      costBasis: 0,
      realizedPnl: 0,
      totalBoughtQty: 0,
      totalSoldQty: 0,
    });
  }

  for (const tr of sorted) {
    const st = stateMap.get(tr.assetType);
    if (!st || tr.quantity <= 0) continue;

    if (tr.side === 'buy') {
      const totalBuyCost = tr.quantity * tr.unitPrice + (tr.fee || 0);
      st.qty += tr.quantity;
      st.costBasis += totalBuyCost;
      st.totalBoughtQty += tr.quantity;
    } else {
      const sellQty = Math.min(tr.quantity, st.qty > 0 ? st.qty : tr.quantity);
      const avgCost = st.qty > 0 ? st.costBasis / st.qty : 0;
      const netProceeds = tr.quantity * tr.unitPrice - (tr.fee || 0);
      const costRemoved = sellQty * avgCost;
      st.realizedPnl += netProceeds - costRemoved;
      st.qty = Math.max(0, Number((st.qty - tr.quantity).toFixed(4)));
      st.costBasis = st.qty <= 0.0001 ? 0 : Math.max(0, st.costBasis - costRemoved);
      st.totalSoldQty += tr.quantity;
    }
  }

  const rawRows: PortfolioHoldingRow[] = PORTFOLIO_ASSETS.map((meta) => {
    const st = stateMap.get(meta.id)!;
    const marketRate = Math.max(0, rates[meta.id] ?? meta.defaultRate);
    const avgBuyPrice = st.qty > 0 ? Math.round(st.costBasis / st.qty) : 0;
    const currentValue = Math.round(st.qty * marketRate);
    const costBasis = Math.round(st.costBasis);
    const unrealizedPnl = currentValue - costBasis;
    const unrealizedPnlPct = costBasis > 0 ? Number(((unrealizedPnl / costBasis) * 100).toFixed(1)) : 0;

    return {
      assetType: meta.id,
      meta,
      quantity: Number(st.qty.toFixed(3)),
      avgBuyPrice,
      costBasis,
      marketRate,
      currentValue,
      unrealizedPnl,
      unrealizedPnlPct,
      realizedPnl: Math.round(st.realizedPnl),
      totalBoughtQty: Number(st.totalBoughtQty.toFixed(3)),
      totalSoldQty: Number(st.totalSoldQty.toFixed(3)),
      allocationPct: 0,
    };
  });

  const totalCurrentValue = rawRows.reduce((s, r) => s + r.currentValue, 0);
  const totalCostBasis = rawRows.reduce((s, r) => s + r.costBasis, 0);
  const totalUnrealizedPnl = totalCurrentValue - totalCostBasis;
  const totalUnrealizedPnlPct =
    totalCostBasis > 0 ? Number(((totalUnrealizedPnl / totalCostBasis) * 100).toFixed(1)) : 0;
  const totalRealizedPnl = rawRows.reduce((s, r) => s + r.realizedPnl, 0);
  const totalNetPnl = totalUnrealizedPnl + totalRealizedPnl;

  const holdings = rawRows.map((row) => ({
    ...row,
    allocationPct:
      totalCurrentValue > 0 ? Number(((row.currentValue / totalCurrentValue) * 100).toFixed(1)) : 0,
  }));

  const activeHoldings = holdings
    .filter((h) => h.quantity > 0.0001)
    .sort((a, b) => b.currentValue - a.currentValue);

  const gold18Rate = Math.max(1, rates.gold18k || 4650000);
  const totalGoldEquivalentGrams = Number((totalCurrentValue / gold18Rate).toFixed(2));

  return {
    holdings,
    activeHoldings,
    totalCurrentValue,
    totalCostBasis,
    totalUnrealizedPnl,
    totalUnrealizedPnlPct,
    totalRealizedPnl,
    totalNetPnl,
    totalGoldEquivalentGrams,
  };
}

export interface PartyLedgerEntry {
  id: string;
  date: string;
  title: string;
  note: string;
  debit: number; // بدهکار (increases what customer owes us)
  credit: number; // بستانکار (reduces what customer owes us / increases what we owe)
  runningBalance: number; // > 0 بدهکار, < 0 طلبکار
  refType: 'opening' | 'sale' | 'purchase' | 'receive' | 'pay';
}

export interface PartyLedgerSummary {
  party: PartyAccount;
  entries: PartyLedgerEntry[];
  totalSales: number;
  totalPurchases: number;
  totalReceived: number;
  totalPaid: number;
  balance: number; // > 0: مشتری بدهکار است | < 0: مشتری طلبکار است | 0: تسویه
  status: 'debtor' | 'creditor' | 'settled';
}

export function computePartyLedger(
  party: PartyAccount,
  trades: TradeRecord[],
  settlements: PartySettlement[]
): PartyLedgerSummary {
  const matchedTrades = trades.filter(
    (t) => t.partyId === party.id || (!t.partyId && t.partyName.trim() === party.name.trim())
  );
  const matchedSettlements = settlements.filter((s) => s.partyId === party.id);

  type RawEvent = {
    id: string;
    date: string;
    title: string;
    note: string;
    debit: number;
    credit: number;
    refType: PartyLedgerEntry['refType'];
  };

  const events: RawEvent[] = [];

  let totalSales = 0;
  let totalPurchases = 0;
  let totalReceived = 0;
  let totalPaid = 0;

  for (const tr of matchedTrades) {
    const paid =
      typeof tr.paidAmount === 'number'
        ? tr.paidAmount
        : tr.paymentMode === 'credit'
        ? 0
        : tr.totalAmount;

    if (tr.type === 'sale') {
      totalSales += tr.totalAmount;
      events.push({
        id: `ev-tr-${tr.id}`,
        date: tr.date,
        title: `فاکتور فروش (${tr.items.length} قلم)`,
        note: tr.note || tr.items.map((i) => i.productName).join('، '),
        debit: tr.totalAmount,
        credit: 0,
        refType: 'sale',
      });
      if (paid > 0) {
        totalReceived += paid;
        events.push({
          id: `ev-tr-paid-${tr.id}`,
          date: `${tr.date.slice(0, 16)}b`,
          title: paid >= tr.totalAmount ? 'دریافت نقدی فاکتور فروش' : 'پیش‌پرداخت فاکتور فروش',
          note: tr.note || '',
          debit: 0,
          credit: paid,
          refType: 'receive',
        });
      }
    } else {
      totalPurchases += tr.totalAmount;
      events.push({
        id: `ev-tr-${tr.id}`,
        date: tr.date,
        title: `فاکتور خرید (${tr.items.length} قلم)`,
        note: tr.note || tr.items.map((i) => i.productName).join('، '),
        debit: 0,
        credit: tr.totalAmount,
        refType: 'purchase',
      });
      if (paid > 0) {
        totalPaid += paid;
        events.push({
          id: `ev-tr-paid-${tr.id}`,
          date: `${tr.date.slice(0, 16)}b`,
          title: paid >= tr.totalAmount ? 'پرداخت نقدی فاکتور خرید' : 'پرداخت بخشی از فاکتور خرید',
          note: tr.note || '',
          debit: paid,
          credit: 0,
          refType: 'pay',
        });
      }
    }
  }

  for (const st of matchedSettlements) {
    if (st.direction === 'receive') {
      totalReceived += st.amount;
      events.push({
        id: `ev-st-${st.id}`,
        date: st.date,
        title: 'دریافت وجه از مشتری',
        note: st.note || 'تسویه حساب',
        debit: 0,
        credit: st.amount,
        refType: 'receive',
      });
    } else {
      totalPaid += st.amount;
      events.push({
        id: `ev-st-${st.id}`,
        date: st.date,
        title: 'پرداخت وجه به طرف‌حساب',
        note: st.note || 'پرداخت بدهی',
        debit: st.amount,
        credit: 0,
        refType: 'pay',
      });
    }
  }

  events.sort((a, b) => a.date.localeCompare(b.date));

  const entries: PartyLedgerEntry[] = [];
  let running = party.openingBalance || 0;

  if (party.openingBalance !== 0) {
    entries.push({
      id: `opening-${party.id}`,
      date: '',
      title: 'مانده اول دوره',
      note: party.openingBalance > 0 ? 'بدهکار از قبل' : 'طلبکار از قبل',
      debit: party.openingBalance > 0 ? party.openingBalance : 0,
      credit: party.openingBalance < 0 ? Math.abs(party.openingBalance) : 0,
      runningBalance: running,
      refType: 'opening',
    });
  }

  for (const ev of events) {
    running += ev.debit - ev.credit;
    entries.push({
      ...ev,
      date: ev.date.replace(/b$/, ''),
      runningBalance: running,
    });
  }

  const status: PartyLedgerSummary['status'] =
    running > 0 ? 'debtor' : running < 0 ? 'creditor' : 'settled';

  return {
    party,
    entries,
    totalSales,
    totalPurchases,
    totalReceived,
    totalPaid,
    balance: running,
    status,
  };
}
