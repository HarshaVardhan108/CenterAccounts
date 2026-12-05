import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  FileSpreadsheet,
  Home,
  Loader2,
  Plus,
  ReceiptText,
  Shield,
  User,
} from 'lucide-react';
import { api } from './api';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AnalyticsView } from './components/AnalyticsView';
import { EntryFormModal } from './components/EntryFormModal';
import { LedgerView } from './components/LedgerView';
import { OverviewView } from './components/OverviewView';
import { DEFAULT_DEVOTEES } from './constants';
import { downloadMonthExcel } from './excelExport';
import { AuditLogItem, MonthLedger, NavView, UserRole } from './types';

export function App() {
  const [role, setRole] = useState<UserRole>('user');
  const [currentUser, setCurrentUser] = useState<string>('Harsha Pr');
  const [view, setView] = useState<NavView>('overview');
  const [addOpen, setAddOpen] = useState(false);

  const [months, setMonths] = useState<Record<string, MonthLedger>>({});
  const [activeMonthTitle, setActiveMonthTitle] = useState<string>('');
  const [directUserApprove, setDirectUserApprove] = useState(false);
  const [customPaidBy, setCustomPaidBy] = useState<string[]>([]);
  const [auditLog, setAuditLog] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setMonths(data.months);
      setActiveMonthTitle((prev) => (prev && data.months[prev] ? prev : data.activeMonth));
      setDirectUserApprove(data.settings.directUserApprove);
      setCustomPaidBy(data.settings.customPaidBy);
      setAuditLog(data.auditLog);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load local finance database');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const activeMonth = months[activeMonthTitle] || Object.values(months)[0] || null;
  const monthNames = useMemo(() => Object.keys(months), [months]);

  const paidByList = useMemo(() => {
    const merged = new Set<string>([...DEFAULT_DEVOTEES, ...customPaidBy]);
    if (activeMonth) {
      activeMonth.entries.forEach((e) => {
        if (e.paidBy) merged.add(e.paidBy);
      });
    }
    return Array.from(merged);
  }, [customPaidBy, activeMonth]);

  const handleSelectMonth = async (title: string) => {
    setActiveMonthTitle(title);
    await api.updateSettings({ activeMonth: title }).catch(() => {});
  };

  const handleSubmitExpense = async (payload: {
    monthTitle: string;
    date: string;
    category: string;
    amount: number;
    bill: boolean;
    paidBy: string;
    billsAttachment: string;
    comments: string;
    approveImmediately: boolean;
  }) => {
    const { entry } = await api.submitEntry({
      ...payload,
      submittedBy: role === 'admin' ? 'Admin' : currentUser,
      submittedRole: role,
    });
    await loadBootstrap();
    return entry;
  };

  const handleApproveEntry = async (id: string) => {
    if (!activeMonth) return;
    await api.approveEntry(activeMonth.title, id, 'Admin');
    await loadBootstrap();
  };

  const handleRejectEntry = async (id: string, reason: string) => {
    if (!activeMonth) return;
    await api.rejectEntry(activeMonth.title, id, 'Admin', reason);
    await loadBootstrap();
  };

  const handleDeleteEntry = async (id: string) => {
    if (!activeMonth) return;
    await api.deleteEntry(activeMonth.title, id);
    await loadBootstrap();
  };

  const handleUnlockAdmin = async (pin: string) => {
    try {
      const res = await api.verifyAdminPin(pin);
      if (res.ok) {
        setRole('admin');
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleUpdateFunds = async (payload: {
    advanceReceived: number;
    reserveFund: number;
    openingBalance: number;
  }) => {
    if (!activeMonth) return;
    await api.updateFunds(activeMonth.title, { ...payload, actor: 'Admin' });
    await loadBootstrap();
  };

  const handleCreateMonth = async (payload: {
    title: string;
    openingBalance: number;
    advanceReceived: number;
    reserveFund: number;
  }) => {
    const res = await api.createMonth({ ...payload, actor: 'Admin' });
    setActiveMonthTitle(res.month.title);
    await loadBootstrap();
  };

  const handleImportTsv = async (rawText: string) => {
    if (!activeMonth) return 0;
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const rows = lines
      .map((line) => {
        const cols = line.includes('\t') ? line.split('\t') : line.split(',');
        const date = (cols[0] || '').trim();
        const category = (cols[1] || '').trim();
        const amount = Number(String(cols[2] || '0').replace(/[₹,\s]/g, ''));
        const billRaw = String(cols[3] || '').trim().toUpperCase();
        const bill = billRaw === 'TRUE' || billRaw === 'YES' || billRaw === '1';
        const paidBy = (cols[5] || cols[4] || 'Other Devotee').trim();
        const billsAttachment = cols.length >= 8 ? (cols[6] || '').trim() : '';
        const comments = cols.length >= 8 ? (cols[7] || '').trim() : (cols[6] || '').trim();
        return { date, category, amount, bill, paidBy, billsAttachment, comments };
      })
      .filter((r) => r.category && Number.isFinite(r.amount) && r.amount > 0);

    if (rows.length === 0) {
      throw new Error('Could not parse any valid rows. Expect columns: Date, Detail, Amount, Bill, AvailBal, PaidBy...');
    }
    const res = await api.importRows(activeMonth.title, rows, 'Admin');
    await loadBootstrap();
    return res.added;
  };

  const pendingCount = activeMonth
    ? activeMonth.entries.filter((e) => e.status === 'pending').length
    : 0;

  return (
    <div className="dribbble-canvas pb-32">
      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-white/25 border border-white/40 flex items-center justify-center text-white font-semibold shadow-md">
              {role === 'admin' ? <Shield className="w-5 h-5" /> : currentUser.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="text-xs text-white/75">SVU Sreyas Center • Monthly Expense Note</p>
              <h1 className="text-base sm:text-lg font-medium text-white leading-tight">
                {role === 'admin' ? 'Admin Console' : `Good day, ${currentUser}!`}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex p-1 rounded-full bg-white/18 border border-white/25 text-xs font-medium">
              <button
                type="button"
                onClick={() => setRole('user')}
                className={`px-3 py-1 rounded-full flex items-center gap-1 transition cursor-pointer ${
                  role === 'user' ? 'bg-white text-slate-900 shadow' : 'text-white/85 hover:text-white'
                }`}
              >
                <User className="w-3 h-3" />
                User
              </button>
              <button
                type="button"
                onClick={() => setView('admin')}
                className={`px-3 py-1 rounded-full flex items-center gap-1 transition cursor-pointer ${
                  role === 'admin' ? 'bg-[#6D4AFF] text-white shadow' : 'text-white/85 hover:text-white'
                }`}
              >
                <Shield className="w-3 h-3" />
                Admin
              </button>
            </div>

            {activeMonth && (
              <button
                type="button"
                onClick={() => downloadMonthExcel(activeMonth)}
                className="px-3.5 py-2 rounded-full bg-emerald-500/80 hover:bg-emerald-500 border border-white/25 text-xs font-semibold text-white flex items-center gap-1.5 shadow transition cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel (.xlsx)
              </button>
            )}
          </div>
        </header>

        {/* Pill Month Switcher Chips */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {monthNames.map((mName) => {
            const active = mName === activeMonth?.title;
            return (
              <button
                key={mName}
                type="button"
                onClick={() => handleSelectMonth(mName)}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-white/30 border border-white/60 text-white shadow-md'
                    : 'bg-white/12 border border-white/20 text-white/75 hover:bg-white/20 hover:text-white'
                }`}
              >
                {mName}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-2xl bg-rose-500/30 border border-rose-200/40 px-4 py-3 text-xs text-white flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadBootstrap}
              className="px-3 py-1 rounded-full bg-white/20 font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {loading || !activeMonth ? (
          <div className="glass-dark rounded-[30px] py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-purple-200" />
            <p className="text-sm text-white/80">Loading monthly expense ledgers...</p>
          </div>
        ) : (
          <>
            {view === 'overview' && (
              <OverviewView
                role={role}
                currentUser={currentUser}
                month={activeMonth}
                onOpenAdd={() => setAddOpen(true)}
                onDownloadExcel={() => downloadMonthExcel(activeMonth)}
                onGoToLedger={() => setView('ledger')}
                onGoToAdmin={() => setView('admin')}
                onGoToAnalytics={() => setView('analytics')}
              />
            )}

            {view === 'ledger' && (
              <LedgerView
                role={role}
                currentUser={currentUser}
                month={activeMonth}
                allMonths={months}
                paidByList={paidByList}
                onOpenAdd={() => setAddOpen(true)}
                onApproveEntry={handleApproveEntry}
                onDeleteEntry={handleDeleteEntry}
              />
            )}

            {view === 'analytics' && <AnalyticsView month={activeMonth} />}

            {view === 'admin' && (
              <AdminConsoleView
                role={role}
                currentUser={currentUser}
                paidByList={paidByList}
                month={activeMonth}
                auditLog={auditLog}
                directUserApprove={directUserApprove}
                onUnlockAdmin={handleUnlockAdmin}
                onSwitchToUser={(name) => {
                  setCurrentUser(name);
                  setRole('user');
                }}
                onApproveEntry={handleApproveEntry}
                onRejectEntry={handleRejectEntry}
                onDeleteEntry={handleDeleteEntry}
                onToggleDirectApprove={async (val) => {
                  await api.updateSettings({ directUserApprove: val });
                  await loadBootstrap();
                }}
                onAddPaidBy={async (name) => {
                  await api.updateSettings({ newPaidBy: name });
                  await loadBootstrap();
                }}
                onCreateMonth={handleCreateMonth}
                onUpdateFunds={handleUpdateFunds}
                onAddAdvance={async (person, amount) => {
                  await api.addAdvance(activeMonth.title, { person, amount, actor: 'Admin' });
                  await loadBootstrap();
                }}
                onDeleteAdvance={async (id) => {
                  await api.deleteAdvance(activeMonth.title, id);
                  await loadBootstrap();
                }}
                onImportTsv={handleImportTsv}
              />
            )}
          </>
        )}
      </div>

      {/* Floating Bottom Glass Pill Dock */}
      <nav className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
        <div className="glass-dark rounded-full px-3 py-2 flex items-center gap-2 sm:gap-4 shadow-2xl border border-white/25">
          <button
            type="button"
            onClick={() => setView('overview')}
            className={`px-3.5 py-2 rounded-full flex items-center gap-1.5 text-xs font-medium transition cursor-pointer ${
              view === 'overview' ? 'bg-white/22 text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <Home className="w-4 h-4" />
            <span className="hidden sm:inline">Home</span>
          </button>

          <button
            type="button"
            onClick={() => setView('ledger')}
            className={`px-3.5 py-2 rounded-full flex items-center gap-1.5 text-xs font-medium transition cursor-pointer ${
              view === 'ledger' ? 'bg-white/22 text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <ReceiptText className="w-4 h-4" />
            <span className="hidden sm:inline">Ledger</span>
          </button>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            aria-label="Add Expense Entry"
            className="w-12 h-12 -my-2 rounded-full bg-[#6D4AFF] hover:bg-[#5b38e6] active:scale-95 text-white flex items-center justify-center shadow-[0_8px_24px_rgba(109,74,255,0.55)] border border-white/30 transition cursor-pointer"
          >
            <Plus className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => setView('analytics')}
            className={`px-3.5 py-2 rounded-full flex items-center gap-1.5 text-xs font-medium transition cursor-pointer ${
              view === 'analytics' ? 'bg-white/22 text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span className="hidden sm:inline">Analytics</span>
          </button>

          <button
            type="button"
            onClick={() => setView('admin')}
            className={`relative px-3.5 py-2 rounded-full flex items-center gap-1.5 text-xs font-medium transition cursor-pointer ${
              view === 'admin' ? 'bg-white/22 text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span className="hidden sm:inline">Roles</span>
            {pendingCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D838E8] text-white text-[10px] font-bold flex items-center justify-center">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </nav>

      <EntryFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        role={role}
        currentUser={currentUser}
        month={activeMonth}
        paidByList={paidByList}
        directUserApprove={directUserApprove}
        onSubmitExpense={handleSubmitExpense}
        onUpdateFunds={handleUpdateFunds}
      />
    </div>
  );
}

export default App;
