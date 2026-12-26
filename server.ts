import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const TRANSACTION_EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    amountToman: {
      type: Type.NUMBER,
      description:
        'Transaction amount in Iranian Toman (integer). IMPORTANT: Iranian POS receipts and bank SMS usually show Rial; divide Rial by 10 to convert to Toman.',
    },
    type: {
      type: Type.STRING,
      enum: ['deposit', 'withdrawal'],
      description: 'withdrawal for expenses/purchases/payments, deposit for income/sales/receipts.',
    },
    merchantName: {
      type: Type.STRING,
      description: 'Short Persian merchant or payer name if visible, otherwise empty string.',
    },
    suggestedCategoryId: {
      type: Type.STRING,
      description: 'Exact id from the provided categories list that best matches this transaction.',
    },
    suggestedBankId: {
      type: Type.STRING,
      description: 'Exact id from the provided banks list if matched, otherwise the first bank id.',
    },
    scope: {
      type: Type.STRING,
      enum: ['personal', 'company'],
      description:
        'company if related to business/company petty cash/office/clients/inventory, otherwise personal.',
    },
    note: {
      type: Type.STRING,
      description: 'Clean, concise Persian description of the transaction (max 80 chars).',
    },
  },
  required: ['amountToman', 'type', 'suggestedCategoryId', 'suggestedBankId', 'scope', 'note'],
};

interface ContextOption {
  id: string;
  name: string;
  type?: string;
}

function sanitizeOptions(list: unknown): ContextOption[] {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, 40)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id || '').slice(0, 64),
      name: String(item.name || '').slice(0, 80),
      type: item.type ? String(item.type).slice(0, 24) : undefined,
    }))
    .filter((item) => item.id && item.name);
}

