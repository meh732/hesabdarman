import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  Home,
  Menu,
  Mic,
  Moon,
  Plus,
  ShoppingBag,
  Sun,
} from 'lucide-react';
import { BanksAndSmsView } from './components/BanksAndSmsView';
import { BankSetupModal, type BankSetupSavePayload } from './components/BankSetupModal';
import { BusinessView } from './components/BusinessView';
import { CategorizeModal } from './components/CategorizeModal';
import { DashboardView } from './components/DashboardView';
import { GlassSidebar } from './components/GlassSidebar';
import { InvoiceAndPartyShareModal } from './components/InvoiceAndPartyShareModal';
import { IosShortcutGuideModal } from './components/IosShortcutGuideModal';
import { ManualTransactionModal } from './components/ManualTransactionModal';
import { ObligationsView } from './components/ObligationsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import type { OnboardingCompletePayload } from './components/OnboardingWizard';
import { QuickActionSheet } from './components/QuickActionSheet';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { SmsDiscoveryModal, type SmsDiscoveryApplyPayload } from './components/SmsDiscoveryModal';
import { SmsImportModal } from './components/SmsImportModal';
import { SmsPermissionModal } from './components/SmsPermissionModal';
import { StatementAndErpModal } from './components/StatementAndErpModal';
import { GithubUpdatePromptModal } from './components/AppUpdateCard';
import {
  TransactionEditModal,
  type TransactionUpdatePayload,
} from './components/TransactionEditModal';
import type { AssetTradeResolved } from './components/AssetDetailsFields';
import type { LoanResolved } from './components/LoanDetailsFields';
import { UnitAndYarnConverterModal } from './components/UnitAndYarnConverterModal';
import { VoiceAndReceiptModal } from './components/VoiceAndReceiptModal';
import { createInitialData, createSampleDemoData } from './data/defaults';
import type {
  AppData,
  AssetRates,
  BankAccount,
  BankSubAccount,
  ConnectionSettings,
  DisplayCurrency,
  ErpLeadRequest,
  FinancialObligation,
  IgnoredSmsRule,
  NavTab,
  PartyAccount,
  PartySettlement,
  PortfolioRates,
  PortfolioTrade,
  Product,
  ReminderSettings,
  SmsSenderRule,
  ThemeMode,
  TradeItem,
  TradePaymentMode,
  TradeRecord,
  Transaction,
  TransactionCategory,
  TransactionScope,
  TransactionSource,
  TransactionType,
  UserProfile,
} from './types';
import { fetchLiveRatesFromAlanchand } from './utils/alanchandRates';
import {
  checkGithubAppUpdate,
  DEFAULT_GITHUB_REPO,
  type GithubUpdateCheckResult,
} from './utils/appUpdater';
import { formatCurrency, getLocalDateYmd, getTodayIsoLocal, toPersianDigits } from './utils/jalali';
import {
  downloadTextFile,
  isRunningInAndroidApk,
  requestAppNotificationPermission,
  runChildBackHandlers,
  sendAppNotification,
} from './utils/notifications';
import {
  addMonthsToIsoDate,
  GOLD_INVEST_CAT_ID,
  INTERNAL_TRANSFER_CAT_ID,
  LOAN_CAT_ID,
  PARTY_SETTLEMENT_CAT_ID,
} from './utils/accounting';
import { getAssetMeta, type PartyLedgerSummary } from './utils/portfolioMath';
import {
  detectExplicitSmsType,
  extractAccountNumberFromSms,
  isNonTransactionalBankSms,
  isPersonalSender,
  matchesIgnoredSmsRule,
  normalizeAccountToken,
  parseBankSms,
} from './utils/smsParser';
import { testConnection } from './firebase';
import { sendPresenceHeartbeat } from './utils/presence';

const STORAGE_KEY = 'hesabdari_kochak_v2';
const LEGACY_STORAGE_KEY = 'hesabdari_kochak_v1';

function ensureBankExists(banks: BankAccount[], requestedBankId?: string | null): {
  banks: BankAccount[];
  bankId: string;
} {
  if (banks.length > 0) {
    const found = banks.find((b) => b.id === requestedBankId);
    return { banks, bankId: found ? found.id : banks[0].id };
  }
  const fallbackBank: BankAccount = {
    id: 'bank-default',
    name: 'حساب اصلی / صندوق',
    cardLast4: '',
    initialBalance: 0,
    accentColor: '#0D9488',
  };
  return { banks: [fallbackBank], bankId: fallbackBank.id };
}

function loadStoredData(): AppData {
  const defaults = createInitialData();
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw && typeof window !== 'undefined' && window.AndroidBridge?.checkAndRestoreLatestBackup) {
      try {
        const autoBackupRaw = window.AndroidBridge.checkAndRestoreLatestBackup();
        if (autoBackupRaw) {
          raw = autoBackupRaw;
          localStorage.setItem(STORAGE_KEY, autoBackupRaw);
        }
      } catch {}
    }
    if (!raw) {
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw) as Partial<AppData>;
        // Only migrate legacy v1 if the user actually completed their profile
        if (legacyParsed?.profile?.completed) {
          raw = legacyRaw;
        }
      }
    }
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppData>;
    if (parsed && Array.isArray(parsed.banks) && Array.isArray(parsed.transactions)) {
      const storedIgnoredRules = Array.isArray(parsed.ignoredSmsRules)
        ? parsed.ignoredSmsRules
        : [];
      const normalizedTransactions: Transaction[] = parsed.transactions
        .filter((t) => {
          if (
            t.categoryId === null &&
            (t.source === 'sms' || t.source === 'ios_shortcut') &&
            ((t.smsRaw && isNonTransactionalBankSms(t.smsRaw)) ||
              (t.smsSender && isPersonalSender(t.smsSender)) ||
              matchesIgnoredSmsRule(t.smsRaw || '', t.smsSender || '', storedIgnoredRules))
          ) {
            return false;
          }
          return true;
        })
        .map((t) => {
          let nextType = t.type;
          let nextAccountNumber = t.accountNumber;
          if (
            t.categoryId === null &&
            (t.source === 'sms' || t.source === 'ios_shortcut') &&
            t.smsRaw
          ) {
            const explicitType = detectExplicitSmsType(t.smsRaw);
            if (explicitType) {
              nextType = explicitType;
            }
            if (!nextAccountNumber) {
              const detectedAcc = extractAccountNumberFromSms(t.smsRaw);
              if (detectedAcc) {
                nextAccountNumber = detectedAcc;
              }
            }
          }
          return {
            ...t,
            type: nextType,
            accountNumber: nextAccountNumber,
            scope: t.scope === 'company' ? 'company' : 'personal',
          };
        });
      const baseCats = Array.isArray(parsed.categories) ? parsed.categories : defaults.categories;
      let mergedCategories = baseCats.some((c) => c.id === INTERNAL_TRANSFER_CAT_ID)
        ? [...baseCats]
        : [
            ...baseCats,
            { id: INTERNAL_TRANSFER_CAT_ID, name: 'انتقال بین حساب‌های خودم', type: 'both' as const },
          ];
      if (!mergedCategories.some((c) => c.id === PARTY_SETTLEMENT_CAT_ID)) {
        mergedCategories = [
          ...mergedCategories,
          {
            id: PARTY_SETTLEMENT_CAT_ID,
            name: 'تسویه / حساب شخص (بدون هزینه/درآمد)',
            type: 'both' as const,
          },
        ];
      }
      if (!mergedCategories.some((c) => c.id === LOAN_CAT_ID)) {
        mergedCategories = [
          ...mergedCategories,
          {
            id: LOAN_CAT_ID,
            name: 'وام و تسهیلات بانکی',
            type: 'both' as const,
          },
        ];
      }
      return {
        ...defaults,
        ...parsed,
        categories: mergedCategories,
        transactions: normalizedTransactions,
        profile: parsed.profile ? { ...defaults.profile, ...parsed.profile } : defaults.profile,
        reminders: parsed.reminders
          ? { ...defaults.reminders, ...parsed.reminders }
          : defaults.reminders,
        connection: parsed.connection
          ? { ...defaults.connection, ...parsed.connection }
          : defaults.connection,
        assetRates: parsed.assetRates
          ? { ...defaults.assetRates, ...parsed.assetRates }
          : defaults.assetRates,
        portfolioRates: parsed.portfolioRates
          ? { ...defaults.portfolioRates, ...parsed.portfolioRates }
          : {
              ...defaults.portfolioRates,
              gold18k: parsed.assetRates?.gold18kToman || defaults.portfolioRates.gold18k,
              usd: parsed.assetRates?.usdToman || defaults.portfolioRates.usd,
            },
        portfolioTrades: Array.isArray(parsed.portfolioTrades)
          ? parsed.portfolioTrades
          : defaults.portfolioTrades,
        parties: Array.isArray(parsed.parties) ? parsed.parties : defaults.parties,
        partySettlements: Array.isArray(parsed.partySettlements)
          ? parsed.partySettlements
          : defaults.partySettlements,
        obligations: Array.isArray(parsed.obligations) ? parsed.obligations : defaults.obligations,
        erpLeads: Array.isArray(parsed.erpLeads) ? parsed.erpLeads : defaults.erpLeads,
      };
    }
  } catch {
    // Fallback to raw starter data
  }
  return defaults;
}

