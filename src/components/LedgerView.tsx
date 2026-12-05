import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  Filter,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { EXPENSE_CATEGORIES, formatINR, getCategoryMeta } from '../constants';
import {
  buildPasteRowsTsv,
  computeMonthLedger,
  downloadAllMonthsExcel,
  downloadMonthExcel,
} from '../excelExport';
import { MonthLedger, UserRole } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface Props {
  role: UserRole;
  currentUser: string;
  month: MonthLedger;
  allMonths: Record<string, MonthLedger>;
  paidByList: string[];
  onOpenAdd: () => void;
  onApproveEntry: (id: string) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
}

export const LedgerView: React.FC<Props> = ({
  role,
  currentUser,
  month,
  allMonths,
  paidByList,
  onOpenAdd,
  onApproveEntry,
  onDeleteEntry,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [paidByFilter, setPaidByFilter] = useState('ALL');
  const [billFilter, setBillFilter] = useState<'all' | 'yes' | 'no' | 'missing_req'>('all');
  const [copied, setCopied] = useState(false);

  const computed = useMemo(() => computeMonthLedger(month), [month]);

  const reqBillSet = useMemo(
    () =>
      new Set(
        EXPENSE_CATEGORIES.filter((h) => h.billRequired === 'Yes').map((h) => h.name.toLowerCase()),
      ),
    [],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...computed.rows].reverse().filter((tx) => {
      if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) return false;
      if (paidByFilter !== 'ALL' && tx.paidBy !== paidByFilter) return false;
      if (billFilter === 'yes' && !tx.bill) return false;
      if (billFilter === 'no' && tx.bill) return false;
      if (billFilter === 'missing_req' && (tx.bill || !reqBillSet.has(tx.category.toLowerCase()))) return false;
      if (q) {
        const hay = `${tx.date} ${tx.category} ${tx.paidBy} ${tx.comments} ${tx.billsAttachment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [computed.rows, search, categoryFilter, paidByFilter, billFilter, reqBillSet]);

  const filteredTotal = filtered.reduce((s, t) => s + t.amount, 0);

  const handleCopyForSheets = async () => {
    const tsv = buildPasteRowsTsv(month);
    if (!tsv) return;
    await navigator.clipboard.writeText(tsv);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const exportCsv = () => {
    const headers = [
      'Date',
      'Detail of the Expense',
      'Amount',
      'Bill - Yes/No',
      'Avail Balance',
      'Paid By',
      'Bills Attachment',
      'Comments',
    ];
    const rows = [...computed.rows].map((t) => [
      t.date,
      t.category,
      t.amount,
      t.bill ? 'TRUE' : 'FALSE',
      t.availBalance,
      t.paidBy,
      t.billsAttachment,
      t.comments,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${month.title.replace(/\s+/g, '_')}_ledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="glass-dark rounded-[30px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-medium text-white">Ledger • {month.title}</h2>
            <p className="text-xs text-white/70 mt-0.5">
              Showing {filtered.length} approved entries • Filtered Total:{' '}
              <strong className="text-white">{formatINR(filteredTotal)}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadMonthExcel(month)}
              className="px-3.5 py-2 rounded-full bg-emerald-500/80 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow transition cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Download {month.title}.xlsx
            </button>
            <button
              type="button"
              onClick={() => downloadAllMonthsExcel(allMonths)}
              className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              All Months .xlsx
            </button>
            <button
              type="button"
              onClick={handleCopyForSheets}
              className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied Rows!' : 'Copy for Sheets'}
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="px-3 py-2 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-xs font-medium transition cursor-pointer"
            >
              CSV
            </button>
            <button
              type="button"
              onClick={onOpenAdd}
              className="px-4 py-2 rounded-full bg-[#6D4AFF] hover:bg-[#5c3be6] text-xs font-semibold flex items-center gap-1.5 shadow-lg transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Entry
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="flex items-center gap-2 bg-white/12 border border-white/20 rounded-2xl px-3.5 py-2">
            <Search className="w-4 h-4 text-white/60 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search comments, devotee, date..."
              className="w-full bg-transparent text-xs text-white placeholder-white/50 focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-white/12 border border-white/20 rounded-2xl px-3.5 py-2 text-xs text-white focus:outline-none cursor-pointer"
          >
            <option value="ALL" className="bg-slate-900">All Expense Heads</option>
            {EXPENSE_CATEGORIES.map((h) => (
              <option key={h.name} value={h.name} className="bg-slate-900">
                {h.name}
              </option>
            ))}
          </select>

          <select
            value={paidByFilter}
            onChange={(e) => setPaidByFilter(e.target.value)}
            className="bg-white/12 border border-white/20 rounded-2xl px-3.5 py-2 text-xs text-white focus:outline-none cursor-pointer"
          >
            <option value="ALL" className="bg-slate-900">All Devotees (Paid By)</option>
            {paidByList.map((p) => (
              <option key={p} value={p} className="bg-slate-900">
                {p}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 bg-white/12 border border-white/20 rounded-2xl px-3.5 py-2">
            <Filter className="w-3.5 h-3.5 text-white/60 shrink-0" />
            <select
              value={billFilter}
              onChange={(e) => setBillFilter(e.target.value as any)}
              className="w-full bg-transparent text-xs text-white focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-slate-900">All Bill Statuses</option>
              <option value="yes" className="bg-slate-900">Bill Submitted (TRUE)</option>
              <option value="no" className="bg-slate-900">No Bill (FALSE)</option>
              <option value="missing_req" className="bg-slate-900">Missing Required Bill</option>
            </select>
          </div>
        </div>

        {/* Pending Queue Banner */}
        {computed.pendingEntries.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-purple-200">
              Pending Approval on {month.title}
            </p>
            {computed.pendingEntries.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-[#6D4AFF]/20 border border-purple-300/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-purple-200 shrink-0" />
                  <div>
                    <span className="font-semibold text-white">
                      {item.category} • {formatINR(item.amount)}
                    </span>
                    <span className="text-white/75 ml-2">
                      {item.date} • Paid by {item.paidBy}
                      {item.comments ? ` • "${item.comments}"` : ''}
                    </span>
                  </div>
                </div>
                {role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => onApproveEntry(item.id)}
                    className="px-3 py-1 rounded-full bg-emerald-500/80 hover:bg-emerald-500 text-white font-semibold transition cursor-pointer"
                  >
                    Approve Entry
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/15 text-[11px] uppercase tracking-wider text-white/65">
                <th className="py-3 pr-3 font-medium">Row</th>
                <th className="py-3 pr-3 font-medium">Date</th>
                <th className="py-3 pr-3 font-medium">Detail of the Expense</th>
                <th className="py-3 pr-3 font-medium text-right">Amount</th>
                <th className="py-3 px-3 font-medium text-center">Bill</th>
                <th className="py-3 pr-3 font-medium text-right">Avail Balance</th>
                <th className="py-3 pr-3 font-medium">Paid By</th>
                <th className="py-3 pr-3 font-medium">Comments / Attachment</th>
                {role === 'admin' && <th className="py-3 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={role === 'admin' ? 9 : 8} className="py-10 text-center text-white/65">
                    No entries recorded yet for {month.title}.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const meta = getCategoryMeta(tx.category);
                  const missingReq = !tx.bill && reqBillSet.has(tx.category.toLowerCase());
                  const isMine = tx.paidBy.toLowerCase() === currentUser.toLowerCase();
                  return (
                    <tr key={tx.id} className={`hover:bg-white/8 transition ${isMine ? 'bg-white/[0.03]' : ''}`}>
                      <td className="py-3 pr-3 text-white/50 font-mono text-xs">#{tx.rowNumber}</td>
                      <td className="py-3 pr-3 whitespace-nowrap text-white/90">{tx.date}</td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                            <CategoryIcon iconKey={meta.iconKey} className="w-3.5 h-3.5" />
                          </span>
                          <span className="font-medium text-white">{tx.category}</span>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-right font-semibold text-white whitespace-nowrap">
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {tx.bill ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-emerald-400/20 text-emerald-100 border border-emerald-300/30">
                            <FileCheck2 className="w-3 h-3" /> Yes
                          </span>
                        ) : missingReq ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-amber-400/20 text-amber-100 border border-amber-300/30">
                            <AlertCircle className="w-3 h-3" /> Missing
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-white/10 text-white/70">
                            No
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-3 pr-3 text-right font-mono text-xs whitespace-nowrap ${
                          tx.availBalance < 0 ? 'text-rose-200' : 'text-emerald-200'
                        }`}
                      >
                        {formatINR(tx.availBalance)}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-full bg-white/12 border border-white/15 text-xs">
                          {tx.paidBy || '—'}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-white/75 max-w-[260px]">
                        <div className="flex items-center gap-2 flex-wrap">
                          {tx.comments && <span className="truncate">{tx.comments}</span>}
                          {tx.billsAttachment &&
                            (tx.billsAttachment.startsWith('http') ? (
                              <a
                                href={tx.billsAttachment}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-400/25 text-purple-100 text-[11px] hover:bg-purple-400/40"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Receipt
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-white/12 text-[11px]">
                                {tx.billsAttachment}
                              </span>
                            ))}
                          {!tx.comments && !tx.billsAttachment && <span className="text-white/35">—</span>}
                        </div>
                      </td>
                      {role === 'admin' && (
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(tx.id)}
                            title="Delete entry"
                            className="p-1.5 rounded-full bg-white/10 hover:bg-rose-500/60 text-white/75 hover:text-white transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
