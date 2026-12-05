import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  FolderPlus,
  HandCoins,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  Upload,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react';
import { formatINR } from '../constants';
import { computeMonthLedger } from '../excelExport';
import { AuditLogItem, MonthLedger, UserRole } from '../types';

interface Props {
  role: UserRole;
  currentUser: string;
  paidByList: string[];
  month: MonthLedger;
  auditLog: AuditLogItem[];
  directUserApprove: boolean;
  onUnlockAdmin: (pin: string) => Promise<boolean>;
  onSwitchToUser: (devoteeName: string) => void;
  onApproveEntry: (id: string) => Promise<void>;
  onRejectEntry: (id: string, reason: string) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onToggleDirectApprove: (val: boolean) => Promise<void>;
  onAddPaidBy: (name: string) => Promise<void>;
  onCreateMonth: (payload: {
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
  onAddAdvance: (person: string, amount: number) => Promise<void>;
  onDeleteAdvance: (id: string) => Promise<void>;
  onImportTsv: (rawText: string) => Promise<number>;
}

export const AdminConsoleView: React.FC<Props> = ({
  role,
  currentUser,
  paidByList,
  month,
  auditLog,
  directUserApprove,
  onUnlockAdmin,
  onSwitchToUser,
  onApproveEntry,
  onRejectEntry,
  onDeleteEntry,
  onToggleDirectApprove,
  onAddPaidBy,
  onCreateMonth,
  onUpdateFunds,
  onAddAdvance,
  onDeleteAdvance,
  onImportTsv,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newDevotee, setNewDevotee] = useState('');

  const computed = computeMonthLedger(month);

  const [newMonthTitle, setNewMonthTitle] = useState('Jan 2027');
  const [carryOver, setCarryOver] = useState(true);
  const [newMonthAdvance, setNewMonthAdvance] = useState('0');
  const [newMonthOpening, setNewMonthOpening] = useState(String(computed.currentBalance));
  const [monthMsg, setMonthMsg] = useState<string | null>(null);

  const [advInput, setAdvInput] = useState(String(month.advanceReceived));
  const [resInput, setResInput] = useState(String(month.reserveFund));
  const [openInput, setOpenInput] = useState(String(month.openingBalance));
  const [fundsMsg, setFundsMsg] = useState<string | null>(null);

  const [advPerson, setAdvPerson] = useState(paidByList[0] || 'Sai Krishna pr');
  const [advAmount, setAdvAmount] = useState('');

  const [pasteText, setPasteText] = useState('');
  const [importMsg, setImportMsg] = useState<string | null>(null);

  useEffect(() => {
    setAdvInput(String(month.advanceReceived));
    setResInput(String(month.reserveFund));
    setOpenInput(String(month.openingBalance));
    if (carryOver) setNewMonthOpening(String(computed.currentBalance));
  }, [month, carryOver, computed.currentBalance]);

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

  const handleCreateMonth = async (e: React.FormEvent) => {
    e.preventDefault();
    setMonthMsg(null);
    try {
      await onCreateMonth({
        title: newMonthTitle,
        openingBalance: carryOver ? computed.currentBalance : Number(newMonthOpening) || 0,
        advanceReceived: Number(newMonthAdvance) || 0,
        reserveFund: 0,
      });
      setMonthMsg(`Created "${newMonthTitle}"!`);
    } catch (err: any) {
      setMonthMsg(err?.message || 'Could not create month');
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
      setFundsMsg(`Saved funds for "${month.title}"`);
    } catch (err: any) {
      setFundsMsg(err?.message || 'Could not update funds');
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportMsg(null);
    try {
      const added = await onImportTsv(pasteText);
      setImportMsg(`Imported ${added} entries into "${month.title}"!`);
      setPasteText('');
    } catch (err: any) {
      setImportMsg(err?.message || 'Import failed');
    }
  };

  const visibleEntries = month.entries.filter(
    (q) => role === 'admin' || q.paidBy === currentUser || q.submittedBy === currentUser,
  );

  return (
    <div className="space-y-5">
      {/* Role & Identity Switcher */}
      <div className="glass-dark rounded-[28px] p-5 sm:p-6">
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
                ? 'Full control: approve user entries, edit opening funds, track advances, and create monthly sheets for Excel download.'
                : 'User mode: submit expenses under your name. Unlock Admin (PIN: 1080) to approve & manage months.'}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white/8 border border-white/15 p-4 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/75">
              Act as User (Devotee)
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={currentUser}
                onChange={(e) => onSwitchToUser(e.target.value)}
                className="flex-1 bg-white/15 border border-white/25 rounded-xl px-3 py-2.5 text-sm sm:text-xs text-white focus:outline-none cursor-pointer"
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
                  className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
                >
                  Switch to User View
                </button>
              )}
            </div>
          </div>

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
                  User Entry Policy
                </p>
                <p className="text-xs text-white/75 mt-0.5">
                  {directUserApprove
                    ? 'User entries auto-approve directly into the monthly Excel ledger.'
                    : 'User entries wait for Admin approval before entering Excel export.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleDirectApprove(!directUserApprove)}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                  directUserApprove ? 'bg-emerald-500 text-white' : 'bg-white/18 text-white'
                }`}
              >
                {directUserApprove ? 'Auto: ON' : 'Approval: ON'}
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
              {role === 'admin' ? `Entries & Approval Queue (${month.title})` : `My Submissions (${month.title})`}
            </h3>
            <p className="text-xs text-white/65 mt-0.5">
              Approved entries appear in the Ledger and Excel (.xlsx) download
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-medium">
            {visibleEntries.length} Entries
          </span>
        </div>

        <div className="mt-4 space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
          {visibleEntries.length === 0 ? (
            <div className="py-8 text-center text-xs text-white/60">
              No entries yet in {month.title}. Tap the purple <strong>+</strong> button to add one!
            </div>
          ) : (
            [...visibleEntries].reverse().map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl bg-white/8 border border-white/15 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-white">{entry.category}</span>
                    <span className="font-semibold text-purple-200">{formatINR(entry.amount)}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                        entry.status === 'approved'
                          ? 'bg-emerald-500/25 text-emerald-100'
                          : entry.status === 'rejected'
                            ? 'bg-rose-500/25 text-rose-100'
                            : 'bg-purple-500/30 text-purple-100'
                      }`}
                    >
                      {entry.status}
                    </span>
                  </div>
                  <p className="text-white/70">
                    Date: {entry.date} • Paid By: {entry.paidBy} • Bill: {entry.bill ? 'Yes' : 'No'}
                    {entry.comments ? ` • "${entry.comments}"` : ''}
                  </p>
                </div>

