import React, { useMemo } from 'react';
import { AlertTriangle, Award, FileCheck2, HandCoins, PieChart } from 'lucide-react';
import { formatINR, getCategoryMeta } from '../constants';
import { ParsedSheetData } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface Props {
  sheetData: ParsedSheetData | null;
}

export const AnalyticsView: React.FC<Props> = ({ sheetData }) => {
  const { headsSorted, devoteeStats, missingBillEntries, billCompliancePct } = useMemo(() => {
    if (!sheetData) {
      return { headsSorted: [], devoteeStats: [], missingBillEntries: [], billCompliancePct: 0 };
    }
    const heads = [...sheetData.expenseHeads].sort((a, b) => b.amount - a.amount);

    const byPerson = new Map<string, { name: string; total: number; count: number; billedCount: number }>();
    const reqSet = new Set(
      sheetData.expenseHeads.filter((h) => h.billRequired === 'Yes').map((h) => h.name.toLowerCase()),
    );
    const missing: typeof sheetData.transactions = [];
    let requiredTotal = 0;
    let requiredHasBill = 0;

    for (const tx of sheetData.transactions) {
      const person = tx.paidBy || 'Unassigned';
      const entry = byPerson.get(person) || { name: person, total: 0, count: 0, billedCount: 0 };
      entry.total += tx.amount;
      entry.count += 1;
      if (tx.bill) entry.billedCount += 1;
      byPerson.set(person, entry);

      if (reqSet.has(tx.category.toLowerCase())) {
        requiredTotal += 1;
        if (tx.bill) requiredHasBill += 1;
        else missing.push(tx);
      }
    }

    const compliance = requiredTotal > 0 ? Math.round((requiredHasBill / requiredTotal) * 100) : 100;

    return {
      headsSorted: heads,
      devoteeStats: Array.from(byPerson.values()).sort((a, b) => b.total - a.total),
      missingBillEntries: missing,
      billCompliancePct: compliance,
    };
  }, [sheetData]);

  const totalSpent = sheetData?.totalSpent || 1;

  return (
    <div className="space-y-5">
      {/* Top Stat Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bento-indigo rounded-[26px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/80">Total Expense Heads</span>
            <PieChart className="w-4 h-4 text-white/80" />
          </div>
          <p className="mt-2 text-3xl font-light">{sheetData ? formatINR(sheetData.totalSpent) : '—'}</p>
          <p className="mt-1 text-xs text-white/75">
            Across {headsSorted.filter((h) => h.amount > 0).length} active categories
          </p>
        </div>

        <div className="bento-orchid rounded-[26px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/80">Required Bill Compliance</span>
            <FileCheck2 className="w-4 h-4 text-white/80" />
          </div>
          <p className="mt-2 text-3xl font-light">{billCompliancePct}%</p>
          <p className="mt-1 text-xs text-white/75">
            {missingBillEntries.length} bill-required entries still unmarked
          </p>
        </div>

        <div className="glass-surface rounded-[26px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/80">Advances Given Out</span>
            <HandCoins className="w-4 h-4 text-white/80" />
          </div>
          <p className="mt-2 text-3xl font-light">
            {sheetData ? formatINR(sheetData.totalAdvanceGiven) : '—'}
          </p>
          <p className="mt-1 text-xs text-white/75">
            {sheetData?.advancesGiven.length
              ? sheetData.advancesGiven.map((a) => `${a.person}: ${formatINR(a.amount)}`).join(', ')
              : 'No advance rows recorded on this tab'}
          </p>
        </div>
      </div>

      {/* 17 Expense Heads Breakdown + Paid By Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-dark rounded-[28px] p-5 sm:p-6">
          <h3 className="text-base font-medium text-white">
            Expense Heads Summary (Sheet Cols K–M)
          </h3>
          <p className="text-xs text-white/65 mt-0.5">
            Live totals per category with sheet bill policy
          </p>
          <div className="mt-4 space-y-3 max-h-[460px] overflow-y-auto pr-1">
            {headsSorted.map((head) => {
              const meta = getCategoryMeta(head.name);
              const pct = Math.round((head.amount / totalSpent) * 100);
              return (
                <div key={head.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                        <CategoryIcon iconKey={meta.iconKey} className="w-3.5 h-3.5" />
                      </span>
                      <span className="font-medium text-white">{head.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] ${
                          head.billRequired === 'Yes'
                            ? 'bg-amber-400/20 text-amber-100'
                            : 'bg-white/10 text-white/65'
                        }`}
                      >
                        Bill: {head.billRequired}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-semibold text-white">{formatINR(head.amount)}</span>
                      <span className="text-white/55 text-xs ml-1.5">({pct}%)</span>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(head.amount > 0 ? 4 : 0, pct)}%`,
                        backgroundColor: meta.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          {/* Paid By Breakdown */}
          <div className="glass-dark rounded-[28px] p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-medium text-white">Spend by Devotee (Paid By)</h3>
                <p className="text-xs text-white/65 mt-0.5">Individual spending and bill rate</p>
              </div>
              <Award className="w-5 h-5 text-purple-300" />
            </div>
            <div className="mt-4 space-y-2.5 max-h-[230px] overflow-y-auto pr-1">
              {devoteeStats.map((person) => (
                <div
                  key={person.name}
                  className="flex items-center justify-between rounded-2xl bg-white/8 border border-white/12 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{person.name}</p>
                    <p className="text-white/60">
                      {person.count} entries • {person.billedCount}/{person.count} bills
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-white">{formatINR(person.total)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Missing Required Bills Audit */}
          <div className="glass-dark rounded-[28px] p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300" />
              <h3 className="text-base font-medium text-white">Missing Required Bills Audit</h3>
            </div>
            <p className="text-xs text-white/65 mt-0.5">
              Entries where sheet Expense Head specifies Bill = Yes, but Bill - Yes/No is FALSE
            </p>
            <div className="mt-3 space-y-2 max-h-[190px] overflow-y-auto pr-1">
              {missingBillEntries.length === 0 ? (
                <p className="text-xs text-emerald-200 py-4 text-center">
                  All bill-required entries have bills marked TRUE!
                </p>
              ) : (
                missingBillEntries.map((tx) => (
                  <div
                    key={`${tx.rowNumber}-${tx.category}`}
                    className="flex items-center justify-between rounded-2xl bg-amber-500/12 border border-amber-300/25 px-3.5 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-amber-100">{tx.category}</span>
                      <span className="text-white/75 ml-2">
                        Row #{tx.rowNumber} • {tx.date} • {tx.paidBy}
                      </span>
                    </div>
                    <span className="font-semibold text-white">{formatINR(tx.amount)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
