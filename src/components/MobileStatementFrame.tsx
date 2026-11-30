import React, { useRef, useState } from 'react';
import { RotateCcw, Smartphone, ZoomIn, ZoomOut } from 'lucide-react';
import { toPersianDigits } from '../utils/jalali';

interface MobileStatementFrameProps {
  badgeText?: string;
  children: React.ReactNode;
}

export const MobileStatementFrame: React.FC<MobileStatementFrameProps> = ({
  badgeText = 'قاب موبایل · با دو انگشت روی صورت‌حساب زوم کنید',
  children,
}) => {
  const [scale, setScale] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const touchStateRef = useRef<{
    mode: 'none' | 'pinch' | 'pan';
    startDist: number;
    startScale: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    lastTapTime: number;
  }>({
    mode: 'none',
    startDist: 0,
    startScale: 1,
    startX: 0,
    startY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    lastTapTime: 0,
  });

  const clampScale = (val: number) => Math.min(2.8, Math.max(0.85, Number(val.toFixed(2))));

  const handleZoomDelta = (delta: number) => {
    setScale((prev) => {
      const next = clampScale(prev + delta);
      if (next <= 1) {
        setOffset({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const handleResetZoom = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const getTouchDistance = (touches: React.TouchList): number => {
    if (touches.length < 2) return 0;
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = touchStateRef.current;
    if (e.touches.length === 2) {
      st.mode = 'pinch';
      st.startDist = getTouchDistance(e.touches);
      st.startScale = scale;
      return;
    }

    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - st.lastTapTime < 280) {
        // Double tap toggles between 1x and 1.5x zoom
        if (scale > 1.05) {
          handleResetZoom();
        } else {
          setScale(1.5);
        }
        st.lastTapTime = 0;
        return;
      }
      st.lastTapTime = now;

      if (scale > 1.02) {
        st.mode = 'pan';
        st.startX = e.touches[0].clientX;
        st.startY = e.touches[0].clientY;
        st.startOffsetX = offset.x;
        st.startOffsetY = offset.y;
      } else {
        st.mode = 'none';
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = touchStateRef.current;
    if (st.mode === 'pinch' && e.touches.length === 2 && st.startDist > 10) {
      e.preventDefault();
      const dist = getTouchDistance(e.touches);
      const ratio = dist / st.startDist;
      const nextScale = clampScale(st.startScale * ratio);
      setScale(nextScale);
      if (nextScale <= 1) {
        setOffset({ x: 0, y: 0 });
      }
      return;
    }

    if (st.mode === 'pan' && e.touches.length === 1 && scale > 1.02) {
      const dx = e.touches[0].clientX - st.startX;
      const dy = e.touches[0].clientY - st.startY;
      const maxPan = 220 * (scale - 1);
      setOffset({
        x: Math.max(-maxPan, Math.min(maxPan, st.startOffsetX + dx)),
        y: Math.max(-maxPan, Math.min(maxPan, st.startOffsetY + dy)),
      });
    }
  };

  const handleTouchEnd = () => {
    touchStateRef.current.mode = 'none';
  };

  return (
    <div className="space-y-2.5">
      {/* Zoom & Mobile Frame Control Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-xs">
        <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-semibold">
          <Smartphone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="text-[11px]">{badgeText}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleZoomDelta(-0.2)}
            className="h-7 w-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50"
            title="کوچک‌نمایی"
            aria-label="کوچک‌نمایی"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleResetZoom}
            className="h-7 px-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-extrabold tabular-nums text-slate-800 dark:text-slate-100"
            title="بازنشانی زوم"
          >
            {toPersianDigits(Math.round(scale * 100))}٪
          </button>

          <button
            type="button"
            onClick={() => handleZoomDelta(0.25)}
            className="h-7 w-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50"
            title="بزرگ‌نمایی"
            aria-label="بزرگ‌نمایی"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          {scale !== 1 && (
            <button
              type="button"
              onClick={handleResetZoom}
              className="h-7 px-2 rounded-lg bg-teal-600 text-white text-[11px] font-bold flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>عادی</span>
            </button>
          )}
        </div>
      </div>

      {/* Chic Mobile Phone Document Frame with Pinch-to-Zoom Surface */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative mx-auto w-full max-w-[460px] sm:max-w-[540px] rounded-[28px] bg-slate-200/75 dark:bg-slate-950/90 p-2 sm:p-3 border border-slate-300/90 dark:border-slate-800 shadow-[0_14px_34px_-12px_rgba(15,23,42,0.22)] overflow-hidden touch-pan-y"
      >
        {/* Subtle top mobile frame speaker notch accent */}
        <div className="no-print flex items-center justify-center pb-2">
          <div className="w-14 h-1 rounded-full bg-slate-400/60 dark:bg-slate-700" />
        </div>

        <div className="overflow-x-auto overflow-y-hidden rounded-[22px] bg-white shadow-sm border border-slate-200">
          <div
            style={{
              transform:
                scale === 1
                  ? undefined
                  : `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
              transformOrigin: 'top center',
              transition: touchStateRef.current.mode === 'none' ? 'transform 120ms ease-out' : 'none',
            }}
            className="w-full bg-white text-slate-900"
          >
            {/* Brand Emerald Top Ribbon inside Document */}
            <div className="h-2 w-full bg-gradient-to-l from-emerald-900 via-teal-600 to-amber-500" />
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
