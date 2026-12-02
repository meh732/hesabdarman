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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (_req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiReady: Boolean(process.env.GEMINI_API_KEY) });
  });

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
