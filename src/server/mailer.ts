import nodemailer from 'nodemailer';
import { build48HourDigestAsync, formatCetNow } from './digest.ts';
import {
  appendDispatchLog,
  type DispatchLogEntry,
  listSubscribers,
  markSubscribersSent,
  type SubscriberRecord,
} from './store.ts';

export function isSmtpConfigured(): boolean {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  return Boolean(user && pass);
}

export function getConfiguredSenderEmail(): string | null {
  const user = process.env.SMTP_USER?.trim();
  return user || null;
}

function createTransporter() {
  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!user || !pass) {
    throw new Error('SMTP_USER and SMTP_PASS must be configured in environment secrets.');
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });
}

function getAppBaseUrl(): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    return envUrl.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export async function sendForecastToSubscriber(
  subscriber: SubscriberRecord,
  trigger: 'scheduled' | 'manual' | 'signup'
): Promise<{ ok: boolean; error?: string }> {
  if (!isSmtpConfigured()) {
    return { ok: false, error: 'SMTP credentials not configured' };
  }

  const baseUrl = getAppBaseUrl();
  const unsubscribeUrl = `${baseUrl}/api/newsletter/unsubscribe?token=${subscriber.unsubscribeToken}`;
  const digest = await build48HourDigestAsync(subscriber.competitions, unsubscribeUrl);
  const sender = process.env.SMTP_USER!.trim();

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"ScoreForecast Analytics" <${sender}>`,
      to: subscriber.email,
      subject: digest.subject,
      text: digest.text,
      html: digest.html,
    });
    markSubscribersSent([subscriber.email]);
    if (trigger === 'signup') {
      appendDispatchLog({
        timestampISO: new Date().toISOString(),
        cetLabel: formatCetNow(),
        trigger: 'signup',
        recipientCount: 1,
        sentCount: 1,
        status: 'sent',
        message: 'Sent welcome 48-hour forecast to new subscriber.',
      });
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'SMTP delivery failed';
    if (trigger === 'signup') {
      appendDispatchLog({
        timestampISO: new Date().toISOString(),
        cetLabel: formatCetNow(),
        trigger: 'signup',
        recipientCount: 1,
        sentCount: 0,
        status: 'error',
        message: `Immediate signup dispatch failed: ${message}`,
      });
    }
    return { ok: false, error: message };
  }
}

export async function dispatchForecastToAllSubscribers(
  trigger: 'scheduled' | 'manual'
): Promise<DispatchLogEntry> {
  const subscribers = listSubscribers();
  const cetLabel = formatCetNow();

  if (subscribers.length === 0) {
    return appendDispatchLog({
      timestampISO: new Date().toISOString(),
      cetLabel,
      trigger,
      recipientCount: 0,
      sentCount: 0,
      status: 'skipped_no_subscribers',
      message: 'No active subscribers queued for dispatch.',
    });
  }

  if (!isSmtpConfigured()) {
    return appendDispatchLog({
      timestampISO: new Date().toISOString(),
      cetLabel,
      trigger,
      recipientCount: subscribers.length,
      sentCount: 0,
      status: 'skipped_no_smtp',
      message:
        'SMTP_USER / SMTP_PASS secrets not configured. Set Gmail App Password in Settings -> Secrets to enable live delivery.',
    });
  }

  const transporter = createTransporter();
  const sender = process.env.SMTP_USER!.trim();
  const baseUrl = getAppBaseUrl();

  let sentCount = 0;
  const sentEmails: string[] = [];
  let lastError = '';

  for (const sub of subscribers) {
    const unsubUrl = `${baseUrl}/api/newsletter/unsubscribe?token=${sub.unsubscribeToken}`;
    const digest = await build48HourDigestAsync(sub.competitions, unsubUrl);
    try {
      await transporter.sendMail({
        from: `"ScoreForecast Analytics" <${sender}>`,
        to: sub.email,
        subject: digest.subject,
        text: digest.text,
        html: digest.html,
      });
      sentCount += 1;
      sentEmails.push(sub.email);
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Unknown SMTP error';
    }
  }

  markSubscribersSent(sentEmails);

  if (sentCount === subscribers.length) {
    return appendDispatchLog({
      timestampISO: new Date().toISOString(),
      cetLabel,
      trigger,
      recipientCount: subscribers.length,
      sentCount,
      status: 'sent',
      message: `Dispatched 48-hour forecast to ${sentCount} subscriber(s).`,
    });
  }

  return appendDispatchLog({
    timestampISO: new Date().toISOString(),
    cetLabel,
    trigger,
    recipientCount: subscribers.length,
    sentCount,
    status: 'error',
    message: `Sent ${sentCount}/${subscribers.length}. Last error: ${lastError}`,
  });
}
