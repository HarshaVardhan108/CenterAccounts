import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ExternalLink,
  Home,
  Loader2,
  Plus,
  ReceiptText,
  RefreshCw,
  Shield,
  User,
} from 'lucide-react';
import { api } from './api';
import { AdminConsoleView } from './components/AdminConsoleView';
import { AnalyticsView } from './components/AnalyticsView';
import { EntryFormModal } from './components/EntryFormModal';
import { LedgerView } from './components/LedgerView';
import { OverviewView } from './components/OverviewView';
import { DEFAULT_DEVOTEES, SPREADSHEET_URL } from './constants';
import { AuditLogItem, NavView, ParsedSheetData, QueuedEntry, SheetTabMeta, UserRole } from './types';

const FEATURED_TABS = ['June 25', 'Nov 2026', 'Oct 2026', 'Sep 2026', 'July 2026'];

export function App() {
  const [role, setRole] = useState<UserRole>('user');
  const [currentUser, setCurrentUser] = useState<string>('Harsha Pr');
  const [view, setView] = useState<NavView>('overview');
  const [addOpen, setAddOpen] = useState(false);

  const [tabs, setTabs] = useState<SheetTabMeta[]>([]);
  const [activeTab, setActiveTab] = useState<string>('June 25');
  const [sheetData, setSheetData] = useState<ParsedSheetData | null>(null);
  const [loadingSheet, setLoadingSheet] = useState(true);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const [queue, setQueue] = useState<QueuedEntry[]>([]);
  const [auditLog, setAuditLog] = useState<AuditLogItem[]>([]);
  const [directUserSync, setDirectUserSync] = useState(false);
  const [customPaidBy, setCustomPaidBy] = useState<string[]>([]);

  const loadStore = useCallback(async () => {
    try {
      const store = await api.getStore();
      setQueue(store.queue);
      setAuditLog(store.auditLog);
      setDirectUserSync(store.settings.directUserSync);
      setCustomPaidBy(store.settings.customPaidBy);
    } catch {
      // Backend might be initializing
    }
  }, []);

  const loadTabsAndActiveSheet = useCallback(
    async (tabToLoad: string, refresh = false) => {
      setLoadingSheet(true);
      setSheetError(null);
      try {
        const [{ tabs: fetchedTabs }, parsed] = await Promise.all([
          api.listSheets(refresh),
          api.readSheet(tabToLoad, refresh),
        ]);
        setTabs(fetchedTabs);
        setSheetData(parsed);
      } catch (err: any) {
        setSheetError(err?.message || 'Failed to load Google Sheet');
      } finally {
        setLoadingSheet(false);
      }
    },
    [],
  );

  useEffect(() => {
    loadTabsAndActiveSheet(activeTab);
    loadStore();
  }, [activeTab, loadTabsAndActiveSheet, loadStore]);

  const paidByList = useMemo(() => {
    const merged = new Set<string>([
      ...DEFAULT_DEVOTEES,
      ...(sheetData?.paidByOptions || []),
      ...customPaidBy,
    ]);
    return Array.from(merged);
  }, [sheetData, customPaidBy]);

  const chipTabs = useMemo(() => {
    if (tabs.length === 0) return FEATURED_TABS;
    const available = new Set(tabs.map((t) => t.title));
    const chips = FEATURED_TABS.filter((t) => available.has(t));
    if (!chips.includes(activeTab)) chips.unshift(activeTab);
    return chips.slice(0, 5);
  }, [tabs, activeTab]);

  const handleSubmitExpense = async (payload: {
    tabTitle: string;
    date: string;
    category: string;
    amount: number;
    bill: boolean;
    paidBy: string;
    billsAttachment: string;
    comments: string;
    syncImmediately: boolean;
  }) => {
    const { entry } = await api.submitEntry({
      ...payload,
      submittedBy: role === 'admin' ? 'Admin' : currentUser,
      submittedRole: role,
    });
    await loadStore();
    if (entry.status === 'synced') {
      await loadTabsAndActiveSheet(activeTab, true);
    }
    return entry;
  };

  const handleApproveEntry = async (id: string) => {
    await api.approveEntry(id, 'Admin', true);
    await Promise.all([loadStore(), loadTabsAndActiveSheet(activeTab, true)]);
  };

  const handleRejectEntry = async (id: string, reason: string) => {
    await api.rejectEntry(id, 'Admin', reason);
    await loadStore();
  };

  const handleDeleteEntry = async (id: string) => {
    await api.deleteEntry(id);
    await loadStore();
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
    await api.updateFunds(activeTab, { ...payload, actor: 'Admin' });
    await Promise.all([loadStore(), loadTabsAndActiveSheet(activeTab, true)]);
  };

  const handleCreateMonthTab = async (payload: {
    title: string;
    openingBalance: number;
    advanceReceived: number;
    reserveFund: number;
  }) => {
    const res = await api.createTab({ ...payload, actor: 'Admin' });
    await loadStore();
    setActiveTab(res.title);
    await loadTabsAndActiveSheet(res.title, true);
  };

  const pendingCount = queue.filter((q) => q.status === 'pending' || q.status === 'sync_failed').length;

  return (
    <div className="dribbble-canvas pb-28">
      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Top Greeting & Role Bar (Dribbble Left Screen Header) */}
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
            {/* Quick Role Pill Switch */}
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

            <button
              type="button"
              onClick={() => loadTabsAndActiveSheet(activeTab, true)}
              disabled={loadingSheet}
              title="Refresh from Google Sheets"
              className="p-2 rounded-full bg-white/18 hover:bg-white/28 border border-white/25 text-white transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loadingSheet ? 'animate-spin' : ''}`} />
            </button>

            <a
              href={SPREADSHEET_URL}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 rounded-full bg-white/18 hover:bg-white/28 border border-white/25 text-xs font-medium text-white flex items-center gap-1.5 transition"
            >
              Google Sheet
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </header>

        {/* Pill Tab Switcher Chips (Dribbble 3911 / 4523 Account Chips) */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {chipTabs.map((tabName) => {
            const active = tabName === activeTab;
            return (
              <button
                key={tabName}
                type="button"
                onClick={() => setActiveTab(tabName)}
                className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-white/30 border border-white/60 text-white shadow-md'
                    : 'bg-white/12 border border-white/20 text-white/75 hover:bg-white/20 hover:text-white'
                }`}
              >
                {tabName}
              </button>
            );
          })}

          {tabs.length > 0 && (
            <select
              value={activeTab}
              onChange={(e) => setActiveTab(e.target.value)}
              aria-label="Select any spreadsheet tab"
              className="px-3.5 py-1.5 rounded-full bg-white/14 border border-white/25 text-xs text-white focus:outline-none cursor-pointer"
            >
              {tabs.map((t) => (
                <option key={t.id} value={t.title} className="bg-slate-900">
                  All Tabs: {t.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {sheetError && (
          <div className="rounded-2xl bg-rose-500/30 border border-rose-200/40 px-4 py-3 text-xs text-white flex items-center justify-between gap-2">
            <span>Google Sheets sync error: {sheetError}</span>
            <button
              type="button"
              onClick={() => loadTabsAndActiveSheet(activeTab, true)}
              className="px-3 py-1 rounded-full bg-white/20 font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {loadingSheet && !sheetData ? (
          <div className="glass-dark rounded-[30px] py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-purple-200" />
            <p className="text-sm text-white/80">Connecting to "{activeTab}" on Google Sheets...</p>
          </div>
        ) : (
          <>
            {view === 'overview' && (
              <OverviewView
                role={role}
                currentUser={currentUser}
                sheetData={sheetData}
                queue={queue}
                onOpenAdd={() => setAddOpen(true)}
                onGoToLedger={() => setView('ledger')}
                onGoToAdmin={() => setView('admin')}
                onGoToAnalytics={() => setView('analytics')}
              />
            )}

            {view === 'ledger' && (
              <LedgerView
                role={role}
                currentUser={currentUser}
                sheetData={sheetData}
                queue={queue}
                paidByList={paidByList}
                onOpenAdd={() => setAddOpen(true)}
                onApproveEntry={handleApproveEntry}
              />
            )}

            {view === 'analytics' && <AnalyticsView sheetData={sheetData} />}

            {view === 'admin' && (
              <AdminConsoleView
                role={role}
                currentUser={currentUser}
                paidByList={paidByList}
                activeTab={activeTab}
                sheetData={sheetData}
                queue={queue}
                auditLog={auditLog}
                directUserSync={directUserSync}
                onUnlockAdmin={handleUnlockAdmin}
                onSwitchToUser={(name) => {
                  setCurrentUser(name);
                  setRole('user');
                }}
                onApproveEntry={handleApproveEntry}
                onRejectEntry={handleRejectEntry}
                onDeleteEntry={handleDeleteEntry}
                onToggleDirectSync={async (val) => {
                  await api.updateSettings({ directUserSync: val });
                  await loadStore();
                }}
                onAddPaidBy={async (name) => {
                  await api.updateSettings({ newPaidBy: name });
                  await loadStore();
                }}
                onCreateMonthTab={handleCreateMonthTab}
                onUpdateFunds={handleUpdateFunds}
              />
            )}
          </>
        )}
      </div>

      {/* Floating Bottom Glass Pill Dock (Dribbble Signature 5-Item Navigation) */}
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

          {/* Elevated Royal Purple Center FAB */}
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

      {/* Dribbble Electric Violet Quick Expense Entry Modal */}
      <EntryFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        role={role}
        currentUser={currentUser}
        activeTab={activeTab}
        sheetData={sheetData}
        paidByList={paidByList}
        directUserSync={directUserSync}
        onSubmitExpense={handleSubmitExpense}
        onUpdateFunds={handleUpdateFunds}
      />
    </div>
  );
}

export default App;
