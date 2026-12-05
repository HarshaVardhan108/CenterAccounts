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

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatMonthTitle(date: Date): string {
  return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

function getCurrentAndPrevMonthTitles(): { currentMonth: string; previousMonth: string } {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return {
    currentMonth: formatMonthTitle(now),
    previousMonth: formatMonthTitle(prev),
  };
}

export function formatSheetDate(inputDate: string): string {
  const trimmed = inputDate.trim();
  if (/^\d{1,2}-[A-Za-z]{3}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return `${parsed.getDate()}-${MONTH_NAMES[parsed.getMonth()]}`;
}

function emptyMonth(title: string): MonthLedger {
  return {
    title,
    advanceReceived: 0,
    reserveFund: 0,
    openingBalance: 0,
    entries: [],
    advancesGiven: [],
  };
}

function createDefaultDb(): FinanceDb {
  const { currentMonth, previousMonth } = getCurrentAndPrevMonthTitles();
  return {
    activeMonth: currentMonth,
    months: {
      [previousMonth]: emptyMonth(previousMonth),
      [currentMonth]: emptyMonth(currentMonth),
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
  const { currentMonth, previousMonth } = getCurrentAndPrevMonthTitles();
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const def = createDefaultDb();
    const months: Record<string, MonthLedger> =
      parsed.months && typeof parsed.months === 'object' ? { ...parsed.months } : {};

    let mutated = false;
    if (!months[previousMonth]) {
      months[previousMonth] = emptyMonth(previousMonth);
      mutated = true;
    }
    if (!months[currentMonth]) {
      months[currentMonth] = emptyMonth(currentMonth);
      mutated = true;
    }

    const allowed = new Set([currentMonth, previousMonth]);
    const activeMonth =
      parsed.activeMonth && allowed.has(parsed.activeMonth) ? parsed.activeMonth : currentMonth;

    const db: FinanceDb = {
      activeMonth,
      months,
      settings: { ...def.settings, ...(parsed.settings || {}) },
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
    };
    if (mutated) await writeDb(db);
    return db;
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
