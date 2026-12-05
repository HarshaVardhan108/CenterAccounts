import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  FolderPlus,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react';
import { formatINR } from '../constants';
import { AuditLogItem, ParsedSheetData, QueuedEntry, UserRole } from '../types';

interface Props {
  role: UserRole;
  currentUser: string;
  paidByList: string[];
  activeTab: string;
  sheetData: ParsedSheetData | null;
  queue: QueuedEntry[];
  auditLog: AuditLogItem[];
  directUserSync: boolean;
  onUnlockAdmin: (pin: string) => Promise<boolean>;
  onSwitchToUser: (devoteeName: string) => void;
  onApproveEntry: (id: string) => Promise<void>;
  onRejectEntry: (id: string, reason: string) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onToggleDirectSync: (val: boolean) => Promise<void>;
  onAddPaidBy: (name: string) => Promise<void>;
  onCreateMonthTab: (payload: {
    title: string;
    openingBalance: number;
    advanceReceived: number;
    reserveFund: number;
  }) => Promise<void>;
  onUpdateFunds: (payload: {
    advanceReceived: number;
    reserveFund: number;
    openingBalance: number;
  }) => Promise<void>;
}

export const AdminConsoleView: React.FC<Props> = ({
  role,
  currentUser,
  paidByList,
  activeTab,
  sheetData,
  queue,
  auditLog,
  directUserSync,
  onUnlockAdmin,
  onSwitchToUser,
  onApproveEntry,
  onRejectEntry,
  onDeleteEntry,
  onToggleDirectSync,
  onAddPaidBy,
  onCreateMonthTab,
  onUpdateFunds,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newDevotee, setNewDevotee] = useState('');
  const [newTabTitle, setNewTabTitle] = useState('Dec 2026');
  const [newTabOpening, setNewTabOpening] = useState('0');
  const [newTabAdvance, setNewTabAdvance] = useState('0');
  const [tabMsg, setTabMsg] = useState<string | null>(null);
  const [advInput, setAdvInput] = useState(String(sheetData?.advanceReceived ?? 0));
  const [resInput, setResInput] = useState(String(sheetData?.reserveFund ?? 0));
  const [openInput, setOpenInput] = useState(String(sheetData?.openingBalance ?? 0));
  const [fundsMsg, setFundsMsg] = useState<string | null>(null);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const ok = await onUnlockAdmin(pinInput);
    if (!ok) setPinError('Incorrect Admin PIN (default PIN is 1080)');
    else setPinInput('');
  };

  const handleAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTab = async (e: React.FormEvent) => {
    e.preventDefault();
    setTabMsg(null);
    try {
      await onCreateMonthTab({
        title: newTabTitle,
        openingBalance: Number(newTabOpening) || 0,
        advanceReceived: Number(newTabAdvance) || 0,
        reserveFund: 0,
      });
      setTabMsg(`Created monthly tab "${newTabTitle}" with all 17 Expense Head formulas!`);
    } catch (err: any) {
      setTabMsg(err?.message || 'Could not create tab');
    }
  };

  const handleSaveFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    setFundsMsg(null);
    try {
      await onUpdateFunds({
        advanceReceived: Number(advInput) || 0,
        reserveFund: Number(resInput) || 0,
        openingBalance: Number(openInput) || 0,
      });
      setFundsMsg(`Saved funds on "${activeTab}"`);
    } catch (err: any) {
      setFundsMsg(err?.message || 'Could not update funds');
    }
  };

  return (
    <div className="space-y-5">
      {/* Role & Identity Switcher Card */}
      <div className="glass-dark rounded-[28px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#6D4AFF]/30 border border-white/25 flex items-center justify-center">
              {role === 'admin' ? <ShieldCheck className="w-5 h-5 text-purple-200" /> : <UserCog className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-lg font-medium text-white">
                Role Access • {role === 'admin' ? 'Admin (Treasurer)' : `User (${currentUser})`}
              </h2>
              <p className="text-xs text-white/65">
                {role === 'admin'
                  ? 'Full control: approve user entries, edit opening funds, create monthly tabs, sync to Google Sheets.'
                  : 'User mode: submit expenses under your name. Unlock Admin (PIN: 1080) to review & manage sheet tabs.'}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Switch User Devotee Profile */}
          <div className="rounded-2xl bg-white/8 border border-white/15 p-4 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/75">
              Act as User (Devotee)
            </p>
            <div className="flex gap-2">
              <select
                value={currentUser}
                onChange={(e) => onSwitchToUser(e.target.value)}
                className="flex-1 bg-white/15 border border-white/25 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
              >
                {paidByList.map((p) => (
                  <option key={p} value={p} className="bg-slate-900">
                    {p}
                  </option>
                ))}
              </select>
              {role === 'admin' && (
                <button
                  type="button"
                  onClick={() => onSwitchToUser(currentUser)}
                  className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-medium cursor-pointer"
                >
                  Switch to User View
                </button>
              )}
            </div>
          </div>

          {/* Unlock Admin Mode */}
          {role === 'user' ? (
            <form onSubmit={handlePinSubmit} className="rounded-2xl bg-[#6D4AFF]/20 border border-purple-300/30 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-purple-100">
                  Unlock Admin Mode
                </p>
                <span className="text-[11px] text-white/70">Default PIN: 1080</span>
              </div>
              <div className="flex gap-2">
                <div className="flex-1 flex items-center gap-2 bg-white/15 border border-white/25 rounded-xl px-3 py-2">
                  <KeyRound className="w-3.5 h-3.5 text-white/70" />
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Enter Admin PIN..."
                    className="w-full bg-transparent text-xs text-white placeholder-white/50 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#6D4AFF] hover:bg-[#5b38e6] text-xs font-semibold cursor-pointer"
                >
                  Unlock
                </button>
              </div>
              {pinError && <p className="text-xs text-rose-200">{pinError}</p>}
            </form>
          ) : (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-300/30 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
                  User Direct Sync Policy
                </p>
                <p className="text-xs text-white/75 mt-0.5">
                  {directUserSync
                    ? 'Users can write directly to Google Sheet.'
                    : 'User entries wait for Admin approval before sheet sync.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleDirectSync(!directUserSync)}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                  directUserSync ? 'bg-emerald-500 text-white' : 'bg-white/18 text-white'
                }`}
              >
                {directUserSync ? 'Direct: ON' : 'Approval: ON'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Submission / Approval Queue */}
      <div className="glass-dark rounded-[28px] p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-medium text-white">
              {role === 'admin' ? 'Approval & Sheet Sync Queue' : 'My Submitted Entries'}
            </h3>
            <p className="text-xs text-white/65 mt-0.5">
              Track pending approvals, synced sheet row numbers, or retry syncs
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-medium">
            {queue.length} Total
          </span>
        </div>

        <div className="mt-4 space-y-2.5">
          {queue.length === 0 ? (
            <div className="py-8 text-center text-xs text-white/60">
              No queued entries yet. Tap the purple <strong>+</strong> button to create one!
            </div>
          ) : (
            queue
              .filter((q) => role === 'admin' || q.paidBy === currentUser || q.submittedBy === currentUser)
              .map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-white/8 border border-white/15 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-white">{entry.category}</span>
                      <span className="font-semibold text-purple-200">{formatINR(entry.amount)}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white/12 text-[10px]">
                        {entry.tabTitle}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                          entry.status === 'synced'
                            ? 'bg-emerald-500/25 text-emerald-100'
                            : entry.status === 'rejected'
                              ? 'bg-rose-500/25 text-rose-100'
                              : entry.status === 'sync_failed'
                                ? 'bg-amber-500/25 text-amber-100'
                                : 'bg-purple-500/30 text-purple-100'
                        }`}
                      >
                        {entry.status}
                        {entry.sheetRowNumber ? ` • Row #${entry.sheetRowNumber}` : ''}
                      </span>
                    </div>
                    <p className="text-white/70">
                      Date: {entry.date} • Paid By: {entry.paidBy} • Bill: {entry.bill ? 'Yes' : 'No'}
                      {entry.comments ? ` • "${entry.comments}"` : ''}
                    </p>
                    {entry.syncError && (
                      <p className="text-amber-200 text-[11px]">{entry.syncError}</p>
                    )}
                  </div>

                  {role === 'admin' && (
                    <div className="flex items-center gap-2">
                      {entry.status !== 'synced' && entry.status !== 'rejected' && (
                        <button
                          type="button"
                          disabled={busyId === entry.id}
                          onClick={() => handleAction(entry.id, () => onApproveEntry(entry.id))}
                          className="px-3 py-1.5 rounded-full bg-emerald-500/85 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {busyId === entry.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : entry.status === 'sync_failed' ? (
                            <RefreshCw className="w-3.5 h-3.5" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          {entry.status === 'sync_failed' ? 'Retry Sync' : 'Approve & Sync'}
                        </button>
                      )}
                      {entry.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === entry.id}
                          onClick={() =>
                            handleAction(entry.id, () => onRejectEntry(entry.id, 'Rejected by Admin'))
                          }
                          className="px-3 py-1.5 rounded-full bg-rose-500/75 hover:bg-rose-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAction(entry.id, () => onDeleteEntry(entry.id))}
                        className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/75 cursor-pointer"
                        title="Remove from queue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
          )}
        </div>
      </div>

      {/* Admin-Only Tools: Opening Funds, New Monthly Tab, Add Devotee */}
      {role === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form onSubmit={handleSaveFunds} className="glass-dark rounded-[28px] p-5 space-y-3">
            <h3 className="text-base font-medium text-white">
              Update Opening Funds ({activeTab})
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              <label className="block text-xs">
                <span className="text-white/70">Advance Recd</span>
                <input
                  type="number"
                  value={advInput}
                  onChange={(e) => setAdvInput(e.target.value)}
                  className="mt-1 w-full bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-white focus:outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="text-white/70">Reserve Fund</span>
                <input
                  type="number"
                  value={resInput}
                  onChange={(e) => setResInput(e.target.value)}
                  className="mt-1 w-full bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-white focus:outline-none"
                />
              </label>
              <label className="block text-xs">
                <span className="text-white/70">Opening Bal</span>
                <input
                  type="number"
                  value={openInput}
                  onChange={(e) => setOpenInput(e.target.value)}
                  className="mt-1 w-full bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-white focus:outline-none"
                />
              </label>
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-[#6D4AFF] hover:bg-[#5c3be6] text-xs font-semibold cursor-pointer"
            >
              Sync Opening Funds to Sheet
            </button>
            {fundsMsg && <p className="text-xs text-purple-200">{fundsMsg}</p>}
          </form>

          <div className="space-y-4">
            <form onSubmit={handleCreateTab} className="glass-dark rounded-[28px] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-purple-300" />
                <h3 className="text-base font-medium text-white">Create New Monthly Sheet Tab</h3>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newTabTitle}
                  onChange={(e) => setNewTabTitle(e.target.value)}
                  placeholder="Dec 2026"
                  className="bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="number"
                  value={newTabAdvance}
                  onChange={(e) => setNewTabAdvance(e.target.value)}
                  placeholder="Advance ₹"
                  className="bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="number"
                  value={newTabOpening}
                  onChange={(e) => setNewTabOpening(e.target.value)}
                  placeholder="Opening ₹"
                  className="bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-white/20 hover:bg-white/30 text-xs font-semibold cursor-pointer"
              >
                Create Tab from Master Template
              </button>
              {tabMsg && <p className="text-xs text-emerald-200">{tabMsg}</p>}
            </form>

            <div className="glass-dark rounded-[28px] p-5 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-white/75 shrink-0" />
              <input
                type="text"
                value={newDevotee}
                onChange={(e) => setNewDevotee(e.target.value)}
                placeholder="Add custom Paid By devotee name..."
                className="flex-1 bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-xs text-white placeholder-white/50 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (newDevotee.trim()) {
                    onAddPaidBy(newDevotee.trim());
                    setNewDevotee('');
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-[#6D4AFF] text-xs font-semibold cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recent Audit Log */}
      {auditLog.length > 0 && (
        <div className="glass-dark rounded-[28px] p-5">
          <h3 className="text-sm font-medium text-white mb-3">Recent Activity Log</h3>
          <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
            {auditLog.slice(0, 12).map((log) => (
              <div key={log.id} className="flex items-center justify-between text-white/75 py-1 border-b border-white/8">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-purple-300 shrink-0" />
                  <strong className="text-white">{log.action}</strong> — {log.details}
                </span>
                <span className="text-white/50 shrink-0 ml-2">
                  {log.actor} ({log.role})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
