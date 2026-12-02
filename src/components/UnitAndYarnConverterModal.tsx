import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Calendar,
  Check,
  Copy,
  RotateCcw,
  Ruler,
  Scale,
  Spool,
  X,
} from 'lucide-react';
import {
  getCurrentJalali,
  gregorianToJalali,
  jalaliToGregorian,
  JALALI_MONTHS,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/jalali';
import { registerChildBackHandler } from '../utils/notifications';

interface UnitAndYarnConverterModalProps {
  open: boolean;
  initialTab?: 'standard' | 'yarn' | 'date';
  onClose: () => void;
}

type StandardCategory = 'all' | 'weight' | 'length_area' | 'volume_temp';

interface StandardUnitPair {
  id: string;
  category: Exclude<StandardCategory, 'all'>;
  titleFa: string;
  unitA: {
    code: string;
    labelFa: string;
    labelEn: string;
  };
  unitB: {
    code: string;
    labelFa: string;
    labelEn: string;
  };
  formulaText: string;
  allowNegative?: boolean;
  defaultA: string;
  toB: (a: number) => number;
  toA: (b: number) => number;
}

const STANDARD_UNIT_PAIRS: StandardUnitPair[] = [
  {
    id: 'kg_lb',
    category: 'weight',
    titleFa: 'وزن (کیلوگرم ↔ پوند)',
    unitA: { code: 'kg', labelFa: 'کیلوگرم', labelEn: 'Kilograms' },
    unitB: { code: 'lb', labelFa: 'پوند', labelEn: 'Pounds' },
    formulaText: '1 kg = 2.2046 lb  |  1 lb = 0.4536 kg',
    defaultA: '1',
    toB: (kg) => kg * 2.20462262,
    toA: (lb) => lb * 0.45359237,
  },
  {
    id: 'g_oz',
    category: 'weight',
    titleFa: 'وزن دقیق (گرم ↔ اونس)',
    unitA: { code: 'g', labelFa: 'گرم', labelEn: 'Grams' },
    unitB: { code: 'oz', labelFa: 'اونس', labelEn: 'Ounces' },
    formulaText: '1 g = 0.0353 oz  |  1 oz = 28.350 g',
    defaultA: '100',
    toB: (g) => g * 0.03527396,
    toA: (oz) => oz * 28.3495231,
  },
  {
    id: 'gsm_ozyd2',
    category: 'weight',
    titleFa: 'گرماژ پارچه (گرم/متر² ↔ اونس/یارد²)',
    unitA: { code: 'g/m²', labelFa: 'گرم بر متر مربع (GSM)', labelEn: 'Grams / Sq. Metre' },
    unitB: { code: 'oz/yd²', labelFa: 'اونس بر یارد مربع', labelEn: 'Ounces / Sq. Yard' },
    formulaText: '1 g/m² = 0.0295 oz/yd²  |  1 oz/yd² = 33.91 g/m²',
    defaultA: '200',
    toB: (gsm) => gsm * 0.02949352,
    toA: (ozyd) => ozyd * 33.9057475,
  },
  {
    id: 'mkg_ydlb',
    category: 'weight',
    titleFa: 'متراژ وزنی نخ و پارچه (متر/کیلوگرم ↔ یارد/پوند)',
    unitA: { code: 'm/kg', labelFa: 'متر بر کیلوگرم', labelEn: 'Metres / Kilogram' },
    unitB: { code: 'yd/lb', labelFa: 'یارد بر پوند', labelEn: 'Yards / Pound' },
    formulaText: '1 m/kg = 0.4961 yd/lb  |  1 yd/lb = 2.0159 m/kg',
    defaultA: '10',
    toB: (mkg) => mkg * 0.49605465,
    toA: (ydlb) => ydlb * 2.01590691,
  },
  {
    id: 'cm_in',
    category: 'length_area',
    titleFa: 'طول دقیق (سانتی‌متر ↔ اینچ)',
    unitA: { code: 'cm', labelFa: 'سانتی‌متر', labelEn: 'Centimetres' },
    unitB: { code: 'in', labelFa: 'اینچ', labelEn: 'Inches' },
    formulaText: '1 cm = 0.3937 in  |  1 in = 2.54 cm',
    defaultA: '10',
    toB: (cm) => cm / 2.54,
    toA: (inch) => inch * 2.54,
  },
  {
    id: 'm_yd',
    category: 'length_area',
    titleFa: 'طول و متراژ (متر ↔ یارد)',
    unitA: { code: 'm', labelFa: 'متر', labelEn: 'Metres' },
    unitB: { code: 'yd', labelFa: 'یارد', labelEn: 'Yards' },
    formulaText: '1 m = 1.0936 yd  |  1 yd = 0.9144 m',
    defaultA: '1',
    toB: (m) => m * 1.0936133,
    toA: (yd) => yd * 0.9144,
  },
  {
    id: 'm2_yd2',
    category: 'length_area',
    titleFa: 'مساحت و سطح (متر مربع ↔ یارد مربع)',
    unitA: { code: 'm²', labelFa: 'متر مربع', labelEn: 'Sq. Metres' },
    unitB: { code: 'yd²', labelFa: 'یارد مربع', labelEn: 'Sq. Yards' },
    formulaText: '1 m² = 1.1960 yd²  |  1 yd² = 0.8361 m²',
    defaultA: '1',
    toB: (m2) => m2 * 1.19599005,
    toA: (yd2) => yd2 * 0.83612736,
  },
  {
    id: 'l_gal',
    category: 'volume_temp',
    titleFa: 'حجم مایعات (لیتر ↔ گالن آمریکا)',
    unitA: { code: 'L', labelFa: 'لیتر', labelEn: 'Litres' },
    unitB: { code: 'USgal', labelFa: 'گالن (آمریکا)', labelEn: 'Gallons (US)' },
    formulaText: '1 L = 0.2642 USgal  |  1 USgal = 3.7854 L',
    defaultA: '10',
    toB: (l) => l * 0.26417205,
    toA: (gal) => gal * 3.78541178,
  },
  {
    id: 'c_f',
    category: 'volume_temp',
    titleFa: 'دما (سانتی‌گراد ↔ فارنهایت)',
    unitA: { code: '°C', labelFa: 'سانتی‌گراد', labelEn: 'Celsius' },
    unitB: { code: '°F', labelFa: 'فارنهایت', labelEn: 'Fahrenheit' },
    formulaText: '°C = (°F - 32) / 1.8  |  °F = (1.8 × °C) + 32',
    allowNegative: true,
    defaultA: '25',
    toB: (c) => c * 1.8 + 32,
    toA: (f) => (f - 32) / 1.8,
  },
];

type YarnSystemId = 'NE' | 'NM' | 'YSW' | 'NK' | 'LEA' | 'LBS' | 'DEN' | 'DTEX' | 'TEX';

interface YarnSystemSpec {
  id: YarnSystemId;
  enName: string;
  faName: string;
  definitionEn: string;
  definitionFa: string;
  kind: 'indirect' | 'direct';
  toTex: (val: number) => number;
  fromTex: (tex: number) => number;
}

const YARN_SYSTEMS: YarnSystemSpec[] = [
  {
    id: 'NE',
    enName: 'ENGLISH COTTON',
    faName: 'نمره انگلیسی (پنبه)',
    definitionEn: 'No. of 840yd lengths per lb',
    definitionFa: 'تعداد کلاف ۸۴۰ یاردی در ۱ پوند (غیرمستقیم)',
    kind: 'indirect',
    toTex: (v) => 590.5412 / v,
    fromTex: (tex) => 590.5412 / tex,
  },
  {
    id: 'NM',
    enName: 'METRIC',
    faName: 'نمره متریک',
    definitionEn: 'No. of kilometres per kilogram',
    definitionFa: 'تعداد کیلومتر نخ در ۱ کیلوگرم (غیرمستقیم)',
    kind: 'indirect',
    toTex: (v) => 1000 / v,
    fromTex: (tex) => 1000 / tex,
  },
  {
    id: 'YSW',
    enName: 'WOOLLEN',
    faName: 'نمره پشمی (YSW)',
    definitionEn: 'No. of 256yd lengths per lb',
    definitionFa: 'تعداد کلاف ۲۵۶ یاردی در ۱ پوند (غیرمستقیم)',
    kind: 'indirect',
    toTex: (v) => 1937.7135 / v,
    fromTex: (tex) => 1937.7135 / tex,
  },
  {
    id: 'NK',
    enName: 'WORSTED',
    faName: 'نمره فاستونی (Worsted)',
    definitionEn: 'No. of 560yd lengths per lb',
    definitionFa: 'تعداد کلاف ۵۶۰ یاردی در ۱ پوند (غیرمستقیم)',
    kind: 'indirect',
    toTex: (v) => 885.8119 / v,
    fromTex: (tex) => 885.8119 / tex,
  },
  {
    id: 'LEA',
    enName: 'LINEN',
    faName: 'نمره کتان (Linen)',
    definitionEn: 'No. of 300yd lengths per lb',
    definitionFa: 'تعداد کلاف ۳۰۰ یاردی در ۱ پوند (غیرمستقیم)',
    kind: 'indirect',
    toTex: (v) => 1653.5155 / v,
    fromTex: (tex) => 1653.5155 / tex,
  },
  {
    id: 'LBS',
    enName: 'JUTE',
    faName: 'نمره کنف / جوت (Jute)',
    definitionEn: 'No. of lbs per 14400yds',
    definitionFa: 'وزن ۱۴٬۴۰۰ یارد به پوند (مستقیم)',
    kind: 'direct',
    toTex: (v) => v * 34.44824,
    fromTex: (tex) => tex / 34.44824,
  },
  {
    id: 'DEN',
    enName: 'DENIER',
    faName: 'دنیر (Denier)',
    definitionEn: 'No. of grams per 9000 metres',
    definitionFa: 'وزن ۹٬۰۰۰ متر نخ به گرم (مستقیم)',
    kind: 'direct',
    toTex: (v) => v / 9,
    fromTex: (tex) => tex * 9,
  },
  {
    id: 'DTEX',
    enName: 'DECITEX',
    faName: 'دسی‌تکس (Decitex)',
    definitionEn: 'No. of grams per 10000 metres',
    definitionFa: 'وزن ۱۰٬۰۰۰ متر نخ به گرم (مستقیم)',
    kind: 'direct',
    toTex: (v) => v / 10,
    fromTex: (tex) => tex * 10,
  },
  {
    id: 'TEX',
    enName: 'TEX',
    faName: 'تکس (Tex)',
    definitionEn: 'No. of grams per 1000 metres',
    definitionFa: 'وزن ۱٬۰۰۰ متر نخ به گرم (مستقیم · مبنا)',
    kind: 'direct',
    toTex: (v) => v,
    fromTex: (tex) => tex,
  },
];

function sanitizeNumericInput(raw: string, allowNegative = false): string {
  const en = toEnglishDigits(raw).replace(/,/g, '.').replace(/٫/g, '.');
  let out = '';
  let hasDot = false;
  for (let i = 0; i < en.length; i++) {
    const ch = en[i];
    if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (ch === '.' && !hasDot) {
      hasDot = true;
      out += out === '' || out === '-' ? '0.' : '.';
    } else if (ch === '-' && allowNegative && i === 0 && out === '') {
      out += '-';
    }
  }
  return out;
}

function formatConvertedNumber(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (Math.abs(n) < 1e-9) return '0';
  const abs = Math.abs(n);
  const decimals = abs >= 1000 ? 2 : abs >= 100 ? 2 : abs >= 10 ? 3 : 4;
  return String(Number(n.toFixed(decimals)));
}

const LOG_MIN_TEX = Math.log10(5);
const LOG_MAX_TEX = Math.log10(1200);

function texToSliderVal(tex: number): number {
  const clamped = Math.min(1200, Math.max(5, tex));
  return Math.round(((Math.log10(clamped) - LOG_MIN_TEX) / (LOG_MAX_TEX - LOG_MIN_TEX)) * 1000);
}

function sliderValToTex(pos: number): number {
  const ratio = Math.min(1, Math.max(0, pos / 1000));
  const val = Math.pow(10, LOG_MIN_TEX + ratio * (LOG_MAX_TEX - LOG_MIN_TEX));
  return Number(val.toFixed(val >= 100 ? 0 : 1));
}

export const UnitAndYarnConverterModal: React.FC<UnitAndYarnConverterModalProps> = ({
  open,
  initialTab = 'standard',
  onClose,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'standard' | 'yarn' | 'date'>(initialTab);
  const [stdCategory, setStdCategory] = useState<StandardCategory>('all');

  // State for Standard Units: tracks each pair's live side & string values
  const [stdInputs, setStdInputs] = useState<
    Record<string, { a: string; b: string; activeSide: 'a' | 'b' }>
  >(() => {
    const init: Record<string, { a: string; b: string; activeSide: 'a' | 'b' }> = {};
    for (const pair of STANDARD_UNIT_PAIRS) {
      const numA = Number(pair.defaultA);
      init[pair.id] = {
        a: pair.defaultA,
        b: formatConvertedNumber(pair.toB(numA)),
        activeSide: 'a',
      };
    }
    return init;
  });

  // State for Yarn Count Converter (pivot TEX, default 30 like the ruler photo)
  const [yarnTexPivot, setYarnTexPivot] = useState<number>(30);
  const [activeYarnField, setActiveYarnField] = useState<YarnSystemId>('TEX');
  const [activeYarnRawInput, setActiveYarnRawInput] = useState<string>('30');
  const [copiedYarn, setCopiedYarn] = useState(false);

  // Date Converter State
  const now = new Date();
  const [gYear, setGYear] = useState<string>(String(now.getFullYear()));
  const [gMonth, setGMonth] = useState<string>(String(now.getMonth() + 1));
  const [gDay, setGDay] = useState<string>(String(now.getDate()));

  const curJ = getCurrentJalali();
  const [jYear, setJYear] = useState<string>(String(curJ.jy));
  const [jMonth, setJMonth] = useState<string>(String(curJ.jm));
  const [jDay, setJDay] = useState<string>(String(curJ.jd));

  const [copiedDate, setCopiedDate] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setActiveSubTab(initialTab);
      setCopiedYarn(false);
      setCopiedDate(null);
    }
  }, [open, initialTab]);

  React.useEffect(() => {
    if (!open) return;
    return registerChildBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

  const filteredStandardPairs = useMemo(() => {
    if (stdCategory === 'all') return STANDARD_UNIT_PAIRS;
    return STANDARD_UNIT_PAIRS.filter((p) => p.category === stdCategory);
  }, [stdCategory]);

  const handleStdChange = (pair: StandardUnitPair, side: 'a' | 'b', raw: string) => {
    const clean = sanitizeNumericInput(raw, pair.allowNegative);
    if (clean === '' || clean === '-') {
      setStdInputs((prev) => ({
        ...prev,
        [pair.id]: {
          a: side === 'a' ? clean : '',
          b: side === 'b' ? clean : '',
          activeSide: side,
        },
      }));
      return;
    }

    const parsed = Number(clean);
    if (!Number.isFinite(parsed)) return;

    const converted = side === 'a' ? pair.toB(parsed) : pair.toA(parsed);
    setStdInputs((prev) => ({
      ...prev,
      [pair.id]: {
        a: side === 'a' ? clean : formatConvertedNumber(converted),
        b: side === 'b' ? clean : formatConvertedNumber(converted),
        activeSide: side,
      },
    }));
  };

  const handleResetStandard = () => {
    const reset: Record<string, { a: string; b: string; activeSide: 'a' | 'b' }> = {};
    for (const pair of STANDARD_UNIT_PAIRS) {
      const numA = Number(pair.defaultA);
      reset[pair.id] = {
        a: pair.defaultA,
        b: formatConvertedNumber(pair.toB(numA)),
        activeSide: 'a',
      };
    }
    setStdInputs(reset);
  };

  const handleYarnFieldChange = (spec: YarnSystemSpec, raw: string) => {
    const clean = sanitizeNumericInput(raw, false);
    setActiveYarnField(spec.id);
    setActiveYarnRawInput(clean);

    const parsed = Number(clean);
    if (!clean || !Number.isFinite(parsed) || parsed <= 0) {
      setYarnTexPivot(0);
      return;
    }
    setYarnTexPivot(spec.toTex(parsed));
  };

  const handleSelectYarnPreset = (texVal: number) => {
    setActiveYarnField('TEX');
    setActiveYarnRawInput(String(texVal));
    setYarnTexPivot(texVal);
  };

  const handleCopyAllYarn = async () => {
    if (yarnTexPivot <= 0) return;
    const summaryLines = YARN_SYSTEMS.map(
      (sys) => `${sys.id} (${sys.enName}): ${formatConvertedNumber(sys.fromTex(yarnTexPivot))}`
    );
    const text = `معادل نمره نخ (مبنا TEX ${formatConvertedNumber(yarnTexPivot)}):\n${summaryLines.join(
      '\n'
    )}`;
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedYarn(true);
      setTimeout(() => setCopiedYarn(false), 2000);
    } catch {
      // Clipboard blocked in some embedded contexts
    }
  };

  // Date conversion computed values
  const computedJalali = useMemo(() => {
    const y = Number(toEnglishDigits(gYear));
    const m = Number(toEnglishDigits(gMonth));
    const d = Number(toEnglishDigits(gDay));
    if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
    try {
      return gregorianToJalali(y, m, d);
    } catch {
      return null;
    }
  }, [gYear, gMonth, gDay]);

  const computedGregorian = useMemo(() => {
    const y = Number(toEnglishDigits(jYear));
    const m = Number(toEnglishDigits(jMonth));
    const d = Number(toEnglishDigits(jDay));
    if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
    try {
      return jalaliToGregorian(y, m, d);
    } catch {
      return null;
    }
  }, [jYear, jMonth, jDay]);

  const handleSetTodayDates = () => {
    const nowD = new Date();
    setGYear(String(nowD.getFullYear()));
    setGMonth(String(nowD.getMonth() + 1));
    setGDay(String(nowD.getDate()));

    const cur = getCurrentJalali();
    setJYear(String(cur.jy));
    setJMonth(String(cur.jm));
    setJDay(String(cur.jd));
  };

  const handleCopyText = async (text: string, typeKey: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedDate(typeKey);
      setTimeout(() => setCopiedDate(null), 2000);
    } catch {}
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ y: 36, opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 36, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="w-full sm:max-w-4xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Sleek Header */}
          <div className="bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-slate-900 dark:bg-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                    تبدیل
                  </h2>
                  <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800 px-2 py-0.5 rounded-lg">
                    محاسبه خودکار و لحظه‌ای
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  تبدیل واحدهای استاندارد مهندسی، نمرات نخ و تقویم میلادی/شمسی
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-2xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0"
              aria-label="بستن"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Sub-Sections Switcher */}
          <div className="bg-white dark:bg-slate-900 border-b border-slate-200/70 dark:border-slate-800 px-4 sm:px-6 py-3 shrink-0">
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl max-w-2xl">
              <button
                type="button"
                onClick={() => setActiveSubTab('standard')}
                className={`h-10 px-2 sm:px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                  activeSubTab === 'standard'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Scale className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="truncate">واحدها و وزن</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('yarn')}
                className={`h-10 px-2 sm:px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                  activeSubTab === 'yarn'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Spool className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="truncate">نمرات نخ (۹ گانه)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('date')}
                className={`h-10 px-2 sm:px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
                  activeSubTab === 'date'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Calendar className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="truncate">میلادی ⇄ شمسی</span>
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
            {activeSubTab === 'standard' ? (
              <div className="space-y-4">
                {/* Category Filter & Reset Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(
                      [
                        { id: 'all', label: `همه واحدها (${toPersianDigits(9)})` },
                        { id: 'weight', label: 'وزن، گرماژ و بازده' },
                        { id: 'length_area', label: 'طول و مساحت' },
                        { id: 'volume_temp', label: 'حجم و دما' },
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setStdCategory(cat.id)}
                        className={`h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                          stdCategory === cat.id
                            ? 'bg-slate-900 dark:bg-teal-600 text-white'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleResetStandard}
                    className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5 shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>مقادیر پیش‌فرض</span>
                  </button>
                </div>

                {/* Bidirectional Live Conversion Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredStandardPairs.map((pair) => {
                    const state = stdInputs[pair.id];
                    return (
                      <div
                        key={pair.id}
                        className="rounded-2xl bg-white dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 p-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {pair.titleFa}
                          </span>
                          <span
                            dir="ltr"
                            className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md tabular-nums"
                          >
                            {pair.formulaText}
                          </span>
                        </div>

                        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                          {/* Unit A */}
                          <div>
                            <label className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                              <span>{pair.unitA.labelFa}</span>
                              <span dir="ltr" className="text-[10px] text-teal-700 dark:text-teal-400">
                                {pair.unitA.code}
                              </span>
                            </label>
                            <input
                              type="text"
                              inputMode={pair.allowNegative ? 'text' : 'decimal'}
                              dir="ltr"
                              value={state.a}
                              onChange={(e) => handleStdChange(pair, 'a', e.target.value)}
                              placeholder="0"
                              className={`w-full h-11 px-3 rounded-xl border text-sm font-extrabold tabular-nums transition-all focus:outline-none focus:ring-2 focus:ring-teal-500/40 ${
                                state.activeSide === 'a'
                                  ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/30 text-slate-900 dark:text-white'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-800 dark:text-slate-100'
                              }`}
                            />
                          </div>

                          <div className="h-11 flex items-center justify-center text-slate-400 px-0.5">
                            <ArrowLeftRight className="w-4 h-4" />
                          </div>

                          {/* Unit B */}
                          <div>
                            <label className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                              <span>{pair.unitB.labelFa}</span>
                              <span dir="ltr" className="text-[10px] text-amber-700 dark:text-amber-400">
                                {pair.unitB.code}
                              </span>
                            </label>
                            <input
                              type="text"
                              inputMode={pair.allowNegative ? 'text' : 'decimal'}
                              dir="ltr"
                              value={state.b}
                              onChange={(e) => handleStdChange(pair, 'b', e.target.value)}
                              placeholder="0"
                              className={`w-full h-11 px-3 rounded-xl border text-sm font-extrabold tabular-nums transition-all focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
                                state.activeSide === 'b'
                                  ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/30 text-slate-900 dark:text-white'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-800 dark:text-slate-100'
                              }`}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : activeSubTab === 'yarn' ? (
              /* Yarn Count Converter Sub-Section */
              <div className="space-y-4">
                {/* Slide-Rule Visual Ruler Bar + TEX Hairline Control */}
                <div className="rounded-2xl bg-gradient-to-l from-slate-900 via-slate-800 to-slate-900 text-white p-4 sm:p-5 border border-slate-700/80 shadow-lg space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Ruler className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-xs sm:text-sm font-extrabold">
                        خط‌کش لغزنده نمره نخ (تغییر هر کادر = محاسبه خودکار ۸ سیستم دیگر)
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCopyAllYarn()}
                      disabled={yarnTexPivot <= 0}
                      className="h-8 px-3 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      {copiedYarn ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">کپی شد</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-amber-300" />
                          <span>کپی همه معادل‌ها</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Interactive Ruler Slider */}
                  <div className="bg-slate-950/60 border border-slate-700/80 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>خط مبنا (TEX):</span>
                      <span dir="ltr" className="font-extrabold text-amber-300 tabular-nums text-xs">
                        {yarnTexPivot > 0 ? `${formatConvertedNumber(yarnTexPivot)} TEX` : '—'}
                        {yarnTexPivot > 0
                          ? `  ·  ${formatConvertedNumber(yarnTexPivot * 9)} DEN  ·  NE ${formatConvertedNumber(
                              590.5412 / yarnTexPivot
                            )}`
                          : ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1000}
                      value={texToSliderVal(yarnTexPivot || 30)}
                      onChange={(e) => handleSelectYarnPreset(sliderValToTex(Number(e.target.value)))}
                      aria-label="تنظیم لغزنده تکس نخ"
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] text-slate-400 ml-1">نمره‌های پرکاربرد:</span>
                      {[
                        { label: 'TEX 20 (NE 29.5)', tex: 20 },
                        { label: 'TEX 30 (NE 19.7)', tex: 30 },
                        { label: 'TEX 40 (NE 14.8)', tex: 40 },
                        { label: 'TEX 75 (DEN 675)', tex: 75 },
                        { label: 'TEX 150', tex: 150 },
                        { label: 'TEX 300', tex: 300 },
                        { label: 'TEX 500 (NM 2)', tex: 500 },
                      ].map((preset) => (
                        <button
                          key={preset.tex}
                          type="button"
                          onClick={() => handleSelectYarnPreset(preset.tex)}
                          className={`h-7 px-2.5 rounded-lg text-[10px] font-bold tabular-nums transition-all ${
                            Math.abs(yarnTexPivot - preset.tex) < 0.2
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-white/10 text-slate-200 hover:bg-white/20'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* All 9 Yarn Systems Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {YARN_SYSTEMS.map((sys) => {
                    const isActive = activeYarnField === sys.id;
                    const displayValue = isActive
                      ? activeYarnRawInput
                      : yarnTexPivot > 0
                      ? formatConvertedNumber(sys.fromTex(yarnTexPivot))
                      : '';

                    return (
                      <div
                        key={sys.id}
                        className={`rounded-2xl border p-3.5 transition-all space-y-2 ${
                          isActive
                            ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-400 dark:border-amber-600 shadow-sm'
                            : 'bg-white dark:bg-slate-950/60 border-slate-200/90 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                dir="ltr"
                                className="text-xs font-black tracking-wide text-rose-700 dark:text-rose-400"
                              >
                                {sys.id}
                              </span>
                              <span
                                dir="ltr"
                                className="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate"
                              >
                                {sys.enName}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                              {sys.faName}
                            </div>
                          </div>

                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                              sys.kind === 'direct'
                                ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {sys.kind === 'direct' ? 'مستقیم' : 'غیرمستقیم'}
                          </span>
                        </div>

                        <input
                          type="text"
                          inputMode="decimal"
                          dir="ltr"
                          value={displayValue}
                          onChange={(e) => handleYarnFieldChange(sys, e.target.value)}
                          placeholder="مقدار..."
                          className={`w-full h-11 px-3 rounded-xl border text-base font-extrabold tabular-nums focus:outline-none focus:ring-2 ${
                            isActive
                              ? 'border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-amber-500/40'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-teal-500/40'
                          }`}
                        />

                        <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          {sys.definitionFa}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Crisp Legend Explaining Direct vs Indirect Yarn Systems */}
                <div className="rounded-2xl bg-white dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 p-3.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="text-slate-900 dark:text-white">سیستم غیرمستقیم (NE, NM, YSW, NK, LEA):</strong>{' '}
                    عدد بزرگ‌تر یعنی نخ <strong>ظریف‌تر و نازک‌تر</strong> است.
                  </span>
                  <span>
                    <strong className="text-teal-700 dark:text-teal-400">سیستم مستقیم (TEX, DTEX, DEN, LBS):</strong>{' '}
                    عدد بزرگ‌تر یعنی نخ <strong>ضخیم‌تر و سنگین‌تر</strong> است.
                  </span>
                </div>
              </div>
            ) : (
              /* Gregorian ⇄ Jalali Date Converter Sub-Section */
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                    تبدیل دوطرفه تاریخ تقویم میلادی و هجری شمسی
                  </span>
                  <button
                    type="button"
                    onClick={handleSetTodayDates}
                    className="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>تاریخ امروز</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Gregorian to Jalali Box */}
                  <div className="rounded-2xl bg-white dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 p-4 space-y-3.5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                        میلادی به شمسی
                      </span>
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Gregorian → Jalali
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 mb-1 block">سال میلادی</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={gYear}
                          onChange={(e) => setGYear(sanitizeNumericInput(e.target.value))}
                          placeholder="2026"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-extrabold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 mb-1 block">ماه (1-12)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={gMonth}
                          onChange={(e) => setGMonth(sanitizeNumericInput(e.target.value))}
                          placeholder="12"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-extrabold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 mb-1 block">روز (1-31)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={gDay}
                          onChange={(e) => setGDay(sanitizeNumericInput(e.target.value))}
                          placeholder="31"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-extrabold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                      </div>
                    </div>

                    {computedJalali ? (
                      <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-blue-900 dark:text-blue-200">
                          <span>نتیجه تبدیل به شمسی:</span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(
                                `${computedJalali.jy}/${String(computedJalali.jm).padStart(
                                  2,
                                  '0'
                                )}/${String(computedJalali.jd).padStart(2, '0')}`,
                                'g2j'
                              )
                            }
                            className="h-7 px-2.5 rounded-lg bg-white dark:bg-blue-900 text-[11px] font-bold text-blue-700 dark:text-blue-200 border border-blue-200 dark:border-blue-700 flex items-center gap-1 shadow-xs"
                          >
                            {copiedDate === 'g2j' ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>کپی شد</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>کپی</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div
                          dir="rtl"
                          className="text-sm sm:text-base font-black text-slate-900 dark:text-white tabular-nums"
                        >
                          {toPersianDigits(
                            `${computedJalali.jd} ${JALALI_MONTHS[computedJalali.jm - 1]} ${
                              computedJalali.jy
                            }`
                          )}
                        </div>
                        <div
                          dir="ltr"
                          className="text-xs font-bold text-blue-700 dark:text-blue-300 tabular-nums"
                        >
                          {computedJalali.jy}/{String(computedJalali.jm).padStart(2, '0')}/
                          {String(computedJalali.jd).padStart(2, '0')}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-slate-100 dark:bg-slate-900 p-3 text-center text-xs text-slate-400">
                        تاریخ میلادی نامعتبر است
                      </div>
                    )}
                  </div>

                  {/* Jalali to Gregorian Box */}
                  <div className="rounded-2xl bg-white dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 p-4 space-y-3.5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                        شمسی به میلادی
                      </span>
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Jalali → Gregorian
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 mb-1 block">سال شمسی</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={jYear}
                          onChange={(e) => setJYear(sanitizeNumericInput(e.target.value))}
                          placeholder="1405"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-extrabold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 mb-1 block">ماه (۱ تا ۱۲)</label>
                        <select
                          value={jMonth}
                          onChange={(e) => setJMonth(e.target.value)}
                          className="w-full h-10 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                        >
                          {JALALI_MONTHS.map((mName, idx) => (
                            <option key={idx + 1} value={idx + 1}>
                              {idx + 1}. {mName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 mb-1 block">روز (1-31)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          value={jDay}
                          onChange={(e) => setJDay(sanitizeNumericInput(e.target.value))}
                          placeholder="10"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-extrabold text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                        />
                      </div>
                    </div>

                    {computedGregorian ? (
                      <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-rose-900 dark:text-rose-200">
                          <span>نتیجه تبدیل به میلادی:</span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(
                                `${computedGregorian.gy}-${String(computedGregorian.gm).padStart(
                                  2,
                                  '0'
                                )}-${String(computedGregorian.gd).padStart(2, '0')}`,
                                'j2g'
                              )
                            }
                            className="h-7 px-2.5 rounded-lg bg-white dark:bg-rose-900 text-[11px] font-bold text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-700 flex items-center gap-1 shadow-xs"
                          >
                            {copiedDate === 'j2g' ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>کپی شد</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>کپی</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div
                          dir="ltr"
                          className="text-base font-black text-slate-900 dark:text-white tabular-nums"
                        >
                          {computedGregorian.gy}-{String(computedGregorian.gm).padStart(2, '0')}-
                          {String(computedGregorian.gd).padStart(2, '0')}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-slate-100 dark:bg-slate-900 p-3 text-center text-xs text-slate-400">
                        تاریخ شمسی نامعتبر است
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
