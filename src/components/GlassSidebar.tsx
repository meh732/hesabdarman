import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  BarChart3,
  Building2,
  Calculator,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  FileCheck2,
  FileSpreadsheet,
  Home,
  Layers,
  MessageSquarePlus,
  Mic,
  Moon,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  Sun,
  Tag,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { BankAccount, NavTab, ThemeMode, UserProfile } from '../types';
import { toPersianDigits } from '../utils/jalali';
import { PWAInstallButton } from './PWAInstallButton';
import { isRunningInAndroidApk } from '../utils/notifications';

export interface GlassSidebarProps {
  activeTab: NavTab;
  selectedBankId: string;
  businessSection: 'trades' | 'customers' | 'portfolio';
  profile: UserProfile;
  banks: BankAccount[];
  theme: ThemeMode;
  pendingCount: number;
  urgentObligationsCount: number;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectTab: (tab: NavTab) => void;
  onSelectBank: (bankId: string) => void;
  onOpenAddBank: () => void;
  onOpenBusinessSection: (section: 'trades' | 'customers' | 'portfolio') => void;
  onCategorizePending: () => void;
  onOpenVoice: () => void;
  onOpenReceipt: () => void;
  onOpenSmsImport: () => void;
  onOpenBankTransfer: () => void;
  onOpenConverter: () => void;
  onOpenRecordedDocuments: () => void;
  onToggleTheme: () => void;
}

