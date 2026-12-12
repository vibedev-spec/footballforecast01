import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { CompetitionId } from '../types/football.ts';

export interface SubscriberRecord {
  id: string;
  email: string;
  competitions: CompetitionId[];
  createdAt: string;
  unsubscribeToken: string;
  lastSentAt?: string;
}

export interface DispatchLogEntry {
  id: string;
  timestampISO: string;
  cetLabel: string;
  trigger: 'scheduled' | 'manual' | 'signup';
  recipientCount: number;
  sentCount: number;
  status: 'sent' | 'skipped_no_smtp' | 'skipped_no_subscribers' | 'error';
  message: string;
}

export interface AdminCredential {
  salt: string;
  hash: string;
}

interface StoreShape {
  subscribers: SubscriberRecord[];
  dispatchLogs: DispatchLogEntry[];
  adminCredential: AdminCredential | null;
}

const VALID_COMPETITIONS: CompetitionId[] = [
  'premier-league',
  'bundesliga-1',
  'la-liga',
  'serie-a',
  'ligue-1',
  'hungarian-nb1',
  'champions-league',
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'newsletter-store.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): StoreShape {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    return { subscribers: [], dispatchLogs: [], adminCredential: null };
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    return {
      subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
      dispatchLogs: Array.isArray(parsed.dispatchLogs) ? parsed.dispatchLogs : [],
      adminCredential: parsed.adminCredential ?? null,
    };
  } catch {
    return { subscribers: [], dispatchLogs: [], adminCredential: null };
  }
}

function writeStore(next: StoreShape) {
  ensureDataDir();
  const tmpPath = path.resolve(DATA_DIR, `newsletter-store.${process.pid}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function sanitizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 5 || email.length > 254) return null;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(email)) return null;
  return email;
}

export function sanitizeCompetitions(raw: unknown): CompetitionId[] {
  if (!Array.isArray(raw)) return [...VALID_COMPETITIONS];
  const filtered = raw.filter(
    (c): c is CompetitionId =>
      typeof c === 'string' && VALID_COMPETITIONS.includes(c as CompetitionId)
  );
  return filtered.length > 0 ? Array.from(new Set(filtered)) : [...VALID_COMPETITIONS];
}

export function upsertSubscriber(
  email: string,
  competitions: CompetitionId[]
): { subscriber: SubscriberRecord; isNew: boolean } {
  const store = readStore();
  const existingIdx = store.subscribers.findIndex((s) => s.email === email);
  if (existingIdx !== -1) {
    const existing = store.subscribers[existingIdx];
    const updated: SubscriberRecord = {
      ...existing,
      competitions,
    };
    store.subscribers[existingIdx] = updated;
    writeStore(store);
    return { subscriber: updated, isNew: false };
  }

  const created: SubscriberRecord = {
    id: crypto.randomUUID(),
    email,
    competitions,
    createdAt: new Date().toISOString(),
    unsubscribeToken: crypto.randomBytes(16).toString('hex'),
  };
  store.subscribers.push(created);
  writeStore(store);
  return { subscriber: created, isNew: true };
}

export function removeSubscriberByToken(token: string): boolean {
  if (typeof token !== 'string' || !/^[a-f0-9]{32}$/.test(token)) {
    return false;
  }
  const store = readStore();
  const before = store.subscribers.length;
  store.subscribers = store.subscribers.filter((s) => s.unsubscribeToken !== token);
  if (store.subscribers.length === before) return false;
  writeStore(store);
  return true;
}

export function listSubscribers(): SubscriberRecord[] {
  return readStore().subscribers;
}

export function markSubscribersSent(emails: string[]) {
  if (emails.length === 0) return;
  const set = new Set(emails);
  const now = new Date().toISOString();
  const store = readStore();
  store.subscribers = store.subscribers.map((s) =>
    set.has(s.email) ? { ...s, lastSentAt: now } : s
  );
  writeStore(store);
}

export function getSubscriberCount(): number {
  return readStore().subscribers.length;
}

export function appendDispatchLog(entry: Omit<DispatchLogEntry, 'id'>): DispatchLogEntry {
  const store = readStore();
  const fullEntry: DispatchLogEntry = {
    id: crypto.randomUUID(),
    ...entry,
  };
  store.dispatchLogs = [fullEntry, ...store.dispatchLogs].slice(0, 20);
  writeStore(store);
  return fullEntry;
}

export function getDispatchLogs(): DispatchLogEntry[] {
  return readStore().dispatchLogs;
}

export function getAdminCredential(): AdminCredential | null {
  return readStore().adminCredential;
}

export function claimAdminPasscode(passcode: string): boolean {
  const store = readStore();
  if (store.adminCredential) return false;
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
  store.adminCredential = { salt, hash };
  writeStore(store);
  return true;
}

export function verifyStoredAdminPasscode(passcode: string): boolean {
  const cred = readStore().adminCredential;
  if (!cred) return false;
  const derived = crypto.scryptSync(passcode, cred.salt, 64).toString('hex');
  const a = Buffer.from(cred.hash, 'hex');
  const b = Buffer.from(derived, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