function extractJsonFromModelText(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced?.[1] ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

function normalizeAudioMime(mimeType?: string): string {
  if (typeof mimeType !== 'string') return 'audio/webm';
  const base = mimeType.split(';')[0].trim().toLowerCase();
  if (/^audio\/(webm|ogg|mp4|mpeg|mp3|wav|aac|m4a|flac|3gpp|x-m4a)$/.test(base)) {
    return base === 'audio/m4a' || base === 'audio/x-m4a' ? 'audio/mp4' : base;
  }
  return 'audio/webm';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '14mb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (_req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiReady: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Never expose bot token or chat ID to clients — only readiness flags & last cache time
  interface CachedLiveStats {
    totalInstalls: number;
    onlineNow: number;
    activeToday: number;
    activeWeek: number;
    byPlatform: { android: number; web: number; pwa: number };
    syncedAtIso: string;
  }

  let latestStatsCache: CachedLiveStats | null = null;
  let telegramPollingActive = false;
  let telegramUpdateOffset = 0;

  const safeInt = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));

  function formatTehranTime(isoOrDate: string | Date): string {
    try {
      return new Intl.DateTimeFormat('fa-IR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'Asia/Tehran',
      }).format(typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate);
    } catch {
      return '';
    }
  }

  function readFirebaseConfig(): { projectId?: string; firestoreDatabaseId?: string; apiKey?: string } {
    try {
      const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
      return JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string; apiKey?: string };
    } catch {
      return {};
    }
  }

  async function verifyAdminIdToken(authHeader: string): Promise<{ ok: boolean; status: number; error?: string }> {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) {
      return { ok: false, status: 401, error: 'نیاز به ورود مدیر با حساب گوگل است.' };
    }
    const fbCfg = readFirebaseConfig();
    if (!fbCfg.apiKey) {
      return { ok: false, status: 500, error: 'پیکربندی Firebase روی سرور یافت نشد.' };
    }
    const verifyResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbCfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: match[1] }),
      }
    );
    if (!verifyResp.ok) {
      return { ok: false, status: 401, error: 'توکن ورود معتبر نیست.' };
    }
    const verifyData = (await verifyResp.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const caller = verifyData.users?.[0];
    if (!caller || !caller.emailVerified || caller.email !== 'meh732@gmail.com') {
      return { ok: false, status: 403, error: 'این حساب مجوز مدیریت ندارد.' };
    }
    return { ok: true, status: 200 };
  }

  function parseStatsPayload(body: Record<string, unknown>): CachedLiveStats {
    const bp = (body.byPlatform && typeof body.byPlatform === 'object'
      ? body.byPlatform
      : {}) as Record<string, unknown>;
    return {
      totalInstalls: safeInt(body.totalInstalls),
      onlineNow: safeInt(body.onlineNow),
      activeToday: safeInt(body.activeToday),
      activeWeek: safeInt(body.activeWeek),
      byPlatform: {
        android: safeInt(bp.android),
        web: safeInt(bp.web),
        pwa: safeInt(bp.pwa),
      },
      syncedAtIso: new Date().toISOString(),
    };
  }

  async function fetchCommunityLinksFromFirestore(): Promise<{ channelUrl: string; groupUrl: string }> {
    const fbCfg = readFirebaseConfig();
    if (!fbCfg.projectId || !fbCfg.firestoreDatabaseId) {
      return { channelUrl: '', groupUrl: '' };
    }
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbCfg.projectId
      )}/databases/${encodeURIComponent(fbCfg.firestoreDatabaseId)}/documents/app_config/community`;
      const resp = await fetch(url);
      if (!resp.ok) return { channelUrl: '', groupUrl: '' };
      const json = (await resp.json()) as {
        fields?: {
          telegramChannelUrl?: { stringValue?: string };
          telegramGroupUrl?: { stringValue?: string };
        };
      };
      const ch = json.fields?.telegramChannelUrl?.stringValue || '';
      const gr = json.fields?.telegramGroupUrl?.stringValue || '';
      const valid = (u: string) => /^https:\/\/t\.me\/[a-zA-Z0-9_+/-]+$/.test(u);
      return {
        channelUrl: valid(ch) ? ch : '',
        groupUrl: valid(gr) ? gr : '',
      };
    } catch {
      return { channelUrl: '', groupUrl: '' };
    }
  }

  function buildInlineKeyboard(links?: { channelUrl: string; groupUrl: string }) {
    const rows: Array<Array<{ text: string; callback_data?: string; url?: string }>> = [
      [
        { text: '📊 گزارش لحظه‌ای کاربران', callback_data: 'stats_live' },
        { text: '🔄 بروزرسانی', callback_data: 'stats_refresh' },
      ],
      [
        { text: '📦 آمار دانلود گیت‌هاب', callback_data: 'stats_github' },
        { text: '🔗 کانال و گروه', callback_data: 'links_info' },
      ],
    ];
    const linkButtons: Array<{ text: string; url: string }> = [];
    if (links?.channelUrl) linkButtons.push({ text: '📢 کانال رسمی', url: links.channelUrl });
    if (links?.groupUrl) linkButtons.push({ text: '💬 گروه پشتیبانی', url: links.groupUrl });
    if (linkButtons.length > 0) rows.push(linkButtons);
    return { inline_keyboard: rows };
  }

  function formatLiveStatsText(stats: CachedLiveStats | null): string {
    if (!stats) {
      return [
        '📊 پنل گزارش حسابداری کوچک من',
        '',
        'هنوز آمار Firebase با ربات همگام‌سازی نشده است.',
        'برای ارسال آخرین آمار، وارد تنظیمات اپ ← بخش توسعه‌دهنده شوید و دکمه «ارسال گزارش به ربات» را بزنید.',
      ].join('\n');
    }
    const syncedFa = formatTehranTime(stats.syncedAtIso);
    return [
      '📊 گزارش لحظه‌ای کاربران — حسابداری کوچک من',
      `🕒 آخرین همگام‌سازی: ${syncedFa}`,
      '',
      `🟢 آنلاین همین لحظه (۵ دقیقه اخیر): ${stats.onlineNow.toLocaleString('fa-IR')}`,
      `📅 فعال امروز (۲۴ ساعت): ${stats.activeToday.toLocaleString('fa-IR')}`,
      `📆 فعال ۷ روز اخیر: ${stats.activeWeek.toLocaleString('fa-IR')}`,
      `📲 کل نصب‌های یکتا: ${stats.totalInstalls.toLocaleString('fa-IR')}`,
      '',
      `اندروید: ${stats.byPlatform.android.toLocaleString('fa-IR')} | وب: ${stats.byPlatform.web.toLocaleString('fa-IR')} | PWA: ${stats.byPlatform.pwa.toLocaleString('fa-IR')}`,
    ].join('\n');
  }

  async function fetchGithubSummaryText(): Promise<string> {
    const repo = 'meh732/hesabdarman';
    try {
      const [repoResp, relResp] = await Promise.all([
        fetch(`https://api.github.com/repos/${repo}`, {
          headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'HesabdariKochakMan-Bot' },
        }),
        fetch(`https://api.github.com/repos/${repo}/releases?per_page=100`, {
          headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'HesabdariKochakMan-Bot' },
        }),
      ]);
      const repoJson = repoResp.ok ? ((await repoResp.json()) as { stargazers_count?: number }) : {};
      const relList = relResp.ok ? ((await relResp.json()) as Array<{
        tag_name?: string;
        draft?: boolean;
        assets?: Array<{ name?: string; download_count?: number }>;
      }>) : [];
      const published = Array.isArray(relList) ? relList.filter((r) => !r.draft && r.tag_name) : [];
      let totalApk = 0;
      const lines: string[] = [];
      for (const rel of published.slice(0, 5)) {
        const count = (rel.assets || [])
          .filter((a) => (a.name || '').toLowerCase().endsWith('.apk'))
          .reduce((sum, a) => sum + (Number(a.download_count) || 0), 0);
        totalApk += count;
        lines.push(`• ${rel.tag_name}: ${count.toLocaleString('fa-IR')} دانلود`);
      }
      for (const rel of published.slice(5)) {
        totalApk += (rel.assets || [])
          .filter((a) => (a.name || '').toLowerCase().endsWith('.apk'))
          .reduce((sum, a) => sum + (Number(a.download_count) || 0), 0);
      }
      return [
        `📦 آمار دانلود از گیت‌هاب (${repo})`,
        `🕒 ${formatTehranTime(new Date())}`,
        '',
        `⬇️ کل دانلود APK: ${totalApk.toLocaleString('fa-IR')}`,
        `🏷 تعداد ریلیزها: ${published.length.toLocaleString('fa-IR')}`,
        `⭐ ستاره‌ها: ${(Number(repoJson.stargazers_count) || 0).toLocaleString('fa-IR')}`,
        ...(lines.length > 0 ? ['', 'آخرین نسخه‌ها:', ...lines] : []),
      ].join('\n');
    } catch {
      return 'امکان دریافت آمار دانلود از گیت‌هاب وجود نداشت.';
    }
  }

  async function telegramApiCall(botToken: string, method: string, payload: Record<string, unknown>) {
    const resp = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return resp.ok;
  }

  async function handleTelegramUpdate(update: Record<string, unknown>, botToken: string) {
    const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() || '';
    const cb = update.callback_query as
      | { id?: string; data?: string; message?: { chat?: { id?: number }; message_id?: number } }
      | undefined;
    const msg = update.message as { chat?: { id?: number }; text?: string } | undefined;

    const chatId = cb?.message?.chat?.id ?? msg?.chat?.id;
    if (!chatId) return;
    const chatIdStr = String(chatId);

    if (cb?.id) {
      void telegramApiCall(botToken, 'answerCallbackQuery', { callback_query_id: cb.id });
    }

    if (!adminChatId) {
      await telegramApiCall(botToken, 'sendMessage', {
        chat_id: chatId,
        text: [
          'ربات حسابداری کوچک من فعال است ✅',
          '',
          `شناسه چت عددی شما: ${chatIdStr}`,
          'این عدد را در متغیر TELEGRAM_ADMIN_CHAT_ID (بخش Secrets سرور) قرار دهید تا منوی گزارش‌های مدیریت برای شما فعال شود.',
        ].join('\n'),
      });
      return;
    }

    if (chatIdStr !== adminChatId) {
      await telegramApiCall(botToken, 'sendMessage', {
        chat_id: chatId,
        text: 'این ربات فقط برای مدیر برنامه فعال است.',
      });
      return;
    }

    const links = await fetchCommunityLinksFromFirestore();
    const replyMarkup = buildInlineKeyboard(links);
    const rawCmd = (msg?.text || '').trim().split(/\s+/)[0].toLowerCase().split('@')[0];
    const action = cb?.data || (rawCmd === '/stats' ? 'stats_live' : rawCmd === '/github' ? 'stats_github' : rawCmd === '/links' ? 'links_info' : 'menu');

    let text = '';
    if (action === 'stats_live' || action === 'stats_refresh') {
      text = formatLiveStatsText(latestStatsCache);
    } else if (action === 'stats_github') {
      text = await fetchGithubSummaryText();
    } else if (action === 'links_info') {
      text = [
        '🔗 لینک‌های رسمی کانال و گروه تلگرام:',
        `📢 کانال: ${links.channelUrl || 'هنوز ثبت نشده'}`,
        `💬 گروه: ${links.groupUrl || 'هنوز ثبت نشده'}`,
      ].join('\n');
    } else {
      text = [
        '🎛 منوی مدیریت حسابداری کوچک من',
        'از دکمه‌های شیشه‌ای زیر برای دریافت گزارش لحظه‌ای استفاده کنید:',
      ].join('\n');
    }

    if (cb?.message?.message_id) {
      const edited = await telegramApiCall(botToken, 'editMessageText', {
        chat_id: chatId,
        message_id: cb.message.message_id,
        text,
        reply_markup: replyMarkup,
      });
      if (edited) return;
    }
    await telegramApiCall(botToken, 'sendMessage', {
      chat_id: chatId,
      text,
      reply_markup: replyMarkup,
    });
  }

  function startTelegramPollingIfConfigured() {
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!botToken || process.env.TELEGRAM_ENABLE_POLLING === 'false' || telegramPollingActive) {
      return;
    }
    telegramPollingActive = true;
    const poll = async () => {
      while (telegramPollingActive) {
        const currentToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
        if (!currentToken) break;
        try {
          const resp = await fetch(
            `https://api.telegram.org/bot${currentToken}/getUpdates?timeout=25&offset=${telegramUpdateOffset}&allowed_updates=${encodeURIComponent(
              JSON.stringify(['message', 'callback_query'])
            )}`
          );
          if (!resp.ok) {
            await new Promise((r) => setTimeout(r, 5000));
            continue;
          }
          const data = (await resp.json()) as {
            ok?: boolean;
            result?: Array<{ update_id: number } & Record<string, unknown>>;
          };
          if (data.ok && Array.isArray(data.result)) {
            for (const upd of data.result) {
              telegramUpdateOffset = Math.max(telegramUpdateOffset, upd.update_id + 1);
              await handleTelegramUpdate(upd, currentToken);
            }
          }
        } catch {
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
      telegramPollingActive = false;
    };
    void poll();
  }

  app.get('/api/telegram/bot-status', (_req, res) => {
    const tokenConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
    const chatIdConfigured = Boolean(process.env.TELEGRAM_ADMIN_CHAT_ID?.trim());
    res.json({
      tokenConfigured,
      chatIdConfigured,
      configured: tokenConfigured && chatIdConfigured,
      pollingActive: telegramPollingActive,
      hasCachedStats: Boolean(latestStatsCache),
      lastSyncedAt: latestStatsCache?.syncedAtIso || null,
    });
  });

  // Syncs latest Firebase counts to server cache silently (so bot inline buttons stay fresh)
  app.post('/api/telegram/sync-stats', async (req, res) => {
    try {
      const auth = await verifyAdminIdToken(req.headers.authorization || '');
      if (!auth.ok) {
        res.status(auth.status).json({ ok: false, error: auth.error });
        return;
      }
      latestStatsCache = parseStatsPayload((req.body || {}) as Record<string, unknown>);
      res.json({ ok: true, syncedAt: latestStatsCache.syncedAtIso });
    } catch (err) {
      console.error('[/api/telegram/sync-stats] error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'خطا در همگام‌سازی آمار.' });
    }
  });

  // Sends the interactive inline-button control panel directly to admin's Telegram chat
  app.post('/api/telegram/send-menu', async (req, res) => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
    if (!botToken || !chatId) {
      res.status(503).json({
        ok: false,
        error: 'توکن ربات تلگرام (TELEGRAM_BOT_TOKEN) یا شناسه چت مدیر (TELEGRAM_ADMIN_CHAT_ID) روی سرور تنظیم نشده است.',
      });
      return;
    }
    try {
      const auth = await verifyAdminIdToken(req.headers.authorization || '');
      if (!auth.ok) {
        res.status(auth.status).json({ ok: false, error: auth.error });
        return;
      }
      const links = await fetchCommunityLinksFromFirestore();
      const sent = await telegramApiCall(botToken, 'sendMessage', {
        chat_id: chatId,
        text: [
          '🎛 منوی مدیریت حسابداری کوچک من',
          'از دکمه‌های شیشه‌ای زیر برای دریافت گزارش لحظه‌ای استفاده کنید:',
        ].join('\n'),
        reply_markup: buildInlineKeyboard(links),
      });
      if (!sent) {
        res.status(502).json({ ok: false, error: 'تلگرام پیام منو را نپذیرفت؛ توکن و شناسه چت مدیر را بررسی کنید.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('[/api/telegram/send-menu] error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'خطای داخلی در ارسال منو به ربات.' });
    }
  });

  // Sends live Firebase presence counts WITH inline glass buttons to admin's Telegram chat
  app.post('/api/telegram/send-stats', async (req, res) => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
    if (!botToken || !chatId) {
      res.status(503).json({
        ok: false,
        error: 'توکن ربات تلگرام (TELEGRAM_BOT_TOKEN) یا شناسه چت مدیر (TELEGRAM_ADMIN_CHAT_ID) روی سرور تنظیم نشده است.',
      });
      return;
    }
    try {
      const auth = await verifyAdminIdToken(req.headers.authorization || '');
      if (!auth.ok) {
        res.status(auth.status).json({ ok: false, error: auth.error });
        return;
      }

      latestStatsCache = parseStatsPayload((req.body || {}) as Record<string, unknown>);
      const links = await fetchCommunityLinksFromFirestore();
      const sent = await telegramApiCall(botToken, 'sendMessage', {
        chat_id: chatId,
        text: formatLiveStatsText(latestStatsCache),
        reply_markup: buildInlineKeyboard(links),
      });

      if (!sent) {
        res.status(502).json({ ok: false, error: 'تلگرام پیام را نپذیرفت؛ توکن و شناسه چت مدیر را بررسی کنید.' });
        return;
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('[/api/telegram/send-stats] error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'خطای داخلی در ارسال گزارش به ربات تلگرام.' });
    }
  });

  // Optional webhook receiver for deployments that prefer webhooks over long-polling
  app.post('/api/telegram/webhook', async (req, res) => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
    if (secret && req.headers['x-telegram-bot-api-secret-token'] !== secret) {
      res.status(403).end();
      return;
    }
    res.status(200).json({ ok: true });
    if (botToken && req.body && typeof req.body === 'object') {
      await handleTelegramUpdate(req.body as Record<string, unknown>, botToken);
    }
  });

  startTelegramPollingIfConfigured();

  app.get('/api/alanchand-live', async (_req, res) => {
    try {
      const target =
        'https://alanchand.com/live?k=c.usd,g.18ayar,g.abshodeh,g.sekkeh,g.bahar,g.nim,g.rob,g.sek,c.eur,c.aed,x.usdt';
      const upstream = await fetch(target, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
          Accept: 'application/json,text/plain,*/*',
        },
      });
      const text = await upstream.text();
      res.status(upstream.status).type('application/json').send(text);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream error';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/alanchand-html', async (_req, res) => {
    try {
      const upstream = await fetch('https://alanchand.com/', {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
        },
      });
      const html = await upstream.text();
      res.status(upstream.status).type('text/html').send(html);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upstream error';
      res.status(502).send(msg);
    }
  });

  // POS Receipt Image -> Structured Iranian Accounting Transaction
  app.post('/api/ai/parse-receipt', async (req, res) => {
    try {
      const { imageBase64, mimeType, banks, categories } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        banks?: unknown;
        categories?: unknown;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'تصویر رسید ارسال نشده است.' });
        return;
      }

      const safeMime =
        typeof mimeType === 'string' && /^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(mimeType)
          ? mimeType
          : 'image/jpeg';

      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
      if (cleanBase64.length > 10 * 1024 * 1024) {
        res.status(413).json({ error: 'حجم تصویر رسید بیش از حد مجاز است.' });
        return;
      }

      const safeBanks = sanitizeOptions(banks);
      const safeCategories = sanitizeOptions(categories);

      const ai = getAiClient();
      const prompt = [
        'تو یک حسابدار دقیق ایرانی هستی. تصویر رسید کارت‌خوان (POS) یا فاکتور خرید را بخوان و اطلاعات تراکنش را به صورت JSON استخراج کن.',
        'نکته بسیار مهم: رسیدهای کارت‌خوان ایران معمولاً به «ریال» هستند. اگر مبلغ به ریال بود حتماً یک صفر از آن کم کن و معادل دقیق «تومان» را در amountToman برگردان.',
        `لیست حساب‌ها و بانک‌های کاربر: ${JSON.stringify(safeBanks)}`,
        `لیست دسته‌بندی‌های کاربر: ${JSON.stringify(safeCategories)}`,
        'اگر هزینه مربوط به پذیرایی دفتر، خرید اداری، تنخواه یا شرکت بود scope را company قرار بده، در غیر این صورت personal.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: safeMime,
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: TRANSACTION_EXTRACTION_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'پاسخ معتبری از سرویس هوش مصنوعی دریافت نشد.' });
        return;
      }

      const parsed = extractJsonFromModelText(rawText);
      res.json({ ok: true, result: parsed });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای نامشخص در پردازش رسید';
      const noKey = message.includes('GEMINI_API_KEY');
      console.error('[/api/ai/parse-receipt] error:', message);
      res.status(noKey ? 503 : 500).json({
        error: noKey
          ? 'کلید سرویس هوش مصنوعی روی سرور تنظیم نشده است. می‌توانید مبلغ را دستی ثبت یا متن رسید را وارد کنید.'
          : 'امکان تحلیل هوشمند تصویر رسید وجود نداشت. لطفاً اتصال اینترنت را بررسی یا مبلغ را دستی اصلاح کنید.',
        detail: message,
      });
    }
  });

  // Persian Voice Audio or Transcript -> Structured Transaction
  app.post('/api/ai/parse-voice', async (req, res) => {
    try {
      const { transcript, audioBase64, mimeType, banks, categories } = req.body as {
        transcript?: string;
        audioBase64?: string;
        mimeType?: string;
        banks?: unknown;
        categories?: unknown;
      };

      const ai = getAiClient();
      let finalTranscript = typeof transcript === 'string' ? transcript.trim() : '';

      if (!finalTranscript && audioBase64 && typeof audioBase64 === 'string') {
        const cleanAudio = audioBase64.replace(/^data:[^;]+;base64,/, '');
        if (cleanAudio.length > 10 * 1024 * 1024) {
          res.status(413).json({ error: 'حجم فایل صوتی بیش از حد مجاز است.' });
          return;
        }
        const safeAudioMime = normalizeAudioMime(mimeType);

        const transcribeResp = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: [
            {
              role: 'user',
              parts: [
                { text: 'این فایل صوتی فارسی را دقیقاً به متن فارسی تبدیل کن.' },
                { inlineData: { mimeType: safeAudioMime, data: cleanAudio } },
              ],
            },
          ],
        });
        finalTranscript = transcribeResp.text?.trim() || '';
      }

      if (!finalTranscript) {
        res.status(400).json({ error: 'متن یا صدای معتبری برای پردازش دریافت نشد.' });
        return;
      }

      const safeBanks = sanitizeOptions(banks);
      const safeCategories = sanitizeOptions(categories);

      const prompt = [
        'متن گفتاری فارسی زیر یک تراکنش مالی در ایران است. اطلاعات آن را به JSON دقیق تبدیل کن.',
        `متن گفتاری کاربر: «${finalTranscript.slice(0, 600)}»`,
        'اگر کاربر گفت «۴۵۰ تومن» یا «پونصد تومن» در گفتار روزمره ایرانی معمولاً منظور ۴۵۰٬۰۰۰ تومان است (مگر عدد بسیار کوچک مثل ۵ هزار تومان گفته شود). مبلغ خروجی همیشه به «تومان» باشد.',
        `لیست حساب‌ها و بانک‌های کاربر: ${JSON.stringify(safeBanks)}`,
        `لیست دسته‌بندی‌های کاربر: ${JSON.stringify(safeCategories)}`,
        'اگر به شرکت، دفتر، تنخواه، مشتری یا کارگاه اشاره شد scope را company قرار بده، در غیر این صورت personal.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: TRANSACTION_EXTRACTION_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'پاسخ معتبری از سرویس هوش مصنوعی دریافت نشد.' });
        return;
      }

      const parsed = extractJsonFromModelText(rawText);
      res.json({ ok: true, transcript: finalTranscript, result: parsed });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای نامشخص در پردازش صوتی';
      const noKey = message.includes('GEMINI_API_KEY');
      console.error('[/api/ai/parse-voice] error:', message);
      res.status(noKey ? 503 : 500).json({
        error: noKey
          ? 'کلید هوش مصنوعی روی سرور تنظیم نشده است. از تحلیل آفلاین آنی یا ویرایش دستی استفاده کنید.'
          : 'تحلیل هوشمند آنلاین در دسترس نیست. می‌توانید از حالت آفلاین یا ویرایش دستی استفاده کنید.',
        detail: message,
      });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    // Serve a clean WebSocket-free Vite client shim so dev CSS & modules load without HMR WebSocket errors
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function injectQuery(url) {
  return url;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Hesabdari server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