export const GlassSidebar: React.FC<GlassSidebarProps> = ({
  activeTab,
  selectedBankId,
  businessSection,
  profile,
  banks,
  theme,
  pendingCount,
  urgentObligationsCount,
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
  onSelectTab,
  onSelectBank,
  onOpenAddBank,
  onOpenBusinessSection,
  onCategorizePending,
  onOpenVoice,
  onOpenReceipt,
  onOpenSmsImport,
  onOpenBankTransfer,
  onOpenConverter,
  onOpenRecordedDocuments,
  onToggleTheme,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [banksExpanded, setBanksExpanded] = useState(true);
  const [businessExpanded, setBusinessExpanded] = useState(true);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (collapsed) onToggleCollapse();
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [collapsed, onToggleCollapse]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;

    const actions: Array<{
      id: string;
      label: string;
      subLabel: string;
      icon: React.FC<{ className?: string }>;
      onRun: () => void;
    }> = [
      {
        id: 'nav-dashboard',
        label: 'خانه و داشبورد روزانه',
        subLabel: 'نمای کلی دارایی و مخارج',
        icon: Home,
        onRun: () => onSelectTab('dashboard'),
      },
      {
        id: 'nav-banks',
        label: 'بانک‌ها و پیامک‌خوان',
        subLabel: 'گردش حساب و تنظیم سرشماره',
        icon: Building2,
        onRun: () => onSelectTab('banks'),
      },
      {
        id: 'nav-obligations',
        label: 'چک، وام و ال‌سی',
        subLabel: 'مدیریت اقساط و سررسیدها',
        icon: FileCheck2,
        onRun: () => onSelectTab('obligations'),
      },
      {
        id: 'nav-trades',
        label: 'فاکتور خرید و فروش و انبار',
        subLabel: 'کسب‌وکار',
        icon: ShoppingBag,
        onRun: () => onOpenBusinessSection('trades'),
      },
      {
        id: 'nav-customers',
        label: 'دفتر حساب مشتریان و طرف‌حساب‌ها',
        subLabel: 'بدهکار و طلبکار',
        icon: Users,
        onRun: () => onOpenBusinessSection('customers'),
      },
      {
        id: 'nav-portfolio',
        label: 'پرتفوی طلا، سکه و دلار',
        subLabel: 'سرمایه‌گذاری',
        icon: Coins,
        onRun: () => onOpenBusinessSection('portfolio'),
      },
      {
        id: 'nav-reports',
        label: 'گزارش‌ها و نمودارها',
        subLabel: 'ماهانه، سالانه و اکسل',
        icon: BarChart3,
        onRun: () => onSelectTab('reports'),
      },
      {
        id: 'nav-documents',
        label: 'اسناد ثبت‌شده (ویرایش / حذف)',
        subLabel: 'جستجو، ویرایش و حذف تراکنش‌ها',
        icon: FileSpreadsheet,
        onRun: onOpenRecordedDocuments,
      },
      {
        id: 'act-voice',
        label: 'ثبت صوتی فارسی',
        subLabel: 'ثبت سریع با صدا',
        icon: Mic,
        onRun: onOpenVoice,
      },
      {
        id: 'act-receipt',
        label: 'اسکن رسید کارت‌خوان',
        subLabel: 'خواندن عکس فیش',
        icon: Camera,
        onRun: onOpenReceipt,
      },
      {
        id: 'act-sms',
        label: 'خواندن پیامک بانکی',
        subLabel: 'درون‌ریزی پیامک یا نوتیف',
        icon: MessageSquarePlus,
        onRun: onOpenSmsImport,
      },
      {
        id: 'act-transfer',
        label: 'انتقال بین بانک‌های خودم',
        subLabel: 'جابجایی وجه بدون ثبت هزینه',
        icon: ArrowLeftRight,
        onRun: onOpenBankTransfer,
      },
      {
        id: 'act-converter',
        label: 'تبدیل واحدها و نمرات نخ',
        subLabel: 'ابزار محاسباتی',
        icon: ArrowLeftRight,
        onRun: onOpenConverter,
      },
      {
        id: 'nav-settings',
        label: 'تنظیمات و پشتیبان‌گیری',
        subLabel: 'پروفایل، ارز و آپدیت',
        icon: Settings,
        onRun: () => onSelectTab('settings'),
      },
    ];

    banks.forEach((b) => {
      actions.push({
        id: `bank-${b.id}`,
        label: b.name,
        subLabel: b.isCash ? 'صندوق نقدی' : b.cardLast4 ? `کارت •••• ${b.cardLast4}` : 'حساب بانکی',
        icon: Building2,
        onRun: () => onSelectBank(b.id),
      });
    });

    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.subLabel.toLowerCase().includes(q)
    );
  }, [
    searchQuery,
    banks,
    onSelectTab,
    onSelectBank,
    onOpenBusinessSection,
    onOpenVoice,
    onOpenReceipt,
    onOpenSmsImport,
    onOpenBankTransfer,
    onOpenConverter,
    onOpenRecordedDocuments,
  ]);

  const runAndCloseMobile = (fn: () => void) => {
    fn();
    onCloseMobile();
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const compact = !isMobileDrawer && collapsed;

    return (
      <div className="flex flex-col h-full justify-between gap-4">
        {/* Top Brand Header + Search */}
        <div className="space-y-4">
          <div className={`flex items-center ${compact ? 'justify-center' : 'justify-between'} gap-2.5`}>
            <button
              type="button"
              onClick={() => runAndCloseMobile(() => onSelectTab('dashboard'))}
              className="flex items-center gap-3 min-w-0 text-right group"
            >
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 dark:from-[#c4f946] dark:to-[#84cc16] text-white dark:text-slate-950 flex items-center justify-center shadow-[0_6px_22px_-4px_rgba(13,148,136,0.55)] dark:shadow-[0_0_26px_-4px_rgba(163,230,53,0.75)] shrink-0 ring-2 ring-white/40 dark:ring-white/30 transition-transform group-hover:scale-105">
                <Wallet className="w-5 h-5 stroke-[2.15]" />
              </div>
              {!compact && (
                <div className="min-w-0">
                  <div className="text-[15px] font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                    حسابداری من
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300/80 truncate mt-0.5">
                    {profile.fullName
                      ? `${profile.fullName}${profile.businessName ? ` · ${profile.businessName}` : ''}`
                      : 'دستیار مالی هوشمند'}
                  </div>
                </div>
              )}
            </button>

            {isMobileDrawer && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="min-h-[40px] min-w-[40px] rounded-full glass-subtle flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10"
                aria-label="بستن منو"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Search Input (matching glass sidebar search) */}
          {!compact && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={!isMobileDrawer ? searchInputRef : undefined}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی بخش یا بانک..."
                className="w-full h-10 pr-10 pl-12 rounded-2xl glass-input text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  aria-label="پاک کردن جستجو"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span
                  dir="ltr"
                  className="hidden sm:inline-flex absolute left-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15 text-[10px] font-bold text-slate-500 dark:text-slate-300"
                >
                  ⌘K
                </span>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Navigation Groups */}
        <div className="flex-1 overflow-y-auto no-scrollbar space-y-5 py-1">
          {searchResults !== null && !compact ? (
            <div className="space-y-1.5">
              <div className="px-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                نتایج جستجو ({toPersianDigits(searchResults.length)})
              </div>
              {searchResults.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  موردی یافت نشد.
                </div>
              ) : (
                searchResults.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        runAndCloseMobile(item.onRun);
                        setSearchQuery('');
                      }}
                      className="w-full px-3 py-2.5 rounded-2xl flex items-center gap-3 text-right hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
                    >
                      <Icon className="w-4 h-4 text-teal-600 dark:text-[#b4f434] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {item.subLabel}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          ) : (
            <>
              {/* MAIN GROUP */}
              <div className="space-y-1">
                {!compact && (
                  <div className="px-2.5 pb-1 text-[11px] font-bold text-slate-500/90 dark:text-slate-400/80">
                    منوی اصلی
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => runAndCloseMobile(() => onSelectTab('dashboard'))}
                  title="خانه و داشبورد"
                  className={`w-full h-11 px-3 rounded-full flex items-center ${
                    compact ? 'justify-center' : 'justify-between'
                  } text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap ${
                    activeTab === 'dashboard'
                      ? 'glass-nav-active text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Home
                      className={`w-[18px] h-[18px] shrink-0 ${
                        activeTab === 'dashboard' ? 'text-teal-700 dark:text-[#b4f434]' : ''
                      }`}
                    />
                    {!compact && <span className="truncate">داشبورد روزانه</span>}
                  </span>
                </button>

                {/* Pending SMS / Notifications Queue */}
                <button
                  type="button"
                  onClick={() =>
                    runAndCloseMobile(() => {
                      if (pendingCount > 0) onCategorizePending();
                      else onOpenSmsImport();
                    })
                  }
                  title="پیامک‌های منتظر تعیین بابت"
                  className={`w-full h-11 px-3 rounded-full flex items-center ${
                    compact ? 'justify-center' : 'justify-between'
                  } text-xs sm:text-[13px] font-bold text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-all whitespace-nowrap`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Tag className="w-[18px] h-[18px] shrink-0" />
                    {!compact && <span className="truncate">تعیین بابت پیامک</span>}
                  </span>
                  {!compact && pendingCount > 0 && (
                    <span className="min-w-[26px] h-6 px-2 rounded-full bg-slate-900/10 dark:bg-white/14 border border-slate-900/10 dark:border-white/20 text-[11px] font-extrabold tabular-nums flex items-center justify-center text-slate-900 dark:text-white">
                      {toPersianDigits(pendingCount)}
                    </span>
                  )}
                </button>

                {/* Expandable Banks Tree (like Projects -> Reels/Carousels/Brand kit) */}
                <div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => runAndCloseMobile(() => onSelectTab('banks'))}
                      title="بانک‌ها و پیامک‌ها"
                      className={`flex-1 h-11 px-3 rounded-full flex items-center ${
                        compact ? 'justify-center' : 'justify-between'
                      } text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap ${
                        activeTab === 'banks'
                          ? 'glass-nav-active text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Building2
                          className={`w-[18px] h-[18px] shrink-0 ${
                            activeTab === 'banks' ? 'text-teal-700 dark:text-[#b4f434]' : ''
                          }`}
                        />
                        {!compact && <span className="truncate">بانک‌ها و حساب‌ها</span>}
                      </span>
                    </button>
                    {!compact && (
                      <button
                        type="button"
                        onClick={() => setBanksExpanded((v) => !v)}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors shrink-0"
                        aria-label="باز و بسته کردن لیست بانک‌ها"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            banksExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {!compact && banksExpanded && (
                    <div className="mr-5 mt-1 pr-3 border-r border-slate-900/12 dark:border-white/15 space-y-0.5">
                      {banks.slice(0, 5).map((b) => {
                        const isSelected = activeTab === 'banks' && selectedBankId === b.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => runAndCloseMobile(() => onSelectBank(b.id))}
                            className={`w-full h-9 px-2.5 rounded-xl flex items-center gap-2.5 text-xs transition-colors ${
                              isSelected
                                ? 'bg-slate-900/8 dark:bg-white/12 font-bold text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-300/80 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/6'
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: b.accentColor || '#10B981' }}
                            />
                            <span className="truncate">{b.name}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => runAndCloseMobile(onOpenAddBank)}
                        className="w-full h-8 px-2.5 rounded-xl flex items-center gap-2 text-[11px] font-bold text-teal-700 dark:text-[#b4f434] hover:bg-slate-900/5 dark:hover:bg-white/6 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>افزودن بانک / سرشماره</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Obligations with Live Deadline Dot */}
                <button
                  type="button"
                  onClick={() => runAndCloseMobile(() => onSelectTab('obligations'))}
                  title="چک صیادی، تسهیلات و ال‌سی"
                  className={`w-full h-11 px-3 rounded-full flex items-center ${
                    compact ? 'justify-center' : 'justify-between'
                  } text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap ${
                    activeTab === 'obligations'
                      ? 'glass-nav-active text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <FileCheck2
                      className={`w-[18px] h-[18px] shrink-0 ${
                        activeTab === 'obligations' ? 'text-teal-700 dark:text-[#b4f434]' : ''
                      }`}
                    />
                    {!compact && <span className="truncate">چک، وام و ال‌سی</span>}
                  </span>
                  {!compact && urgentObligationsCount > 0 && (
                    <span className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                        {toPersianDigits(urgentObligationsCount)}
                      </span>
                      <span
                        className="w-2 h-2 rounded-full bg-[#b4f434] shadow-[0_0_10px_#b4f434]"
                        title="سررسید نزدیک"
                      />
                    </span>
                  )}
                </button>
              </div>

              {/* WORKSPACE GROUP */}
              <div className="space-y-1">
                {!compact && (
                  <div className="px-2.5 pb-1 text-[11px] font-bold text-slate-500/90 dark:text-slate-400/80">
                    کسب‌وکار و گزارش
                  </div>
                )}

                <div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => runAndCloseMobile(() => onSelectTab('business'))}
                      title="خرید و فروش و طلا"
                      className={`flex-1 h-11 px-3 rounded-full flex items-center ${
                        compact ? 'justify-center' : 'justify-between'
                      } text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap ${
                        activeTab === 'business'
                          ? 'glass-nav-active text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Layers
                          className={`w-[18px] h-[18px] shrink-0 ${
                            activeTab === 'business' ? 'text-teal-700 dark:text-[#b4f434]' : ''
                          }`}
                        />
                        {!compact && <span className="truncate">کسب‌وکار و طلا</span>}
                      </span>
                    </button>
                    {!compact && (
                      <button
                        type="button"
                        onClick={() => setBusinessExpanded((v) => !v)}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors shrink-0"
                        aria-label="باز و بسته کردن زیرمنوی کسب‌وکار"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            businessExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {!compact && businessExpanded && (
                    <div className="mr-5 mt-1 pr-3 border-r border-slate-900/12 dark:border-white/15 space-y-0.5">
                      {[
                        { id: 'trades' as const, label: 'فاکتور و انبار', dot: '#a3e635' },
                        { id: 'customers' as const, label: 'دفتر مشتریان', dot: '#fb923c' },
                        { id: 'portfolio' as const, label: 'پرتفوی طلا و ارز', dot: '#a78bfa' },
                      ].map((sub) => {
                        const isActiveSub =
                          activeTab === 'business' && businessSection === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => runAndCloseMobile(() => onOpenBusinessSection(sub.id))}
                            className={`w-full h-9 px-2.5 rounded-xl flex items-center gap-2.5 text-xs transition-colors ${
                              isActiveSub
                                ? 'bg-slate-900/8 dark:bg-white/12 font-bold text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-300/80 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/6'
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: sub.dot }}
                            />
                            <span className="truncate">{sub.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => runAndCloseMobile(() => onSelectTab('reports'))}
                  title="گزارش‌ها و نمودارها"
                  className={`w-full h-11 px-3 rounded-full flex items-center ${
                    compact ? 'justify-center' : 'justify-between'
                  } text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap ${
                    activeTab === 'reports'
                      ? 'glass-nav-active text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <BarChart3
                      className={`w-[18px] h-[18px] shrink-0 ${
                        activeTab === 'reports' ? 'text-teal-700 dark:text-[#b4f434]' : ''
                      }`}
                    />
                    {!compact && <span className="truncate">گزارش‌ها و تراز</span>}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => runAndCloseMobile(onOpenRecordedDocuments)}
                  title="اسناد ثبت‌شده (ویرایش و حذف)"
                  className={`w-full h-11 px-3 rounded-full flex items-center ${
                    compact ? 'justify-center' : 'justify-between'
                  } text-xs sm:text-[13px] font-bold text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-all whitespace-nowrap`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <FileSpreadsheet className="w-[18px] h-[18px] shrink-0 text-teal-600 dark:text-[#b4f434]" />
                    {!compact && <span className="truncate">اسناد ثبت‌شده (ویرایش/حذف)</span>}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => runAndCloseMobile(onOpenBankTransfer)}
                  title="انتقال بین بانک‌های خودم"
                  className={`w-full h-11 px-3 rounded-full flex items-center ${
                    compact ? 'justify-center' : 'justify-between'
                  } text-xs sm:text-[13px] font-bold text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-all whitespace-nowrap`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <ArrowLeftRight className="w-[18px] h-[18px] shrink-0" />
                    {!compact && <span className="truncate">انتقال بین بانک‌ها</span>}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => runAndCloseMobile(onOpenConverter)}
                  title="تبدیل واحدها و نخ"
                  className={`w-full h-11 px-3 rounded-full flex items-center ${
                    compact ? 'justify-center' : 'justify-between'
                  } text-xs sm:text-[13px] font-bold text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8 transition-all whitespace-nowrap`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Calculator className="w-[18px] h-[18px] shrink-0" />
                    {!compact && <span className="truncate">تبدیل واحدها و نخ</span>}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => runAndCloseMobile(() => onSelectTab('settings'))}
                  title="تنظیمات و پشتیبان‌گیری"
                  className={`w-full h-11 px-3 rounded-full flex items-center ${
                    compact ? 'justify-center' : 'justify-between'
                  } text-xs sm:text-[13px] font-bold transition-all whitespace-nowrap ${
                    activeTab === 'settings'
                      ? 'glass-nav-active text-slate-900 dark:text-white'
                      : 'text-slate-700 dark:text-slate-200/85 hover:bg-slate-900/5 dark:hover:bg-white/8'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Settings
                      className={`w-[18px] h-[18px] shrink-0 ${
                        activeTab === 'settings' ? 'text-teal-700 dark:text-[#b4f434]' : ''
                      }`}
                    />
                    {!compact && <span className="truncate">تنظیمات و بکاپ</span>}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Footer: Night Mode Toggle + Install CTA */}
        <div className="space-y-2.5 pt-3 border-t border-slate-900/10 dark:border-white/12">
          <div
            className={`h-11 px-3 rounded-2xl flex items-center ${
              compact ? 'justify-center' : 'justify-between'
            } text-xs font-bold text-slate-700 dark:text-slate-200`}
          >
            {!compact && (
              <span className="flex items-center gap-2.5 truncate">
                {theme === 'dark' ? (
                  <Moon className="w-4 h-4 text-[#b4f434] shrink-0" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span>حالت شب شیشه‌ای</span>
              </span>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'تغییر به حالت روز شیشه‌ای' : 'تغییر به حالت شب شیشه‌ای'}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0 ${
                theme === 'dark'
                  ? 'bg-[#b4f434] shadow-[0_0_14px_-2px_rgba(180,244,52,0.75)]'
                  : 'bg-slate-900/15'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform ${
                  theme === 'dark' ? '-translate-x-5.5' : '-translate-x-1'
                }`}
              />
            </button>
          </div>

          {!compact && !isRunningInAndroidApk() && <PWAInstallButton />}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Floating Frosted Glass Sidebar (RTL Right Side) */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col shrink-0 sticky top-4 h-[calc(100vh-2rem)] mr-4 my-4 rounded-[28px] glass-sidebar transition-all duration-200 relative z-30 ${
          collapsed ? 'w-[84px] p-3.5' : 'w-[272px] p-5'
        }`}
      >
        {/* Collapse / Expand Edge Handle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          className="absolute -left-3.5 top-10 w-7 h-7 rounded-full bg-white dark:bg-slate-100 text-slate-900 shadow-lg border border-black/10 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform z-40"
          title={collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
          aria-label={collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
        >
          {collapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Frosted Glass Slide-Over Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="no-print lg:hidden fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex justify-start p-3"
            onClick={onCloseMobile}
          >
            <motion.aside
              initial={{ x: 40, opacity: 0.9 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 40, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-[86%] max-w-[320px] h-full rounded-[28px] glass-sidebar p-5 flex flex-col overflow-hidden"
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
