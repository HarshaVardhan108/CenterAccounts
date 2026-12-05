import { AdvanceGivenItem, BootstrapResponse, LedgerEntry, MonthLedger, UserRole } from './types';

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
  bootstrap: () => request<BootstrapResponse>('api/bootstrap'),

  verifyAdminPin: (pin: string) =>
    request<{ ok: boolean }>('api/auth/verify-admin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  updateSettings: (payload: {
    directUserApprove?: boolean;
    activeMonth?: string;
    newPaidBy?: string;
    adminPin?: string;
  }) =>
    request<{ ok: boolean }>('api/settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createMonth: (payload: {
    title: string;
    advanceReceived: number;
    reserveFund: number;
    openingBalance: number;
    actor?: string;
  }) =>
    request<{ ok: boolean; month: MonthLedger }>('api/months', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateFunds: (
    monthTitle: string,
    payload: { advanceReceived?: number; reserveFund?: number; openingBalance?: number; actor?: string },
  ) =>
    request<{ ok: boolean; month: MonthLedger }>(`api/months/${encodeURIComponent(monthTitle)}/funds`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addAdvance: (monthTitle: string, payload: { person: string; amount: number; actor?: string }) =>
    request<{ ok: boolean; advancesGiven: AdvanceGivenItem[] }>(
      `api/months/${encodeURIComponent(monthTitle)}/advances`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  deleteAdvance: (monthTitle: string, id: string) =>
    request<{ ok: boolean }>(`api/months/${encodeURIComponent(monthTitle)}/advances/${id}`, {
      method: 'DELETE',
    }),

  importRows: (
    monthTitle: string,
    rows: Array<{
      date: string;
      category: string;
      amount: number;
      bill: boolean;
      paidBy: string;
      billsAttachment?: string;
      comments?: string;
    }>,
    actor = 'Admin',
  ) =>
    request<{ ok: boolean; added: number }>(`api/months/${encodeURIComponent(monthTitle)}/import`, {
      method: 'POST',
      body: JSON.stringify({ rows, actor }),
    }),

  submitEntry: (payload: {
    monthTitle: string;
    date: string;
    category: string;
    amount: number;
    bill: boolean;
    paidBy: string;
    billsAttachment?: string;
    comments?: string;
    submittedBy: string;
    submittedRole: UserRole;
    approveImmediately?: boolean;
  }) =>
    request<{ ok: boolean; entry: LedgerEntry }>('api/entries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateEntry: (monthTitle: string, id: string, updates: Partial<LedgerEntry>) =>
    request<{ ok: boolean; entry: LedgerEntry }>(
      `api/entries/${encodeURIComponent(monthTitle)}/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(updates),
      },
    ),

  approveEntry: (monthTitle: string, id: string, reviewedBy = 'Admin') =>
    request<{ ok: boolean; entry: LedgerEntry }>(
      `api/entries/${encodeURIComponent(monthTitle)}/${id}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({ reviewedBy }),
      },
    ),

  rejectEntry: (monthTitle: string, id: string, reviewedBy = 'Admin', reason = '') =>
    request<{ ok: boolean; entry: LedgerEntry }>(
      `api/entries/${encodeURIComponent(monthTitle)}/${id}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reviewedBy, reason }),
      },
    ),

  deleteEntry: (monthTitle: string, id: string) =>
    request<{ ok: boolean }>(`api/entries/${encodeURIComponent(monthTitle)}/${id}`, {
      method: 'DELETE',
    }),

  uploadReceipt: (file: File): Promise<{ ok: boolean; url: string; filename: string }> =>
    new Promise((resolve, reject) => {
      if (file.size > 8 * 1024 * 1024) {
        reject(new Error('Receipt file must be under 8 MB.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const dataBase64 = String(reader.result || '');
          const res = await request<{ ok: boolean; url: string; filename: string }>('api/upload', {
            method: 'POST',
            body: JSON.stringify({ filename: file.name, dataBase64 }),
          });
          resolve(res);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Failed to read selected file'));
      reader.readAsDataURL(file);
    }),
};
