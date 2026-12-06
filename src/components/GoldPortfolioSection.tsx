import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Coins,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { JalaliDateInput } from './JalaliDateInput';
import type {
  BankAccount,
  DisplayCurrency,
  PortfolioAssetType,
  PortfolioRates,
  PortfolioTrade,
} from '../types';
import { fetchLiveRatesFromAlanchand } from '../utils/alanchandRates';
import {
  formatCurrency,
  formatJalaliDateTime,
  getTodayIsoLocal,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/jalali';
import {
  computePortfolioSummary,
  getAssetMeta,
  PORTFOLIO_ASSETS,
} from '../utils/portfolioMath';

interface GoldPortfolioSectionProps {
  trades: PortfolioTrade[];
  rates: PortfolioRates;
  banks: BankAccount[];
  displayCurrency: DisplayCurrency;
  onAddPortfolioTrade: (
    trade: Omit<PortfolioTrade, 'id' | 'linkedTransactionId'>,
    syncBank: boolean
  ) => void;
  onDeletePortfolioTrade: (tradeId: string) => void;
  onUpdatePortfolioRates: (rates: PortfolioRates) => void;
}

export const GoldPortfolioSection: React.FC<GoldPortfolioSectionProps> = ({
  trades,
  rates,
  banks,
  displayCurrency,
  onAddPortfolioTrade,
  onDeletePortfolioTrade,
  onUpdatePortfolioRates,
}) => {
  const [showRatesEditor, setShowRatesEditor] = useState(false);
  const [draftRates, setDraftRates] = useState<Record<PortfolioAssetType, string>>(() => {
    const init = {} as Record<PortfolioAssetType, string>;
    for (const asset of PORTFOLIO_ASSETS) {
      init[asset.id] = String(rates[asset.id] ?? asset.defaultRate);
    }
    return init;
  });

  // Trade Form State
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [assetType, setAssetType] = useState<PortfolioAssetType>('gold18k');
  const [quantityInput, setQuantityInput] = useState('');
  const [unitPriceInput, setUnitPriceInput] = useState(() => String(rates.gold18k || 4650000));
  const [feeInput, setFeeInput] = useState('');
  const [tradeDate, setTradeDate] = useState(getTodayIsoLocal());
  const [syncBank, setSyncBank] = useState(true);
  const [bankId, setBankId] = useState(banks[0]?.id || '');
  const [note, setNote] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | PortfolioAssetType>('all');

  const summary = useMemo(() => computePortfolioSummary(trades, rates), [trades, rates]);

  const selectedMeta = getAssetMeta(assetType);
  const selectedHolding = summary.holdings.find((h) => h.assetType === assetType);

  const [syncingLive, setSyncingLive] = useState(false);
  const [liveStatusLabel, setLiveStatusLabel] = useState<string>('');
  const [mesghalLive, setMesghalLive] = useState<number>(
    Math.round((rates.gold_melted || 26005355) * 4.3318)
  );

  const openRatesEditor = () => {
    const next = {} as Record<PortfolioAssetType, string>;
    for (const asset of PORTFOLIO_ASSETS) {
      next[asset.id] = String(rates[asset.id] ?? asset.defaultRate);
    }
    setDraftRates(next);
    setShowRatesEditor((v) => !v);
  };

  const handleFetchFromAlanchand = async () => {
    setSyncingLive(true);
    try {
      const res = await fetchLiveRatesFromAlanchand();
      if (res) {
        const next = {} as Record<PortfolioAssetType, string>;
        for (const asset of PORTFOLIO_ASSETS) {
          next[asset.id] = String(res.rates[asset.id] ?? asset.defaultRate);
        }
        setDraftRates(next);
        setMesghalLive(res.mesghalToman);
        setLiveStatusLabel(`نرخ زنده از alanchand.com (${res.whenLabel})`);
        onUpdatePortfolioRates(res.rates);
        setUnitPriceInput(String(res.rates[assetType] || selectedMeta.defaultRate));
      } else {
        setLiveStatusLabel('عدم دسترسی موقت به alanchand.com؛ اینترنت را بررسی کنید.');
      }
    } finally {
      setSyncingLive(false);
    }
  };

  const handleSaveRates = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = { ...rates };
    for (const asset of PORTFOLIO_ASSETS) {
      const parsed = Number(toEnglishDigits(draftRates[asset.id] || '').replace(/[^0-9]/g, ''));
      if (parsed > 0) updated[asset.id] = parsed;
    }
    onUpdatePortfolioRates(updated);
    setUnitPriceInput(String(updated[assetType] || selectedMeta.defaultRate));
    setShowRatesEditor(false);
  };

  const handleAssetChange = (nextAsset: PortfolioAssetType) => {
    setAssetType(nextAsset);
    setUnitPriceInput(String(rates[nextAsset] ?? getAssetMeta(nextAsset).defaultRate));
  };

  const parsedQty = Number(toEnglishDigits(quantityInput).replace(/[^0-9.]/g, '')) || 0;
  const parsedUnitPrice = Number(toEnglishDigits(unitPriceInput).replace(/[^0-9]/g, '')) || 0;
  const parsedFee = Number(toEnglishDigits(feeInput).replace(/[^0-9]/g, '')) || 0;
  const estimatedTradeTotal =
    side === 'buy'
      ? Math.round(parsedQty * parsedUnitPrice + parsedFee)
      : Math.max(0, Math.round(parsedQty * parsedUnitPrice - parsedFee));

  const estimatedSellPnl =
    side === 'sell' && parsedQty > 0 && selectedHolding && selectedHolding.avgBuyPrice > 0
      ? Math.round(
          parsedQty * parsedUnitPrice - parsedFee - parsedQty * selectedHolding.avgBuyPrice
        )
      : null;

  const handleSubmitTrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedQty <= 0 || parsedUnitPrice <= 0) return;

    onAddPortfolioTrade(
      {
        assetType,
        side,
        quantity: parsedQty,
        unitPrice: parsedUnitPrice,
        fee: parsedFee,
        date: tradeDate,
        bankId: syncBank ? bankId || banks[0]?.id : undefined,
        note: note.trim(),
      },
      syncBank
    );

    setQuantityInput('');
    setFeeInput('');
    setNote('');
    setTradeDate(getTodayIsoLocal());
  };

  const filteredHistory = useMemo(() => {
    const base =
      historyFilter === 'all' ? trades : trades.filter((t) => t.assetType === historyFilter);
    return [...base].sort((a, b) => b.date.localeCompare(a.date));
  }, [trades, historyFilter]);

  // SVG Donut Geometry
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    let offset = 0;
    return summary.activeHoldings.map((h) => {
      const fraction = summary.totalCurrentValue > 0 ? h.currentValue / summary.totalCurrentValue : 0;
      const strokeLength = fraction * donutCircumference;
      const seg = {
        ...h,
        strokeLength,
        dashOffset: -offset,
      };
      offset += strokeLength;
      return seg;
    });
  }, [summary.activeHoldings, summary.totalCurrentValue, donutCircumference]);

  const formatQty = (val: number, unit: string) => {
    const formatted = val.toLocaleString('en-US', {
      maximumFractionDigits: unit === 'گرم' ? 3 : 2,
    });
    return `${toPersianDigits(formatted)} ${unit}`;
  };

  const isTotalPositive = summary.totalUnrealizedPnl >= 0;

  return (
    <div className="space-y-5">
      {/* Focal Portfolio Hero Card */}
      <div className="relative overflow-hidden rounded-[28px] glass-panel p-5 sm:p-6 space-y-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-16 w-64 h-64 rounded-full bg-teal-500/20 dark:bg-[#b4f434]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-12 w-56 h-56 rounded-full bg-amber-500/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs text-slate-600 dark:text-slate-300/80 font-medium">
              ارزش روز کل پرتفوی طلا، سکه و ارز
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums tracking-tight mt-1.5">
              {formatCurrency(summary.totalCurrentValue, displayCurrency)}
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                معادل{' '}
                <strong className="text-amber-600 dark:text-amber-300 font-bold">
                  {toPersianDigits(summary.totalGoldEquivalentGrams.toLocaleString('en-US'))} گرم
                </strong>{' '}
                طلای ۱۸ عیار
              </span>
              <span className="opacity-40">·</span>
              <span>
                طلای ۱۸ عیار:{' '}
                {toPersianDigits((rates.gold18k || 0).toLocaleString('en-US'))} ت
              </span>
              {mesghalLive > 0 && (
                <>
                  <span className="opacity-40">·</span>
                  <span>
                    مثقال آب‌شده: {toPersianDigits(mesghalLive.toLocaleString('en-US'))} ت
                  </span>
                </>
              )}
              <span className="opacity-40">·</span>
              <span className="text-emerald-700 dark:text-emerald-300 font-bold">
                دلار: {toPersianDigits((rates.usd || 0).toLocaleString('en-US'))} ت
              </span>
              <span className="opacity-40">·</span>
              <span className="text-blue-700 dark:text-blue-300 font-bold">
                یورو: {toPersianDigits((rates.eur || 0).toLocaleString('en-US'))} ت
              </span>
              <span className="opacity-40">·</span>
              <span className="text-purple-700 dark:text-purple-300 font-bold">
                درهم: {toPersianDigits((rates.aed || 0).toLocaleString('en-US'))} ت
              </span>
            </div>
            {liveStatusLabel && (
              <div className="text-[11px] text-teal-700 dark:text-[#b4f434] font-semibold mt-1">
                {liveStatusLabel}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleFetchFromAlanchand()}
              disabled={syncingLive}
              className="h-10 px-3.5 rounded-2xl bg-teal-600 dark:bg-[#b4f434] hover:opacity-95 text-white dark:text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition-all disabled:opacity-60 shadow-sm"
              title="دریافت مستقیم نرخ طلا، سکه و دلار از سایت الان‌چند (alanchand.com)"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingLive ? 'animate-spin' : ''}`} />
              <span>{syncingLive ? 'در حال دریافت...' : 'نرخ زنده alanchand.com'}</span>
            </button>

            <button
              type="button"
              onClick={openRatesEditor}
              className="h-10 px-3.5 rounded-2xl glass-subtle hover:bg-black/5 dark:hover:bg-white/10 text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5 transition-colors"
            >
              {showRatesEditor ? <X className="w-4 h-4" /> : <Edit3 className="w-3.5 h-3.5" />}
              <span>{showRatesEditor ? 'بستن' : 'ویرایش دستی'}</span>
            </button>
          </div>
        </div>

        {/* 3 Clean P&L Metrics */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-900/10 dark:border-white/10">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">بهای تمام‌شده (سرمایه فعلی)</div>
            <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
              {formatCurrency(summary.totalCostBasis, displayCurrency)}
            </div>
          </div>

          <div className="sm:border-r sm:border-slate-900/10 sm:dark:border-white/10 sm:pr-4">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">سود / زیان باز (نسبت به نرخ روز)</div>
            <div
              className={`text-sm sm:text-base font-extrabold tabular-nums mt-1 flex items-center gap-1.5 ${
                isTotalPositive ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
              }`}
            >
              {isTotalPositive ? (
                <TrendingUp className="w-4 h-4 shrink-0" />
              ) : (
                <TrendingDown className="w-4 h-4 shrink-0" />
              )}
              <span>
                {summary.totalUnrealizedPnl >= 0 ? '+' : '−'}{' '}
                {formatCurrency(Math.abs(summary.totalUnrealizedPnl), displayCurrency)}
              </span>
              <span className="text-xs font-bold opacity-90">
                ({summary.totalUnrealizedPnlPct >= 0 ? '+' : ''}
                {toPersianDigits(summary.totalUnrealizedPnlPct)}٪)
              </span>
            </div>
          </div>

          <div className="sm:border-r sm:border-slate-900/10 sm:dark:border-white/10 sm:pr-4">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">سود محقق‌شده (از فروش‌های قبلی)</div>
            <div
              className={`text-sm sm:text-base font-extrabold tabular-nums mt-1 ${
                summary.totalRealizedPnl >= 0 ? 'text-teal-700 dark:text-[#b4f434]' : 'text-rose-700 dark:text-rose-300'
              }`}
            >
              {summary.totalRealizedPnl >= 0 ? '+' : '−'}{' '}
              {formatCurrency(Math.abs(summary.totalRealizedPnl), displayCurrency)}
            </div>
          </div>
        </div>

        {/* Inline Live Market Rates Editor */}
        <AnimatePresence initial={false}>
          {showRatesEditor && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              onSubmit={handleSaveRates}
              className="relative z-10 overflow-hidden pt-4 border-t border-slate-900/10 dark:border-white/10 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-teal-700 dark:text-[#b4f434]">
                  نرخ روز بازار (تومان) — سود و زیان پرتفوی بلافاصله محاسبه می‌شود
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {PORTFOLIO_ASSETS.map((asset) => (
                  <div key={asset.id}>
                    <label className="block text-[10px] text-slate-600 dark:text-slate-300 mb-1 truncate">
                      {asset.shortLabel} ({asset.unit})
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={draftRates[asset.id] || ''}
                      onChange={(e) =>
                        setDraftRates((prev) => ({ ...prev, [asset.id]: e.target.value }))
                      }
                      className="w-full h-9 px-2.5 rounded-xl glass-input text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRatesEditor(false)}
                  className="h-9 px-3.5 rounded-xl glass-subtle text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/15"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>اعمال نرخ‌های روز</span>
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      {/* Allocation Donut + Active Holdings Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Donut Allocation Card */}
        <div className="lg:col-span-5 rounded-3xl glass-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              ترکیب سبد دارایی
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {toPersianDigits(summary.activeHoldings.length)} دارایی فعال
            </span>
          </div>

          {summary.activeHoldings.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Coins className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                هنوز دارایی در پرتفوی ندارید. اولین خرید طلا، سکه یا دلار را ثبت کنید.
              </p>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <div className="relative w-36 h-36 shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="15"
                    className="text-slate-900/10 dark:text-white/10"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.assetType}
                      cx="60"
                      cy="60"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.meta.color}
                      strokeWidth="15"
                      strokeDasharray={`${seg.strokeLength} ${donutCircumference}`}
                      strokeDashoffset={seg.dashOffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                  <span className="text-[10px] text-slate-500">بازده کل</span>
                  <span
                    className={`text-sm font-extrabold tabular-nums ${
                      isTotalPositive
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {summary.totalUnrealizedPnlPct >= 0 ? '+' : ''}
                    {toPersianDigits(summary.totalUnrealizedPnlPct)}٪
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2.5">
                {summary.activeHoldings.map((h) => (
                  <div
                    key={h.assetType}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: h.meta.color }}
                      />
                      <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {h.meta.shortLabel}
                      </span>
                    </div>
                    <div className="text-left shrink-0 tabular-nums">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {toPersianDigits(h.allocationPct)}٪
                      </span>
                      <span className="text-slate-400 mr-1.5 text-[11px]">
                        ({formatQty(h.quantity, h.meta.unit)})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Detailed Per-Asset Holdings Table */}
        <div className="lg:col-span-7 rounded-3xl glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-900/10 dark:border-white/10 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              ریز دارایی‌ها، میانگین خرید و سود/زیان
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">محاسبه میانگین موزون</span>
          </div>

          {summary.activeHoldings.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              موجودی فعالی ثبت نشده است.
            </div>
          ) : (
            <div className="divide-y divide-slate-900/10 dark:divide-white/10">
              {summary.activeHoldings.map((row) => {
                const pos = row.unrealizedPnl >= 0;
                return (
                  <div
                    key={row.assetType}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0 mt-0.5"
                        style={{ backgroundColor: row.meta.color }}
                      >
                        <Coins className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {row.meta.label}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>موجودی: {formatQty(row.quantity, row.meta.unit)}</span>
                          <span>·</span>
                          <span>میانگین خرید: {formatCurrency(row.avgBuyPrice, displayCurrency)}</span>
                          <span>·</span>
                          <span>نرخ روز: {formatCurrency(row.marketRate, displayCurrency)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 border-t sm:border-t-0 border-slate-900/10 dark:border-white/10 pt-2.5 sm:pt-0">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {formatCurrency(row.currentValue, displayCurrency)}
                      </div>
                      <div
                        className={`text-xs font-bold tabular-nums ${
                          pos
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {pos ? '+' : '−'}{' '}
                        {formatCurrency(Math.abs(row.unrealizedPnl), displayCurrency)} (
                        {row.unrealizedPnlPct >= 0 ? '+' : ''}
                        {toPersianDigits(row.unrealizedPnlPct)}٪)
                      </div>
                      {row.realizedPnl !== 0 && (
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                          سود فروش‌های قبلی: {row.realizedPnl >= 0 ? '+' : '−'}
                          {formatCurrency(Math.abs(row.realizedPnl), displayCurrency)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Buy/Sell Form + Trade History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSubmitTrade}
          className="lg:col-span-5 rounded-3xl glass-card p-5 space-y-4 h-fit"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              ثبت خرید یا فروش طلا و ارز
            </h3>
            {selectedHolding && selectedHolding.quantity > 0 && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                موجودی فعلی: {formatQty(selectedHolding.quantity, selectedMeta.unit)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 glass-subtle rounded-2xl">
            <button
              type="button"
              onClick={() => setSide('buy')}
              className={`h-10 rounded-xl text-xs font-bold transition-all ${
                side === 'buy'
                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              خرید (پس‌انداز)
            </button>
            <button
              type="button"
              onClick={() => setSide('sell')}
              className={`h-10 rounded-xl text-xs font-bold transition-all ${
                side === 'sell'
                  ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              فروش (نقد کردن)
            </button>
          </div>

          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
              نوع دارایی
            </label>
            <select
              value={assetType}
              onChange={(e) => handleAssetChange(e.target.value as PortfolioAssetType)}
              className="w-full h-11 px-3 rounded-xl glass-input text-xs font-bold text-slate-900 dark:text-white"
            >
              {PORTFOLIO_ASSETS.map((a) => (
                <option key={a.id} value={a.id} className="dark:bg-slate-900">
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                مقدار ({selectedMeta.unit})
              </label>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={quantityInput}
                onChange={(e) => setQuantityInput(e.target.value)}
                placeholder={selectedMeta.unit === 'گرم' ? '2.5' : '1'}
                className="w-full h-11 px-3 rounded-xl glass-input text-sm font-bold tabular-nums text-slate-900 dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                قیمت واحد (تومان)
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={unitPriceInput}
                onChange={(e) => setUnitPriceInput(e.target.value)}
                className="w-full h-11 px-3 rounded-xl glass-input text-sm font-bold tabular-nums text-slate-900 dark:text-white"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              اجرت / کارمزد (تومان)
            </label>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={feeInput}
              onChange={(e) => setFeeInput(e.target.value)}
              placeholder="0"
              className="w-full h-10 px-3 rounded-xl glass-input text-xs tabular-nums text-slate-900 dark:text-white"
            />
          </div>

          <JalaliDateInput
            value={tradeDate}
            onChange={setTradeDate}
            withTime={true}
            label="تاریخ و ساعت"
          />

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <span>ثبت خودکار در گردش حساب بانکی</span>
              <input
                type="checkbox"
                checked={syncBank}
                onChange={(e) => setSyncBank(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
            </label>

            {syncBank && (
              <select
                value={bankId}
                onChange={(e) => setBankId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl glass-input text-xs font-semibold text-slate-900 dark:text-white"
              >
                {banks.map((b) => (
                  <option key={b.id} value={b.id} className="dark:bg-slate-900">
                    {side === 'buy' ? 'برداشت از: ' : 'واریز به: '}
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="توضیحات (مثلاً خرید از طلافروشی یا پس‌انداز ماهانه)"
            className="w-full h-10 px-3 rounded-xl glass-input text-xs text-slate-900 dark:text-white"
          />

          {estimatedTradeTotal > 0 && (
            <div className="pt-2.5 border-t border-slate-900/10 dark:border-white/10 space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">ارزش خالص این معامله:</span>
                <span className="font-extrabold text-sm text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(estimatedTradeTotal, displayCurrency)}
                </span>
              </div>
              {estimatedSellPnl !== null && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">سود/زیان برآوردی این فروش:</span>
                  <span
                    className={`font-bold tabular-nums ${
                      estimatedSellPnl >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {estimatedSellPnl >= 0 ? '+' : '−'}{' '}
                    {formatCurrency(Math.abs(estimatedSellPnl), displayCurrency)}
                  </span>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={parsedQty <= 0 || parsedUnitPrice <= 0}
            className="w-full h-12 rounded-2xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 disabled:opacity-40 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>
              {side === 'buy' ? 'ثبت خرید در پرتفوی' : 'ثبت فروش و محاسبه سود محقق‌شده'}
            </span>
          </button>
        </form>

        {/* Portfolio Trade History */}
        <div className="lg:col-span-7 rounded-3xl glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              تاریخچه معاملات طلا، سکه و دلار
            </h3>
            <select
              value={historyFilter}
              onChange={(e) =>
                setHistoryFilter(e.target.value as 'all' | PortfolioAssetType)
              }
              className="h-8 px-2.5 rounded-xl glass-input text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="all" className="dark:bg-slate-900">همه دارایی‌ها ({toPersianDigits(trades.length)})</option>
              {PORTFOLIO_ASSETS.map((a) => (
                <option key={a.id} value={a.id} className="dark:bg-slate-900">
                  {a.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-slate-900/10 dark:divide-white/10">
            {filteredHistory.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                هنوز معامله‌ای در این بخش ثبت نشده است.
              </div>
            ) : (
              filteredHistory.map((tr) => {
                const meta = getAssetMeta(tr.assetType);
                const isBuy = tr.side === 'buy';
                const total = isBuy
                  ? Math.round(tr.quantity * tr.unitPrice + (tr.fee || 0))
                  : Math.max(0, Math.round(tr.quantity * tr.unitPrice - (tr.fee || 0)));
                const bankName = tr.bankId
                  ? banks.find((b) => b.id === tr.bankId)?.name
                  : undefined;

                return (
                  <div
                    key={tr.id}
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                          isBuy
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {isBuy ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {isBuy ? 'خرید' : 'فروش'} {formatQty(tr.quantity, meta.unit)}{' '}
                          {meta.shortLabel}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 truncate">
                          فی: {formatCurrency(tr.unitPrice, displayCurrency)}
                          {tr.fee > 0
                            ? ` · اجرت: ${formatCurrency(tr.fee, displayCurrency)}`
                            : ''}
                          {bankName ? ` · ${bankName}` : ''} · {formatJalaliDateTime(tr.date)}
                        </div>
                        {tr.note && (
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {tr.note}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-left">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(total, displayCurrency)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeletePortfolioTrade(tr.id)}
                        className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center"
                        title="حذف معامله"
                        aria-label="حذف معامله"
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
    </div>
  );
};
