import fs from 'node:fs/promises';
import path from 'node:path';

export type EntryStatus = 'pending' | 'approved' | 'rejected' | 'synced' | 'sync_failed';

export interface QueuedEntry {
  id: string;
  tabTitle: string;
  date: string;
  category: string;
  amount: number;
  bill: boolean;
  paidBy: string;
  billsAttachment: string;
  comments: string;
  submittedBy: string;
  submittedRole: 'user' | 'admin';
  status: EntryStatus;
  sheetRowNumber?: number;
  syncError?: string;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface AuditLogItem {
  id: string;
  action: string;
  actor: string;
  role: 'user' | 'admin';
  details: string;
  timestamp: string;
}

export interface AppSettings {
  adminPin: string;
  directUserSync: boolean;
  defaultTab: string;
  customPaidBy: string[];
}

export interface AppStoreData {
  queue: QueuedEntry[];
  auditLog: AuditLogItem[];
  settings: AppSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'app-store.json');

const DEFAULT_STORE: AppStoreData = {
  queue: [],
  auditLog: [],
  settings: {
    adminPin: '1080',
    directUserSync: false,
    defaultTab: 'Nov 2026',
    customPaidBy: [],
  },
};

export async function readStore(): Promise<AppStoreData> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      queue: Array.isArray(parsed.queue) ? parsed.queue : [],
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      settings: { ...DEFAULT_STORE.settings, ...(parsed.settings || {}) },
    };
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), 'utf8');
    return structuredClone(DEFAULT_STORE);
  }
}

export async function writeStore(data: AppStoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

export async function appendAudit(
  action: string,
  actor: string,
  role: 'user' | 'admin',
  details: string,
): Promise<void> {
  const store = await readStore();
  store.auditLog.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    actor,
    role,
    details,
    timestamp: new Date().toISOString(),
  });
  store.auditLog = store.auditLog.slice(0, 120);
  await writeStore(store);
}
