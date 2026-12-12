import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import cron from 'node-cron';
import path from 'path';
import { build48HourDigestAsync, formatCetNow } from './src/server/digest.ts';
import { getFixturesForNext2Days } from './src/server/liveFixtures.ts';
import {
  dispatchForecastToAllSubscribers,
  isSmtpConfigured,
  sendForecastToSubscriber,
} from './src/server/mailer.ts';
import {
  claimAdminPasscode,
  getAdminCredential,
  getDispatchLogs,
  getSubscriberCount,
  removeSubscriberByToken,
  sanitizeCompetitions,
  sanitizeEmail,
  upsertSubscriber,
  verifyStoredAdminPasscode,
} from './src/server/store.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

// Simple in-memory rate limiter for public signup endpoint
const signupRateMap = new Map<string, { count: number; resetAt: number }>();

function checkSignupRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxRequests = 12;
  const current = signupRateMap.get(ip);
  if (!current || current.resetAt <= now) {
    signupRateMap.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) {
    return false;
  }
  current.count += 1;
  return true;
}

function issueAdminToken(): string {
  const exp = Date.now() + 2 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp })).toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authorization required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  next();
}

function getAdminSetupMode(): 'env' | 'claimed' | 'unclaimed' {
  if (process.env.ADMIN_PASSCODE?.trim()) return 'env';
  if (getAdminCredential()) return 'claimed';
  return 'unclaimed';
}

function verifyPasscode(candidate: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    const a = Buffer.from(candidate);
    const b = Buffer.from(envPass);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return verifyStoredAdminPasscode(candidate);
}

function maskEmail(email: string | undefined): string | null {
  if (!email) return null;
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  if (at <= 1) return '***';
  return `${trimmed.slice(0, 2)}***${trimmed.slice(at)}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));

  // Daily automated forecast dispatch at 07:00 AM CET (Europe/Berlin)
  cron.schedule(
    '0 7 * * *',
    () => {
      void dispatchForecastToAllSubscribers('scheduled');
    },
    { timezone: 'Europe/Berlin' }
  );

  app.get('/api/fixtures', async (req, res) => {
    const rawComp =
      typeof req.query.competition === 'string'
        ? req.query.competition
        : 'premier-league';
    const [comp] = sanitizeCompetitions([rawComp]);
    try {
      const data = await getFixturesForNext2Days(comp, false);
      res.json(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load fixtures.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/fixtures/refresh', async (req, res) => {
    const body = (req.body ?? {}) as { competitionId?: unknown };
    const [comp] = sanitizeCompetitions(
      typeof body.competitionId === 'string' ? [body.competitionId] : undefined
    );
    try {
      const data = await getFixturesForNext2Days(comp, true);
      res.json(data);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Live schedule refresh failed.';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/newsletter/status', (_req, res) => {
    res.json({
      subscriberCount: getSubscriberCount(),
      smtpConfigured: isSmtpConfigured(),
      senderMasked: isSmtpConfigured() ? maskEmail(process.env.SMTP_USER) : null,
      schedule: '07:00 CET Daily',
      currentCetTime: formatCetNow(),
      adminSetupMode: getAdminSetupMode(),
      dispatchLogs: getDispatchLogs(),
    });
  });

  app.get('/api/newsletter/preview', async (req, res) => {
    const rawComp =
      typeof req.query.competitions === 'string'
        ? req.query.competitions.split(',')
        : undefined;
    const competitions = sanitizeCompetitions(rawComp);
    const digest = await build48HourDigestAsync(competitions);
    res.json({
      generatedAtISO: digest.generatedAtISO,
      cetDateLabel: digest.cetDateLabel,
      totalFixtures: digest.totalFixtures,
      competitionsIncluded: digest.competitionsIncluded,
      subject: digest.subject,
      highlights: digest.highlights,
      analysesByCompetition: digest.analysesByCompetition,
      text: digest.text,
    });
  });

  app.post('/api/newsletter/subscribe', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkSignupRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many subscription requests. Please try again in a few minutes.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      email?: unknown;
      competitions?: unknown;
      sendImmediate?: unknown;
    };

    const email = sanitizeEmail(body.email);
    if (!email) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const competitions = sanitizeCompetitions(body.competitions);
    const { subscriber, isNew } = upsertSubscriber(email, competitions);

    let immediateDelivery: { attempted: boolean; ok: boolean; message: string } = {
      attempted: false,
      ok: false,
      message: 'Scheduled for daily 07:00 AM CET dispatch.',
    };

    if (body.sendImmediate === true) {
      if (isSmtpConfigured()) {
        const result = await sendForecastToSubscriber(subscriber, 'signup');
        immediateDelivery = {
          attempted: true,
          ok: result.ok,
          message: result.ok
            ? 'Today’s 48-hour forecast was sent to your inbox.'
            : `Subscription saved, but immediate email delivery returned: ${result.error}`,
        };
      } else {
        immediateDelivery = {
          attempted: false,
          ok: false,
          message:
            'Subscription saved for 07:00 AM CET. Configure SMTP_USER and SMTP_PASS in Settings -> Secrets to enable live Gmail delivery.',
        };
      }
    }

    res.json({
      ok: true,
      isNew,
      competitions: subscriber.competitions,
      subscriberCount: getSubscriberCount(),
      immediateDelivery,
    });
  });

  app.get('/api/newsletter/unsubscribe', (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const removed = removeSubscriberByToken(token);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(removed ? 200 : 404).send(`<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>ScoreForecast Newsletter</title></head>
  <body style="font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;padding:48px 16px;">
    <div style="max-width:460px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:24px;">
      <h1 style="margin:0 0 8px 0;font-size:18px;">${
        removed ? 'Unsubscribed from ScoreForecast' : 'Subscription Not Found'
      }</h1>
      <p style="margin:0;font-size:14px;color:#475569;">${
        removed
          ? 'Your email address has been removed from daily 07:00 AM CET forecast dispatches.'
          : 'This unsubscribe link is invalid or was already used.'
      }</p>
    </div>
  </body>
</html>`);
  });

  app.post('/api/newsletter/admin/claim', (req, res) => {
    if (getAdminSetupMode() !== 'unclaimed') {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }
    const { passcode } = (req.body ?? {}) as { passcode?: unknown };
    if (typeof passcode !== 'string' || passcode.trim().length < 8) {
      res.status(400).json({ error: 'Passcode must be at least 8 characters.' });
      return;
    }
    const claimed = claimAdminPasscode(passcode.trim());
    if (!claimed) {
      res.status(409).json({ error: 'Admin passcode already claimed.' });
      return;
    }
    res.json({ token: issueAdminToken(), adminSetupMode: getAdminSetupMode() });
  });

  app.post('/api/newsletter/admin/login', (req, res) => {
    const mode = getAdminSetupMode();
    if (mode === 'unclaimed') {
      res.status(400).json({ error: 'Admin passcode has not been set up yet.' });
      return;
    }
    const { passcode } = (req.body ?? {}) as { passcode?: unknown };
    if (typeof passcode !== 'string' || !verifyPasscode(passcode.trim())) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    res.json({ token: issueAdminToken(), adminSetupMode: mode });
  });

  app.post('/api/newsletter/broadcast', requireAdminAuth, async (_req, res) => {
    const log = await dispatchForecastToAllSubscribers('manual');
    res.json({ ok: log.status === 'sent', log });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ScoreForecast server listening on port ${PORT}`);
  });
}

void startServer();
