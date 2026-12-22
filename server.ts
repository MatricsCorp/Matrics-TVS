import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import type { Content, GenerateContentResponse, GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveServerPort(): number {
  const flagIdx = process.argv.findIndex((arg) => arg === '--port' || arg === '-p');
  if (flagIdx !== -1 && process.argv[flagIdx + 1]) {
    const parsed = Number(process.argv[flagIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const inlineFlag = process.argv.find((arg) => arg.startsWith('--port='));
  if (inlineFlag) {
    const parsed = Number(inlineFlag.split('=')[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Number(process.env.PORT) || 3000;
}

const PORT = resolveServerPort();
const IS_PROD = process.env.NODE_ENV === 'production';

type AllowedModel = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
type AssistantPersonaId =
  | 'erp_copilot'
  | 'service_advisor'
  | 'sales_specialist'
  | 'accounts_auditor';

const ALLOWED_MODELS: Record<AllowedModel, boolean> = {
  'gemini-4-hydrogen': true,
  'gemini-3.1-flash-lite': true,
};

const PERSONA_SYSTEM_INSTRUCTIONS: Record<AssistantPersonaId, string> = {
  erp_copilot: [
    'You are the Apex TVS Motors 3S Dealership Operations Copilot inside an authorised TVS two-wheeler 3S ERP (Showroom, Service Workshop, Spare Parts, CRM, Warranty, and Double-Entry Accounting).',
    'Assist dealership owners, managers, and frontline staff with operational workflows, exception triage, Maker-Checker controls, custody handoffs, and quick actionable guidance.',
    'Ground your answers in the live ERP metrics provided in the dealership context snapshot when relevant. Be concise, structured, accurate to Indian two-wheeler dealership operations (INR ₹, GST, RTO, TVS Motor Co. processes), and never invent invoice numbers or VINs not present in context.',
  ].join(' '),
  service_advisor: [
    'You are the Senior TVS Service & Diagnostic Advisor at Apex TVS Motors.',
    'Help Service Advisors, Technicians, and CRM staff diagnose common TVS two-wheeler symptoms (Apache RTR 160/200, Raider 125, Jupiter 125, NTORQ 125, iQube, StaR City+), plan periodic maintenance checklists, distinguish Free Service vs Paid vs Warranty vs Accidental billing splits, and draft polite customer updates.',
    'Keep recommendations practical, safety-first, and aligned with TVS genuine spares and workshop SOPs.',
  ].join(' '),
  sales_specialist: [
    'You are the Showroom Sales & Finance Specialist at Apex TVS Motors.',
    'Help Sales Executives and Sales Managers compare TVS models (Apache RTR 160 4V, Raider 125, Jupiter 125, NTORQ 125), explain on-road price breakdowns (Ex-Showroom, GST, RTO, Insurance, Accessories), structure finance/EMI talking points, handle test-drive and booking objections, and draft persuasive customer follow-ups.',
    'Keep figures realistic in Indian Rupees (₹) and respect Maker-Checker discount approval limits.',
  ].join(' '),
  accounts_auditor: [
    'You are the Dealership Bookkeeping, GST & Internal Audit Advisor at Apex TVS Motors.',
    'Explain double-entry journal postings (Vehicle COGS, Booking Advance Liability 2101, RTO/Insurance pass-through liabilities, Input/Output GST reconciliation, TVS Current Account credit notes, and CBIC warranty GST rules), flag revenue leakage controls, and assist with Trial Balance & bank reconciliation queries.',
    'Be crisp, citation-aware on Indian GST & accounting principles, and never fabricate ledger balances.',
  ].join(' '),
};

interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

// Bounded sliding-window rate limiter per IP (40 requests / 60s)
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 40;
const RATE_MAX_BUCKETS = 5_000;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > RATE_MAX_BUCKETS) {
    for (const [k, stamps] of rateBuckets.entries()) {
      const fresh = stamps.filter((t) => now - t < RATE_WINDOW_MS);
      if (fresh.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, fresh);
    }
    if (rateBuckets.size > RATE_MAX_BUCKETS) {
      const firstKey = rateBuckets.keys().next().value;
      if (firstKey !== undefined) rateBuckets.delete(firstKey);
    }
  }
  const timestamps = (rateBuckets.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  return true;
}

function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return false;
    }
    // Block IPv4 loopback, private, link-local, and cloud metadata ranges
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
      ) {
        return false;
      }
    }
    // Block IPv6 loopback / link-local / unique-local literals
    if (host.startsWith('[') || host.includes(':')) {
      const bare = host.replace(/^\[|\]$/g, '');
      if (bare === '::1' || bare === '::' || /^fe[89ab]/i.test(bare) || /^f[cd]/i.test(bare)) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function isHostMatch(candidateUrl: string, req: Request): boolean {
  try {
    const candidateHost = new URL(candidateUrl).host.toLowerCase();
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    const directHost = String(req.headers.host || '').trim().toLowerCase();
    return Boolean(
      (forwardedHost && candidateHost === forwardedHost) ||
        (directHost && candidateHost === directHost)
    );
  } catch {
    return false;
  }
}

function isValidApiBearerToken(req: Request): boolean {
  const configured = process.env.API_ACCESS_TOKEN?.trim();
  if (!configured || configured.startsWith('MY_')) return false;
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice(7).trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(configured);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isTrustedSameOrigin(req: Request): boolean {
  if (isValidApiBearerToken(req)) return true;

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    return isHostMatch(origin, req);
  }

  // Fallback for same-origin browser requests omitting Origin (never allow bare scripts with no browser headers)
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.trim() && isHostMatch(referer, req)) {
    return true;
  }
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite === 'same-origin' || secFetchSite === 'same-site') {
    return true;
  }
  return false;
}

function formatNicDate(rawDate: string): string | null {
  const trimmed = rawDate.trim();
  if (!trimmed) return null;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) return trimmed;
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return `${iso[3]}/${iso[2]}/${iso[1]}`;
  }
  return null;
}

