import fs from 'node:fs/promises';
import path from 'node:path';

export type UserRole = 'user' | 'admin';
export type EntryStatus = 'pending' | 'approved' | 'rejected';

export interface LedgerEntry {
  id: string;
  date: string;
  category: string;
  amount: number;
  bill: boolean;
  paidBy: string;
  billsAttachment: string;
  comments: string;
  submittedBy: string;
  submittedRole: UserRole;
  status: EntryStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectReason?: string;
}

export interface AdvanceGivenItem {
  id: string;
  person: string;
  amount: number;
}

export interface MonthLedger {
  title: string;
  advanceReceived: number;
  reserveFund: number;
  openingBalance: number;
  entries: LedgerEntry[];
  advancesGiven: AdvanceGivenItem[];
}

export interface AuditLogItem {
  id: string;
  action: string;
  actor: string;
  role: UserRole;
  details: string;
  timestamp: string;
}

export interface AppSettings {
  adminPin: string;
  directUserApprove: boolean;
  customPaidBy: string[];
}

export interface FinanceDb {
  activeMonth: string;
  months: Record<string, MonthLedger>;
  settings: AppSettings;
  auditLog: AuditLogItem[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'finance-db.json');

function getCurrentMonthTitle(): string {
  const now = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[now.getMonth()]} ${now.getFullYear()}`;
}

export function formatSheetDate(inputDate: string): string {
  const trimmed = inputDate.trim();
  if (/^\d{1,2}-[A-Za-z]{3}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parsed.getDate()}-${months[parsed.getMonth()]}`;
}

function createDefaultDb(): FinanceDb {
  const currentMonth = getCurrentMonthTitle();
  return {
    activeMonth: currentMonth,
    months: {
      [currentMonth]: {
        title: currentMonth,
        advanceReceived: 0,
        reserveFund: 0,
        openingBalance: 0,
        entries: [],
        advancesGiven: [],
      },
    },
    settings: {
      adminPin: '1080',
      directUserApprove: false,
      customPaidBy: [],
    },
    auditLog: [],
  };
}

export async function readDb(): Promise<FinanceDb> {
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const def = createDefaultDb();
    const months: Record<string, MonthLedger> =
      parsed.months && typeof parsed.months === 'object' && Object.keys(parsed.months).length > 0
        ? parsed.months
        : def.months;
    const activeMonth =
      parsed.activeMonth && months[parsed.activeMonth] ? parsed.activeMonth : Object.keys(months)[0];

    return {
      activeMonth,
      months,
      settings: { ...def.settings, ...(parsed.settings || {}) },
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
    };
  } catch {
    const def = createDefaultDb();
    await writeDb(def);
    return def;
  }
}

export async function writeDb(db: FinanceDb): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

export function appendAuditToDb(
  db: FinanceDb,
  action: string,
  actor: string,
  role: UserRole,
  details: string,
): void {
  db.auditLog.unshift({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action,
    actor,
    role,
    details,
    timestamp: new Date().toISOString(),
  });
  db.auditLog = db.auditLog.slice(0, 150);
}
