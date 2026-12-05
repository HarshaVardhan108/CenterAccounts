import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  Wallet,
} from 'lucide-react';
import { formatINR, getCategoryMeta } from '../constants';
import { computeMonthLedger } from '../excelExport';
import { MonthLedger, UserRole } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface Props {
  role: UserRole;
  currentUser: string;
  month: MonthLedger;
  onOpenAdd: () => void;
  onDownloadExcel: () => void;
  onGoToLedger: () => void;
  onGoToAdmin: () => void;
  onGoToAnalytics: () => void;
}

const BAR_COLORS = ['#6D4AFF', '#9D8BF5', '#EAEAF0', '#E879F9', '#38BDF8'];

export const OverviewView: React.FC<Props> = ({
  role,
  currentUser,
  month,
  onOpenAdd,
  onDownloadExcel,
  onGoToLedger,
  onGoToAdmin,
  onGoToAnalytics,
}) => {
  const [filterScope, setFilterScope] = useState<'all' | 'mine' | 'nobill'>('all');

  const computed = useMemo(() => computeMonthLedger(month), [month]);

  const topCategories = useMemo(
    () => [...computed.expenseHeads].filter((h) => h.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 5),
    [computed],
  );

  const missingRequiredBillsCount = useMemo(() => {
    const reqSet = new Set(
      computed.expenseHeads.filter((h) => h.billRequired === 'Yes').map((h) => h.name.toLowerCase()),
    );
    return computed.rows.filter((t) => reqSet.has(t.category.toLowerCase()) && !t.bill).length;
  }, [computed]);

  const recentTransactions = useMemo(() => {
    let list = [...computed.rows].reverse();
    if (filterScope === 'mine') {
      list = list.filter((t) => t.paidBy.toLowerCase() === currentUser.toLowerCase());
    } else if (filterScope === 'nobill') {
      list = list.filter((t) => !t.bill);
    }
    return list.slice(0, 8);
  }, [computed.rows, filterScope, currentUser]);

  const visibleTotal = recentTransactions.reduce((s, t) => s + t.amount, 0);
  const totalTop = topCategories.reduce((s, c) => s + c.amount, 0) || 1;

  return (
    <div className="space-y-5">
      <div className="text-center pt-1 pb-1">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-200 font-semibold">
          {month.title} • Available Balance
        </p>
        <h2 className="mt-1.5 text-4xl sm:text-6xl font-light tracking-tight text-white">
          {formatINR(computed.currentBalance)}
        </h2>
        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-100">
          <span className="px-3 py-1 rounded-full bg-black/25 border border-white/20">
            Total Funds: <strong className="text-white">{formatINR(computed.totalFunds)}</strong>
          </span>
          <span className="px-3 py-1 rounded-full bg-black/25 border border-white/20">
            Advance: <strong className="text-white">{formatINR(month.advanceReceived)}</strong>
          </span>
          <span className="px-3 py-1 rounded-full bg-black/25 border border-white/20">
            Opening: <strong className="text-white">{formatINR(month.openingBalance)}</strong>
          </span>
          {month.reserveFund > 0 && (
            <span className="px-3 py-1 rounded-full bg-black/25 border border-white/20">
              Reserve: <strong className="text-white">{formatINR(month.reserveFund)}</strong>
            </span>
          )}
        </div>
      </div>

      {/* 2-Column Vibrant Gradient Bento Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bento-indigo rounded-[28px] p-5 sm:p-6 flex flex-col justify-between min-h-[168px]">
          <div className="flex items-start justify-between">
            <div className="w-11 h-11 rounded-2xl bg-teal-400/25 border border-white/30 flex items-center justify-center text-teal-100 shadow-inner">
              <Wallet className="w-5 h-5" />
            </div>
            <button
              type="button"
              onClick={onGoToAnalytics}
              className="px-3 py-1 rounded-full text-xs font-medium bg-white/20 hover:bg-white/30 border border-white/25 transition flex items-center gap-1 cursor-pointer"
            >
              Heads Summary
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-4">
            <p className="text-xs text-white/80 font-medium">Total Monthly Expenses</p>
            <div className="mt-0.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl sm:text-3xl font-normal tracking-tight">
                {formatINR(computed.totalSpent)}
              </span>
              <span className="text-[11px] uppercase tracking-wider font-semibold text-white/90">
                ↗ {computed.rows.length} ENTRIES
              </span>
            </div>
            {topCategories[0] && (
              <p className="mt-1.5 text-xs text-white/80">
                Top head: <strong>{topCategories[0].name}</strong> ({formatINR(topCategories[0].amount)})
              </p>
            )}
          </div>
        </div>

        <div className="bento-orchid rounded-[28px] p-5 sm:p-6 flex flex-col justify-between min-h-[168px]">
          <div className="flex items-start justify-between">
            <div className="w-11 h-11 rounded-2xl bg-white/20 border border-white/35 flex items-center justify-center text-white">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-white/20 border border-white/25">
              {role === 'admin'
                ? `${computed.pendingEntries.length} Pending`
                : `${missingRequiredBillsCount} Missing Bills`}
            </span>
          </div>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs text-white/85 font-medium">
                {role === 'admin' && computed.pendingEntries.length > 0
                  ? 'Approval Queue'
                  : 'Monthly Excel Export'}
              </p>
              <p className="mt-0.5 text-xl sm:text-2xl font-normal tracking-tight">
                {role === 'admin' && computed.pendingEntries.length > 0
                  ? `${computed.pendingEntries.length} Awaiting Review`
                  : `${month.title}.xlsx Ready`}
              </p>
              <p className="mt-1 text-xs text-white/80">
                {missingRequiredBillsCount} entries missing required bills
              </p>
            </div>
            <button
              type="button"
              onClick={
                role === 'admin' && computed.pendingEntries.length > 0
                  ? onGoToAdmin
                  : onDownloadExcel
              }
              className="shrink-0 px-5 py-2.5 rounded-full bg-[#5E45DE] hover:bg-[#4f37cb] text-white text-sm font-semibold shadow-lg transition cursor-pointer"
            >
              {role === 'admin' && computed.pendingEntries.length > 0 ? 'Review' : 'Excel'}
            </button>
          </div>
        </div>
      </div>

      {/* Smoky Dark-Tinted Glass Transactions Card */}
      <div className="glass-dark rounded-[30px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-medium text-white">Transactions</h3>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-2xl sm:text-3xl font-light tracking-tight">
                {formatINR(visibleTotal)}
              </span>
              <span className="text-xs text-white/65">
                {filterScope === 'all'
                  ? 'Latest 8 approved entries'
                  : filterScope === 'mine'
                    ? `Filtered: ${currentUser}`
                    : 'No Bill Attached'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={filterScope}
              onChange={(e) => setFilterScope(e.target.value as 'all' | 'mine' | 'nobill')}
              className="px-3.5 py-2 rounded-full bg-white/15 border border-white/25 text-xs font-medium text-white focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-slate-900">All Entries</option>
              <option value="mine" className="bg-slate-900">Paid by {currentUser}</option>
              <option value="nobill" className="bg-slate-900">Missing Bill (FALSE)</option>
            </select>
            <button
              type="button"
              onClick={onGoToLedger}
              className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-medium transition cursor-pointer"
            >
              Full Ledger
            </button>
          </div>
        </div>

        {topCategories.length > 0 && (
          <div className="mt-4">
            <div className="flex items-center gap-1.5 h-3 w-full">
              {topCategories.map((cat, idx) => {
                const pct = Math.max(6, Math.round((cat.amount / totalTop) * 100));
                return (
                  <div
                    key={cat.name}
                    title={`${cat.name}: ${formatINR(cat.amount)}`}
                    style={{ width: `${pct}%`, backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                    className="h-2.5 rounded-full transition-all"
                  />
                );
              })}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-3 text-[11px] text-white/75">
              {topCategories.map((cat, idx) => (
                <span key={cat.name} className="flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                  />
                  {cat.name} ({formatINR(cat.amount)})
                </span>
              ))}
            </div>
          </div>
        )}

        {computed.pendingEntries.length > 0 && (
          <div className="mt-4 rounded-2xl bg-[#6D4AFF]/25 border border-white/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Clock className="w-4 h-4 text-purple-200" />
              <span>
                <strong>{computed.pendingEntries.length}</strong>{' '}
                {computed.pendingEntries.length === 1 ? 'entry is' : 'entries are'} awaiting Admin approval.
              </span>
            </div>
            <button
              type="button"
              onClick={onGoToAdmin}
              className="text-xs font-semibold underline underline-offset-2 hover:text-purple-200 cursor-pointer"
            >
              Open Queue
            </button>
          </div>
        )}

        <div className="mt-5 divide-y divide-white/10">
          {recentTransactions.length === 0 ? (
            <div className="pt-4 pb-10 text-center space-y-2.5">
              <p className="text-sm text-white/70">
                No entries yet in <strong>{month.title}</strong>.
              </p>
              <button
                type="button"
                onClick={onOpenAdd}
                className="px-4 py-2 rounded-full bg-[#6D4AFF] hover:bg-[#5b38e6] text-xs font-semibold transition cursor-pointer"
              >
                + Add First Expense
              </button>
            </div>
          ) : (
            recentTransactions.map((tx) => {
              const meta = getCategoryMeta(tx.category);
              return (
                <div key={tx.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-white/15 border border-white/20 flex items-center justify-center shrink-0 text-white">
                      <CategoryIcon iconKey={meta.iconKey} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium text-white truncate">{tx.category}</p>
                        {tx.bill ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-emerald-400/20 text-emerald-100 border border-emerald-300/30">
                            <FileCheck2 className="w-2.5 h-2.5" /> Bill
                          </span>
                        ) : meta.billRequired === 'Yes' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] bg-amber-400/20 text-amber-100 border border-amber-300/30">
                            <AlertCircle className="w-2.5 h-2.5" /> Missing Bill
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-200 truncate">
                        {tx.paidBy || 'Unassigned'}
                        {tx.comments ? ` • ${tx.comments}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold text-white">-{formatINR(tx.amount)}</p>
                    <p className="text-[11px] text-slate-300">
                      {tx.date} • Bal {formatINR(tx.availBalance)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