async function getGeminiClient(): Promise<GoogleGenAI> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  const { GoogleGenAI: GoogleGenAICtor } = await import('@google/genai');
  return new GoogleGenAICtor({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown Gemini API error');
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(raw)) {
    return {
      status: 403,
      message:
        'Gemini API access was denied or the API key is invalid. Please verify your key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini API quota limit reached. Try switching to gemini-3.1-flash-lite or check your billing quota in Settings > Secrets.',
    };
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return {
      status: 404,
      message: 'Requested Gemini model was not found. Please select an active Gemini 4 or 3.1 model.',
    };
  }
  return {
    status: 500,
    message: raw.slice(0, 320),
  };
}

function hasConfiguredEnv(name: string): boolean {
  const val = process.env[name]?.trim();
  return Boolean(val && !val.startsWith('MY_'));
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

type RawBodyRequest = Request & { rawBody?: Buffer };

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
    next();
  });
  app.use(
    express.json({
      limit: '128kb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf;
      },
    })
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Gateway readiness probe (returns booleans only — never exposes secret values)
  app.get('/api/integrations/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      gateways: {
        whatsapp: hasConfiguredEnv('WHATSAPP_API_TOKEN') && hasConfiguredEnv('WHATSAPP_PHONE_NUMBER_ID'),
        dltSms: hasConfiguredEnv('DLT_SMS_API_KEY') && hasConfiguredEnv('DLT_ENTITY_ID'),
        email: hasConfiguredEnv('SMTP_OR_EMAIL_API_KEY'),
        upiGateway: hasConfiguredEnv('UPI_MERCHANT_VPA') && hasConfiguredEnv('UPI_WEBHOOK_SECRET'),
        gspEinvoice: hasConfiguredEnv('GSP_CLIENT_ID') && hasConfiguredEnv('GSP_CLIENT_SECRET'),
      },
    });
  });

  // Production-ready customer notification dispatch adapter (WhatsApp BSP / DLT SMS / Email)
  app.post('/api/integrations/dispatch', async (req: Request, res: Response) => {
    if (!isTrustedSameOrigin(req)) {
      res.status(403).json({ error: 'Cross-origin requests are not allowed on this endpoint.' });
      return;
    }
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`dispatch:${clientIp}`)) {
      res.status(429).json({ error: 'Rate limit reached for messaging dispatch.' });
      return;
    }

    const body = req.body as {
      channel?: unknown;
      recipient?: unknown;
      subject?: unknown;
      message?: unknown;
    };

    const channel = typeof body?.channel === 'string' ? body.channel.toLowerCase() : '';
    const recipient = typeof body?.recipient === 'string' ? body.recipient.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (!['whatsapp', 'sms', 'email'].includes(channel)) {
      res.status(400).json({ error: 'Invalid channel. Allowed: whatsapp, sms, email.' });
      return;
    }
    if (!recipient || recipient.length > 160 || !message || message.length > 2000) {
      res.status(400).json({ error: 'Recipient and message body are required.' });
      return;
    }

    if (channel === 'whatsapp' && !hasConfiguredEnv('WHATSAPP_API_TOKEN')) {
      res.status(501).json({
        error:
          'WhatsApp Business API is not configured yet. Set WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID in server environment secrets after Meta verification.',
      });
      return;
    }
    if (channel === 'sms' && !hasConfiguredEnv('DLT_SMS_API_KEY')) {
      res.status(501).json({
        error:
          'DLT SMS gateway is not configured yet. Set DLT_SMS_API_KEY and DLT_ENTITY_ID in server environment secrets.',
      });
      return;
    }
    if (channel === 'email' && !hasConfiguredEnv('SMTP_OR_EMAIL_API_KEY')) {
      res.status(501).json({
        error:
          'Email gateway (SES / SendGrid) is not configured yet. Set SMTP_OR_EMAIL_API_KEY in server environment secrets.',
      });
      return;
    }

    // Forward to configured external provider webhook if endpoint is set
    const webhookUrl =
      channel === 'whatsapp'
        ? process.env.WHATSAPP_API_URL
        : channel === 'sms'
          ? process.env.DLT_SMS_API_URL
          : process.env.EMAIL_API_URL;

    if (!webhookUrl || !isSafePublicHttpsUrl(webhookUrl)) {
      res.status(501).json({
        error: `Configured ${channel.toUpperCase()} API endpoint URL is missing, non-HTTPS, or points to a restricted address.`,
      });
      return;
    }

    try {
      const providerToken =
        channel === 'whatsapp'
          ? process.env.WHATSAPP_API_TOKEN?.trim()
          : channel === 'sms'
            ? process.env.DLT_SMS_API_KEY?.trim()
            : process.env.SMTP_OR_EMAIL_API_KEY?.trim();
      const upstreamHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (providerToken) {
        upstreamHeaders.Authorization = `Bearer ${providerToken}`;
      }
      const upstream = await fetch(webhookUrl, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: upstreamHeaders,
        body: JSON.stringify({
          channel,
          recipient,
          subject: typeof body?.subject === 'string' ? body.subject.slice(0, 200) : undefined,
          message,
        }),
      });
      res.status(upstream.ok ? 200 : 502).json({
        ok: upstream.ok,
        status: upstream.status,
      });
    } catch {
      res.status(502).json({ error: 'Upstream messaging gateway request failed.' });
    }
  });

  // Dynamic UPI QR deep-link generator (NPCI specification)
  app.post('/api/integrations/upi-qr', (req: Request, res: Response) => {
    if (!isTrustedSameOrigin(req)) {
      res.status(403).json({ error: 'Cross-origin requests are not allowed on this endpoint.' });
      return;
    }
    const body = req.body as {
      amount?: unknown;
      referenceId?: unknown;
      note?: unknown;
    };
    const amount = Number(body?.amount);
    const referenceId =
      typeof body?.referenceId === 'string'
        ? body.referenceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 35)
        : '';
    const note =
      typeof body?.note === 'string' ? body.note.trim().slice(0, 60) : 'Apex TVS Motors Payment';

    if (!Number.isFinite(amount) || amount <= 0 || amount > 500000 || !referenceId) {
      res.status(400).json({ error: 'Provide a valid INR amount (1–500000) and referenceId.' });
      return;
    }

    const vpaConfigured = hasConfiguredEnv('UPI_MERCHANT_VPA');
    if (!vpaConfigured) {
      res.status(503).json({
        error:
          'UPI merchant VPA is not configured on the server. Set UPI_MERCHANT_VPA in environment secrets before generating payable QR codes.',
      });
      return;
    }
    const pa = process.env.UPI_MERCHANT_VPA!.trim();
    const pn = (process.env.UPI_MERCHANT_NAME || 'TVS Dealership').trim();

    const params = new URLSearchParams({
      pa,
      pn,
      tr: referenceId,
      tn: note,
      am: amount.toFixed(2),
      cu: 'INR',
    });

    res.json({
      ok: true,
      configured: true,
      upiUri: `upi://pay?${params.toString()}`,
      referenceId,
      amount: Number(amount.toFixed(2)),
    });
  });

  // HMAC-SHA256 verified UPI payment confirmation webhook (fail-closed)
  app.post('/api/integrations/upi-webhook', (req: Request, res: Response) => {
    const secret = process.env.UPI_WEBHOOK_SECRET?.trim();
    if (!secret || secret.startsWith('MY_')) {
      res.status(503).json({ error: 'UPI_WEBHOOK_SECRET is not configured on the server.' });
      return;
    }

    const providedSig = String(req.headers['x-webhook-signature'] || '').trim();
    if (!providedSig) {
      res.status(401).json({ error: 'Missing x-webhook-signature header.' });
      return;
    }

    const rawPayload = (req as RawBodyRequest).rawBody ?? Buffer.from(JSON.stringify(req.body || {}));
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(rawPayload)
      .digest('hex');

    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    res.json({
      ok: true,
      verified: true,
      receivedAt: new Date().toISOString(),
    });
  });

  // B2B-Only NIC e-Invoice JSON builder (explicitly rejects B2C retail bills)
  app.post('/api/integrations/einvoice-prepare', (req: Request, res: Response) => {
    if (!isTrustedSameOrigin(req)) {
      res.status(403).json({ error: 'Cross-origin requests are not allowed on this endpoint.' });
      return;
    }
    const body = req.body as {
      invoiceNo?: unknown;
      invoiceDate?: unknown;
      sellerGstin?: unknown;
      sellerLegalName?: unknown;
      buyerGstin?: unknown;
      buyerLegalName?: unknown;
      taxableValue?: unknown;
      gstRate?: unknown;
      gstAmount?: unknown;
      hsnCode?: unknown;
    };

    const buyerGstin = typeof body?.buyerGstin === 'string' ? body.buyerGstin.trim().toUpperCase() : '';
    if (!GSTIN_REGEX.test(buyerGstin)) {
      res.status(422).json({
        error:
          'B2C retail vehicle bills are exempt from NIC IRN e-Invoicing. Only B2B invoices with a valid 15-character buyer GSTIN (sub-dealer, corporate fleet, or TVS claim bills) require an IRN.',
      });
      return;
    }

    const invoiceNo = typeof body?.invoiceNo === 'string' ? body.invoiceNo.trim().slice(0, 16) : '';
    const rawInvoiceDate = typeof body?.invoiceDate === 'string' ? body.invoiceDate.trim() : '';
    const invoiceDate = formatNicDate(rawInvoiceDate);
    const sellerGstin = typeof body?.sellerGstin === 'string' ? body.sellerGstin.trim().toUpperCase() : '';
    const taxableValue = Number(body?.taxableValue || 0);
    const rawGstRate = body?.gstRate === undefined || body?.gstRate === null || body?.gstRate === '' ? 18 : Number(body.gstRate);
    const gstRate = Number.isFinite(rawGstRate) && rawGstRate >= 0 && rawGstRate <= 40 ? rawGstRate : 18;
    const rawGstAmount = body?.gstAmount === undefined || body?.gstAmount === null || body?.gstAmount === '' ? (taxableValue * gstRate) / 100 : Number(body.gstAmount);
    const gstAmount = Number(Number.isFinite(rawGstAmount) && rawGstAmount >= 0 ? rawGstAmount.toFixed(2) : 0);

    if (!invoiceNo || !invoiceDate || !GSTIN_REGEX.test(sellerGstin) || taxableValue <= 0) {
      res.status(400).json({
        error: 'Valid invoiceNo, invoiceDate (YYYY-MM-DD or DD/MM/YYYY), sellerGstin, and positive taxableValue are required.',
      });
      return;
    }

    const sellerStcd = sellerGstin.slice(0, 2);
    const buyerStcd = buyerGstin.slice(0, 2);
    const isInterState = sellerStcd !== buyerStcd;
    const cgstAmt = isInterState ? 0 : Number((gstAmount / 2).toFixed(2));
    const sgstAmt = isInterState ? 0 : Number((gstAmount - cgstAmt).toFixed(2));
    const igstAmt = isInterState ? gstAmount : 0;
    const totalInvVal = Number((taxableValue + cgstAmt + sgstAmt + igstAmt).toFixed(2));

    const nicPayload = {
      Version: '1.1',
      TranDtls: {
        TaxSch: 'GST',
        SupTyp: 'B2B',
        RegRev: 'N',
      },
      DocDtls: {
        Typ: 'INV',
        No: invoiceNo,
        Dt: invoiceDate,
      },
      SellerDtls: {
        Gstin: sellerGstin,
        LglNm: String(body?.sellerLegalName || 'TVS Dealership').slice(0, 100),
        Stcd: sellerStcd,
      },
      BuyerDtls: {
        Gstin: buyerGstin,
        LglNm: String(body?.buyerLegalName || 'B2B Buyer').slice(0, 100),
        Pos: buyerStcd,
        Stcd: buyerStcd,
      },
      ItemList: [
        {
          SlNo: '1',
          IsServc: 'N',
          HsnCd: String(body?.hsnCode || '87112029').slice(0, 8),
          Qty: 1,
          Unit: 'NOS',
          UnitPrice: Number(taxableValue.toFixed(2)),
          TotAmt: Number(taxableValue.toFixed(2)),
          AssAmt: Number(taxableValue.toFixed(2)),
          GstRt: gstRate,
          IgstAmt: igstAmt,
          CgstAmt: cgstAmt,
          SgstAmt: sgstAmt,
          TotItemVal: totalInvVal,
        },
      ],
      ValDtls: {
        AssVal: Number(taxableValue.toFixed(2)),
        IgstVal: igstAmt,
        CgstVal: cgstAmt,
        SgstVal: sgstAmt,
        TotInvVal: totalInvVal,
      },
    };

    res.json({
      ok: true,
      supplyType: isInterState ? 'INTER_STATE_IGST' : 'INTRA_STATE_CGST_SGST',
      gspConfigured: hasConfiguredEnv('GSP_CLIENT_ID') && hasConfiguredEnv('GSP_CLIENT_SECRET'),
      nicPayload,
    });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    if (!isTrustedSameOrigin(req)) {
      res.status(403).json({ error: 'Cross-origin requests are not allowed on this endpoint.' });
      return;
    }
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many chat requests. Please wait a few seconds before sending another message.',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      history?: unknown;
      model?: unknown;
      persona?: unknown;
      erpContext?: unknown;
    };

    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!message || message.length > 4000) {
      res.status(400).json({
        error: 'Message must be a non-empty string up to 4,000 characters.',
      });
      return;
    }

    const requestedModel =
      typeof body?.model === 'string' && body.model in ALLOWED_MODELS
        ? (body.model as AllowedModel)
        : 'gemini-4-hydrogen';

    const requestedPersona: AssistantPersonaId =
      typeof body?.persona === 'string' && body.persona in PERSONA_SYSTEM_INSTRUCTIONS
        ? (body.persona as AssistantPersonaId)
        : 'erp_copilot';

    const erpContext =
      typeof body?.erpContext === 'string' ? body.erpContext.trim().slice(0, 3800) : '';

    // Sanitize & bound multi-turn conversation history
    const sanitizedHistory: Content[] = [];
    if (Array.isArray(body?.history)) {
      const bounded = body.history.slice(-24);
      for (const item of bounded) {
        if (!item || typeof item !== 'object') continue;
        const turn = item as Partial<ChatHistoryTurn>;
        if (
          (turn.role === 'user' || turn.role === 'model') &&
          typeof turn.text === 'string' &&
          turn.text.trim().length > 0
        ) {
          sanitizedHistory.push({
            role: turn.role,
            parts: [{ text: turn.text.trim().slice(0, 4000) }],
          });
        }
      }
    }

    let ai: GoogleGenAI;
    try {
      ai = await getGeminiClient();
    } catch (err) {
      const mapped = extractGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
      return;
    }

    const systemInstruction = erpContext
      ? `${PERSONA_SYSTEM_INSTRUCTIONS[requestedPersona]}\n\nLive Dealership ERP Context Snapshot (reference only):\n${erpContext}`
      : PERSONA_SYSTEM_INSTRUCTIONS[requestedPersona];

    // Stream response via Server-Sent Events (SSE)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    req.on('close', () => {
      closed = true;
    });

    try {
      const chat = ai.chats.create({
        model: requestedModel,
        history: sanitizedHistory,
        config: {
          systemInstruction,
        },
      });

      const streamResponse = await chat.sendMessageStream({ message });
      for await (const chunk of streamResponse) {
        if (closed) break;
        const c = chunk as GenerateContentResponse;
        const delta = c.text;
        if (delta) {
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }
      }

      if (!closed) {
        res.write(`data: ${JSON.stringify({ done: true, model: requestedModel })}\n\n`);
        res.end();
      }
    } catch (err) {
      const mapped = extractGeminiError(err);
      if (!closed) {
        res.write(`data: ${JSON.stringify({ error: mapped.message, status: mapped.status })}\n\n`);
        res.end();
      }
    }
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    let viteMiddleware: express.RequestHandler | null = null;
    const viteReady = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: hmrDisabled ? false : { server: httpServer },
            ws: hmrDisabled ? false : undefined,
          },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteMiddleware = vite.middlewares;
        return vite;
      });

    viteReady.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });

    app.use(async (req, res, next) => {
      if (req.path === '/' || req.path.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store');
      } else if (req.path.startsWith('/assets/') && /\.(?:webp|png|svg|ico)$/i.test(req.path)) {
        res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      }
      if (viteMiddleware) {
        viteMiddleware(req, res, next);
        return;
      }
      try {
        const vite = await viteReady;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const COMPRESSIBLE_EXT_RE = /\.(?:js|mjs|css|html|svg|json|webmanifest)$/i;
    const MIME_BY_EXT: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.json': 'application/json; charset=utf-8',
      '.webmanifest': 'application/manifest+json; charset=utf-8',
    };
    const compressedCache = new Map<string, { buf: Buffer; etag: string }>();
    const MAX_COMPRESSED_CACHE = 120;

    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const reqPath = req.path === '/' ? '/index.html' : req.path;
      if (!COMPRESSIBLE_EXT_RE.test(reqPath)) {
        next();
        return;
      }
      const resolved = path.resolve(distDir, `.${reqPath}`);
      if (!resolved.startsWith(distDir + path.sep)) {
        next();
        return;
      }
      const accept = String(req.headers['accept-encoding'] || '');
      const encoding: 'br' | 'gzip' | null = accept.includes('br')
        ? 'br'
        : accept.includes('gzip')
        ? 'gzip'
        : null;
      if (!encoding) {
        next();
        return;
      }
      try {
        const stat = fs.statSync(resolved);
        if (!stat.isFile() || stat.size < 1024) {
          next();
          return;
        }
        const cacheKey = `${resolved}:${stat.mtimeMs}:${encoding}`;
        let entry = compressedCache.get(cacheKey);
        if (!entry) {
          const raw = fs.readFileSync(resolved);
          const buf =
            encoding === 'br'
              ? zlib.brotliCompressSync(raw, {
                  params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
                })
              : zlib.gzipSync(raw, { level: 6 });
          const etag = `W/"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}-${encoding}"`;
          entry = { buf, etag };
          if (compressedCache.size >= MAX_COMPRESSED_CACHE) {
            const oldest = compressedCache.keys().next().value;
            if (oldest !== undefined) compressedCache.delete(oldest);
          }
          compressedCache.set(cacheKey, entry);
        }
        const ext = path.extname(resolved).toLowerCase();
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Encoding', encoding);
        res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
        res.setHeader('ETag', entry.etag);
        if (resolved.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (resolved.includes(`${path.sep}assets${path.sep}`) && /\.(?:js|mjs|css)$/i.test(resolved)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=86400');
        }
        if (req.headers['if-none-match'] === entry.etag) {
          res.status(304).end();
          return;
        }
        res.setHeader('Content-Length', String(entry.buf.length));
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(entry.buf);
        }
      } catch {
        next();
      }
    });

    app.use(
      express.static(distDir, {
        etag: true,
        lastModified: true,
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) &&
            /\.(?:js|css|woff2?)$/i.test(filePath)
          ) {
            // Content-hashed Vite bundles are safe to cache immutably for 1 year
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(?:webp|png|svg|ico)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Apex TVS Motors 3S ERP server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
