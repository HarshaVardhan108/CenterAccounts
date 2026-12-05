export type UserRole = 'user' | 'admin';

export type NavView = 'overview' | 'ledger' | 'analytics' | 'admin';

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

export interface BootstrapResponse {
  activeMonth: string;
  months: Record<string, MonthLedger>;
  settings: {
    directUserApprove: boolean;
    customPaidBy: string[];
    hasPin: boolean;
  };
  auditLog: AuditLogItem[];
}

export interface ComputedRow extends LedgerEntry {
  rowNumber: number;
  availBalance: number;
}
