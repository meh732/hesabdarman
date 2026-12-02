import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import {
  getCurrentJalali,
  getJalaliMonthDays,
  isoToJalali,
  JALALI_MONTHS,
  jalaliToGregorian,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/jalali';

interface JalaliDateInputProps {
  value: string; // ISO string e.g. YYYY-MM-DDTHH:mm or YYYY-MM-DD
  onChange: (isoString: string) => void;
  withTime?: boolean;
  label?: string;
  className?: string;
}

export const JalaliDateInput: React.FC<JalaliDateInputProps> = ({
  value,
  onChange,
  withTime = false,
  label,
  className = '',
}) => {
  const parsed = isoToJalali(value || new Date().toISOString());
  const [jy, setJy] = useState<number>(parsed.jy);
  const [jm, setJm] = useState<number>(parsed.jm);
  const [jd, setJd] = useState<number>(parsed.jd);
  const [hh, setHh] = useState<string>(parsed.hh || '12');
  const [mm, setMm] = useState<string>(parsed.mm || '00');

  useEffect(() => {
    if (!value) return;
    const next = isoToJalali(value);
    setJy(next.jy);
    setJm(next.jm);
    setJd(next.jd);
    if (next.hh) setHh(next.hh);
    if (next.mm) setMm(next.mm);
  }, [value]);

  const currentYear = getCurrentJalali().jy;
  const yearOptions = Array.from({ length: 21 }, (_, idx) => currentYear - 10 + idx);
  if (!yearOptions.includes(jy)) {
    yearOptions.push(jy);
    yearOptions.sort((a, b) => a - b);
  }

  const maxDays = getJalaliMonthDays(jy, jm);

  const updateParent = (
    newJy: number,
    newJm: number,
    newJd: number,
    newHh: string,
    newMm: string
  ) => {
    const validD = Math.min(newJd, getJalaliMonthDays(newJy, newJm));
    try {
      const { gy, gm, gd } = jalaliToGregorian(newJy, newJm, validD);
      const yStr = String(gy).padStart(4, '0');
      const mStr = String(gm).padStart(2, '0');
      const dStr = String(gd).padStart(2, '0');
      if (withTime) {
        const cleanH = String(Math.min(23, Math.max(0, Number(newHh) || 0))).padStart(2, '0');
        const cleanM = String(Math.min(59, Math.max(0, Number(newMm) || 0))).padStart(2, '0');
        onChange(`${yStr}-${mStr}-${dStr}T${cleanH}:${cleanM}`);
      } else {
        onChange(`${yStr}-${mStr}-${dStr}`);
      }
    } catch {}
  };

  return (
    <div className={`w-full min-w-0 space-y-2 ${className}`}>
      {label && (
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          {label}
        </label>
      )}

      {/* Day / Month / Year — Always readable, never squished */}
      <div className="grid grid-cols-[68px_minmax(0,1fr)_82px] sm:grid-cols-[76px_minmax(0,1fr)_90px] gap-1.5 w-full min-w-0">
        {/* Day */}
        <select
          value={Math.min(jd, maxDays)}
          onChange={(e) => {
            const val = Number(e.target.value);
            setJd(val);
            updateParent(jy, jm, val, hh, mm);
          }}
          className="w-full min-w-0 h-11 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-center text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          aria-label="روز"
        >
          {Array.from({ length: maxDays }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {toPersianDigits(d)}
            </option>
          ))}
        </select>

        {/* Month */}
        <select
          value={jm}
          onChange={(e) => {
            const mVal = Number(e.target.value);
            setJm(mVal);
            const newMax = getJalaliMonthDays(jy, mVal);
            const validD = Math.min(jd, newMax);
            setJd(validD);
            updateParent(jy, mVal, validD, hh, mm);
          }}
          className="w-full min-w-0 h-11 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          aria-label="ماه"
        >
          {JALALI_MONTHS.map((name, idx) => (
            <option key={idx + 1} value={idx + 1}>
              {name}
            </option>
          ))}
        </select>

        {/* Year */}
        <select
          value={jy}
          onChange={(e) => {
            const yVal = Number(e.target.value);
            setJy(yVal);
            const newMax = getJalaliMonthDays(yVal, jm);
            const validD = Math.min(jd, newMax);
            setJd(validD);
            updateParent(yVal, jm, validD, hh, mm);
          }}
          className="w-full min-w-0 h-11 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-center tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
          aria-label="سال"
        >
          {yearOptions.map((y) => (
            <option key={y} value={y}>
              {toPersianDigits(y)}
            </option>
          ))}
        </select>
      </div>

      {/* Time Row — Contained cleanly inside the card width */}
      {withTime && (
        <div className="flex items-center justify-between gap-2 w-full min-w-0 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/70">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5 shrink-0">
            <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>ساعت ثبت</span>
          </span>
          <div dir="ltr" className="flex items-center gap-1 shrink-0">
            <input
              type="text"
              inputMode="numeric"
              maxLength={2}
              value={hh}
              onChange={(e) => {
                const raw = toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 2);
                setHh(raw);
                if (raw.length > 0) updateParent(jy, jm, jd, raw, mm);
              }}
              onBlur={() => {
                const padded = String(Math.min(23, Math.max(0, Number(hh) || 0))).padStart(2, '0');
                setHh(padded);
                updateParent(jy, jm, jd, padded, mm);
              }}
              placeholder="12"
              aria-label="ساعت"
              className="w-11 h-7 px-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-center tabular-nums font-bold text-slate-900 dark:text-white"
            />
            <span className="text-xs font-bold text-slate-400">:</span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={2}
              value={mm}
              onChange={(e) => {
                const raw = toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 2);
                setMm(raw);
                if (raw.length > 0) updateParent(jy, jm, jd, hh, raw);
              }}
              onBlur={() => {
                const padded = String(Math.min(59, Math.max(0, Number(mm) || 0))).padStart(2, '0');
                setMm(padded);
                updateParent(jy, jm, jd, hh, padded);
              }}
              placeholder="00"
              aria-label="دقیقه"
              className="w-11 h-7 px-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-center tabular-nums font-bold text-slate-900 dark:text-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};
