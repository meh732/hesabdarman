import React from 'react';
import { Coins, Sparkles } from 'lucide-react';
import type {
  DisplayCurrency,
  PortfolioAssetType,
  PortfolioRates,
} from '../types';
import { formatCurrency, toEnglishDigits, toPersianDigits } from '../utils/jalali';
import { getAssetMeta, PORTFOLIO_ASSETS } from '../utils/portfolioMath';

export interface AssetTradeDraft {
  assetType: PortfolioAssetType;
  quantityInput: string; // string so decimals like "2.35" stay editable
  feeInput: string; // in displayCurrency (toman or rial)
}

export interface AssetTradeResolved {
  assetType: PortfolioAssetType;
  quantity: number;
  unitPrice: number; // Toman per unit
  fee: number; // Toman
}

export function resolveAssetTradeFromAmount(
  draft: AssetTradeDraft,
  totalAmountToman: number,
  side: 'buy' | 'sell',
  displayCurrency: DisplayCurrency
): AssetTradeResolved | null {
  const cleanQty = Number(
    toEnglishDigits(draft.quantityInput)
      .replace(/[^\d.,]/g, '')
      .replace(',', '.')
  );
  if (!Number.isFinite(cleanQty) || cleanQty <= 0) return null;

  const rawFee = Number(toEnglishDigits(draft.feeInput).replace(/[^\d]/g, '')) || 0;
  const feeToman = displayCurrency === 'rial' ? Math.round(rawFee / 10) : rawFee;

  const baseTotal =
    side === 'buy'
      ? Math.max(0, totalAmountToman - feeToman)
      : totalAmountToman + feeToman;
  const unitPrice = cleanQty > 0 ? Math.round(baseTotal / cleanQty) : 0;

  return {
    assetType: draft.assetType,
    quantity: Number(cleanQty.toFixed(4)),
    unitPrice,
    fee: feeToman,
  };
}

interface AssetDetailsFieldsProps {
  draft: AssetTradeDraft;
  onChange: (next: AssetTradeDraft) => void;
  totalAmountToman: number;
  side: 'buy' | 'sell';
  displayCurrency: DisplayCurrency;
  portfolioRates?: PortfolioRates;
}

export const AssetDetailsFields: React.FC<AssetDetailsFieldsProps> = ({
  draft,
  onChange,
  totalAmountToman,
  side,
  displayCurrency,
  portfolioRates,
}) => {
  const meta = getAssetMeta(draft.assetType);
  const resolved = resolveAssetTradeFromAmount(draft, totalAmountToman, side, displayCurrency);
  const marketRate = portfolioRates?.[draft.assetType] || meta.defaultRate;

  const handleAutoQtyFromRate = () => {
    if (!totalAmountToman || !marketRate || marketRate <= 0) return;
    const rawFee = Number(toEnglishDigits(draft.feeInput).replace(/[^\d]/g, '')) || 0;
    const feeToman = displayCurrency === 'rial' ? Math.round(rawFee / 10) : rawFee;
    const baseTotal =
      side === 'buy'
        ? Math.max(0, totalAmountToman - feeToman)
        : totalAmountToman + feeToman;
    const qty = baseTotal / marketRate;
    onChange({
      ...draft,
      quantityInput:
        meta.step === '1'
          ? String(Math.max(0.01, Math.round(qty * 100) / 100))
          : String(Math.round(qty * 1000) / 1000),
    });
  };

  return (
    <div className="rounded-2xl glass-subtle border border-amber-500/35 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-700 dark:text-amber-300">
          <Coins className="w-4 h-4 shrink-0" />
          <span>مشخصات {side === 'buy' ? 'خرید' : 'فروش'} طلا / سکه / ارز</span>
        </div>
        {totalAmountToman > 0 && marketRate > 0 && (
          <button
            type="button"
            onClick={handleAutoQtyFromRate}
            className="h-7 px-2.5 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[10px] font-bold hover:bg-amber-500/25 inline-flex items-center gap-1 transition-colors"
          >
            <Sparkles className="w-3 h-3" />
            <span>محاسبه {meta.unit} از نرخ روز</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            نوع دارایی
          </label>
          <select
            value={draft.assetType}
            onChange={(e) =>
              onChange({ ...draft, assetType: e.target.value as PortfolioAssetType })
            }
            className="w-full h-10 px-3 rounded-xl glass-input text-xs font-bold text-slate-900 dark:text-white"
          >
            {PORTFOLIO_ASSETS.map((a) => (
              <option key={a.id} value={a.id} className="dark:bg-slate-900">
                {a.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            مقدار ({meta.unit})
          </label>
          <input
            type="text"
            inputMode="decimal"
            dir="ltr"
            value={draft.quantityInput}
            onChange={(e) =>
              onChange({
                ...draft,
                quantityInput: toEnglishDigits(e.target.value).replace(/[^\d.,]/g, ''),
              })
            }
            placeholder={meta.unit === 'گرم' ? 'مثلاً 2.45' : 'مثلاً 1'}
            className="w-full h-10 px-3 rounded-xl glass-input text-xs font-extrabold tabular-nums text-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            اجرت / کارمزد ({displayCurrency === 'rial' ? 'ریال' : 'تومان'} — اختیاری)
          </label>
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={draft.feeInput}
            onChange={(e) =>
              onChange({
                ...draft,
                feeInput: toEnglishDigits(e.target.value).replace(/[^\d]/g, ''),
              })
            }
            placeholder="0"
            className="w-full h-10 px-3 rounded-xl glass-input text-xs font-bold tabular-nums text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {resolved && resolved.quantity > 0 ? (
        <div className="rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed space-y-0.5">
          <div className="font-bold tabular-nums">
            {side === 'buy' ? 'خرید' : 'فروش'} {toPersianDigits(resolved.quantity)} {meta.unit}{' '}
            {meta.shortLabel}
            {resolved.unitPrice > 0 && (
              <> · نرخ هر {meta.unit}: {formatCurrency(resolved.unitPrice, displayCurrency)}</>
            )}
          </div>
          <div className="opacity-85">
            به‌طور خودکار هم در همین سند بانکی و هم در «پرتفوی طلا و ارز» ذخیره/بروزرسانی می‌شود (بدون نیاز به ثبت دوباره!).
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          مقدار ({meta.unit}) را وارد کنید تا این معامله همزمان در «پرتفوی طلا و ارز» هم ثبت شود و دیگر نیازی به ثبت دوباره نباشد.
        </p>
      )}
    </div>
  );
};
