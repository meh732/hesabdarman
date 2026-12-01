import React, { useState } from 'react';
import {
  isoToJalali,
  jalaliToGregorian,
  getJalaliMonthDays,
  JALALI_MONTHS,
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

  const maxDays = getJalaliMonthDays(jy, jm);

  const updateParent = (newJy: number, newJm: number, newJd: number, newHh: string, newMm: string) => {
    const validD = Math.min(newJd, getJalaliMonthDays(newJy, newJm));
    try {
      const { gy, gm, gd } = jalaliToGregorian(newJy, newJm, validD);
      const yStr = String(gy).padStart(4, '0');
      const mStr = String(gm).padStart(2, '0');
      const dStr = String(gd).padStart(2, '0');
      if (withTime) {
        onChange(`${yStr}-${mStr}-${dStr}T${newHh.padStart(2, '0')}:${newMm.padStart(2, '0')}`);
      } else {
        onChange(`${yStr}-${mStr}-${dStr}`);
      }
    } catch {}
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          {label}
        </label>
      )}
      <div className="grid grid-cols-3 gap-2">
        {/* Day */}
        <div>
          <select
            value={jd}
            onChange={(e) => {
              const val = Number(e.target.value);
              setJd(val);
              updateParent(jy, jm, val, hh, mm);
            }}
            className="w-full h-11 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white"
            aria-label="روز"
          >
            {Array.from({ length: maxDays }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {toPersianDigits(d)} روز
              </option>
            ))}
          </select>
        </div>

        {/* Month */}
        <div>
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
            className="w-full h-11 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white"
            aria-label="ماه"
          >
            {JALALI_MONTHS.map((name, idx) => (
              <option key={idx + 1} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>
        </div>

        {/* Year */}
        <div>
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={jy}
            onChange={(e) => {
              const clean = Number(toEnglishDigits(e.target.value).replace(/[^0-9]/g, ''));
              if (clean >= 1300 && clean <= 1500) {
                setJy(clean);
                updateParent(clean, jm, jd, hh, mm);
              } else if (!e.target.value) {
                setJy(1405);
              }
            }}
            placeholder="1405"
            className="w-full h-11 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-extrabold text-center tabular-nums text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {withTime && (
        <div className="flex items-center gap-2 pt-1">
          <span className="text-[11px] text-slate-500">ساعت:</span>
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={hh}
            onChange={(e) => {
              const h = toEnglishDigits(e.target.value).slice(0, 2);
              setHh(h);
              updateParent(jy, jm, jd, h, mm);
            }}
            placeholder="12"
            className="w-16 h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-center tabular-nums font-bold"
          />
          <span>:</span>
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            value={mm}
            onChange={(e) => {
              const m = toEnglishDigits(e.target.value).slice(0, 2);
              setMm(m);
              updateParent(jy, jm, jd, hh, m);
            }}
            placeholder="00"
            className="w-16 h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-center tabular-nums font-bold"
          />
        </div>
      )}
    </div>
  );
};
