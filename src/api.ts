import { ParsedSheetData, QueuedEntry, SheetTabMeta, StoreResponse, UserRole } from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  listSheets: (refresh = false) =>
    request<{ tabs: SheetTabMeta[]; spreadsheetId: string }>(`api/sheets${refresh ? '?refresh=1' : ''}`),

  readSheet: (title: string, refresh = false) =>
    request<ParsedSheetData>(`api/sheet/${encodeURIComponent(title)}${refresh ? '?refresh=1' : ''}`),

  getStore: () => request<StoreResponse>('api/store'),

  verifyAdminPin: (pin: string) =>
    request<{ ok: boolean }>('api/auth/verify-admin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  updateSettings: (payload: {
    directUserSync?: boolean;
    defaultTab?: string;
    newPaidBy?: string;
    adminPin?: string;
  }) =>
    request<{ ok: boolean }>('api/settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitEntry: (payload: {
    tabTitle: string;
    date: string;
    category: string;
    amount: number;
    bill: boolean;
    paidBy: string;
    billsAttachment?: string;
    comments?: string;
    submittedBy: string;
    submittedRole: UserRole;
    syncImmediately?: boolean;
  }) =>
    request<{ ok: boolean; entry: QueuedEntry }>('api/entries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateEntry: (id: string, updates: Partial<QueuedEntry>) =>
    request<{ ok: boolean; entry: QueuedEntry }>(`api/entries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),

  approveEntry: (id: string, reviewedBy = 'Admin', pushToSheet = true) =>
    request<{ ok: boolean; entry: QueuedEntry }>(`api/entries/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ reviewedBy, pushToSheet }),
    }),

  rejectEntry: (id: string, reviewedBy = 'Admin', reason = '') =>
    request<{ ok: boolean; entry: QueuedEntry }>(`api/entries/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reviewedBy, reason }),
    }),

  deleteEntry: (id: string) =>
    request<{ ok: boolean }>(`api/entries/${id}`, {
      method: 'DELETE',
    }),

  updateFunds: (
    tabTitle: string,
    payload: { advanceReceived?: number; reserveFund?: number; openingBalance?: number; actor?: string },
  ) =>
    request<{ ok: boolean }>(`api/sheet/${encodeURIComponent(tabTitle)}/funds`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createTab: (payload: {
    title: string;
    openingBalance: number;
    advanceReceived: number;
    reserveFund: number;
    actor?: string;
  }) =>
    request<{ ok: boolean; title: string }>('api/sheets/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
