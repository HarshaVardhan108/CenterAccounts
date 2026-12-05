export type UserRole = 'user' | 'admin';

export type NavView = 'overview' | 'ledger' | 'analytics' | 'admin';

export type EntryStatus = 'pending' | 'approved' | 'rejected' | 'synced' | 'sync_failed';

export interface SheetTabMeta {
  id: number;
  title: string;
}

export interface SheetTransaction {
  rowNumber: number;
  date: string;
  category: string;
  amount: number;
  bill: boolean;
  availBalance: number;
  paidBy: string;
  billsAttachment: string;
  comments: string;
}

export interface ExpenseHeadSummary {
  name: string;
  amount: number;
  billRequired: 'Yes' | 'No' | 'Optional';
}

export interface AdvanceGivenRow {
  person: string;
  amount: number;
}

export interface ParsedSheetData {
  tabTitle: string;
  schemaType: '7col' | '8col';
  headerRowNumber: number;
  dataStartRow: number;
  firstEmptyRowNumber: number;
  advanceReceived: number;
  reserveFund: number;
  openingBalance: number;
  totalFunds: number;
  totalSpent: number;
  currentBalance: number;
  transactions: SheetTransaction[];
  expenseHeads: ExpenseHeadSummary[];
  advancesGiven: AdvanceGivenRow[];
  totalAdvanceGiven: number;
  paidByOptions: string[];
  fetchedAt: string;
}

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
  submittedRole: UserRole;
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
  role: UserRole;
  details: string;
  timestamp: string;
}

export interface StoreResponse {
  queue: QueuedEntry[];
  auditLog: AuditLogItem[];
  settings: {
    directUserSync: boolean;
    defaultTab: string;
    customPaidBy: string[];
    hasPin: boolean;
  };
}