                {role === 'admin' && (
                  <div className="flex items-center gap-2">
                    {entry.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === entry.id}
                        onClick={() => handleAction(entry.id, () => onApproveEntry(entry.id))}
                        className="px-3 py-1.5 rounded-full bg-emerald-500/85 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {busyId === entry.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        Approve
                      </button>
                    )}
                    {entry.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === entry.id}
                        onClick={() => handleAction(entry.id, () => onRejectEntry(entry.id, 'Rejected by Admin'))}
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
                      title="Delete entry"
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

      {/* Admin Tools */}
      {role === 'admin' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form onSubmit={handleSaveFunds} className="glass-dark rounded-[28px] p-5 space-y-3">
              <h3 className="text-base font-medium text-white">Opening Funds ({month.title})</h3>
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
                Save Opening Funds
              </button>
              {fundsMsg && <p className="text-xs text-purple-200">{fundsMsg}</p>}
            </form>

            <form onSubmit={handleCreateMonth} className="glass-dark rounded-[28px] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FolderPlus className="w-4 h-4 text-purple-300" />
                  <h3 className="text-base font-medium text-white">Create New Month Ledger</h3>
                </div>
                <label className="flex items-center gap-1.5 text-xs text-white/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={carryOver}
                    onChange={(e) => setCarryOver(e.target.checked)}
                    className="accent-[#6D4AFF]"
                  />
                  Carry closing bal ({formatINR(computed.currentBalance)})
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newMonthTitle}
                  onChange={(e) => setNewMonthTitle(e.target.value)}
                  placeholder="Jan 2027"
                  className="bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="number"
                  value={newMonthAdvance}
                  onChange={(e) => setNewMonthAdvance(e.target.value)}
                  placeholder="Advance ₹"
                  className="bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                />
                <input
                  type="number"
                  disabled={carryOver}
                  value={carryOver ? computed.currentBalance : newMonthOpening}
                  onChange={(e) => setNewMonthOpening(e.target.value)}
                  placeholder="Opening ₹"
                  className="bg-white/15 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none disabled:opacity-60"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-white/20 hover:bg-white/30 text-xs font-semibold cursor-pointer"
              >
                Create Monthly Sheet
              </button>
              {monthMsg && <p className="text-xs text-emerald-200">{monthMsg}</p>}
            </form>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Advances Given To */}
            <div className="glass-dark rounded-[28px] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <HandCoins className="w-4 h-4 text-purple-300" />
                <h3 className="text-base font-medium text-white">Advances Given To ({month.title})</h3>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={advPerson}
                  onChange={(e) => setAdvPerson(e.target.value)}
                  className="flex-1 bg-white/15 border border-white/20 rounded-xl px-3 py-2.5 text-sm sm:text-xs text-white focus:outline-none cursor-pointer"
                >
                  {paidByList.map((p) => (
                    <option key={p} value={p} className="bg-slate-900">
                      {p}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    value={advAmount}
                    onChange={(e) => setAdvAmount(e.target.value)}
                    placeholder="Amount ₹"
                    className="flex-1 sm:w-28 bg-white/15 border border-white/20 rounded-xl px-3 py-2.5 text-sm sm:text-xs text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const num = Number(advAmount);
                      if (num > 0) {
                        onAddAdvance(advPerson, num);
                        setAdvAmount('');
                      }
                    }}
                    className="px-4 py-2.5 rounded-xl bg-[#6D4AFF] text-xs font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
              {month.advancesGiven.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  {month.advancesGiven.map((a) => (
                    <div key={a.id} className="flex items-center justify-between bg-white/8 rounded-xl px-3 py-2">
                      <span>{a.person}</span>
                      <div className="flex items-center gap-2">
                        <strong>{formatINR(a.amount)}</strong>
                        <button
                          type="button"
                          onClick={() => onDeleteAdvance(a.id)}
                          className="text-white/60 hover:text-rose-200 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add Custom Devotee + Paste Import from Sheets */}
            <div className="space-y-4">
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

              <form onSubmit={handleImport} className="glass-dark rounded-[28px] p-5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Upload className="w-4 h-4 text-purple-300" />
                  <h3 className="text-sm font-medium text-white">Paste Rows from Google Sheets / Excel</h3>
                </div>
                <p className="text-[11px] text-white/65">
                  Copy rows directly from Google Sheets (`Date | Detail | Amount | Bill | AvailBal | PaidBy | Attachment | Comments`) and paste here to import into {month.title}.
                </p>
                <textarea
                  rows={3}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="1-Nov	Auto Charges	380	FALSE	-380	Madhav Pr		"
                  className="w-full bg-white/12 border border-white/20 rounded-xl px-3 py-2 text-xs text-white placeholder-white/40 focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-xs font-semibold cursor-pointer"
                  >
                    Import into {month.title}
                  </button>
                  {importMsg && <span className="text-xs text-emerald-200">{importMsg}</span>}
                </div>
              </form>
            </div>
          </div>
        </>
      )}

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
