import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Coins,
  FileText,
  Minus,
  Package,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { JalaliDateInput } from './JalaliDateInput';
import type {
  BankAccount,
  DisplayCurrency,
  PartyAccount,
  PartySettlement,
  PortfolioRates,
  PortfolioTrade,
  Product,
  TradeItem,
  TradePaymentMode,
  TradeRecord,
} from '../types';
import {
  formatCurrency,
  formatJalaliDateTime,
  formatJalaliNumeric,
  formatNumber,
  getTodayIsoLocal,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/jalali';
import { computePartyLedger, type PartyLedgerSummary } from '../utils/portfolioMath';
import { registerChildBackHandler } from '../utils/notifications';
import { GoldPortfolioSection } from './GoldPortfolioSection';

interface BusinessViewProps {
  initialMainTab?: 'portfolio' | 'commerce';
  products: Product[];
  trades: TradeRecord[];
  parties: PartyAccount[];
  partySettlements: PartySettlement[];
  portfolioTrades: PortfolioTrade[];
  portfolioRates: PortfolioRates;
  banks: BankAccount[];
  displayCurrency: DisplayCurrency;
  onAddProduct: (product: Omit<Product, 'id'>) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onCreateTrade: (payload: {
    type: 'sale' | 'purchase';
    date: string;
    partyId?: string;
    partyName: string;
    partyPhone?: string;
    bankId: string;
    items: TradeItem[];
    discount: number;
    paymentMode: TradePaymentMode;
    paidAmount: number;
    note: string;
  }) => void;
  onAddParty: (party: Omit<PartyAccount, 'id'>) => void;
  onDeleteParty: (partyId: string) => void;
  onAddPartySettlement: (settlement: Omit<PartySettlement, 'id' | 'linkedTransactionId'>) => void;
  onAddPortfolioTrade: (
    trade: Omit<PortfolioTrade, 'id' | 'linkedTransactionId'>,
    syncBank: boolean
  ) => void;
  onDeletePortfolioTrade: (tradeId: string) => void;
  onUpdatePortfolioRates: (rates: PortfolioRates) => void;
  onShareInvoice: (trade: TradeRecord, party?: PartyAccount) => void;
  onSharePartyStatement: (ledger: PartyLedgerSummary) => void;
}

export const BusinessView: React.FC<BusinessViewProps> = ({
  initialMainTab = 'portfolio',
  products,
  trades,
  parties,
  partySettlements,
  portfolioTrades,
  portfolioRates,
  banks,
  displayCurrency,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onCreateTrade,
  onAddParty,
  onDeleteParty,
  onAddPartySettlement,
  onAddPortfolioTrade,
  onDeletePortfolioTrade,
  onUpdatePortfolioRates,
  onShareInvoice,
  onSharePartyStatement,
}) => {
  const [mainTab, setMainTab] = useState<'portfolio' | 'commerce'>(initialMainTab);
  const [commerceTab, setCommerceTab] = useState<'trades' | 'customers' | 'products'>('trades');
  const [searchQuery, setSearchQuery] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerStatusFilter, setCustomerStatusFilter] = useState<
    'all' | 'debtor' | 'creditor' | 'settled'
  >('all');

  React.useEffect(() => {
    setMainTab(initialMainTab);
  }, [initialMainTab]);

  // Product Form State
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCategory, setPCategory] = useState('عمومی');
  const [pUnit, setPUnit] = useState('عدد');
  const [pBuyPrice, setPBuyPrice] = useState('');
  const [pSellPrice, setPSellPrice] = useState('');
  const [pStock, setPStock] = useState('');
  const [pMinStock, setPMinStock] = useState('5');

  // Trade Form State
  const [tradeType, setTradeType] = useState<'sale' | 'purchase'>('sale');
  const [selectedPartyId, setSelectedPartyId] = useState<string>('custom');
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [paymentMode, setPaymentMode] = useState<TradePaymentMode>('cash');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [bankId, setBankId] = useState(banks[0]?.id || '');
  const [tradeDate, setTradeDate] = useState(getTodayIsoLocal());
  const [discountInput, setDiscountInput] = useState('');
  const [tradeNote, setTradeNote] = useState('');
  const [cartItems, setCartItems] = useState<TradeItem[]>([]);
  const [showCustomItemBox, setShowCustomItemBox] = useState(false);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemUnit, setCustomItemUnit] = useState('عدد');
  const [customItemQty, setCustomItemQty] = useState('1');
  const [customItemPrice, setCustomItemPrice] = useState('');

  // Customer Form State
  const [showPartyForm, setShowPartyForm] = useState(false);
  const [newPartyName, setNewPartyName] = useState('');
  const [newPartyPhone, setNewPartyPhone] = useState('');
  const [newPartyOpening, setNewPartyOpening] = useState('');
  const [newPartyOpeningType, setNewPartyOpeningType] = useState<'debtor' | 'creditor'>('debtor');
  const [newPartyNote, setNewPartyNote] = useState('');

  // Customer Settlement & Expand State
  const [expandedPartyId, setExpandedPartyId] = useState<string | null>(null);
  const [settlingParty, setSettlingParty] = useState<{
    partyId: string;
    direction: 'receive' | 'pay';
  } | null>(null);
  const [settleAmountInput, setSettleAmountInput] = useState('');
  const [settleBankId, setSettleBankId] = useState(banks[0]?.id || '');
  const [settleDate, setSettleDate] = useState(getTodayIsoLocal());
  const [settleNote, setSettleNote] = useState('');

  React.useEffect(() => {
    return registerChildBackHandler(() => {
      if (settlingParty) {
        setSettlingParty(null);
        return true;
      }
      if (expandedPartyId) {
        setExpandedPartyId(null);
        return true;
      }
      if (showPartyForm) {
        setShowPartyForm(false);
        return true;
      }
      if (showProductForm) {
        setShowProductForm(false);
        setEditingProductId(null);
        return true;
      }
      if (mainTab === 'commerce' && commerceTab !== 'trades') {
        setCommerceTab('trades');
        return true;
      }
      return false;
    });
  }, [settlingParty, expandedPartyId, showPartyForm, showProductForm, mainTab, commerceTab]);

  const parseMoney = (val: string) => {
    const num = Number(toEnglishDigits(val).replace(/[^0-9]/g, '')) || 0;
    return displayCurrency === 'rial' ? Math.round(num / 10) : num;
  };

  const inventoryStats = useMemo(() => {
    const totalValue = products.reduce((s, p) => s + p.buyPrice * p.stock, 0);
    const lowStock = products.filter((p) => p.stock <= p.minStock).length;
    return { totalCount: products.length, totalValue, lowStock };
  }, [products]);

  const partyLedgers = useMemo(() => {
    return parties.map((party) => computePartyLedger(party, trades, partySettlements));
  }, [parties, trades, partySettlements]);

  const customerKpis = useMemo(() => {
    const totalReceivableFromDebtors = partyLedgers
      .filter((l) => l.balance > 0)
      .reduce((s, l) => s + l.balance, 0);
    const totalPayableToCreditors = partyLedgers
      .filter((l) => l.balance < 0)
      .reduce((s, l) => s + Math.abs(l.balance), 0);
    return {
      totalReceivableFromDebtors,
      totalPayableToCreditors,
      count: partyLedgers.length,
    };
  }, [partyLedgers]);

  const filteredLedgers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return partyLedgers
      .filter((l) => {
        if (customerStatusFilter !== 'all' && l.status !== customerStatusFilter) return false;
        if (!q) return true;
        return (
          l.party.name.toLowerCase().includes(q) ||
          l.party.phone.includes(q) ||
          l.party.note.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  }, [partyLedgers, customerSearch, customerStatusFilter]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const startEditProduct = (p: Product) => {
    setEditingProductId(p.id);
    setPName(p.name);
    setPSku(p.sku);
    setPCategory(p.category);
    setPUnit(p.unit);
    setPBuyPrice(String(displayCurrency === 'rial' ? p.buyPrice * 10 : p.buyPrice));
    setPSellPrice(String(displayCurrency === 'rial' ? p.sellPrice * 10 : p.sellPrice));
    setPStock(String(p.stock));
    setPMinStock(String(p.minStock));
    setShowProductForm(true);
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setPName('');
    setPSku('');
    setPCategory('عمومی');
    setPUnit('عدد');
    setPBuyPrice('');
    setPSellPrice('');
    setPStock('');
    setPMinStock('5');
    setShowProductForm(false);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    const payload = {
      name: pName.trim(),
      sku: pSku.trim() || `PRD-${Math.floor(100 + Math.random() * 900)}`,
      category: pCategory.trim() || 'عمومی',
      unit: pUnit.trim() || 'عدد',
      buyPrice: parseMoney(pBuyPrice),
      sellPrice: parseMoney(pSellPrice),
      stock: Number(toEnglishDigits(pStock)) || 0,
      minStock: Number(toEnglishDigits(pMinStock)) || 0,
    };
    if (editingProductId) {
      onUpdateProduct({ id: editingProductId, ...payload });
    } else {
      onAddProduct(payload);
    }
    resetProductForm();
  };

  const handleQuickAddProduct = (prod: Product) => {
    const unitPrice = tradeType === 'sale' ? prod.sellPrice : prod.buyPrice;
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].quantity + 1;
        next[idx] = { ...next[idx], quantity: qty, lineTotal: qty * next[idx].unitPrice };
        return next;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          unit: prod.unit,
          quantity: 1,
          unitPrice,
          costPriceAtTrade: prod.buyPrice,
          lineTotal: unitPrice,
        },
      ];
    });
  };

  const handleAdjustCartQty = (idx: number, delta: number) => {
    setCartItems((prev) => {
      const item = prev[idx];
      if (!item) return prev;
      const nextQty = item.quantity + delta;
      if (nextQty <= 0) return prev.filter((_, i) => i !== idx);
      const next = [...prev];
      next[idx] = { ...item, quantity: nextQty, lineTotal: nextQty * item.unitPrice };
      return next;
    });
  };

  const handleAddCustomLineItem = () => {
    const name = customItemName.trim();
    const qty = Math.max(0.01, Number(toEnglishDigits(customItemQty)) || 1);
    const unitPrice = parseMoney(customItemPrice);
    if (!name || unitPrice <= 0) return;
    setCartItems((prev) => [
      ...prev,
      {
        productId: `custom-${Date.now()}`,
        productName: name,
        unit: customItemUnit.trim() || 'عدد',
        quantity: qty,
        unitPrice,
        costPriceAtTrade: tradeType === 'purchase' ? unitPrice : 0,
        lineTotal: Math.round(qty * unitPrice),
      },
    ]);
    setCustomItemName('');
    setCustomItemQty('1');
    setCustomItemPrice('');
    setShowCustomItemBox(false);
  };

  const handleStartTradeForParty = (partyId: string) => {
    setSelectedPartyId(partyId);
    setMainTab('commerce');
    setCommerceTab('trades');
  };

  const handleSwitchTradeType = (nextType: 'sale' | 'purchase') => {
    setTradeType(nextType);
    setCartItems((prev) =>
      prev.map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) return item;
        const unitPrice = nextType === 'sale' ? prod.sellPrice : prod.buyPrice;
        return { ...item, unitPrice, lineTotal: item.quantity * unitPrice };
      })
    );
  };

  const cartSubtotal = cartItems.reduce((s, item) => s + item.lineTotal, 0);
  const discountToman = parseMoney(discountInput);
  const cartTotal = Math.max(0, cartSubtotal - discountToman);
  const effectivePaidAmount =
    paymentMode === 'cash'
      ? cartTotal
      : paymentMode === 'credit'
      ? 0
      : Math.min(cartTotal, parseMoney(paidAmountInput));
  const remainingCredit = Math.max(0, cartTotal - effectivePaidAmount);

  const expectedProfit =
    tradeType === 'sale'
      ? cartItems.reduce(
          (s, item) => s + (item.unitPrice - item.costPriceAtTrade) * item.quantity,
          0
        ) - discountToman
      : 0;

  const handleSubmitTrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) return;

    const chosenParty =
      selectedPartyId !== 'custom' ? parties.find((p) => p.id === selectedPartyId) : undefined;
    const resolvedName =
      chosenParty?.name ||
      partyName.trim() ||
      (tradeType === 'sale' ? 'مشتری حضوری' : 'تامین‌کننده');

    onCreateTrade({
      type: tradeType,
      date: tradeDate,
      partyId: chosenParty?.id,
      partyName: resolvedName,
      partyPhone: chosenParty ? chosenParty.phone : partyPhone.trim(),
      bankId: bankId || banks[0]?.id || '',
      items: cartItems,
      discount: discountToman,
      paymentMode,
      paidAmount: effectivePaidAmount,
      note: tradeNote.trim(),
    });

    setCartItems([]);
    setSelectedPartyId('custom');
    setPartyName('');
    setPartyPhone('');
    setPaymentMode('cash');
    setPaidAmountInput('');
    setDiscountInput('');
    setTradeNote('');
    setTradeDate(getTodayIsoLocal());
  };

  const handleAddPartySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartyName.trim()) return;
    const openingRaw = parseMoney(newPartyOpening);
    const openingBalance =
      openingRaw === 0 ? 0 : newPartyOpeningType === 'debtor' ? openingRaw : -openingRaw;
    onAddParty({
      name: newPartyName.trim(),
      phone: newPartyPhone.trim(),
      openingBalance,
      note: newPartyNote.trim(),
    });
    setNewPartyName('');
    setNewPartyPhone('');
    setNewPartyOpening('');
    setNewPartyNote('');
    setShowPartyForm(false);
  };

  const openSettlementForm = (ledger: PartyLedgerSummary, direction: 'receive' | 'pay') => {
    setSettlingParty({ partyId: ledger.party.id, direction });
    const suggested =
      direction === 'receive' && ledger.balance > 0
        ? ledger.balance
        : direction === 'pay' && ledger.balance < 0
        ? Math.abs(ledger.balance)
        : 0;
    setSettleAmountInput(
      suggested > 0 ? String(displayCurrency === 'rial' ? suggested * 10 : suggested) : ''
    );
    setSettleDate(getTodayIsoLocal());
    setSettleNote('');
  };

  const handleSaveSettlement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingParty) return;
    const amount = parseMoney(settleAmountInput);
    if (amount <= 0) return;

    onAddPartySettlement({
      partyId: settlingParty.partyId,
      direction: settlingParty.direction,
      amount,
      date: settleDate,
      bankId: settleBankId || banks[0]?.id || '',
      note: settleNote.trim(),
    });
    setSettlingParty(null);
    setSettleAmountInput('');
    setSettleNote('');
  };

  return (
    <div className="space-y-5">
      {/* Primary Top Sub-Tab Switcher: Gold Portfolio | Goods & Customers */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-200/75 dark:bg-slate-800 rounded-2xl w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setMainTab('portfolio')}
            className={`h-10 px-4 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
              mainTab === 'portfolio'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>پرتفوی طلا و سکه</span>
          </button>
          <button
            type="button"
            onClick={() => setMainTab('commerce')}
            className={`h-10 px-4 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
              mainTab === 'commerce'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ShoppingBag className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span>کالا، فاکتور و مشتریان</span>
          </button>
        </div>

        {mainTab === 'commerce' && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto">
            {(
              [
                { id: 'trades', label: 'فاکتور خرید و فروش' },
                {
                  id: 'customers',
                  label: `حساب مشتریان (${toPersianDigits(parties.length)})`,
                },
                {
                  id: 'products',
                  label: `انبار و کالا (${toPersianDigits(products.length)})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCommerceTab(tab.id)}
                className={`h-9 px-3.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  commerceTab === tab.id
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {mainTab === 'portfolio' ? (
        <GoldPortfolioSection
          trades={portfolioTrades}
          rates={portfolioRates}
          banks={banks}
          displayCurrency={displayCurrency}
          onAddPortfolioTrade={onAddPortfolioTrade}
          onDeletePortfolioTrade={onDeletePortfolioTrade}
          onUpdatePortfolioRates={onUpdatePortfolioRates}
        />
      ) : commerceTab === 'trades' ? (
        /* Invoices: Cash / Credit / Partial + Single Invoice Sharing */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSubmitTrade}
            className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] p-5 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                ثبت فاکتور نقدی و نسیه
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCommerceTab('products');
                  setShowProductForm(true);
                }}
                className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline"
              >
                + کالای جدید
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl">
              <button
                type="button"
                onClick={() => handleSwitchTradeType('sale')}
                className={`h-10 rounded-xl text-xs font-bold transition-all ${
                  tradeType === 'sale'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                فروش کالا (درآمد)
              </button>
              <button
                type="button"
                onClick={() => handleSwitchTradeType('purchase')}
                className={`h-10 rounded-xl text-xs font-bold transition-all ${
                  tradeType === 'purchase'
                    ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                خرید کالا (تامین)
              </button>
            </div>

            {/* One-Tap Product Tiles + Inline Custom Item */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {products.length > 0
                    ? 'برای افزودن به فاکتور روی کالا لمس کنید:'
                    : 'اقلام فاکتور را اضافه کنید:'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCustomItemBox((v) => !v)}
                  className="text-[11px] font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 py-1 rounded-lg transition-colors"
                >
                  {showCustomItemBox ? 'بستن آیتم دستی' : '+ ردیف / خدمات دستی'}
                </button>
              </div>

              {showCustomItemBox && (
                <div className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/20 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-teal-900 dark:text-teal-200">
                    افزودن کالا یا خدمات آزاد (بدون نیاز به تعریف در انبار)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={customItemName}
                      onChange={(e) => setCustomItemName(e.target.value)}
                      placeholder="نام کالا یا شرح خدمات"
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                    <input
                      type="text"
                      value={customItemUnit}
                      onChange={(e) => setCustomItemUnit(e.target.value)}
                      placeholder="واحد (عدد / متر / کیلو)"
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={customItemQty}
                      onChange={(e) => setCustomItemQty(e.target.value)}
                      placeholder="تعداد"
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={customItemPrice}
                      onChange={(e) => setCustomItemPrice(e.target.value)}
                      placeholder={`فی واحد (${displayCurrency === 'rial' ? 'ریال' : 'تومان'})`}
                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomLineItem}
                      disabled={!customItemName.trim() || parseMoney(customItemPrice) <= 0}
                      className="col-span-2 sm:col-span-1 h-9 px-3 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 disabled:opacity-40"
                    >
                      افزودن به فاکتور
                    </button>
                  </div>
                </div>
              )}

              {products.length === 0 ? (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    هنوز کالایی در انبار تعریف نشده است. می‌توانید ردیف دستی بزنید یا کالا به انبار اضافه کنید.
                  </span>
                  <div className="flex items-center gap-2">
                    {!showCustomItemBox && (
                      <button
                        type="button"
                        onClick={() => setShowCustomItemBox(true)}
                        className="h-8 px-2.5 rounded-lg bg-teal-600 text-white font-bold"
                      >
                        + ردیف دستی
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCommerceTab('products');
                        setShowProductForm(true);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-bold"
                    >
                      تعریف کالا در انبار
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-0.5">
                  {products.map((p) => {
                    const price = tradeType === 'sale' ? p.sellPrice : p.buyPrice;
                    const inCartQty =
                      cartItems.find((i) => i.productId === p.id)?.quantity || 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleQuickAddProduct(p)}
                        className={`p-3 rounded-2xl border text-right transition-all active:scale-[0.97] ${
                          inCartQty > 0
                            ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                            {p.name}
                          </span>
                          {inCartQty > 0 && (
                            <span className="text-[11px] font-extrabold text-teal-700 dark:text-teal-300 tabular-nums shrink-0">
                              ×{toPersianDigits(inCartQty)}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-1">
                          {formatCurrency(price, displayCurrency)}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                          موجودی: {toPersianDigits(p.stock)} {p.unit}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Cart Items */}
            {cartItems.length > 0 && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50/40 dark:bg-slate-950/30">
                {cartItems.map((item, idx) => (
                  <div
                    key={`${item.productId}-${idx}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {item.productName}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        فی: {formatCurrency(item.unitPrice, displayCurrency)} · جمع:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {formatCurrency(item.lineTotal, displayCurrency)}
                        </strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAdjustCartQty(idx, -1)}
                        className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300"
                        aria-label="کاهش تعداد"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {toPersianDigits(item.quantity)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdjustCartQty(idx, 1)}
                        className="w-8 h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300"
                        aria-label="افزایش تعداد"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Party / Customer Selector */}
            <div className="space-y-2.5">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  {tradeType === 'sale' ? 'انتخاب مشتری از دفتر حساب' : 'انتخاب فروشنده / تامین‌کننده'}
                </label>
                <select
                  value={selectedPartyId}
                  onChange={(e) => setSelectedPartyId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
                >
                  <option value="custom">+ مشتری / طرف‌حساب جدید (تایپ دستی)</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.phone ? ` (${toPersianDigits(p.phone)})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {selectedPartyId === 'custom' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    placeholder={tradeType === 'sale' ? 'نام مشتری (مثلاً آقای حسینی)' : 'نام فروشنده'}
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={partyPhone}
                    onChange={(e) => setPartyPhone(e.target.value)}
                    placeholder="شماره تماس (اختیاری)"
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                  />
                </div>
              )}
            </div>

            {/* Cash / Credit / Partial Payment Switcher */}
            <div className="space-y-2.5">
              <label className="block text-xs text-slate-600 dark:text-slate-400">
                نحوه تسویه فاکتور
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(
                  [
                    { id: 'cash', label: 'نقدی کامل' },
                    { id: 'credit', label: 'نسیه کامل' },
                    { id: 'partial', label: 'پرداخت جزئی' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMode(m.id)}
                    className={`h-9 rounded-lg text-xs font-bold transition-all ${
                      paymentMode === m.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {paymentMode === 'partial' && (
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    مبلغ پرداخت‌شده الان ({displayCurrency === 'rial' ? 'ریال' : 'تومان'})
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={paidAmountInput}
                    onChange={(e) => setPaidAmountInput(e.target.value)}
                    placeholder="مثلاً 500000"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold tabular-nums"
                    required
                  />
                </div>
              )}

              {paymentMode !== 'credit' && (
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    {tradeType === 'sale' ? 'واریز به حساب بانکی' : 'پرداخت از حساب بانکی'}
                  </label>
                  <select
                    value={bankId}
                    onChange={(e) => setBankId(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
                  >
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  تخفیف ({displayCurrency === 'rial' ? 'ریال' : 'تومان'})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                />
              </div>
              <div className="w-full">
                <JalaliDateInput
                  value={tradeDate}
                  onChange={setTradeDate}
                  withTime={true}
                  label="تاریخ و ساعت"
                />
              </div>
            </div>

            <input
              type="text"
              value={tradeNote}
              onChange={(e) => setTradeNote(e.target.value)}
              placeholder="توضیحات فاکتور (اختیاری)"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />

            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">جمع کل فاکتور:</span>
                <span className="font-extrabold text-base text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(cartTotal, displayCurrency)}
                </span>
              </div>
              {remainingCredit > 0 && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">مانده نسیه (در حساب مشتری):</span>
                  <span className="font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    {formatCurrency(remainingCredit, displayCurrency)}
                  </span>
                </div>
              )}
              {tradeType === 'sale' && cartItems.length > 0 && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">سود ناخالص این فروش:</span>
                  <span className="font-bold text-teal-700 dark:text-teal-400 tabular-nums">
                    {formatCurrency(expectedProfit, displayCurrency)}
                  </span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={cartItems.length === 0}
              className="w-full h-12 rounded-2xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 disabled:opacity-40 active:scale-[0.98] transition-all"
            >
              {paymentMode === 'credit'
                ? 'ثبت فاکتور نسیه در حساب مشتری'
                : tradeType === 'sale'
                ? 'ثبت فاکتور فروش'
                : 'ثبت فاکتور خرید'}
            </button>
          </form>

          {/* Trade History with 1-Tap Send Invoice */}
          <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                تاریخچه فاکتورهای خرید و فروش
              </h3>
              <span className="text-xs text-slate-500">{toPersianDigits(trades.length)} فاکتور</span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {trades.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  هنوز فاکتور خرید یا فروشی ثبت نشده است.
                </div>
              ) : (
                [...trades]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((tr) => {
                    const bankName = banks.find((b) => b.id === tr.bankId)?.name || '';
                    const isSale = tr.type === 'sale';
                    const paid =
                      typeof tr.paidAmount === 'number'
                        ? tr.paidAmount
                        : tr.paymentMode === 'credit'
                        ? 0
                        : tr.totalAmount;
                    const rem = Math.max(0, tr.totalAmount - paid);
                    const matchedParty = parties.find(
                      (p) => p.id === tr.partyId || p.name.trim() === tr.partyName.trim()
                    );

                    return (
                      <div key={tr.id} className="p-4 sm:px-5 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                                isSale
                                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              <ShoppingBag className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {isSale ? 'فروش به' : 'خرید از'} {tr.partyName}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                                <span>
                                  {rem === 0
                                    ? 'نقدی'
                                    : paid === 0
                                    ? 'نسیه کامل'
                                    : `مانده نسیه: ${formatCurrency(rem, displayCurrency)}`}
                                </span>
                                {paid > 0 && bankName && (
                                  <>
                                    <span>·</span>
                                    <span>{bankName}</span>
                                  </>
                                )}
                                <span>·</span>
                                <span>{formatJalaliDateTime(tr.date)}</span>
                              </div>
                            </div>
                          </div>

                          <div className="text-left shrink-0">
                            <div
                              className={`text-sm font-extrabold tabular-nums ${
                                isSale
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {formatCurrency(tr.totalAmount, displayCurrency)}
                            </div>
                            {isSale && (
                              <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 tabular-nums mt-0.5">
                                سود: {formatCurrency(tr.grossProfit, displayCurrency)}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/90 dark:bg-slate-800/40 rounded-2xl px-3.5 py-2">
                          <span className="text-xs text-slate-600 dark:text-slate-300">
                            {tr.items
                              .map(
                                (it) =>
                                  `${it.productName} (${toPersianDigits(it.quantity)} ${it.unit})`
                              )
                              .join(' · ')}
                          </span>

                          <button
                            type="button"
                            onClick={() => onShareInvoice(tr, matchedParty)}
                            className="h-8 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:border-teal-500 flex items-center gap-1.5 shrink-0"
                          >
                            <Share2 className="w-3.5 h-3.5 text-teal-600" />
                            <span>مشاهده و PDF فاکتور</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      ) : commerceTab === 'customers' ? (
        /* Customer / Party Debtor-Creditor Ledger */
        <div className="space-y-4">
          {/* Customer KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                طلب شما از مشتریان
              </div>
              <div className="text-lg font-extrabold text-amber-700 dark:text-amber-400 tabular-nums mt-1">
                {formatCurrency(customerKpis.totalReceivableFromDebtors, displayCurrency)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                مبلغی که مشتریان باید به شما بپردازند
              </div>
            </div>
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                بدهی شما به طرف‌حساب‌ها
              </div>
              <div className="text-lg font-extrabold text-rose-700 dark:text-rose-400 tabular-nums mt-1">
                {formatCurrency(customerKpis.totalPayableToCreditors, displayCurrency)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                مبلغی که باید به فروشنده/طرف‌حساب بدهید
              </div>
            </div>
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs text-slate-500">دفتر طرف‌حساب‌ها</div>
                <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                  {toPersianDigits(customerKpis.count)} نفر / مجموعه
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPartyForm((v) => !v)}
                className="h-10 px-3.5 rounded-2xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 flex items-center gap-1.5 shrink-0"
              >
                {showPartyForm ? <X className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                <span>{showPartyForm ? 'بستن' : 'مشتری جدید'}</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-4 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            <strong className="text-slate-900 dark:text-white">راهنمای حساب مشتری: </strong>
            با ثبت فاکتور نسیه یا دریافت/پرداخت وجه، مانده هر مشتری خودکار بروز می‌شود. برای مشاهده و ارسال صورت‌حساب رسمی، روی{' '}
            <strong className="text-teal-700 dark:text-teal-400">«صورت‌حساب و PDF»</strong> بزنید.
          </div>

          {/* Add Customer Form */}
          <AnimatePresence initial={false}>
            {showPartyForm && (
              <motion.form
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                onSubmit={handleAddPartySubmit}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 p-5 space-y-4"
              >
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  افزودن مشتری یا طرف‌حساب جدید
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={newPartyName}
                    onChange={(e) => setNewPartyName(e.target.value)}
                    placeholder="نام مشتری یا فروشگاه (الزامی)"
                    className="h-11 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs font-medium"
                    required
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={newPartyPhone}
                    onChange={(e) => setNewPartyPhone(e.target.value)}
                    placeholder="0912... (شماره تماس)"
                    className="h-11 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs tabular-nums"
                  />
                  <input
                    type="text"
                    value={newPartyNote}
                    onChange={(e) => setNewPartyNote(e.target.value)}
                    placeholder="توضیحات (مثلاً خریدار عمده)"
                    className="h-11 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={newPartyOpening}
                    onChange={(e) => setNewPartyOpening(e.target.value)}
                    placeholder={`مانده اول دوره (${displayCurrency === 'rial' ? 'ریال' : 'تومان'} - اختیاری)`}
                    className="h-11 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs tabular-nums"
                  />
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl h-11">
                    <button
                      type="button"
                      onClick={() => setNewPartyOpeningType('debtor')}
                      className={`rounded-lg text-xs font-bold ${
                        newPartyOpeningType === 'debtor'
                          ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      بدهکار به ما
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewPartyOpeningType('creditor')}
                      className={`rounded-lg text-xs font-bold ${
                        newPartyOpeningType === 'creditor'
                          ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      طلبکار از ما
                    </button>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPartyForm(false)}
                      className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      انصراف
                    </button>
                    <button
                      type="submit"
                      className="h-10 px-5 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700"
                    >
                      ذخیره طرف‌حساب
                    </button>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="جستجوی نام یا تلفن مشتری..."
                className="w-full h-10 pr-10 pl-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'debtor', label: 'بدهکاران' },
                  { id: 'creditor', label: 'طلبکاران' },
                  { id: 'settled', label: 'تسویه‌شده' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCustomerStatusFilter(f.id)}
                  className={`h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap ${
                    customerStatusFilter === f.id
                      ? 'bg-slate-900 dark:bg-teal-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Customer Cards List */}
          {filteredLedgers.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                طرف‌حسابی در این فیلتر یافت نشد
              </p>
              <p className="text-xs text-slate-500">
                مشتریان خود را اضافه کنید تا مانده بدهکار/طلبکار و صورت‌حساب آن‌ها خودکار محاسبه شود.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLedgers.map((ledger) => {
                const isExpanded = expandedPartyId === ledger.party.id;
                const isSettlingThis = settlingParty?.partyId === ledger.party.id;

                return (
                  <div
                    key={ledger.party.id}
                    className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2">
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {ledger.party.name}
                          </h4>
                          {ledger.party.phone && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span dir="ltr" className="text-xs text-slate-500 tabular-nums">
                                {toPersianDigits(ledger.party.phone)}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-x-2">
                          <span>فروش: {formatCurrency(ledger.totalSales, displayCurrency)}</span>
                          <span>·</span>
                          <span>دریافتی: {formatCurrency(ledger.totalReceived, displayCurrency)}</span>
                          {ledger.totalPurchases > 0 && (
                            <>
                              <span>·</span>
                              <span>خرید: {formatCurrency(ledger.totalPurchases, displayCurrency)}</span>
                            </>
                          )}
                          {ledger.totalPaid > 0 && (
                            <>
                              <span>·</span>
                              <span>پرداختی: {formatCurrency(ledger.totalPaid, displayCurrency)}</span>
                            </>
                          )}
                          {ledger.party.note && (
                            <>
                              <span>·</span>
                              <span>{ledger.party.note}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                        <div
                          className={`text-base font-extrabold tabular-nums ${
                            ledger.status === 'debtor'
                              ? 'text-amber-700 dark:text-amber-400'
                              : ledger.status === 'creditor'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {ledger.status === 'settled'
                            ? 'تسویه کامل'
                            : formatCurrency(Math.abs(ledger.balance), displayCurrency)}
                        </div>
                        <div
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                            ledger.status === 'debtor'
                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                              : ledger.status === 'creditor'
                              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          {ledger.status === 'debtor'
                            ? 'باید از مشتری بگیرید (بدهکار)'
                            : ledger.status === 'creditor'
                            ? 'باید به ایشان بپردازید (طلبکار)'
                            : 'حساب صاف است'}
                        </div>
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openSettlementForm(ledger, 'receive')}
                          className="h-9 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 flex items-center gap-1"
                        >
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          <span>دریافت وجه</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openSettlementForm(ledger, 'pay')}
                          className="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900/60 flex items-center gap-1"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          <span>پرداخت وجه</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartTradeForParty(ledger.party.id)}
                          className="h-9 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-bold hover:bg-teal-100 dark:hover:bg-teal-900/60 flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>فاکتور جدید</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSharePartyStatement(ledger)}
                          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-teal-500 flex items-center gap-1.5"
                        >
                          <FileText className="w-3.5 h-3.5 text-teal-600" />
                          <span>صورت‌حساب و PDF</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPartyId(isExpanded ? null : ledger.party.id)
                          }
                          className="h-9 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                        >
                          <span>ریز گردش ({toPersianDigits(ledger.entries.length)})</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteParty(ledger.party.id)}
                          className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center"
                          title="حذف طرف‌حساب"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Receive / Pay Settlement Form */}
                    {isSettlingThis && settlingParty && (
                      <form
                        onSubmit={handleSaveSettlement}
                        className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-teal-200 dark:border-teal-800 p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {settlingParty.direction === 'receive'
                              ? `ثبت دریافت وجه از ${ledger.party.name}`
                              : `ثبت پرداخت وجه به ${ledger.party.name}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSettlingParty(null)}
                            className="text-slate-400 hover:text-slate-700"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            dir="ltr"
                            value={settleAmountInput}
                            onChange={(e) => setSettleAmountInput(e.target.value)}
                            placeholder={`مبلغ (${displayCurrency === 'rial' ? 'ریال' : 'تومان'})`}
                            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold tabular-nums"
                            required
                          />
                          <select
                            value={settleBankId}
                            onChange={(e) => setSettleBankId(e.target.value)}
                            className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
                          >
                            {banks.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="w-full">
                          <JalaliDateInput
                            value={settleDate}
                            onChange={setSettleDate}
                            withTime={true}
                            label="تاریخ و ساعت تسویه"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={settleNote}
                            onChange={(e) => setSettleNote(e.target.value)}
                            placeholder="توضیحات (مثلاً کارت به کارت بابت فاکتور)"
                            className="flex-1 min-w-[180px] h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          />
                          <button
                            type="submit"
                            className="h-10 px-5 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 shrink-0"
                          >
                            ثبت در حساب مشتری و بانک
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Expandable Chronological Ledger */}
                    {isExpanded && (() => {
                      const unitLabel = displayCurrency === 'rial' ? 'ریال' : 'تومان';
                      const fmtAmt = (valToman: number) =>
                        formatNumber(displayCurrency === 'rial' ? valToman * 10 : valToman);
                      const amtCls = (valToman: number) => {
                        const len = fmtAmt(Math.abs(valToman)).length;
                        if (len >= 12) return 'text-[8.5px] min-[400px]:text-[9.5px] sm:text-xs';
                        if (len >= 9) return 'text-[9.5px] min-[400px]:text-[10.5px] sm:text-xs';
                        return 'text-[10.5px] min-[400px]:text-[11.5px] sm:text-xs';
                      };
                      return (
                        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                          <div className="px-3 py-2 bg-slate-50/70 dark:bg-slate-800/30 border-b border-slate-200/70 dark:border-slate-800 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                            <span>
                              بدهکار (بد) = فروش/طلب · بستانکار (بس) = پرداختی مشتری
                            </span>
                            <span className="font-bold shrink-0">واحد: {unitLabel}</span>
                          </div>
                          <table className="w-full table-fixed text-right text-xs border-collapse">
                            <colgroup>
                              <col className="w-[13%]" />
                              <col className="w-[23%]" />
                              <col className="w-[21%]" />
                              <col className="w-[21%]" />
                              <col className="w-[22%]" />
                            </colgroup>
                            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-[10px] sm:text-[11px]">
                              <tr>
                                <th className="py-2 px-1 font-bold text-center border-l border-slate-200/60 dark:border-slate-800">تاریخ</th>
                                <th className="py-2 px-1.5 font-bold border-l border-slate-200/60 dark:border-slate-800">شرح</th>
                                <th className="py-2 px-1 font-bold text-center border-l border-slate-200/60 dark:border-slate-800">بدهکار</th>
                                <th className="py-2 px-1 font-bold text-center border-l border-slate-200/60 dark:border-slate-800">بستانکار</th>
                                <th className="py-2 px-1 font-bold text-center">مانده</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {ledger.entries.length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="py-5 text-center text-slate-400">
                                    هنوز گردشی ثبت نشده است.
                                  </td>
                                </tr>
                              ) : (
                                ledger.entries.map((entry) => (
                                  <tr key={entry.id}>
                                    <td className="py-2 px-0.5 sm:px-1.5 text-center tabular-nums text-[9.5px] sm:text-[11px] text-slate-500 border-l border-slate-100 dark:border-slate-800 overflow-hidden">
                                      {entry.date ? formatJalaliNumeric(entry.date).slice(5) : 'اول دوره'}
                                    </td>
                                    <td className="py-2 px-1 sm:px-2 border-l border-slate-100 dark:border-slate-800 overflow-hidden break-words">
                                      <div className="font-semibold text-[10px] sm:text-xs text-slate-900 dark:text-white leading-snug line-clamp-2">
                                        {entry.title}
                                      </div>
                                      {entry.note && (
                                        <div className="text-[9px] sm:text-[10px] text-slate-400 truncate mt-0.5">{entry.note}</div>
                                      )}
                                    </td>
                                    <td className="py-2 px-0.5 sm:px-1.5 text-center text-rose-700 dark:text-rose-400 border-l border-slate-100 dark:border-slate-800 overflow-hidden">
                                      {entry.debit > 0 ? (
                                        <span dir="ltr" className={`inline-block max-w-full font-bold tabular-nums leading-tight ${amtCls(entry.debit)}`}>
                                          {fmtAmt(entry.debit)}
                                        </span>
                                      ) : '—'}
                                    </td>
                                    <td className="py-2 px-0.5 sm:px-1.5 text-center text-emerald-700 dark:text-emerald-400 border-l border-slate-100 dark:border-slate-800 overflow-hidden">
                                      {entry.credit > 0 ? (
                                        <span dir="ltr" className={`inline-block max-w-full font-bold tabular-nums leading-tight ${amtCls(entry.credit)}`}>
                                          {fmtAmt(entry.credit)}
                                        </span>
                                      ) : '—'}
                                    </td>
                                    <td className="py-2 px-0.5 sm:px-1.5 text-center overflow-hidden">
                                      {entry.runningBalance === 0 ? (
                                        <span className="text-[10px] font-bold text-slate-400">تسویه</span>
                                      ) : (
                                        <div className="flex flex-col items-center justify-center min-w-0">
                                          <span dir="ltr" className={`inline-block max-w-full font-bold tabular-nums leading-tight ${amtCls(entry.runningBalance)}`}>
                                            {fmtAmt(Math.abs(entry.runningBalance))}
                                          </span>
                                          <span className={`text-[8.5px] font-black px-1 rounded mt-0.5 ${entry.runningBalance > 0 ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'}`}>
                                            {entry.runningBalance > 0 ? 'بد' : 'بس'}
                                          </span>
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Products & Inventory Management */
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">تنوع کالاها</div>
              <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {toPersianDigits(inventoryStats.totalCount)} قلم
              </div>
            </div>
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">ارزش انبار</div>
              <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {formatCurrency(inventoryStats.totalValue, displayCurrency)}
              </div>
            </div>
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs text-slate-500">کمبود موجودی</div>
                <div
                  className={`text-base font-extrabold tabular-nums mt-1 ${
                    inventoryStats.lowStock > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {toPersianDigits(inventoryStats.lowStock)} کالا
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProductForm((v) => !v)}
                className="h-9 px-3 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 shrink-0 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">کالای جدید</span>
              </button>
            </div>
          </div>

          {showProductForm && (
            <form
              onSubmit={handleSaveProduct}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4"
            >
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                {editingProductId ? 'ویرایش مشخصات کالا' : 'تعریف کالای جدید'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="نام کالا"
                  className="h-11 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  required
                />
                <input
                  type="text"
                  dir="ltr"
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value)}
                  placeholder="کد کالا (اختیاری)"
                  className="h-11 px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={pCategory}
                    onChange={(e) => setPCategory(e.target.value)}
                    placeholder="دسته‌بندی"
                    className="h-11 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <input
                    type="text"
                    value={pUnit}
                    onChange={(e) => setPUnit(e.target.value)}
                    placeholder="واحد (عدد)"
                    className="h-11 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={pBuyPrice}
                  onChange={(e) => setPBuyPrice(e.target.value)}
                  placeholder={`قیمت خرید (${displayCurrency === 'rial' ? 'ریال' : 'تومان'})`}
                  className="h-11 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                  required
                />
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={pSellPrice}
                  onChange={(e) => setPSellPrice(e.target.value)}
                  placeholder={`قیمت فروش (${displayCurrency === 'rial' ? 'ریال' : 'تومان'})`}
                  className="h-11 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                  required
                />
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={pStock}
                  onChange={(e) => setPStock(e.target.value)}
                  placeholder="موجودی فعلی"
                  className="h-11 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                  required
                />
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={pMinStock}
                  onChange={(e) => setPMinStock(e.target.value)}
                  placeholder="حداقل هشدار"
                  className="h-11 px-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={resetProductForm}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-teal-600 text-white text-xs font-bold hover:bg-teal-700"
                >
                  {editingProductId ? 'بروزرسانی کالا' : 'ثبت کالا در انبار'}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800">
              <div className="relative max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجو در نام یا کد کالا..."
                  className="w-full h-10 pr-10 pl-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredProducts.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">کالایی یافت نشد.</div>
              ) : (
                filteredProducts.map((p) => {
                  const isLow = p.stock <= p.minStock;
                  const margin = p.sellPrice - p.buyPrice;
                  return (
                    <div
                      key={p.id}
                      className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                            isLow
                              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Package className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {p.name}
                            </span>
                            {isLow && (
                              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1 shrink-0">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                کمبود
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {p.sku} · خرید: {formatCurrency(p.buyPrice, displayCurrency)} · فروش:{' '}
                            {formatCurrency(p.sellPrice, displayCurrency)} · سود واحد:{' '}
                            <span className="text-teal-700 dark:text-teal-400 font-semibold">
                              {formatCurrency(margin, displayCurrency)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {toPersianDigits(p.stock)} {p.unit}
                        </div>
                        <button
                          type="button"
                          onClick={() => startEditProduct(p)}
                          className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          ویرایش
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(p.id)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="حذف کالا"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