export default function App() {
  const [data, setData] = useState<AppData>(loadStoredData);
  const [activeTab, setActiveTabState] = useState<NavTab>('dashboard');
  const tabHistoryRef = useRef<NavTab[]>([]);
  const lastExitBackPressRef = useRef<number>(0);

  const [businessInitialTab, setBusinessInitialTab] = useState<'portfolio' | 'commerce'>(
    'portfolio'
  );
  const [businessCommerceTab, setBusinessCommerceTab] = useState<
    'trades' | 'customers' | 'products'
  >('trades');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [selectedBankId, setSelectedBankId] = useState<string>(
    () => loadStoredData().banks[0]?.id || ''
  );

  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [showSmsImportModal, setShowSmsImportModal] = useState(false);
  const [showSmsDiscoveryModal, setShowSmsDiscoveryModal] = useState(false);
  const [showManualTxModal, setShowManualTxModal] = useState(false);
  const [manualTxDefaultMode, setManualTxDefaultMode] = useState<'withdrawal' | 'deposit' | 'transfer'>('withdrawal');
  const [showQuickSheet, setShowQuickSheet] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<GithubUpdateCheckResult | null>(null);
  const [voiceReceiptModal, setVoiceReceiptModal] = useState<{
    open: boolean;
    tab: 'voice' | 'receipt';
  }>({ open: false, tab: 'voice' });
  const [statementModal, setStatementModal] = useState<{
    open: boolean;
    mode: 'report' | 'accountant';
    bankId?: string;
    accountNumber?: string;
    txList?: Transaction[];
    periodLabel?: string;
  }>({ open: false, mode: 'report' });
  const [invoiceShareModal, setInvoiceShareModal] = useState<{
    open: boolean;
    mode: 'invoice' | 'party_statement';
    trade?: TradeRecord | null;
    party?: PartyAccount | null;
    ledger?: PartyLedgerSummary | null;
  }>({ open: false, mode: 'invoice' });
  const [showIosGuideModal, setShowIosGuideModal] = useState(false);
  const [showConverterModal, setShowConverterModal] = useState<{
    open: boolean;
    tab: 'standard' | 'yarn';
  }>({ open: false, tab: 'standard' });
  const [bankSetupModal, setBankSetupModal] = useState<{
    open: boolean;
    editingBank?: BankAccount | null;
  }>({ open: false, editingBank: null });
  const [categorizingTx, setCategorizingTx] = useState<Transaction | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [reportsInitialTab, setReportsInitialTab] = useState<'documents' | 'summary' | 'parties'>(
    'documents'
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3600);
  }, []);

  const setActiveTab = useCallback((nextTab: NavTab) => {
    setActiveTabState((prevTab) => {
      if (prevTab !== nextTab) {
        tabHistoryRef.current = [...tabHistoryRef.current.slice(-12), prevTab];
        try {
          window.history.pushState({ hesabdarGuard: true, tab: nextTab }, '');
        } catch {
          // Ignore history pushState restriction in sandboxed environments
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      return nextTab;
    });
  }, []);

  // Unified Hardware Back Button & Browser History Handler (Android APK + Mobile Web / PWA)
  const handleStepBack = useCallback((): 'handled' | 'exit' => {
    // 1. Close highest-priority open modal or bottom sheet
    if (availableUpdate) {
      setAvailableUpdate(null);
      return 'handled';
    }
    if (showConverterModal.open) {
      setShowConverterModal((s) => ({ ...s, open: false }));
      return 'handled';
    }
    if (invoiceShareModal.open) {
      setInvoiceShareModal((s) => ({ ...s, open: false }));
      return 'handled';
    }
    if (statementModal.open) {
      setStatementModal((s) => ({ ...s, open: false }));
      return 'handled';
    }
    if (categorizingTx) {
      setCategorizingTx(null);
      return 'handled';
    }
    if (voiceReceiptModal.open) {
      setVoiceReceiptModal((s) => ({ ...s, open: false }));
      return 'handled';
    }
    if (bankSetupModal.open) {
      setBankSetupModal({ open: false, editingBank: null });
      return 'handled';
    }
    if (showManualTxModal) {
      setShowManualTxModal(false);
      return 'handled';
    }
    if (showSmsDiscoveryModal) {
      setShowSmsDiscoveryModal(false);
      return 'handled';
    }
    if (showSmsImportModal) {
      setShowSmsImportModal(false);
      return 'handled';
    }
    if (showPermissionModal) {
      setShowPermissionModal(false);
      return 'handled';
    }
    if (showIosGuideModal) {
      setShowIosGuideModal(false);
      return 'handled';
    }
    if (mobileDrawerOpen) {
      setMobileDrawerOpen(false);
      return 'handled';
    }
    if (showQuickSheet) {
      setShowQuickSheet(false);
      return 'handled';
    }

    // 2. Ask active view if it has an open sub-form or sub-tab to close
    if (runChildBackHandlers()) {
      return 'handled';
    }

    // 3. Navigate back to previous tab or dashboard
    if (activeTab !== 'dashboard') {
      const history = tabHistoryRef.current;
      const prevTab = history.length > 0 ? history[history.length - 1] : 'dashboard';
      tabHistoryRef.current = history.slice(0, -1);
      setActiveTabState(prevTab);
      return 'handled';
    }

    // 4. On dashboard root: require double-press within 2.2s to exit Android APK
    const now = Date.now();
    if (now - lastExitBackPressRef.current < 2200) {
      return 'exit';
    }
    lastExitBackPressRef.current = now;
    showToast('برای خروج از برنامه، دکمه بازگشت را دوباره بزنید');
    return 'handled';
  }, [
    availableUpdate,
    showConverterModal.open,
    invoiceShareModal.open,
    statementModal.open,
    categorizingTx,
    voiceReceiptModal.open,
    bankSetupModal.open,
    showManualTxModal,
    showSmsDiscoveryModal,
    showSmsImportModal,
    showPermissionModal,
    showIosGuideModal,
    mobileDrawerOpen,
    showQuickSheet,
    activeTab,
    showToast,
  ]);

  useEffect(() => {
    window.handleAndroidBack = () => handleStepBack();
    return () => {
      delete window.handleAndroidBack;
    };
  }, [handleStepBack]);

  useEffect(() => {
    try {
      window.history.replaceState({ hesabdarRoot: true }, '');
      window.history.pushState({ hesabdarGuard: true }, '');
    } catch {
      // Ignore history API issues
    }

    const onPopState = () => {
      const res = handleStepBack();
      if (res === 'handled') {
        try {
          window.history.pushState({ hesabdarGuard: true }, '');
        } catch {
          // Ignore
        }
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleStepBack]);

  useEffect(() => {
    let serialized = '';
    try {
      serialized = JSON.stringify(data);
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore quota errors
    }
    if (!serialized || !isRunningInAndroidApk() || !window.AndroidBridge?.saveAutoBackup) {
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        window.AndroidBridge?.saveAutoBackup?.(serialized);
      } catch {
        // Ignore bridge I/O errors
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [data]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', data.theme === 'dark');
  }, [data.theme]);

  useEffect(() => {
    if (isRunningInAndroidApk()) {
      const [hh, mm] = data.reminders.time.split(':').map(Number);
      window.AndroidBridge?.scheduleDailyReminder?.(
        Number.isFinite(hh) ? hh : 21,
        Number.isFinite(mm) ? mm : 0,
        data.reminders.enabled
      );
      window.AndroidBridge?.setConnectionConfig?.(
        data.connection.mode,
        data.connection.siteUrl,
        data.connection.adsEnabled
      );
    }
  }, [data.reminders, data.connection]);

  const handleSyncLiveRates = useCallback(async (): Promise<boolean> => {
    const res = await fetchLiveRatesFromAlanchand();
    if (!res) {
      showToast('عدم دسترسی موقت به alanchand.com؛ نرخ قبلی حفظ شد.');
      return false;
    }
    setData((prev) => ({
      ...prev,
      portfolioRates: res.rates,
      assetRates: {
        ...prev.assetRates,
        usdToman: res.rates.usd,
        gold18kToman: res.rates.gold18k,
        updatedAt: getLocalDateYmd(),
      },
    }));
    showToast(`نرخ زنده طلا و دلار از alanchand.com بروز شد.`);
    return true;
  }, [showToast]);

  // Auto-sync live Alanchand rates & check GitHub updates quietly on startup
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const rateRes = await fetchLiveRatesFromAlanchand();
      if (!cancelled && rateRes) {
        setData((prev) => ({
          ...prev,
          portfolioRates: rateRes.rates,
          assetRates: {
            ...prev.assetRates,
            usdToman: rateRes.rates.usd,
            gold18kToman: rateRes.rates.gold18k,
            updatedAt: getLocalDateYmd(),
          },
        }));
      }

      const updRes = await checkGithubAppUpdate(
        data.connection.githubRepo || DEFAULT_GITHUB_REPO
      );
      if (!cancelled && updRes.result?.hasUpdate) {
        setAvailableUpdate(updRes.result);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Run once at startup with initial repo config
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Anonymous Firebase presence heartbeat (zero personal/financial data, throttled to 4m)
  useEffect(() => {
    void testConnection();
    void sendPresenceHeartbeat();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void sendPresenceHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const processIncomingNativeSms = useCallback(
    (sender: string, body: string, source: TransactionSource = 'sms') => {
      setData((prev) => {
        const parsed = parseBankSms(body, sender, prev.senderRules, prev.banks, prev.ignoredSmsRules);
        // Never import personal messages or non-monetary SMS
        if (parsed.isPersonal || parsed.amountToman <= 0) {
          return prev;
        }
        // Never import transactions for an account explicitly set to "عدم پایش" (ignored)
        if (parsed.isAccountIgnored) {
          return prev;
        }
        // Deduplicate identical incoming SMS/push notifications
        const cleanBody = body.trim();
        const alreadyImported = prev.transactions.some(
          (t) =>
            t.source === source &&
            t.smsRaw?.trim() === cleanBody &&
            t.amount === parsed.amountToman
        );
        if (alreadyImported) {
          return prev;
        }
        // For automatic Android notification receiver require matchedRule, existing bank, OR catalog detection with valid amount (e.g. BluBank push notif)
        if (
          source === 'sms' &&
          !parsed.matchedRule &&
          !parsed.bankId &&
          !(parsed.detectedBankCatalog && parsed.amountToman > 0)
        ) {
          return prev;
        }

        let updatedBanks = [...prev.banks];
        let bankId = parsed.bankId || '';
        if (!bankId && parsed.detectedBankCatalog) {
          const cat = parsed.detectedBankCatalog;
          const createdBank: BankAccount = {
            id: `bank-${Date.now()}`,
            name: cat.name,
            cardLast4: '',
            accountNumber: parsed.extractedAccountNumber || undefined,
            monitored: true,
            subAccounts: parsed.extractedAccountNumber
              ? [{ accountNumber: parsed.extractedAccountNumber, monitored: true }]
              : [],
            initialBalance: 0,
            accentColor: cat.accentColor,
          };
          updatedBanks = [...updatedBanks, createdBank];
          bankId = createdBank.id;
        } else {
          const ensured = ensureBankExists(updatedBanks, bankId);
          updatedBanks = ensured.banks;
          bankId = ensured.bankId;
        }

        // Record newly seen account number on that bank (as monitored: true) so user can toggle it anytime
        if (parsed.extractedAccountNumber) {
          const normAcc = normalizeAccountToken(parsed.extractedAccountNumber);
          updatedBanks = updatedBanks.map((b) => {
            if (b.id !== bankId) return b;
            const subs = b.subAccounts || [];
            const exists = subs.some(
              (s) => normalizeAccountToken(s.accountNumber) === normAcc
            );
            if (exists) return b;
            return {
              ...b,
              subAccounts: [
                ...subs,
                { accountNumber: parsed.extractedAccountNumber!, monitored: true },
              ],
            };
          });
        }

        const now = getTodayIsoLocal();
        const newTx: Transaction = {
          id: `tx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          bankId,
          type: parsed.type,
          amount: parsed.amountToman,
          date: now,
          categoryId: null,
          note: '',
          source,
          scope: 'personal',
          smsRaw: body,
          smsSender: sender || 'Bank',
          accountNumber: parsed.extractedAccountNumber || undefined,
          smsBalanceAfter: parsed.balanceToman,
          createdAt: now,
        };
        if (prev.reminders.notifyOnSms) {
          const bankName = updatedBanks.find((b) => b.id === bankId)?.name || 'بانک';
          const title = `${parsed.type === 'deposit' ? 'واریز' : 'برداشت'} جدید — ${bankName}`;
          const msg = `مبلغ ${formatCurrency(parsed.amountToman, prev.displayCurrency)} · برای تعیین بابت لمس کنید`;
          sendAppNotification(title, msg);
        }
        setCategorizingTx(newTx);
        return {
          ...prev,
          banks: updatedBanks,
          transactions: [newTx, ...prev.transactions],
        };
      });
    },
    []
  );

  // Direct Admin Link Handler: /?admin=1 or /#admin (opens Settings & unlocks admin panel)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('admin') === '1' || window.location.hash === '#admin') {
        try {
          sessionStorage.setItem('hesabdari_dev_mode', '1');
        } catch {
          // ignore
        }
        setActiveTabState('settings');
      }
      const smsText = params.get('sms_text');
      const smsSender = params.get('sms_sender') || 'iOS Shortcut';
      if (smsText && smsText.trim().length > 4) {
        processIncomingNativeSms(smsSender, smsText.trim(), 'ios_shortcut');
        showToast('پیامک بانکی از میانبر آیفون دریافت و ثبت شد.');
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch {
      // Ignore invalid URL query params
    }
  }, [processIncomingNativeSms, showToast]);

  useEffect(() => {
    window.onAndroidSmsReceived = (sender: string, body: string) => {
      processIncomingNativeSms(sender, body, 'sms');
    };
    window.onAndroidSmsPermissionChanged = (granted: boolean) => {
      setData((prev) => ({ ...prev, smsPermission: granted ? 'granted' : 'denied' }));
    };

    if (isRunningInAndroidApk()) {
      if (typeof data.app_install_timestamp === 'number' && data.app_install_timestamp > 0) {
        window.AndroidBridge?.setAppInstallTimestamp?.(data.app_install_timestamp);
      }
      if (window.AndroidBridge?.hasSmsPermission) {
        const granted = window.AndroidBridge.hasSmsPermission();
        setData((prev) => {
          const nextStatus = granted ? 'granted' : prev.smsPermission === 'granted' ? 'prompt' : prev.smsPermission;
          return nextStatus === prev.smsPermission ? prev : { ...prev, smsPermission: nextStatus };
        });
      }
      if (window.AndroidBridge?.consumePendingSms) {
        try {
          const rawQueue = window.AndroidBridge.consumePendingSms();
          if (rawQueue) {
            const items = JSON.parse(rawQueue) as Array<{ sender: string; body: string }>;
            items.forEach((item) => processIncomingNativeSms(item.sender, item.body, 'sms'));
          }
        } catch {
          // Ignore parse issues
        }
      }
    }

    return () => {
      delete window.onAndroidSmsReceived;
      delete window.onAndroidSmsPermissionChanged;
    };
  }, [processIncomingNativeSms, data.app_install_timestamp]);

  useEffect(() => {
    if (!data.reminders.enabled) return;
    const interval = setInterval(() => {
      const now = new Date();
      const todayStr = getLocalDateYmd();
      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      if (
        currentHHMM === data.reminders.time &&
        data.reminders.lastTriggeredDate !== todayStr
      ) {
        const pending = data.transactions.filter((t) => t.categoryId === null).length;
        const body =
          pending > 0
            ? `شما ${toPersianDigits(pending)} تراکنش منتظر تعیین بابت دارید. اسناد امروز را ثبت کنید.`
            : 'یادآور روزانه: هزینه و درآمدهای امروز خود را در حسابداری کوچک من ثبت کنید.';
        sendAppNotification('یادآور ثبت سند روزانه', body);
        showToast(body);
        setData((prev) => ({
          ...prev,
          reminders: { ...prev.reminders, lastTriggeredDate: todayStr },
        }));
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [data.reminders, data.transactions, showToast]);

  // Automated Due-Date Alert for Checks, Bank Facilities & LCs (Once per day)
  useEffect(() => {
    if (data.reminders.notifyOnObligations === false) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = getLocalDateYmd();
    if (data.reminders.lastObligationAlertDate === todayStr) return;

    const urgent = data.obligations.filter((o) => {
      if (o.status !== 'upcoming') return false;
      const target = new Date(`${o.dueDate.slice(0, 10)}T00:00:00`);
      const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      return diff <= 3;
    });

    if (urgent.length === 0) return;

    const first = urgent[0];
    const kindWord =
      first.kind === 'lc'
        ? 'ال‌سی'
        : first.kind === 'installment'
        ? 'قسط تسهیلات'
        : first.kind === 'sayadi_check'
        ? 'چک صیادی'
        : 'تعهد';
    const body =
      urgent.length === 1
        ? `یادآور سررسید ${kindWord}: ${first.title} (${formatCurrency(
            first.amount,
            data.displayCurrency
          )})`
        : `شما ${toPersianDigits(
            urgent.length
          )} چک، قسط تسهیلات یا ال‌سی با سررسید نزدیک (۳ روز آینده) دارید.`;

    void sendAppNotification('یادآور سررسید چک، تسهیلات و ال‌سی', body);
    setData((prev) => ({
      ...prev,
      reminders: { ...prev.reminders, lastObligationAlertDate: todayStr },
    }));
  }, [
    data.obligations,
    data.reminders.notifyOnObligations,
    data.reminders.lastObligationAlertDate,
    data.displayCurrency,
  ]);

  const pendingTransactions = useMemo(
    () => data.transactions.filter((t) => t.categoryId === null),
    [data.transactions]
  );
  const pendingCount = pendingTransactions.length;

  const urgentObligationsCount = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return data.obligations.filter((o) => {
      if (o.status !== 'upcoming') return false;
      const target = new Date(`${o.dueDate.slice(0, 10)}T00:00:00`);
      const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      return diff <= 3;
    }).length;
  }, [data.obligations]);

  const getBankBalance = (bankId: string): number => {
    const bank = data.banks.find((b) => b.id === bankId);
    if (!bank) return 0;
    const delta = data.transactions
      .filter((t) => t.bankId === bankId)
      .reduce((sum, t) => sum + (t.type === 'deposit' ? t.amount : -t.amount), 0);
    return bank.initialBalance + delta;
  };

  const handleNavigate = (tab: NavTab, bankId?: string) => {
    setActiveTab(tab);
    if (bankId) setSelectedBankId(bankId);
  };

  const handleReadClipboardSms = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        setShowSmsImportModal(true);
        showToast('متن پیامک را در کادر زیر Paste کنید.');
        return;
      }
      const clipText = (await navigator.clipboard.readText()).trim();
      if (!clipText) {
        showToast('کلیپ‌بورد خالی است. ابتدا پیامک بانکی را کپی کنید.');
        return;
      }
      const parsed = parseBankSms(clipText, 'Clipboard', data.senderRules, data.banks, data.ignoredSmsRules);
      if (parsed.amountToman <= 0) {
        setShowSmsImportModal(true);
        showToast('مبلغ بانکی در متن کلیپ‌بورد تشخیص داده نشد؛ دستی بررسی کنید.');
        return;
      }
      processIncomingNativeSms('Clipboard', clipText, 'ios_shortcut');
      showToast('پیامک بانکی از کلیپ‌بورد خوانده شد. لطفاً بابت آن را انتخاب کنید.');
    } catch {
      setShowSmsImportModal(true);
      showToast('اجازه خواندن کلیپ‌بورد داده نشد؛ متن پیامک را در پنجره زیر بچسبانید.');
    }
  };

  const handleDownloadBackup = () => {
    const json = JSON.stringify(data, null, 2);
    const ok = downloadTextFile(
      `hesabdari-backup-${getLocalDateYmd()}.json`,
      json,
      'application/json'
    );
    showToast(ok ? 'فایل بکاپ با موفقیت ذخیره شد.' : 'خطا در ذخیره فایل بکاپ.');
  };

  const handleCompleteOnboarding = async (payload: OnboardingCompletePayload) => {
    if (payload.requestNotificationPermission) {
      await requestAppNotificationPermission();
    }
    setData((prev) => ({
      ...prev,
      profile: payload.profile,
      displayCurrency: payload.displayCurrency,
      theme: payload.theme,
      banks: payload.banks,
      senderRules: payload.senderRules,
      portfolioRates: payload.portfolioRates,
      assetRates: {
        ...prev.assetRates,
        gold18kToman: payload.portfolioRates.gold18k,
        usdToman: payload.portfolioRates.usd,
        updatedAt: getLocalDateYmd(),
      },
      reminders: payload.reminders,
    }));
    if (payload.banks[0]) {
      setSelectedBankId(payload.banks[0].id);
    }
    if (payload.requestSmsPermission) {
      setShowPermissionModal(true);
    }
    showToast(
      `خوش آمدید${payload.profile.fullName ? ` ${payload.profile.fullName}` : ''}! تنظیمات اولیه ذخیره شد.`
    );
  };

  const handleTestNotification = async () => {
    const perm = await requestAppNotificationPermission();
    const body =
      pendingCount > 0
        ? `یادآور ثبت سند: ${toPersianDigits(pendingCount)} پیامک بانکی منتظر تعیین بابت است.`
        : 'یادآور ثبت سند: وقت ثبت خریدها و هزینه‌های امروز است.';
    const sent = await sendAppNotification('حسابداری کوچک من — ثبت سند', body);
    if (sent || perm === 'granted') {
      showToast('نوتیفیکیشن یادآور ثبت سند ارسال شد.');
    } else {
      showToast(body);
    }
  };

  const handleImportSms = (payload: {
    sender: string;
    rawText: string;
    bankId: string;
    createBankFromCatalog?: {
      name: string;
      accentColor: string;
      accountNumber?: string;
    };
    type: TransactionType;
    amountToman: number;
    balanceToman?: number;
    accountNumber?: string;
    addSenderRule?: boolean;
    smsUnit?: 'rial' | 'toman';
  }) => {
    const now = getTodayIsoLocal();
    let createdTx: Transaction | null = null;
    let resolvedName = '';

    setData((prev) => {
      let workingBanks = [...prev.banks];
      let targetBankId = payload.bankId;

      if (payload.createBankFromCatalog) {
        const createdBank: BankAccount = {
          id: `bank-${Date.now()}`,
          name: payload.createBankFromCatalog.name,
          cardLast4: '',
          accountNumber: payload.createBankFromCatalog.accountNumber,
          monitored: true,
          subAccounts: payload.createBankFromCatalog.accountNumber
            ? [{ accountNumber: payload.createBankFromCatalog.accountNumber, monitored: true }]
            : [],
          initialBalance: 0,
          accentColor: payload.createBankFromCatalog.accentColor,
        };
        workingBanks = [...workingBanks, createdBank];
        targetBankId = createdBank.id;
      }

      const { banks: updatedBanks, bankId: resolvedBankId } = ensureBankExists(
        workingBanks,
        targetBankId
      );

      const finalBanks = payload.accountNumber
        ? updatedBanks.map((b) => {
            if (b.id !== resolvedBankId) return b;
            const normAcc = normalizeAccountToken(payload.accountNumber!);
            const subs = b.subAccounts || [];
            if (subs.some((s) => normalizeAccountToken(s.accountNumber) === normAcc)) {
              return b;
            }
            return {
              ...b,
              subAccounts: [...subs, { accountNumber: payload.accountNumber!, monitored: true }],
            };
          })
        : updatedBanks;

      resolvedName = finalBanks.find((b) => b.id === resolvedBankId)?.name || 'بانک';

      const newTx: Transaction = {
        id: `tx-${Date.now()}`,
        bankId: resolvedBankId,
        type: payload.type,
        amount: payload.amountToman,
        date: now,
        categoryId: null,
        note: '',
        source: 'sms',
        scope: 'personal',
        smsRaw: payload.rawText,
        smsSender: payload.sender,
        accountNumber: payload.accountNumber,
        smsBalanceAfter: payload.balanceToman,
        createdAt: now,
      };
      createdTx = newTx;

      const updatedRules = [...prev.senderRules];
      if (payload.addSenderRule) {
        updatedRules.push({
          id: `rule-${Date.now()}`,
          senderIdentifier: payload.sender,
          label: `${payload.sender} (${resolvedName})`,
          matchMode: 'contains',
          bankId: resolvedBankId,
          smsUnit: payload.smsUnit || 'rial',
          enabled: true,
          detectedBankName: resolvedName,
        });
      }
      return {
        ...prev,
        banks: finalBanks,
        senderRules: updatedRules,
        transactions: [newTx, ...prev.transactions],
      };
    });

    if (data.reminders.notifyOnSms) {
      sendAppNotification(
        `پیامک جدید ${resolvedName || 'بانک'}`,
        `${payload.type === 'deposit' ? 'واریز' : 'برداشت'} ${formatCurrency(
          payload.amountToman,
          data.displayCurrency
        )} — بابت را مشخص کنید`
      );
    }

    setShowSmsImportModal(false);
    if (createdTx) setCategorizingTx(createdTx);
  };

  const handleQuickCategorize = (txId: string, categoryId: string) => {
    const catName = data.categories.find((c) => c.id === categoryId)?.name || 'ثبت شد';
    const isCompanyCat =
      categoryId === 'cat-company-petty' ||
      categoryId === 'cat-biz-buy' ||
      categoryId === 'cat-biz-sell';
    const isTransfer = categoryId === 'cat-transfer';
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === txId
          ? {
              ...t,
              categoryId,
              isInternalTransfer: isTransfer,
              scope: isCompanyCat ? 'company' : t.scope,
              reimbursed: isCompanyCat ? false : t.reimbursed,
            }
          : t
      ),
    }));
    showToast(`تراکنش در دسته «${catName}» ثبت شد.`);
  };

  const syncPartySettlementForTx = (
    prevSettlements: PartySettlement[],
    partiesList: PartyAccount[],
    categoriesList: TransactionCategory[],
    tx: Transaction
  ): PartySettlement[] => {
    const cleaned = prevSettlements.filter((s) => s.linkedTransactionId !== tx.id);
    if (!tx.partyId) {
      return cleaned;
    }
    const partyExists = partiesList.some((p) => p.id === tx.partyId);
    if (!partyExists) {
      return cleaned;
    }
    const existing = prevSettlements.find((s) => s.linkedTransactionId === tx.id);
    const isPartySettlement = tx.categoryId === PARTY_SETTLEMENT_CAT_ID;
    const catName = categoriesList.find((c) => c.id === tx.categoryId)?.name;
    const settlementNote =
      tx.note.trim() ||
      (isPartySettlement || !catName
        ? tx.type === 'deposit'
          ? 'دریافت وجه / تسویه'
          : 'پرداخت وجه / تسویه'
        : `بابت ${catName}`);

    const syncedSettlement: PartySettlement = {
      id: existing?.id || `st-tx-${tx.id}`,
      partyId: tx.partyId,
      direction: tx.type === 'deposit' ? 'receive' : 'pay',
      amount: tx.amount,
      date: tx.date,
      bankId: tx.bankId,
      note: settlementNote,
      linkedTransactionId: tx.id,
    };
    return [syncedSettlement, ...cleaned];
  };

  const syncPortfolioTradeForTx = (
    prevTrades: PortfolioTrade[],
    tx: Transaction,
    assetDetails?: AssetTradeResolved | null
  ): PortfolioTrade[] => {
    const cleaned = prevTrades.filter((p) => p.linkedTransactionId !== tx.id);
    if (tx.categoryId !== GOLD_INVEST_CAT_ID) {
      return cleaned;
    }
    const existing = prevTrades.find((p) => p.linkedTransactionId === tx.id);
    if (!assetDetails || assetDetails.quantity <= 0) {
      // Preserve an existing linked trade only if user didn't clear its details, updating date/bank/amount price
      if (!existing) return cleaned;
      const side = tx.type === 'deposit' ? 'sell' : 'buy';
      const baseTotal =
        side === 'buy'
          ? Math.max(0, tx.amount - (existing.fee || 0))
          : tx.amount + (existing.fee || 0);
      return [
        {
          ...existing,
          side,
          date: tx.date,
          bankId: tx.bankId,
          unitPrice: existing.quantity > 0 ? Math.round(baseTotal / existing.quantity) : existing.unitPrice,
          note: tx.note || existing.note,
        },
        ...cleaned,
      ];
    }

    const syncedTrade: PortfolioTrade = {
      id: existing?.id || `pf-tx-${tx.id}`,
      assetType: assetDetails.assetType,
      side: tx.type === 'deposit' ? 'sell' : 'buy',
      quantity: assetDetails.quantity,
      unitPrice: assetDetails.unitPrice,
      fee: assetDetails.fee,
      date: tx.date,
      bankId: tx.bankId,
      linkedTransactionId: tx.id,
      note: tx.note || '',
    };
    return [syncedTrade, ...cleaned];
  };

  const buildLoanScheduleObligations = (
    loanDetails: LoanResolved,
    bankId: string,
    bankName: string,
    scope: TransactionScope
  ): FinancialObligation[] => {
    const loanGroupId = `loan-${Date.now()}`;
    const baseTitle = loanDetails.title || `وام ${bankName}`;
    const list: FinancialObligation[] = [];
    for (let i = 0; i < loanDetails.count; i++) {
      const idx = i + 1;
      list.push({
        id: `obl-loan-${Date.now()}-${idx}`,
        kind: 'installment',
        direction: 'payable',
        title: `${baseTitle} (قسط ${toPersianDigits(idx)} از ${toPersianDigits(loanDetails.count)})`,
        partyName: bankName,
        issuingBank: bankName,
        loanGroupId,
        loanTitle: baseTitle,
        installmentIndex: idx,
        installmentTotal: loanDetails.count,
        amount: loanDetails.installmentToman,
        dueDate: addMonthsToIsoDate(loanDetails.firstDueDate, i),
        bankId,
        scope,
        status: 'upcoming',
        note: `سود سالانه محاسبه‌شده: ${toPersianDigits(loanDetails.metrics.annualNominalRate.toFixed(1))}٪`,
      });
    }
    return list;
  };

  const handleSaveCategorize = (
    txId: string,
    categoryId: string,
    note: string,
    scope: TransactionScope,
    partyId?: string,
    transferCounterpartyBankId?: string,
    assetDetails?: AssetTradeResolved | null,
    updatedType?: TransactionType,
    transferCounterpartySubAccount?: string,
    selectedAccountNumber?: string,
    loanDetails?: LoanResolved | null
  ) => {
    setData((prev) => {
      const isTransfer = categoryId === 'cat-transfer';
      const resolvedParty =
        !isTransfer && partyId ? prev.parties.find((p) => p.id === partyId) : undefined;
      const targetTx = prev.transactions.find((t) => t.id === txId);
      if (!targetTx) return prev;

      const effectiveType: TransactionType = updatedType || targetTx.type;
      const cleanCounterSub = (transferCounterpartySubAccount || '').trim();
      const isSameBankSubTransfer = Boolean(
        isTransfer &&
          transferCounterpartyBankId &&
          transferCounterpartyBankId === targetTx.bankId &&
          cleanCounterSub
      );

      const counterBank =
        isTransfer &&
        transferCounterpartyBankId &&
        (transferCounterpartyBankId !== targetTx.bankId || isSameBankSubTransfer)
          ? prev.banks.find((b) => b.id === transferCounterpartyBankId)
          : undefined;
      const currentBankName = prev.banks.find((b) => b.id === targetTx.bankId)?.name || 'بانک';
      const currentAccount = (
        selectedAccountNumber ||
        targetTx.accountNumber ||
        (targetTx.smsRaw ? extractAccountNumberFromSms(targetTx.smsRaw) : '')
      ).trim();
      const currentDisplayName = currentAccount
        ? `${currentBankName} (${currentAccount})`
        : currentBankName;
      const counterDisplayName = counterBank
        ? cleanCounterSub
          ? `${counterBank.name} (${cleanCounterSub})`
          : counterBank.name
        : undefined;

      const needsNewMirror = Boolean(counterBank && !targetTx.transferGroupId);
      const groupId = targetTx.transferGroupId || (needsNewMirror ? `tr-${Date.now()}` : undefined);

      let updatedTx: Transaction | null = null;
      const updatedTransactions = prev.transactions.map((t) => {
        if (t.id !== txId) return t;
        updatedTx = {
          ...t,
          type: effectiveType,
          accountNumber: currentAccount || t.accountNumber,
          categoryId,
          note:
            note.trim() ||
            (loanDetails
              ? `${loanDetails.title} · سود سالانه ${toPersianDigits(
                  loanDetails.metrics.annualNominalRate.toFixed(1)
                )}٪`
              : note),
          scope: isTransfer ? 'personal' : scope,
          partyId: resolvedParty?.id || undefined,
          partyName: resolvedParty?.name || undefined,
          isInternalTransfer: isTransfer,
          transferGroupId: isTransfer ? groupId : undefined,
          transferCounterpartyBankId: counterBank?.id || (isTransfer ? t.transferCounterpartyBankId : undefined),
          transferCounterpartyBankName:
            counterDisplayName || (isTransfer ? t.transferCounterpartyBankName : undefined),
          reimbursed: !isTransfer && scope === 'company' ? t.reimbursed ?? false : undefined,
        };
        return updatedTx;
      });

      let finalTransactions = updatedTransactions;
      if (needsNewMirror && counterBank && groupId) {
        const mirrorType: TransactionType = effectiveType === 'withdrawal' ? 'deposit' : 'withdrawal';
        const mirrorTx: Transaction = {
          id: `tx-tr-m-${Date.now()}`,
          bankId: counterBank.id,
          accountNumber: cleanCounterSub || undefined,
          type: mirrorType,
          amount: targetTx.amount,
          date: targetTx.date,
          categoryId: 'cat-transfer',
          note:
            note.trim() ||
            (effectiveType === 'withdrawal'
              ? `انتقال از ${currentDisplayName}`
              : `انتقال به ${currentDisplayName}`),
          source: 'manual',
          scope: 'personal',
          isInternalTransfer: true,
          transferGroupId: groupId,
          transferCounterpartyBankId: targetTx.bankId,
          transferCounterpartyBankName: currentDisplayName,
          createdAt: getTodayIsoLocal(),
        };
        finalTransactions = [mirrorTx, ...updatedTransactions];
      }

      const updatedSettlements = updatedTx
        ? syncPartySettlementForTx(prev.partySettlements, prev.parties, prev.categories, updatedTx)
        : prev.partySettlements;

      const updatedPortfolioTrades = updatedTx
        ? syncPortfolioTradeForTx(prev.portfolioTrades, updatedTx, assetDetails)
        : prev.portfolioTrades;

      const addedLoanObligations =
        loanDetails && loanDetails.createSchedule
          ? buildLoanScheduleObligations(loanDetails, targetTx.bankId, currentBankName, scope)
          : [];

      return {
        ...prev,
        transactions: finalTransactions,
        partySettlements: updatedSettlements,
        portfolioTrades: updatedPortfolioTrades,
        obligations:
          addedLoanObligations.length > 0
            ? [...addedLoanObligations, ...prev.obligations]
            : prev.obligations,
      };
    });
    setCategorizingTx(null);
    showToast(
      loanDetails
        ? `وام با نرخ سود سالانه ${toPersianDigits(
            loanDetails.metrics.annualNominalRate.toFixed(1)
          )}٪ ثبت شد${loanDetails.createSchedule ? ' و اقساط ساخته شدند.' : '.'}`
        : assetDetails && assetDetails.quantity > 0
        ? 'سند بانکی و پرتفوی طلا/ارز همزمان ثبت شدند.'
        : 'بابت تراکنش با موفقیت ذخیره شد.'
    );
  };

  const handleAddBankTransfer = (payload: {
    fromBankId: string;
    toBankId: string;
    fromSubAccount?: string;
    toSubAccount?: string;
    amountToman: number;
    date: string;
    note: string;
  }) => {
    const cleanFromSub = (payload.fromSubAccount || '').trim();
    const cleanToSub = (payload.toSubAccount || '').trim();
    const sameBank = payload.fromBankId === payload.toBankId;
    if (!payload.fromBankId || !payload.toBankId) {
      return;
    }
    if (
      sameBank &&
      (!cleanFromSub ||
        !cleanToSub ||
        normalizeAccountToken(cleanFromSub) === normalizeAccountToken(cleanToSub))
    ) {
      return;
    }
    const rawFromName = data.banks.find((b) => b.id === payload.fromBankId)?.name || 'حساب مبدا';
    const rawToName = data.banks.find((b) => b.id === payload.toBankId)?.name || 'حساب مقصد';
    const fromBankName = cleanFromSub ? `${rawFromName} (${cleanFromSub})` : rawFromName;
    const toBankName = cleanToSub ? `${rawToName} (${cleanToSub})` : rawToName;
    const baseTs = Date.now();
    const groupId = `tr-${baseTs}`;
    const cleanNote = payload.note.trim();

    const withdrawalTx: Transaction = {
      id: `tx-${baseTs}-out`,
      bankId: payload.fromBankId,
      accountNumber: cleanFromSub || undefined,
      type: 'withdrawal',
      amount: payload.amountToman,
      date: payload.date,
      categoryId: 'cat-transfer',
      note: cleanNote ? `انتقال به ${toBankName} · ${cleanNote}` : `انتقال به ${toBankName}`,
      source: 'manual',
      scope: 'personal',
      isInternalTransfer: true,
      transferGroupId: groupId,
      transferCounterpartyBankId: payload.toBankId,
      transferCounterpartyBankName: toBankName,
      createdAt: getTodayIsoLocal(),
    };

    const depositTx: Transaction = {
      id: `tx-${baseTs + 1}-in`,
      bankId: payload.toBankId,
      accountNumber: cleanToSub || undefined,
      type: 'deposit',
      amount: payload.amountToman,
      date: payload.date,
      categoryId: 'cat-transfer',
      note: cleanNote ? `انتقال از ${fromBankName} · ${cleanNote}` : `انتقال از ${fromBankName}`,
      source: 'manual',
      scope: 'personal',
      isInternalTransfer: true,
      transferGroupId: groupId,
      transferCounterpartyBankId: payload.fromBankId,
      transferCounterpartyBankName: fromBankName,
      createdAt: getTodayIsoLocal(),
    };

    setData((prev) => ({
      ...prev,
      transactions: [depositTx, withdrawalTx, ...prev.transactions],
    }));
    showToast(`انتقال از «${fromBankName}» به «${toBankName}» ثبت شد.`);
  };

  const handleAddManualTx = (payload: {
    bankId: string;
    accountNumber?: string;
    type: TransactionType;
    amountToman: number;
    categoryId: string;
    scope: TransactionScope;
    note: string;
    date: string;
    partyId?: string;
    partyName?: string;
    assetDetails?: AssetTradeResolved | null;
    loanDetails?: LoanResolved | null;
  }) => {
    setData((prev) => {
      const { banks: updatedBanks, bankId: resolvedBankId } = ensureBankExists(
        prev.banks,
        payload.bankId
      );
      const bankName = updatedBanks.find((b) => b.id === resolvedBankId)?.name || 'بانک';
      const resolvedParty = payload.partyId
        ? prev.parties.find((p) => p.id === payload.partyId)
        : undefined;
      const finalCategoryId =
        payload.categoryId ||
        (resolvedParty || payload.partyId ? PARTY_SETTLEMENT_CAT_ID : 'cat-other');
      const autoNote =
        !payload.note.trim() && finalCategoryId === GOLD_INVEST_CAT_ID && payload.assetDetails
          ? (() => {
              const meta = getAssetMeta(payload.assetDetails.assetType);
              return `${payload.type === 'deposit' ? 'فروش' : 'خرید'} ${toPersianDigits(
                payload.assetDetails.quantity
              )} ${meta.unit} ${meta.shortLabel}`;
            })()
          : !payload.note.trim() && payload.loanDetails
          ? `${payload.loanDetails.title} · ${toPersianDigits(payload.loanDetails.count)} قسط · سود سالانه ${toPersianDigits(
              payload.loanDetails.metrics.annualNominalRate.toFixed(1)
            )}٪`
          : payload.note;
      const newTx: Transaction = {
        id: `tx-${Date.now()}`,
        bankId: resolvedBankId,
        accountNumber: payload.accountNumber?.trim() || undefined,
        type: payload.type,
        amount: payload.amountToman,
        date: payload.date,
        categoryId: finalCategoryId,
        note: autoNote,
        source: finalCategoryId === PARTY_SETTLEMENT_CAT_ID && (resolvedParty || payload.partyId) ? 'settlement' : 'manual',
        scope: payload.scope,
        partyId: resolvedParty?.id || payload.partyId || undefined,
        partyName: resolvedParty?.name || payload.partyName || undefined,
        reimbursed:
          payload.scope === 'company' &&
          payload.type === 'withdrawal' &&
          finalCategoryId !== PARTY_SETTLEMENT_CAT_ID
            ? false
            : undefined,
        createdAt: getTodayIsoLocal(),
      };
      const addedLoanObligations =
        payload.loanDetails && payload.loanDetails.createSchedule
          ? buildLoanScheduleObligations(
              payload.loanDetails,
              resolvedBankId,
              bankName,
              payload.scope
            )
          : [];
      return {
        ...prev,
        banks: updatedBanks,
        transactions: [newTx, ...prev.transactions],
        obligations:
          addedLoanObligations.length > 0
            ? [...addedLoanObligations, ...prev.obligations]
            : prev.obligations,
        partySettlements: syncPartySettlementForTx(
          prev.partySettlements,
          prev.parties,
          prev.categories,
          newTx
        ),
        portfolioTrades: syncPortfolioTradeForTx(
          prev.portfolioTrades,
          newTx,
          payload.assetDetails
        ),
      };
    });
    showToast(
      payload.loanDetails
        ? `وام با نرخ سود سالانه ${toPersianDigits(
            payload.loanDetails.metrics.annualNominalRate.toFixed(1)
          )}٪ ثبت شد${payload.loanDetails.createSchedule ? ' و اقساط ماهانه ایجاد شدند.' : '.'}`
        : payload.assetDetails && payload.assetDetails.quantity > 0
        ? 'سند بانکی و پرتفوی طلا/ارز همزمان ثبت شدند.'
        : payload.partyName
        ? payload.categoryId === PARTY_SETTLEMENT_CAT_ID
          ? `در حساب بانک و دفتر «${payload.partyName}» ثبت شد (بدون تاثیر بر سود و زیان).`
          : `تراکنش برای «${payload.partyName}» در بانک و حساب شخص ثبت شد.`
        : 'تراکنش دستی با موفقیت ثبت شد.'
    );
  };

  const handleSaveVoiceOrReceiptTx = (payload: {
    bankId: string;
    type: TransactionType;
    amountToman: number;
    categoryId: string;
    scope: TransactionScope;
    note: string;
    date: string;
    source: TransactionSource;
    partyId?: string;
    partyName?: string;
  }) => {
    setData((prev) => {
      const { banks: updatedBanks, bankId: resolvedBankId } = ensureBankExists(
        prev.banks,
        payload.bankId
      );
      const resolvedParty = payload.partyId
        ? prev.parties.find((p) => p.id === payload.partyId)
        : undefined;
      const newTx: Transaction = {
        id: `tx-${Date.now()}`,
        bankId: resolvedBankId,
        type: payload.type,
        amount: payload.amountToman,
        date: payload.date,
        categoryId: payload.categoryId,
        note: payload.note,
        source: payload.source,
        scope: payload.scope,
        partyId: resolvedParty?.id || payload.partyId || undefined,
        partyName: resolvedParty?.name || payload.partyName || undefined,
        reimbursed: payload.scope === 'company' && payload.type === 'withdrawal' ? false : undefined,
        createdAt: getTodayIsoLocal(),
      };
      return {
        ...prev,
        banks: updatedBanks,
        transactions: [newTx, ...prev.transactions],
        partySettlements: syncPartySettlementForTx(
          prev.partySettlements,
          prev.parties,
          prev.categories,
          newTx
        ),
      };
    });
    showToast(
      payload.source === 'voice'
        ? 'سند صوتی با موفقیت ثبت شد.'
        : 'سند رسید کارت‌خوان با موفقیت ثبت شد.'
    );
  };

  const handleUpdateTransaction = (payload: TransactionUpdatePayload) => {
    setData((prev) => {
      const target = prev.transactions.find((t) => t.id === payload.id);
      if (!target) return prev;
      const isLinkedTransfer = Boolean(target.transferGroupId);
      const isTransferCat = isLinkedTransfer || payload.categoryId === INTERNAL_TRANSFER_CAT_ID;
      const resolvedParty =
        !isTransferCat && payload.partyId
          ? prev.parties.find((p) => p.id === payload.partyId)
          : undefined;

      let updatedTarget: Transaction | null = null;
      const updatedTransactions = prev.transactions.map((t) => {
        if (t.id === payload.id) {
          updatedTarget = {
            ...t,
            bankId: payload.bankId,
            accountNumber: payload.accountNumber,
            type: isLinkedTransfer ? t.type : payload.type,
            amount: payload.amount,
            date: payload.date,
            categoryId: isLinkedTransfer ? INTERNAL_TRANSFER_CAT_ID : payload.categoryId,
            note: payload.note,
            scope: isTransferCat ? 'personal' : payload.scope,
            partyId: resolvedParty?.id || undefined,
            partyName: resolvedParty?.name || undefined,
            isInternalTransfer: isTransferCat,
            reimbursed:
              !isTransferCat && payload.scope === 'company' ? Boolean(payload.reimbursed) : undefined,
          };
          return updatedTarget;
        }
        // Keep linked mirror transfer leg synced in amount & date
        if (isLinkedTransfer && t.transferGroupId === target.transferGroupId) {
          return {
            ...t,
            amount: payload.amount,
            date: payload.date,
            note: payload.note || t.note,
          };
        }
        return t;
      });

      const updatedSettlements = updatedTarget
        ? syncPartySettlementForTx(prev.partySettlements, prev.parties, prev.categories, updatedTarget)
        : prev.partySettlements;

      const updatedPortfolioTrades = updatedTarget
        ? syncPortfolioTradeForTx(prev.portfolioTrades, updatedTarget, payload.assetDetails)
        : prev.portfolioTrades;

      return {
        ...prev,
        transactions: updatedTransactions,
        partySettlements: updatedSettlements,
        portfolioTrades: updatedPortfolioTrades,
      };
    });
    showToast(
      payload.assetDetails && payload.assetDetails.quantity > 0
        ? 'تغییرات سند و پرتفوی طلا/ارز بروزرسانی شدند.'
        : 'تغییرات سند با موفقیت ذخیره شد.'
    );
  };

  const handleDeleteTransaction = (txId: string) => {
    const targetTx = data.transactions.find((t) => t.id === txId);
    const hadGroup = Boolean(targetTx?.transferGroupId);
    setData((prev) => {
      const target = prev.transactions.find((t) => t.id === txId);
      const groupId = target?.transferGroupId;
      const removedIds = new Set(
        prev.transactions
          .filter((t) => t.id === txId || (groupId && t.transferGroupId === groupId))
          .map((t) => t.id)
      );
      return {
        ...prev,
        transactions: prev.transactions.filter((t) => !removedIds.has(t.id)),
        partySettlements: prev.partySettlements.filter(
          (s) => !s.linkedTransactionId || !removedIds.has(s.linkedTransactionId)
        ),
        portfolioTrades: prev.portfolioTrades.filter(
          (p) => !p.linkedTransactionId || !removedIds.has(p.linkedTransactionId)
        ),
      };
    });
    showToast(hadGroup ? 'هر دو طرف انتقال با موفقیت حذف شدند.' : 'سند با موفقیت حذف شد.');
  };

  const handleAddObligation = (obligation: Omit<FinancialObligation, 'id' | 'status'>) => {
    const created: FinancialObligation = {
      id: `obl-${Date.now()}`,
      status: 'upcoming',
      ...obligation,
    };
    setData((prev) => ({
      ...prev,
      obligations: [created, ...prev.obligations],
    }));
    showToast(`«${created.title}» در دفتر تعهدات ثبت شد.`);
  };

  const handleAddObligationsBatch = (
    obligationsList: Array<Omit<FinancialObligation, 'id' | 'status'>>,
    summaryTitle: string
  ) => {
    const baseTs = Date.now();
    const createdList: FinancialObligation[] = obligationsList.map((o, idx) => ({
      id: `obl-${baseTs}-${idx}`,
      status: 'upcoming',
      ...o,
    }));
    setData((prev) => ({
      ...prev,
      obligations: [...createdList, ...prev.obligations],
    }));
    showToast(
      `جدول ${toPersianDigits(createdList.length)} قسط ماهانه «${summaryTitle}» خودکار ساخته شد.`
    );
  };

  const handleSettleObligation = (obligationId: string, logBankTransaction: boolean) => {
    const target = data.obligations.find((o) => o.id === obligationId);
    if (!target || target.status === 'settled') return;

    const now = getTodayIsoLocal();
    const linkedTxId = `tx-obl-${Date.now()}`;
    const newTx: Transaction | null = logBankTransaction
      ? {
          id: linkedTxId,
          bankId: target.bankId || data.banks[0]?.id || 'bank-mellat',
          type: target.direction === 'receivable' ? 'deposit' : 'withdrawal',
          amount: target.amount,
          date: now,
          categoryId:
            target.scope === 'company'
              ? 'cat-company-petty'
              : target.direction === 'receivable'
              ? 'cat-service'
              : 'cat-other',
          note: `تسویه ${target.title} (${target.partyName})${
            target.sayadiCode ? ` · صیاد ${target.sayadiCode}` : ''
          }`,
          source: 'manual',
          scope: target.scope,
          reimbursed:
            target.scope === 'company' && target.direction === 'payable' ? false : undefined,
          createdAt: now,
        }
      : null;

    setData((prev) => ({
      ...prev,
      obligations: prev.obligations.map((o) =>
        o.id === obligationId
          ? { ...o, status: 'settled', settledTransactionId: newTx?.id }
          : o
      ),
      transactions: newTx ? [newTx, ...prev.transactions] : prev.transactions,
    }));
    showToast(`«${target.title}» تسویه و در گردش حساب ثبت شد.`);
  };

  const handleDeleteObligation = (obligationId: string) => {
    setData((prev) => ({
      ...prev,
      obligations: prev.obligations.filter((o) => o.id !== obligationId),
    }));
  };

  const handleMarkCompanyReimbursed = (txIds: string[]) => {
    const idSet = new Set(txIds);
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        idSet.has(t.id) ? { ...t, reimbursed: true } : t
      ),
    }));
    showToast('اسناد تنخواه شرکتی به عنوان تسویه‌شده ثبت شدند.');
  };

  const handleSubmitErpLead = (lead: Omit<ErpLeadRequest, 'id' | 'createdAt'>) => {
    const created: ErpLeadRequest = {
      id: `lead-${Date.now()}`,
      createdAt: getTodayIsoLocal(),
      ...lead,
    };
    setData((prev) => ({
      ...prev,
      erpLeads: [created, ...prev.erpLeads],
    }));
    showToast('درخواست دمو نرم‌افزار جامع شرکتی (ERP) با موفقیت ثبت شد.');
  };

  const handleAddBank = (bank: Omit<BankAccount, 'id'>, defaultSenders?: string[]) => {
    const created: BankAccount = { id: `bank-${Date.now()}`, ...bank };
    setData((prev) => {
      const addedRules: SmsSenderRule[] = (defaultSenders || []).map((sender, idx) => ({
        id: `rule-${Date.now()}-${idx}`,
        senderIdentifier: sender,
        label: `پیامک ${created.name}`,
        matchMode: 'contains',
        bankId: created.id,
        smsUnit: 'rial',
        enabled: true,
      }));
      return {
        ...prev,
        banks: [...prev.banks, created],
        senderRules: [...prev.senderRules, ...addedRules],
      };
    });
    setSelectedBankId(created.id);
    showToast(`حساب «${created.name}» اضافه شد.`);
  };

  const handleSaveBankSetup = (payload: BankSetupSavePayload) => {
    const targetBankId = payload.bankId || `bank-${Date.now()}`;
    setData((prev) => {
      const cleanAcc = payload.accountNumber?.trim() || undefined;
      let nextBanks: BankAccount[];

      if (payload.bankId) {
        nextBanks = prev.banks.map((b) => {
          if (b.id !== targetBankId) return b;
          const existingSubs = [...(b.subAccounts || [])];
          if (cleanAcc) {
            const normAcc = normalizeAccountToken(cleanAcc);
            const hasSub = existingSubs.some(
              (s) => normalizeAccountToken(s.accountNumber) === normAcc
            );
            if (!hasSub) {
              existingSubs.push({ accountNumber: cleanAcc, monitored: true });
            }
          }
          return {
            ...b,
            name: payload.name,
            accountHolderName: payload.accountHolderName,
            cardLast4: payload.cardLast4,
            accountNumber: cleanAcc,
            initialBalance: payload.initialBalance,
            accentColor: payload.accentColor,
            isCash: payload.isCash,
            smsUnit: payload.smsUnit,
            smsPatternHint: payload.smsPatternHint,
            subAccounts: existingSubs,
          };
        });
      } else {
        const created: BankAccount = {
          id: targetBankId,
          name: payload.name,
          accountHolderName: payload.accountHolderName,
          cardLast4: payload.cardLast4,
          accountNumber: cleanAcc,
          monitored: true,
          subAccounts: cleanAcc ? [{ accountNumber: cleanAcc, monitored: true }] : [],
          initialBalance: payload.initialBalance,
          accentColor: payload.accentColor,
          isCash: payload.isCash,
          smsUnit: payload.smsUnit,
          smsPatternHint: payload.smsPatternHint,
        };
        nextBanks = [...prev.banks, created];
      }

      const existingBankRules = prev.senderRules.filter((r) => r.bankId === targetBankId);
      const preservedIgnored = Array.from(
        new Set(existingBankRules.flatMap((r) => r.ignoredAccounts || []))
      );
      const otherRules = prev.senderRules.filter((r) => r.bankId !== targetBankId);

      let nextRules = [...otherRules];
      if (!payload.isCash && payload.senderIdentifier.trim()) {
        const primaryRule = existingBankRules[0];
        nextRules.push({
          id: primaryRule?.id || `rule-${Date.now()}`,
          senderIdentifier: payload.senderIdentifier.trim(),
          label: `پیامک ${payload.name}`,
          matchMode: primaryRule?.matchMode || 'contains',
          bankId: targetBankId,
          smsUnit: payload.smsUnit,
          enabled: true,
          detectedBankName: payload.name,
          ignoredAccounts: preservedIgnored.length > 0 ? preservedIgnored : undefined,
          depositKeywords: payload.depositKeywords.length > 0 ? payload.depositKeywords : undefined,
          withdrawalKeywords:
            payload.withdrawalKeywords.length > 0 ? payload.withdrawalKeywords : undefined,
        });
      }

      return {
        ...prev,
        banks: nextBanks,
        senderRules: nextRules,
      };
    });

    setSelectedBankId(targetBankId);
    showToast(
      payload.bankId
        ? `تنظیمات بانک و سرشماره «${payload.name}» بروزرسانی شد.`
        : `بانک و سرشماره «${payload.name}» با موفقیت ثبت شد.`
    );
  };

  const handleDeleteBank = (bankId: string) => {
    setData((prev) => {
      const remaining = prev.banks.filter((b) => b.id !== bankId);
      if (selectedBankId === bankId && remaining[0]) {
        setSelectedBankId(remaining[0].id);
      }
      return {
        ...prev,
        banks: remaining,
        transactions: prev.transactions.filter((t) => t.bankId !== bankId),
        senderRules: prev.senderRules.filter((r) => r.bankId !== bankId),
      };
    });
  };

  const handleAddSenderRule = (rule: Omit<SmsSenderRule, 'id'>) => {
    setData((prev) => ({
      ...prev,
      senderRules: [...prev.senderRules, { id: `rule-${Date.now()}`, ...rule }],
    }));
    showToast('فرستنده جدید به لیست مجاز اضافه شد.');
  };

  const handleToggleSenderRule = (ruleId: string) => {
    setData((prev) => ({
      ...prev,
      senderRules: prev.senderRules.map((r) =>
        r.id === ruleId ? { ...r, enabled: !r.enabled } : r
      ),
    }));
  };

  const handleDeleteSenderRule = (ruleId: string) => {
    setData((prev) => ({
      ...prev,
      senderRules: prev.senderRules.filter((r) => r.id !== ruleId),
    }));
  };

  const handleDismissUncategorizedTx = (txId: string) => {
    setData((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== txId),
    }));
    setCategorizingTx(null);
    showToast('این پیام از صف حذف شد.');
  };

  const handleAddIgnoredSmsRule = (rule: Omit<IgnoredSmsRule, 'id' | 'createdAt'>) => {
    const cleanPattern = rule.pattern.trim();
    if (cleanPattern.length < 2) return;
    const newRule: IgnoredSmsRule = {
      id: `ign-${Date.now()}`,
      pattern: cleanPattern,
      target: rule.target,
      createdAt: getTodayIsoLocal(),
    };
    let removedCount = 0;
    setData((prev) => {
      const existing = prev.ignoredSmsRules || [];
      const nextRules = [newRule, ...existing];
      const nextTxs = prev.transactions.filter((t) => {
        if (
          t.categoryId === null &&
          (t.source === 'sms' || t.source === 'ios_shortcut') &&
          matchesIgnoredSmsRule(t.smsRaw || '', t.smsSender || '', [newRule])
        ) {
          removedCount += 1;
          return false;
        }
        return true;
      });
      return {
        ...prev,
        ignoredSmsRules: nextRules,
        transactions: nextTxs,
      };
    });
    showToast(
      removedCount > 0
        ? `قانون نادیده‌گیری ذخیره شد و ${removedCount} پیام مشابه از صف حذف شد.`
        : 'قانون نادیده‌گیری ذخیره شد؛ دیگر این فرمت ثبت نمی‌شود.'
    );
  };

  const handleDeleteIgnoredSmsRule = (ruleId: string) => {
    setData((prev) => ({
      ...prev,
      ignoredSmsRules: (prev.ignoredSmsRules || []).filter((r) => r.id !== ruleId),
    }));
    showToast('قانون نادیده‌گیری حذف شد.');
  };

  const handleIgnoreSmsFormatFromModal = (payload: {
    txId: string;
    pattern: string;
    target: 'sender' | 'text' | 'any';
    removeSimilarQueued: boolean;
  }) => {
    const cleanPattern = payload.pattern.trim();
    if (cleanPattern.length < 2) return;
    const newRule: IgnoredSmsRule = {
      id: `ign-${Date.now()}`,
      pattern: cleanPattern,
      target: payload.target,
      createdAt: getTodayIsoLocal(),
    };
    let removedCount = 0;
    setData((prev) => {
      const nextRules = [newRule, ...(prev.ignoredSmsRules || [])];
      const nextTxs = prev.transactions.filter((t) => {
        if (t.id === payload.txId) {
          removedCount += 1;
          return false;
        }
        if (
          payload.removeSimilarQueued &&
          t.categoryId === null &&
          (t.source === 'sms' || t.source === 'ios_shortcut') &&
          matchesIgnoredSmsRule(t.smsRaw || '', t.smsSender || '', [newRule])
        ) {
          removedCount += 1;
          return false;
        }
        return true;
      });
      return {
        ...prev,
        ignoredSmsRules: nextRules,
        transactions: nextTxs,
      };
    });
    setCategorizingTx(null);
    showToast(
      removedCount > 1
        ? `قانون «${cleanPattern}» ثبت شد و ${removedCount} پیام مشابه از صف پاک شدند.`
        : `قانون «${cleanPattern}» ثبت شد و این پیام حذف شد.`
    );
  };

  const handleSetSubAccountMonitoring = (
    bankId: string,
    accountNumber: string,
    monitored: boolean
  ) => {
    const normTarget = normalizeAccountToken(accountNumber);
    setData((prev) => {
      const updatedBanks = prev.banks.map((b) => {
        if (b.id !== bankId) return b;
        const subs: BankSubAccount[] = [...(b.subAccounts || [])];
        const idx = subs.findIndex(
          (s) => normalizeAccountToken(s.accountNumber) === normTarget
        );
        if (idx >= 0) {
          subs[idx] = { ...subs[idx], monitored };
        } else {
          subs.push({ accountNumber, monitored });
        }
        return { ...b, subAccounts: subs };
      });

      const updatedRules = prev.senderRules.map((r) => {
        if (r.bankId !== bankId) return r;
        const currentIgnored = new Set((r.ignoredAccounts || []).map(normalizeAccountToken));
        const rawList = [...(r.ignoredAccounts || [])];
        if (!monitored && !currentIgnored.has(normTarget)) {
          rawList.push(accountNumber);
        } else if (monitored) {
          return {
            ...r,
            ignoredAccounts: rawList.filter(
              (acc) => normalizeAccountToken(acc) !== normTarget
            ),
          };
        }
        return { ...r, ignoredAccounts: rawList };
      });

      return { ...prev, banks: updatedBanks, senderRules: updatedRules };
    });
    showToast(
      monitored
        ? `پایش پیامک برای شماره حساب ${toPersianDigits(accountNumber)} فعال شد.`
        : `شماره حساب ${toPersianDigits(accountNumber)} از پایش پیامک‌ها کنار گذاشته شد.`
    );
  };

  const handleToggleSubAccountMonitoring = (bankId: string, accountNumber: string) => {
    const bank = data.banks.find((b) => b.id === bankId);
    const normTarget = normalizeAccountToken(accountNumber);
    const existing = bank?.subAccounts?.find(
      (s) => normalizeAccountToken(s.accountNumber) === normTarget
    );
    const nextMonitored = existing ? !existing.monitored : false;
    handleSetSubAccountMonitoring(bankId, accountNumber, nextMonitored);
  };

  const handleApplySmsDiscovery = (payload: SmsDiscoveryApplyPayload) => {
    let importedCount = 0;
    let ignoredAccountsCount = 0;

    setData((prev) => {
      let banks = [...prev.banks];
      let rules = [...prev.senderRules];
      const existingRawSet = new Set(
        prev.transactions.filter((t) => t.smsRaw).map((t) => t.smsRaw!.trim())
      );
      const newTxs: Transaction[] = [];
      let tsCounter = Date.now();

      for (const mapping of payload.mappings) {
        let bankId = mapping.targetBankId;
        if (!bankId) {
          // Reuse existing bank with same name if created earlier in loop
          const existingByName = banks.find(
            (b) => b.name.trim() === mapping.detectedBankName.trim()
          );
          if (existingByName) {
            bankId = existingByName.id;
          } else {
            bankId = `bank-${tsCounter++}`;
            banks.push({
              id: bankId,
              name: mapping.detectedBankName,
              cardLast4: '',
              monitored: true,
              subAccounts: [],
              initialBalance: 0,
              accentColor: mapping.accentColor,
            });
          }
        }

        // Merge discovered subAccounts + monitored flags
        banks = banks.map((b) => {
          if (b.id !== bankId) return b;
          const mergedSubs: BankSubAccount[] = [...(b.subAccounts || [])];
          for (const acc of mapping.accounts) {
            if (!acc.monitored) ignoredAccountsCount += 1;
            const normAcc = normalizeAccountToken(acc.accountNumber);
            const idx = mergedSubs.findIndex(
              (s) => normalizeAccountToken(s.accountNumber) === normAcc || s.accountNumber === acc.accountNumber
            );
            if (idx >= 0) {
              mergedSubs[idx] = { ...mergedSubs[idx], monitored: acc.monitored };
            } else {
              mergedSubs.push({
                accountNumber: acc.accountNumber,
                monitored: acc.monitored,
              });
            }
          }
          return { ...b, subAccounts: mergedSubs };
        });

        const ignoredList = mapping.accounts
          .filter((a) => !a.monitored)
          .map((a) => a.accountNumber);

        // Add or update Sender Rule
        const existingRuleIdx = rules.findIndex(
          (r) =>
            r.senderIdentifier.trim().toLowerCase() ===
            mapping.senderIdentifier.trim().toLowerCase()
        );
        if (existingRuleIdx >= 0) {
          rules[existingRuleIdx] = {
            ...rules[existingRuleIdx],
            bankId,
            enabled: true,
            detectedBankName: mapping.detectedBankName,
            ignoredAccounts: ignoredList,
          };
        } else {
          rules.push({
            id: `rule-${tsCounter++}`,
            senderIdentifier: mapping.senderIdentifier,
            label: mapping.detectedBankName,
            matchMode: 'contains',
            bankId,
            smsUnit: mapping.smsUnit,
            enabled: true,
            detectedBankName: mapping.detectedBankName,
            ignoredAccounts: ignoredList,
          });
        }

        if (payload.alsoImportTransactions) {
          for (const msg of mapping.importMessages) {
            if (existingRawSet.has(msg.body.trim())) continue;
            existingRawSet.add(msg.body.trim());
            importedCount += 1;
            newTxs.push({
              id: `tx-${tsCounter++}`,
              bankId,
              type: msg.type,
              amount: msg.amountToman,
              date: msg.dateIso,
              categoryId: null,
              note: '',
              source: 'sms',
              scope: 'personal',
              smsRaw: msg.body,
              smsSender: msg.sender,
              accountNumber: msg.accountNumber,
              smsBalanceAfter: msg.balanceToman,
              createdAt: getTodayIsoLocal(),
            });
          }
        }
      }

      return {
        ...prev,
        banks,
        senderRules: rules,
        transactions: [...newTxs, ...prev.transactions],
      };
    });

    showToast(
      `بانک‌ها و سرشماره‌ها ذخیره شدند${
        importedCount > 0 ? ` (${toPersianDigits(importedCount)} تراکنش ثبت شد` : ''
      }${
        ignoredAccountsCount > 0
          ? `${importedCount > 0 ? ' · ' : ' ('}${toPersianDigits(ignoredAccountsCount)} حساب در عدم پایش)`
          : importedCount > 0
          ? ')'
          : ''
      }`
    );
  };

  const handleAddProduct = (product: Omit<Product, 'id'>) => {
    setData((prev) => ({
      ...prev,
      products: [{ id: `prod-${Date.now()}`, ...product }, ...prev.products],
    }));
    showToast(`کالای «${product.name}» به انبار اضافه شد.`);
  };

  const handleUpdateProduct = (product: Product) => {
    setData((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === product.id ? product : p)),
    }));
    showToast('مشخصات کالا بروزرسانی شد.');
  };

  const handleDeleteProduct = (productId: string) => {
    setData((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
  };

  const handleUpdateAssetRates = (assetRates: AssetRates) => {
    setData((prev) => ({
      ...prev,
      assetRates,
      portfolioRates: {
        ...prev.portfolioRates,
        gold18k: assetRates.gold18kToman,
        usd: assetRates.usdToman,
      },
    }));
  };

  const handleUpdatePortfolioRates = (portfolioRates: PortfolioRates) => {
    setData((prev) => ({
      ...prev,
      portfolioRates,
      assetRates: {
        ...prev.assetRates,
        gold18kToman: portfolioRates.gold18k,
        usdToman: portfolioRates.usd,
        updatedAt: getLocalDateYmd(),
      },
    }));
    showToast('نرخ روز بازار بروزرسانی شد و سود/زیان پرتفوی مجدداً محاسبه گردید.');
  };

  const handleAddPortfolioTrade = (
    trade: Omit<PortfolioTrade, 'id' | 'linkedTransactionId'>,
    syncBank: boolean
  ) => {
    const meta = getAssetMeta(trade.assetType);
    const id = `pf-${Date.now()}`;
    const totalAmount =
      trade.side === 'buy'
        ? Math.round(trade.quantity * trade.unitPrice + (trade.fee || 0))
        : Math.max(0, Math.round(trade.quantity * trade.unitPrice - (trade.fee || 0)));

    const linkedTxId = syncBank && trade.bankId ? `tx-pf-${Date.now() + 1}` : undefined;
    const linkedTx: Transaction | null =
      syncBank && trade.bankId && totalAmount > 0
        ? {
            id: linkedTxId!,
            bankId: trade.bankId,
            type: trade.side === 'buy' ? 'withdrawal' : 'deposit',
            amount: totalAmount,
            date: trade.date,
            categoryId: GOLD_INVEST_CAT_ID,
            note: `${trade.side === 'buy' ? 'خرید' : 'فروش'} ${toPersianDigits(trade.quantity)} ${
              meta.unit
            } ${meta.shortLabel}${trade.note ? ` · ${trade.note}` : ''}`,
            source: 'portfolio',
            scope: 'personal',
            createdAt: getTodayIsoLocal(),
          }
        : null;

    const created: PortfolioTrade = {
      id,
      ...trade,
      linkedTransactionId: linkedTxId,
    };

    setData((prev) => ({
      ...prev,
      portfolioTrades: [created, ...prev.portfolioTrades],
      transactions: linkedTx ? [linkedTx, ...prev.transactions] : prev.transactions,
    }));
    showToast(
      trade.side === 'buy'
        ? `خرید ${meta.shortLabel} در پرتفوی ثبت شد.`
        : `فروش ${meta.shortLabel} در پرتفوی ثبت شد.`
    );
  };

  const handleDeletePortfolioTrade = (tradeId: string) => {
    setData((prev) => {
      const target = prev.portfolioTrades.find((t) => t.id === tradeId);
      return {
        ...prev,
        portfolioTrades: prev.portfolioTrades.filter((t) => t.id !== tradeId),
        transactions: target?.linkedTransactionId
          ? prev.transactions.filter((tx) => tx.id !== target.linkedTransactionId)
          : prev.transactions,
      };
    });
  };

  const handleAddParty = (party: Omit<PartyAccount, 'id'>): PartyAccount => {
    const created: PartyAccount = { id: `party-${Date.now()}`, ...party };
    setData((prev) => ({
      ...prev,
      parties: [created, ...prev.parties],
    }));
    showToast(`طرف‌حساب «${created.name}» اضافه شد.`);
    return created;
  };

  const handleDeleteParty = (partyId: string) => {
    setData((prev) => ({
      ...prev,
      parties: prev.parties.filter((p) => p.id !== partyId),
      partySettlements: prev.partySettlements.filter((s) => s.partyId !== partyId),
      transactions: prev.transactions.map((t) =>
        t.partyId === partyId ? { ...t, partyId: undefined, partyName: undefined } : t
      ),
    }));
  };

  const handleAddPartySettlement = (
    settlement: Omit<PartySettlement, 'id' | 'linkedTransactionId'>
  ) => {
    const partyName =
      data.parties.find((p) => p.id === settlement.partyId)?.name || 'مشتری';
    const settleId = `st-${Date.now()}`;
    const txId = `tx-st-${Date.now() + 1}`;
    const isReceive = settlement.direction === 'receive';

    const linkedTx: Transaction = {
      id: txId,
      bankId: settlement.bankId || data.banks[0]?.id || 'bank-mellat',
      type: isReceive ? 'deposit' : 'withdrawal',
      amount: settlement.amount,
      date: settlement.date,
      categoryId: PARTY_SETTLEMENT_CAT_ID,
      note: `${isReceive ? 'دریافت از مشتری' : 'پرداخت به طرف‌حساب'} ${partyName}${
        settlement.note ? ` · ${settlement.note}` : ''
      }`,
      source: 'settlement',
      scope: 'company',
      partyId: settlement.partyId,
      partyName,
      createdAt: getTodayIsoLocal(),
    };

    const created: PartySettlement = {
      id: settleId,
      ...settlement,
      linkedTransactionId: txId,
    };

    setData((prev) => ({
      ...prev,
      partySettlements: [created, ...prev.partySettlements],
      transactions: [linkedTx, ...prev.transactions],
    }));

    showToast(
      isReceive
        ? `دریافت از ${partyName} در دفتر مشتری و بانک ثبت شد.`
        : `پرداخت به ${partyName} در دفتر مشتری و بانک ثبت شد.`
    );
  };

  const handleCreateTrade = (payload: {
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
  }) => {
    const subtotal = payload.items.reduce((s, it) => s + it.lineTotal, 0);
    const totalAmount = Math.max(0, subtotal - payload.discount);
    const paidAmount = Math.min(totalAmount, Math.max(0, payload.paidAmount));
    const grossProfit =
      payload.type === 'sale'
        ? payload.items.reduce(
            (s, it) => s + (it.unitPrice - it.costPriceAtTrade) * it.quantity,
            0
          ) - payload.discount
        : 0;

    const tradeId = `trade-${Date.now()}`;
    const isSale = payload.type === 'sale';

    // Match or auto-create PartyAccount so customer balances stay accurate
    let resolvedPartyId = payload.partyId;
    let newPartyToAdd: PartyAccount | null = null;
    if (!resolvedPartyId) {
      const existingByName = data.parties.find(
        (p) => p.name.trim() === payload.partyName.trim()
      );
      if (existingByName) {
        resolvedPartyId = existingByName.id;
      } else if (
        payload.partyName.trim() &&
        payload.partyName.trim() !== 'مشتری حضوری' &&
        payload.partyName.trim() !== 'تامین‌کننده'
      ) {
        resolvedPartyId = `party-${Date.now()}`;
        newPartyToAdd = {
          id: resolvedPartyId,
          name: payload.partyName.trim(),
          phone: payload.partyPhone || '',
          openingBalance: 0,
          note: '',
        };
      }
    }

    const txId = paidAmount > 0 ? `tx-${Date.now() + 1}` : '';
    const linkedTx: Transaction | null =
      paidAmount > 0
        ? {
            id: txId,
            bankId: payload.bankId || data.banks[0]?.id || 'bank-mellat',
            type: isSale ? 'deposit' : 'withdrawal',
            amount: paidAmount,
            date: payload.date,
            categoryId: isSale ? 'cat-biz-sell' : 'cat-biz-buy',
            note: `${isSale ? 'فروش به' : 'خرید از'} ${payload.partyName}${
              paidAmount < totalAmount ? ' (پیش‌پرداخت)' : ''
            }${payload.note ? ` · ${payload.note}` : ''}`,
            source: 'trade',
            scope: 'company',
            reimbursed: isSale ? undefined : false,
            linkedTradeId: tradeId,
            createdAt: getTodayIsoLocal(),
          }
        : null;

    const newTrade: TradeRecord = {
      id: tradeId,
      type: payload.type,
      date: payload.date,
      partyId: resolvedPartyId,
      partyName: payload.partyName,
      bankId: payload.bankId,
      items: payload.items,
      discount: payload.discount,
      totalAmount,
      paymentMode: payload.paymentMode,
      paidAmount,
      grossProfit,
      note: payload.note,
      linkedTransactionId: txId,
    };

    setData((prev) => {
      const updatedProducts = prev.products.map((p) => {
        const matchedQty = payload.items
          .filter((it) => it.productId === p.id)
          .reduce((s, it) => s + it.quantity, 0);
        if (matchedQty === 0) return p;
        return {
          ...p,
          stock: isSale ? Math.max(0, p.stock - matchedQty) : p.stock + matchedQty,
        };
      });

      return {
        ...prev,
        products: updatedProducts,
        parties: newPartyToAdd ? [newPartyToAdd, ...prev.parties] : prev.parties,
        trades: [newTrade, ...prev.trades],
        transactions: linkedTx ? [linkedTx, ...prev.transactions] : prev.transactions,
      };
    });

    showToast(
      payload.paymentMode === 'credit'
        ? 'فاکتور نسیه در حساب مشتری و انبار ثبت شد.'
        : isSale
        ? 'فاکتور فروش ثبت و موجودی انبار بروز شد.'
        : 'فاکتور خرید ثبت و به انبار اضافه شد.'
    );
  };

  const handleAddCategory = (cat: Omit<TransactionCategory, 'id'>): TransactionCategory => {
    const created: TransactionCategory = { id: `cat-${Date.now()}`, ...cat };
    setData((prev) => ({
      ...prev,
      categories: [...prev.categories, created],
    }));
    showToast(`سرفصل «${created.name}» اضافه شد.`);
    return created;
  };

  const handleDeleteCategory = (catId: string) => {
    setData((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== catId),
      transactions: prev.transactions.map((t) =>
        t.categoryId === catId ? { ...t, categoryId: 'cat-other' } : t
      ),
    }));
  };

  const currentBusinessSection: 'trades' | 'customers' | 'portfolio' =
    businessInitialTab === 'portfolio'
      ? 'portfolio'
      : businessCommerceTab === 'customers'
      ? 'customers'
      : 'trades';

  const pageTitleMap: Record<NavTab, string> = {
    dashboard: 'داشبورد روزانه',
    banks: 'بانک‌ها و پیامک‌خوان',
    obligations: 'چک صیادی، تسهیلات و ال‌سی',
    reports: 'گزارش درآمد و هزینه',
    business: 'خرید و فروش و پرتفوی طلا',
    settings: 'تنظیمات و پشتیبان‌گیری',
  };

  const mobilePageTitleMap: Record<NavTab, string> = {
    dashboard: 'حسابداری من',
    banks: 'بانک‌ها و پیامک',
    obligations: 'چک و تسهیلات',
    reports: 'گزارش‌ها',
    business: 'کسب‌وکار و طلا',
    settings: 'تنظیمات',
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-clip text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Rich Ambient Studio Lighting Backdrop for Frosted Glass Refraction */}
      <div
        aria-hidden="true"
        className="no-print fixed inset-0 pointer-events-none -z-10 overflow-hidden"
      >
        <div
          className="absolute inset-0 transition-colors duration-300"
          style={{
            background:
              data.theme === 'dark'
                ? 'radial-gradient(ellipse 85% 60% at 15% 12%, rgba(217, 130, 52, 0.32) 0%, transparent 62%), radial-gradient(ellipse 70% 55% at 88% 22%, rgba(180, 244, 52, 0.22) 0%, transparent 58%), radial-gradient(ellipse 75% 60% at 50% 88%, rgba(13, 148, 136, 0.26) 0%, transparent 62%), linear-gradient(155deg, #1b1510 0%, #0d0e11 48%, #091211 100%)'
                : 'radial-gradient(ellipse 80% 55% at 16% 12%, rgba(245, 158, 11, 0.24) 0%, transparent 60%), radial-gradient(ellipse 70% 55% at 88% 18%, rgba(132, 204, 22, 0.24) 0%, transparent 58%), radial-gradient(ellipse 75% 65% at 48% 88%, rgba(20, 184, 166, 0.28) 0%, transparent 62%), linear-gradient(155deg, #e7f2ef 0%, #dcebe7 50%, #f1ede4 100%)',
          }}
        />
        {/* Soft Luminous Studio Orbs bleeding behind the frosted glass panels */}
        <div
          className={`absolute -top-20 -right-12 w-[360px] h-[360px] rounded-full blur-[90px] transition-opacity duration-300 ${
            data.theme === 'dark' ? 'bg-[#d9843b]/30' : 'bg-amber-400/30'
          }`}
        />
        <div
          className={`absolute top-[28%] -left-16 w-[340px] h-[340px] rounded-full blur-[88px] transition-opacity duration-300 ${
            data.theme === 'dark' ? 'bg-[#b4f434]/22' : 'bg-lime-400/30'
          }`}
        />
        <div
          className={`absolute top-[42%] right-[12%] w-[260px] h-[260px] rounded-full blur-[95px] rotate-12 transition-opacity duration-300 ${
            data.theme === 'dark' ? 'bg-lime-400/18' : 'bg-teal-400/28'
          }`}
        />
        <div
          className={`absolute -bottom-24 left-[22%] w-[420px] h-[320px] rounded-full blur-[100px] transition-opacity duration-300 ${
            data.theme === 'dark' ? 'bg-teal-500/24' : 'bg-emerald-400/26'
          }`}
        />
      </div>

      {/* Floating Frosted Glass Sidebar (Desktop) & Glass Drawer (Mobile) */}
      <GlassSidebar
        activeTab={activeTab}
        selectedBankId={selectedBankId}
        businessSection={currentBusinessSection}
        profile={data.profile}
        banks={data.banks}
        theme={data.theme}
        pendingCount={pendingCount}
        urgentObligationsCount={urgentObligationsCount}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileDrawerOpen}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileDrawerOpen(false)}
        onSelectTab={(tab) => setActiveTab(tab)}
        onSelectBank={(bankId) => {
          setSelectedBankId(bankId);
          setActiveTab('banks');
        }}
        onOpenAddBank={() => setBankSetupModal({ open: true, editingBank: null })}
        onOpenBusinessSection={(section) => {
          if (section === 'portfolio') {
            setBusinessInitialTab('portfolio');
          } else {
            setBusinessInitialTab('commerce');
            setBusinessCommerceTab(section === 'customers' ? 'customers' : 'trades');
          }
          setActiveTab('business');
        }}
        onCategorizePending={() => {
          if (pendingTransactions[0]) setCategorizingTx(pendingTransactions[0]);
          else setActiveTab('dashboard');
        }}
        onOpenVoice={() => setVoiceReceiptModal({ open: true, tab: 'voice' })}
        onOpenReceipt={() => setVoiceReceiptModal({ open: true, tab: 'receipt' })}
        onOpenSmsImport={() => setShowSmsImportModal(true)}
        onOpenBankTransfer={() => {
          setManualTxDefaultMode('transfer');
          setShowManualTxModal(true);
        }}
        onOpenConverter={() => setShowConverterModal({ open: true, tab: 'standard' })}
        onOpenRecordedDocuments={() => {
          setReportsInitialTab('documents');
          setActiveTab('reports');
        }}
        onToggleTheme={() =>
          setData((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))
        }
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 lg:pb-10">
        {/* Compact Sticky Frosted Glass Top App Bar */}
        <header className="no-print sticky top-0 z-20 h-[54px] lg:h-16 glass-header px-3 sm:px-5 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] rounded-2xl glass-subtle text-slate-800 dark:text-white flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-all shrink-0"
              aria-label="باز کردن منوی شیشه‌ای"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="lg:hidden text-[15px] font-extrabold text-slate-900 dark:text-white truncate">
              {mobilePageTitleMap[activeTab]}
            </span>

            <h2 className="hidden lg:block text-base font-extrabold text-slate-900 dark:text-white truncate">
              {pageTitleMap[activeTab]}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setData((prev) => ({
                  ...prev,
                  theme: prev.theme === 'dark' ? 'light' : 'dark',
                }))
              }
              className="lg:hidden min-h-[38px] min-w-[38px] rounded-2xl glass-subtle text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              title={data.theme === 'dark' ? 'حالت روز' : 'حالت شب'}
              aria-label="تغییر تم شب و روز"
            >
              {data.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#b4f434]" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            <button
              type="button"
              onClick={handleTestNotification}
              className="min-h-[38px] min-w-[38px] rounded-2xl glass-subtle text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
              title="ارسال نوتیف یادآور ثبت سند"
              aria-label="یادآور ثبت سند"
            >
              <Bell className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => setShowQuickSheet(true)}
              className="hidden sm:flex h-10 px-4 rounded-2xl bg-teal-600 dark:bg-[#b4f434] text-white dark:text-slate-950 text-xs font-extrabold hover:opacity-95 active:scale-[0.98] transition-all items-center gap-1.5 whitespace-nowrap shrink-0 shadow-[0_8px_22px_-6px_rgba(163,230,53,0.45)]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>ثبت سریع سند</span>
            </button>
          </div>
        </header>

        {/* Future Ad Banner Slot (Only when Connected Mode + Ads Enabled) */}
        {data.connection.mode === 'connected' && data.connection.adsEnabled && (
          <div className="no-print w-full max-w-7xl mx-auto px-2 sm:px-4 lg:px-8 pt-4">
            <div className="rounded-2xl border border-dashed border-slate-300/60 dark:border-white/15 glass-subtle px-4 py-2.5 text-center text-xs text-slate-500 dark:text-slate-300">
              جایگاه تبلیغات متصل به سایت ({data.connection.siteUrl || 'آدرس سرور تنظیم نشده'})
            </div>
          </div>
        )}

        {/* Smooth Page Viewport */}
        <main className="no-print flex-1 w-full max-w-7xl mx-auto px-2.5 sm:px-5 lg:px-8 py-3.5 sm:py-5 lg:py-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
            >
              {activeTab === 'dashboard' && (
                <DashboardView
                  profile={data.profile}
                  banks={data.banks}
                  transactions={data.transactions}
                  categories={data.categories}
                  obligations={data.obligations}
                  portfolioTrades={data.portfolioTrades}
                  portfolioRates={data.portfolioRates}
                  assetRates={data.assetRates}
                  reminders={data.reminders}
                  theme={data.theme}
                  displayCurrency={data.displayCurrency}
                  smsPermission={data.smsPermission}
                  getBankBalance={getBankBalance}
                  onCompleteOnboarding={handleCompleteOnboarding}
                  onChangeThemePreview={(theme) =>
                    setData((prev) => ({ ...prev, theme }))
                  }
                  onUpdateAssetRates={handleUpdateAssetRates}
                  onSyncLiveRates={handleSyncLiveRates}
                  onDownloadBackup={handleDownloadBackup}
                  onQuickCategorize={handleQuickCategorize}
                  onOpenCategorize={(tx) => setCategorizingTx(tx)}
                  onOpenSmsImport={() => setShowSmsImportModal(true)}
                  onOpenManualTx={() => {
                    setManualTxDefaultMode('withdrawal');
                    setShowManualTxModal(true);
                  }}
                  onOpenBankTransfer={() => {
                    setManualTxDefaultMode('transfer');
                    setShowManualTxModal(true);
                  }}
                  onOpenVoiceModal={() => setVoiceReceiptModal({ open: true, tab: 'voice' })}
                  onOpenReceiptModal={() => setVoiceReceiptModal({ open: true, tab: 'receipt' })}
                  onOpenAccountantModal={() =>
                    setStatementModal({
                      open: true,
                      mode: 'accountant',
                      txList: data.transactions,
                      periodLabel: 'کل اسناد تنخواه شرکتی',
                    })
                  }
                  onOpenIosGuide={() => setShowIosGuideModal(true)}
                  onOpenGoldPortfolio={() => {
                    setBusinessInitialTab('portfolio');
                    setActiveTab('business');
                  }}
                  onSettleObligation={handleSettleObligation}
                  onRequestSmsPermission={() => setShowPermissionModal(true)}
                  onDeleteTransaction={handleDeleteTransaction}
                  onOpenAddBank={() => setBankSetupModal({ open: true, editingBank: null })}
                  onEditBank={(bank) => setBankSetupModal({ open: true, editingBank: bank })}
                  onOpenSmsDiscovery={() => setShowSmsDiscoveryModal(true)}
                  onOpenDocuments={() => {
                    setReportsInitialTab('documents');
                    setActiveTab('reports');
                  }}
                  onNavigate={handleNavigate}
                />
              )}

              {activeTab === 'banks' && (
                <BanksAndSmsView
                  banks={data.banks}
                  selectedBankId={selectedBankId}
                  onSelectBank={setSelectedBankId}
                  transactions={data.transactions}
                  categories={data.categories}
                  senderRules={data.senderRules}
                  displayCurrency={data.displayCurrency}
                  smsPermission={data.smsPermission}
                  getBankBalance={getBankBalance}
                  onAddBank={handleAddBank}
                  onOpenAddBank={() => setBankSetupModal({ open: true, editingBank: null })}
                  onEditBank={(bank) => setBankSetupModal({ open: true, editingBank: bank })}
                  onDeleteBank={handleDeleteBank}
                  onAddSubAccount={handleSetSubAccountMonitoring}
                  onToggleSubAccountMonitoring={handleToggleSubAccountMonitoring}
                  onAddSenderRule={handleAddSenderRule}
                  onToggleSenderRule={handleToggleSenderRule}
                  onDeleteSenderRule={handleDeleteSenderRule}
                  ignoredSmsRules={data.ignoredSmsRules || []}
                  onAddIgnoredSmsRule={handleAddIgnoredSmsRule}
                  onDeleteIgnoredSmsRule={handleDeleteIgnoredSmsRule}
                  onOpenCategorize={(tx) => setCategorizingTx(tx)}
                  onDeleteTransaction={handleDeleteTransaction}
                  onOpenSmsImport={() => setShowSmsImportModal(true)}
                  onOpenSmsDiscovery={() => setShowSmsDiscoveryModal(true)}
                  onOpenManualTx={() => {
                    setManualTxDefaultMode('withdrawal');
                    setShowManualTxModal(true);
                  }}
                  onOpenBankTransfer={() => {
                    setManualTxDefaultMode('transfer');
                    setShowManualTxModal(true);
                  }}
                  onRequestSmsPermission={() => setShowPermissionModal(true)}
                  onOpenBankStatement={(bank, _txList, accountNumber) =>
                    setStatementModal({
                      open: true,
                      mode: 'report',
                      bankId: bank.id,
                      accountNumber,
                      txList: data.transactions,
                      periodLabel: accountNumber
                        ? `صورت‌حساب ${bank.name} (${accountNumber})`
                        : `صورت‌حساب ${bank.name}`,
                    })
                  }
                />
              )}

              {activeTab === 'obligations' && (
                <ObligationsView
                  obligations={data.obligations}
                  banks={data.banks}
                  displayCurrency={data.displayCurrency}
                  onAddObligation={handleAddObligation}
                  onAddObligationsBatch={handleAddObligationsBatch}
                  onSettleObligation={handleSettleObligation}
                  onDeleteObligation={handleDeleteObligation}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsView
                  banks={data.banks}
                  transactions={data.transactions}
                  categories={data.categories}
                  trades={data.trades}
                  parties={data.parties}
                  partySettlements={data.partySettlements}
                  displayCurrency={data.displayCurrency}
                  initialSectionTab={reportsInitialTab}
                  onEditTransaction={(tx) => setEditingTransaction(tx)}
                  onDeleteTransaction={handleDeleteTransaction}
                  onOpenNewTransaction={() => {
                    setManualTxDefaultMode('withdrawal');
                    setShowManualTxModal(true);
                  }}
                  onOpenStatementModal={(mode, txList, periodLabel, bankId) =>
                    setStatementModal({ open: true, mode, txList, periodLabel, bankId })
                  }
                  onSharePartyStatement={(ledger) =>
                    setInvoiceShareModal({ open: true, mode: 'party_statement', ledger })
                  }
                />
              )}

              {activeTab === 'business' && (
                <BusinessView
                  initialMainTab={businessInitialTab}
                  initialCommerceTab={businessCommerceTab}
                  products={data.products}
                  trades={data.trades}
                  parties={data.parties}
                  partySettlements={data.partySettlements}
                  portfolioTrades={data.portfolioTrades}
                  portfolioRates={data.portfolioRates}
                  banks={data.banks}
                  displayCurrency={data.displayCurrency}
                  onAddProduct={handleAddProduct}
                  onUpdateProduct={handleUpdateProduct}
                  onDeleteProduct={handleDeleteProduct}
                  onCreateTrade={handleCreateTrade}
                  onAddParty={handleAddParty}
                  onDeleteParty={handleDeleteParty}
                  onAddPartySettlement={handleAddPartySettlement}
                  onAddPortfolioTrade={handleAddPortfolioTrade}
                  onDeletePortfolioTrade={handleDeletePortfolioTrade}
                  onUpdatePortfolioRates={handleUpdatePortfolioRates}
                  onShareInvoice={(trade, party) =>
                    setInvoiceShareModal({ open: true, mode: 'invoice', trade, party })
                  }
                  onSharePartyStatement={(ledger) =>
                    setInvoiceShareModal({ open: true, mode: 'party_statement', ledger })
                  }
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  data={data}
                  smsPermission={data.smsPermission}
                  displayCurrency={data.displayCurrency}
                  theme={data.theme}
                  categories={data.categories}
                  onSaveProfile={(profile: UserProfile) =>
                    setData((prev) => ({ ...prev, profile }))
                  }
                  onSaveReminders={(reminders: ReminderSettings) =>
                    setData((prev) => ({ ...prev, reminders }))
                  }
                  onSaveConnection={(connection: ConnectionSettings) =>
                    setData((prev) => ({ ...prev, connection }))
                  }
                  onSaveAssetRates={handleUpdateAssetRates}
                  onSyncPortfolioRates={handleUpdatePortfolioRates}
                  onOpenIosGuide={() => setShowIosGuideModal(true)}
                  onReadClipboardSms={() => void handleReadClipboardSms()}
                  onSubmitErpLead={handleSubmitErpLead}
                  onTestNotification={handleTestNotification}
                  onRequestNotificationPermission={async () => {
                    await requestAppNotificationPermission();
                    showToast('وضعیت مجوز نوتیفیکیشن بروزرسانی شد.');
                  }}
                  onRequestSmsPermission={() => setShowPermissionModal(true)}
                  onChangeCurrency={(currency: DisplayCurrency) =>
                    setData((prev) => ({ ...prev, displayCurrency: currency }))
                  }
                  onChangeTheme={(theme: ThemeMode) =>
                    setData((prev) => ({ ...prev, theme }))
                  }
                  onAddCategory={handleAddCategory}
                  onDeleteCategory={handleDeleteCategory}
                  onDownloadBackup={handleDownloadBackup}
                  onImportBackup={(imported) => setData(imported)}
                  onResetDefaults={() => {
                    localStorage.removeItem(STORAGE_KEY);
                    localStorage.removeItem(LEGACY_STORAGE_KEY);
                    setData(createInitialData());
                    setActiveTab('dashboard');
                    showToast('دیتابیس کاملاً پاک‌سازی شد؛ تنظیمات اولیه خام آماده است.');
                  }}
                  onLoadSampleData={() => {
                    const demo = createSampleDemoData();
                    setData(demo);
                    if (demo.banks[0]) setSelectedBankId(demo.banks[0].id);
                    showToast('داده‌های نمونه آزمایشی بارگذاری شد.');
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Modern Mobile Frosted Glass Bottom Dock with Raised Center "+" Action Button */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 glass-dock pb-safe">
        <div className="grid grid-cols-5 items-center h-[60px] px-1">
          {[
            { id: 'dashboard' as NavTab, label: 'خانه', icon: Home, badge: pendingCount },
            { id: 'banks' as NavTab, label: 'بانک‌ها', icon: Building2, badge: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[46px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-teal-600 dark:text-[#b4f434]'
                    : 'text-slate-600 dark:text-slate-300/80'
                }`}
              >
                <Icon className="w-[21px] h-[21px]" />
                <span className="text-[10px] font-bold tracking-tight">{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute top-1 left-1/2 translate-x-2 text-[10px] font-extrabold text-amber-600 dark:text-[#b4f434] tabular-nums">
                    {toPersianDigits(item.badge)}
                  </span>
                )}
              </button>
            );
          })}

          {/* Raised Center Quick Action Trigger */}
          <div className="flex items-center justify-center -mt-6">
            <button
              type="button"
              onClick={() => setShowQuickSheet(true)}
              className="w-13 h-13 rounded-2xl bg-teal-600 dark:bg-gradient-to-br dark:from-[#c4f946] dark:to-[#84cc16] text-white dark:text-slate-950 shadow-[0_8px_24px_-4px_rgba(163,230,53,0.6)] ring-4 ring-white/60 dark:ring-[#121315]/80 flex items-center justify-center hover:opacity-95 active:scale-95 transition-all"
              aria-label="ثبت سریع سند صوتی، رسید یا پیامک"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>

          {[
            {
              id: 'business' as NavTab,
              label: 'خرید و فروش',
              icon: ShoppingBag,
              badge: 0,
            },
            { id: 'reports' as NavTab, label: 'گزارش‌ها', icon: BarChart3, badge: 0 },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[46px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-teal-600 dark:text-[#b4f434]'
                    : 'text-slate-600 dark:text-slate-300/80'
                }`}
              >
                <Icon className="w-[21px] h-[21px]" />
                <span className="text-[10px] font-bold tracking-tight">{item.label}</span>
                {item.badge > 0 && (
                  <span className="absolute top-1 left-1/2 translate-x-2 text-[10px] font-extrabold text-amber-600 dark:text-[#b4f434] tabular-nums">
                    {toPersianDigits(item.badge)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick Action Sheet */}
      <QuickActionSheet
        open={showQuickSheet}
        pendingCount={pendingCount}
        onClose={() => setShowQuickSheet(false)}
        onOpenVoice={() => setVoiceReceiptModal({ open: true, tab: 'voice' })}
        onOpenReceipt={() => setVoiceReceiptModal({ open: true, tab: 'receipt' })}
        onOpenSmsImport={() => setShowSmsImportModal(true)}
        onOpenManualTx={() => {
          setManualTxDefaultMode('withdrawal');
          setShowManualTxModal(true);
        }}
        onOpenBankTransfer={() => {
          setManualTxDefaultMode('transfer');
          setShowManualTxModal(true);
        }}
        onOpenObligations={() => setActiveTab('obligations')}
        onOpenBusiness={() => {
          setBusinessInitialTab('commerce');
          setActiveTab('business');
        }}
        onOpenConverter={() => setShowConverterModal({ open: true, tab: 'standard' })}
        onCategorizeNextPending={() => {
          if (pendingTransactions[0]) setCategorizingTx(pendingTransactions[0]);
        }}
      />

      {/* Peripheral Unit & Yarn Count Converter Modal */}
      <UnitAndYarnConverterModal
        open={showConverterModal.open}
        initialTab={showConverterModal.tab}
        onClose={() => setShowConverterModal((s) => ({ ...s, open: false }))}
      />

      {/* Voice & Receipt Smart Entry Modal */}
      <VoiceAndReceiptModal
        open={voiceReceiptModal.open}
        initialTab={voiceReceiptModal.tab}
        banks={data.banks}
        categories={data.categories}
        parties={data.parties}
        displayCurrency={data.displayCurrency}
        defaultBankId={selectedBankId}
        connectedSiteUrl={data.connection.mode === 'connected' ? data.connection.siteUrl : ''}
        onAddCategory={handleAddCategory}
        onAddParty={handleAddParty}
        onSaveTransaction={handleSaveVoiceOrReceiptTx}
        onClose={() => setVoiceReceiptModal((s) => ({ ...s, open: false }))}
      />

      {/* Printable PDF Statement & WhatsApp/Eitaa Share */}
      <StatementAndErpModal
        open={statementModal.open}
        initialMode={statementModal.mode}
        initialBankId={statementModal.bankId}
        initialAccountNumber={statementModal.accountNumber}
        profile={data.profile}
        banks={data.banks}
        categories={data.categories}
        transactions={statementModal.txList || data.transactions}
        displayCurrency={data.displayCurrency}
        periodLabel={statementModal.periodLabel || 'گزارش جامع'}
        onMarkCompanyReimbursed={handleMarkCompanyReimbursed}
        onClose={() => setStatementModal((s) => ({ ...s, open: false }))}
      />

      {/* Single Invoice & Customer Statement Printable Share Modal */}
      <InvoiceAndPartyShareModal
        open={invoiceShareModal.open}
        mode={invoiceShareModal.mode}
        trade={invoiceShareModal.trade}
        party={invoiceShareModal.party}
        ledger={invoiceShareModal.ledger}
        profile={data.profile}
        banks={data.banks}
        displayCurrency={data.displayCurrency}
        onClose={() => setInvoiceShareModal((s) => ({ ...s, open: false }))}
      />

      {/* iOS Shortcuts & Clipboard Automation Modal */}
      <IosShortcutGuideModal
        open={showIosGuideModal}
        onReadClipboardSms={() => void handleReadClipboardSms()}
        onClose={() => setShowIosGuideModal(false)}
      />

      {/* Modals & Bottom Sheets */}
      <SmsPermissionModal
        open={showPermissionModal}
        currentStatus={data.smsPermission}
        onAllow={() => {
          if (isRunningInAndroidApk()) {
            window.AndroidBridge?.requestSmsPermission?.();
          }
          setData((prev) => ({ ...prev, smsPermission: 'granted' }));
          setShowPermissionModal(false);
        }}
        onDeny={() => {
          setData((prev) => ({ ...prev, smsPermission: 'denied' }));
          setShowPermissionModal(false);
        }}
        onClose={() => setShowPermissionModal(false)}
      />

      <SmsImportModal
        open={showSmsImportModal}
        banks={data.banks}
        senderRules={data.senderRules}
        smsPermission={data.smsPermission}
        onRequestPermission={() => setShowPermissionModal(true)}
        onImportSms={handleImportSms}
        onToggleAccountMonitoring={handleSetSubAccountMonitoring}
        onClose={() => setShowSmsImportModal(false)}
      />

      <SmsDiscoveryModal
        open={showSmsDiscoveryModal}
        banks={data.banks}
        senderRules={data.senderRules}
        smsPermission={data.smsPermission}
        appInstallTimestamp={data.app_install_timestamp}
        onRequestSmsPermission={() => setShowPermissionModal(true)}
        onApplyDiscovery={handleApplySmsDiscovery}
        onClose={() => setShowSmsDiscoveryModal(false)}
      />

      <GithubUpdatePromptModal
        update={availableUpdate}
        onDismiss={() => setAvailableUpdate(null)}
      />

      <CategorizeModal
        transaction={categorizingTx}
        bank={data.banks.find((b) => b.id === categorizingTx?.bankId)}
        banks={data.banks}
        categories={data.categories}
        parties={data.parties}
        displayCurrency={data.displayCurrency}
        remainingCount={pendingCount}
        portfolioRates={data.portfolioRates}
        linkedPortfolioTrade={
          categorizingTx
            ? data.portfolioTrades.find((p) => p.linkedTransactionId === categorizingTx.id)
            : undefined
        }
        onAddCategory={handleAddCategory}
        onAddParty={handleAddParty}
        onSave={handleSaveCategorize}
        onDismissTransaction={handleDismissUncategorizedTx}
        onIgnoreSmsFormat={handleIgnoreSmsFormatFromModal}
        onClose={() => setCategorizingTx(null)}
      />

      <TransactionEditModal
        transaction={editingTransaction}
        banks={data.banks}
        categories={data.categories}
        parties={data.parties}
        displayCurrency={data.displayCurrency}
        portfolioRates={data.portfolioRates}
        linkedPortfolioTrade={
          editingTransaction
            ? data.portfolioTrades.find((p) => p.linkedTransactionId === editingTransaction.id)
            : undefined
        }
        onAddCategory={handleAddCategory}
        onAddParty={handleAddParty}
        onUpdate={handleUpdateTransaction}
        onDelete={handleDeleteTransaction}
        onClose={() => setEditingTransaction(null)}
      />

      <ManualTransactionModal
        open={showManualTxModal}
        initialMode={manualTxDefaultMode}
        banks={data.banks}
        categories={data.categories}
        parties={data.parties}
        displayCurrency={data.displayCurrency}
        defaultBankId={selectedBankId}
        portfolioRates={data.portfolioRates}
        onAddCategory={handleAddCategory}
        onAddParty={handleAddParty}
        onAdd={handleAddManualTx}
        onTransfer={handleAddBankTransfer}
        onClose={() => setShowManualTxModal(false)}
      />

      <BankSetupModal
        open={bankSetupModal.open}
        editingBank={bankSetupModal.editingBank}
        existingRules={data.senderRules}
        allBanks={data.banks}
        displayCurrency={data.displayCurrency}
        smsPermission={data.smsPermission}
        appInstallTimestamp={data.app_install_timestamp}
        onRequestSmsPermission={() => setShowPermissionModal(true)}
        onOpenFullSmsDiscovery={() => setShowSmsDiscoveryModal(true)}
        onSaveBank={handleSaveBankSetup}
        onClose={() => setBankSetupModal({ open: false, editingBank: null })}
      />

      {/* Sleek Frosted Floating Toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.16 }}
            className="no-print fixed top-16 lg:top-20 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[90%] rounded-2xl glass-modal text-slate-900 dark:text-white px-4 py-3 text-xs font-semibold shadow-2xl text-center"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="no-print">
        <OfflineIndicator />
      </div>
    </div>
  );
}
