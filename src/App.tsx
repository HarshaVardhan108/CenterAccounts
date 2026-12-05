import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  FileSpreadsheet,
  Home,
  Loader2,
  Moon,
  Plus,
  ReceiptText,
  Shield,
  Sun,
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

export type ThemeMode = 'dark' | 'glass';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getCurrentAndPrevMonthTitles(): { currentTitle: string; prevTitle: string } {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return {
    currentTitle: `${SHORT_MONTHS[now.getMonth()]} ${now.getFullYear()}`,
    prevTitle: `${SHORT_MONTHS[prev.getMonth()]} ${prev.getFullYear()}`,
  };
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('sreyas_theme');
    return saved === 'glass' ? 'glass' : 'dark';
  });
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

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'glass' : 'dark';
      localStorage.setItem('sreyas_theme', next);
      return next;
    });
  };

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

  const { currentTitle, prevTitle } = useMemo(() => getCurrentAndPrevMonthTitles(), []);

  const visibleMonthNames = useMemo(() => {
    const ordered = [prevTitle, currentTitle].filter((t) => Boolean(months[t]));
    return ordered.length > 0 ? ordered : Object.keys(months).slice(-2);
  }, [months, prevTitle, currentTitle]);

  const visibleMonths = useMemo(() => {
    const subset: Record<string, MonthLedger> = {};
    visibleMonthNames.forEach((t) => {
      if (months[t]) subset[t] = months[t];
    });
    return subset;
  }, [months, visibleMonthNames]);

  const activeMonth =
    (visibleMonthNames.includes(activeMonthTitle) ? months[activeMonthTitle] : null) ||
    months[currentTitle] ||
    months[visibleMonthNames[0]] ||
    null;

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

  const handleCarryOverFromPrev = async (closingBalance: number) => {
    await api.updateFunds(currentTitle, { openingBalance: closingBalance, actor: 'Admin' });
    setActiveMonthTitle(currentTitle);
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
    <div className={`${theme === 'dark' ? 'theme-dark' : 'theme-glass'} pb-32`}>
      <div className="relative z-10 max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-5 space-y-4 sm:space-y-5">
        {/* Mobile-Friendly Responsive Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/15 border border-white/30 flex items-center justify-center text-white font-semibold shadow-md shrink-0">
                {role === 'admin' ? <Shield className="w-5 h-5 text-purple-200" /> : currentUser.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-200/85 truncate">
                  SVU Sreyas Center • Monthly Expense Note
                </p>
                <h1 className="text-base sm:text-lg font-semibold text-white leading-tight truncate">
                  {role === 'admin' ? 'Admin Console' : `Good day, ${currentUser}!`}
                </h1>
              </div>
            </div>

            {/* Mobile Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Dark or Glass theme"
              className="sm:hidden p-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white transition cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            {/* Role Toggle */}
            <div className="flex p-1 rounded-full bg-black/25 border border-white/20 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setRole('user')}
                className={`px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition cursor-pointer ${
                  role === 'user' ? 'bg-white text-slate-900 shadow' : 'text-slate-200 hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                User
              </button>
              <button
                type="button"
                onClick={() => setView('admin')}
                className={`px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition cursor-pointer ${
                  role === 'admin' ? 'bg-[#6D4AFF] text-white shadow' : 'text-slate-200 hover:text-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Admin
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Switch to Atmospheric Glass' : 'Switch to Midnight Dark'}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-medium text-white transition cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5" />}
                {theme === 'dark' ? 'Glass' : 'Dark'}
              </button>

              {activeMonth && (
                <button
                  type="button"
                  onClick={() => downloadMonthExcel(activeMonth)}
                  className="px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/40 text-xs font-semibold text-white flex items-center gap-1.5 shadow transition cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel (.xlsx)</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Current & Previous Month Switcher Chips Only */}
        <div className="flex items-center justify-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          {visibleMonthNames.map((mName) => {
            const active = mName === activeMonth?.title;
            const tag = mName === currentTitle ? 'Current' : 'Previous';
            return (
              <button
                key={mName}
                type="button"
                onClick={() => handleSelectMonth(mName)}
                className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#6D4AFF] border border-purple-300/60 text-white shadow-md'
                    : 'bg-black/25 border border-white/20 text-slate-200 hover:bg-white/20 hover:text-white'
                }`}
              >
                <span>{mName}</span>
                <span className="text-[10px] opacity-80 font-normal">({tag})</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-2xl bg-rose-600/35 border border-rose-300/40 px-4 py-3 text-xs text-white flex items-center justify-between gap-2">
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
            <Loader2 className="w-7 h-7 animate-spin text-purple-300" />
            <p className="text-sm text-slate-200">Loading monthly expense ledgers...</p>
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
                visibleMonths={visibleMonths}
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
                previousMonth={months[prevTitle] || null}
                currentMonthTitle={currentTitle}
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
                onCarryOverBalance={handleCarryOverFromPrev}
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

      {/* Mobile-Friendly Floating Bottom Navigation Dock */}
      <nav className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-md sm:w-auto">
        <div className="glass-dark rounded-full px-2 sm:px-3 py-2 flex items-center justify-around sm:justify-center gap-1 sm:gap-3 shadow-2xl border border-white/25">
          <button
            type="button"
            onClick={() => setView('overview')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-medium transition cursor-pointer ${
              view === 'overview' ? 'bg-white/20 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => setView('ledger')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-medium transition cursor-pointer ${
              view === 'ledger' ? 'bg-white/20 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <ReceiptText className="w-4 h-4" />
            <span>Ledger</span>
          </button>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            aria-label="Add Expense Entry"
            className="w-12 h-12 sm:w-12 sm:h-12 -my-1.5 rounded-full bg-[#6D4AFF] hover:bg-[#5b38e6] active:scale-95 text-white flex items-center justify-center shadow-[0_8px_24px_rgba(109,74,255,0.6)] border border-white/30 transition cursor-pointer shrink-0"
          >
            <Plus className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => setView('analytics')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-medium transition cursor-pointer ${
              view === 'analytics' ? 'bg-white/20 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Stats</span>
          </button>

          <button
            type="button"
            onClick={() => setView('admin')}
            className={`relative px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-medium transition cursor-pointer ${
              view === 'admin' ? 'bg-white/20 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Roles</span>
            {pendingCount > 0 && (
              <span className="absolute top-0 right-0.5 sm:-top-0.5 sm:-right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#D838E8] text-white text-[10px] font-bold flex items-center justify-center">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </nav>

      <EntryFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        theme={theme}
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
