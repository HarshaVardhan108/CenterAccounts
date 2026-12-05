import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Delete,
  FileCheck2,
  Keyboard,
  Link2,
  Loader2,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { EXPENSE_CATEGORIES, formatINR, getCategoryMeta } from '../constants';
import { ParsedSheetData, QueuedEntry, UserRole } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface Props {
  open: boolean;
  onClose: () => void;
  role: UserRole;
  currentUser: string;
  activeTab: string;
  sheetData: ParsedSheetData | null;
  paidByList: string[];
  directUserSync: boolean;
  onSubmitExpense: (payload: {
    tabTitle: string;
    date: string;
    category: string;
    amount: number;
    bill: boolean;
    paidBy: string;
    billsAttachment: string;
    comments: string;
    syncImmediately: boolean;
  }) => Promise<QueuedEntry>;
  onUpdateFunds?: (payload: {
    advanceReceived: number;
    reserveFund: number;
    openingBalance: number;
  }) => Promise<void>;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACK'];

export const EntryFormModal: React.FC<Props> = ({
  open,
  onClose,
  role,
  currentUser,
  activeTab,
  sheetData,
  paidByList,
  directUserSync,
  onSubmitExpense,
  onUpdateFunds,
}) => {
  const [segment, setSegment] = useState<'expense' | 'funds'>('expense');
  const [amountStr, setAmountStr] = useState('0');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0].name);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paidBy, setPaidBy] = useState(currentUser);
  const [bill, setBill] = useState(true);
  const [billsAttachment, setBillsAttachment] = useState('');
  const [comments, setComments] = useState('');
  const [showKeypad, setShowKeypad] = useState(false);
  const [syncImmediately, setSyncImmediately] = useState(role === 'admin' || directUserSync);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const keypadRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (showKeypad && keypadRef.current) {
      keypadRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [showKeypad]);

  // Funds update state (Admin)
  const [advInput, setAdvInput] = useState('0');
  const [resInput, setResInput] = useState('0');
  const [openInput, setOpenInput] = useState('0');

  useEffect(() => {
    if (open) {
      setPaidBy(currentUser);
      setSyncImmediately(role === 'admin' || directUserSync);
      setError(null);
      setSuccessMsg(null);
      if (sheetData) {
        setAdvInput(String(sheetData.advanceReceived));
        setResInput(String(sheetData.reserveFund));
        setOpenInput(String(sheetData.openingBalance));
      }
    }
  }, [open, currentUser, role, directUserSync, sheetData]);

  const catMeta = useMemo(() => getCategoryMeta(category), [category]);

  useEffect(() => {
    setBill(catMeta.billRequired === 'Yes');
  }, [catMeta]);

  if (!open) return null;

  const numericAmount = Number(amountStr) || 0;
  const projectedBalance = (sheetData?.currentBalance ?? 0) - numericAmount;

  const handleKeyPress = (key: string) => {
    setError(null);
    if (key === 'BACK') {
      setAmountStr((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === '.') {
      if (!amountStr.includes('.')) setAmountStr((prev) => `${prev}.`);
      return;
    }
    setAmountStr((prev) => (prev === '0' ? key : `${prev}${key}`.slice(0, 9)));
  };

  const addQuickAmount = (delta: number) => {
    const next = (Number(amountStr) || 0) + delta;
    setAmountStr(String(next));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (segment === 'funds') {
      if (!onUpdateFunds) return;
      setSubmitting(true);
      try {
        await onUpdateFunds({
          advanceReceived: Number(advInput) || 0,
          reserveFund: Number(resInput) || 0,
          openingBalance: Number(openInput) || 0,
        });
        setSuccessMsg(`Updated opening funds on "${activeTab}"`);
      } catch (err: any) {
        setError(err?.message || 'Failed to update funds');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (numericAmount <= 0) {
      setError('Please enter an amount greater than ₹0.');
      return;
    }

    setSubmitting(true);
    try {
      const entry = await onSubmitExpense({
        tabTitle: activeTab,
        date,
        category,
        amount: numericAmount,
        bill,
        paidBy,
        billsAttachment,
        comments,
        syncImmediately,
      });

      if (entry.status === 'synced') {
        setSuccessMsg(`Synced to "${activeTab}" (Row ${entry.sheetRowNumber})`);
      } else if (entry.status === 'sync_failed') {
        setSuccessMsg(`Saved locally (Sheet sync needs attention: ${entry.syncError || 'retry in Queue'})`);
      } else {
        setSuccessMsg('Submitted to Admin Approval Queue!');
      }

      setAmountStr('0');
      setComments('');
      setBillsAttachment('');
    } catch (err: any) {
      setError(err?.message || 'Could not submit expense');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-md">
      <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-[34px] entry-violet-bg text-white shadow-2xl border border-white/30">
        {/* Header & Hero Amount Input (Dribbble Right Screen Aesthetic) */}
        <div className="px-6 pt-6 pb-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-white/18 border border-white/25">
                {activeTab}
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-white/15 border border-white/20">
                {role === 'admin' ? 'Admin Direct / Batch' : 'User Entry'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close entry form"
              className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 border border-white/30 flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {segment === 'expense' ? (
            <div className="mt-4 text-center">
              <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-white/80">
                ENTER AMOUNT
              </p>
              <div className="mt-1 flex items-center justify-center gap-1">
                <span className="text-3xl sm:text-4xl font-light text-white/80">₹</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={amountStr === '0' ? '' : amountStr}
                  placeholder="0.00"
                  onChange={(e) => {
                    setError(null);
                    setAmountStr(e.target.value || '0');
                  }}
                  className="w-56 sm:w-64 bg-transparent text-center text-4xl sm:text-5xl font-light tracking-tight text-white placeholder-white/50 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>

              {/* Quick chips + Keypad Toggle */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                {[50, 100, 250, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => addQuickAmount(amt)}
                    className="px-3 py-1 rounded-full text-xs font-medium bg-white/18 hover:bg-white/28 border border-white/25 transition cursor-pointer"
                  >
                    +₹{amt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowKeypad((v) => !v)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition flex items-center gap-1 cursor-pointer ${
                    showKeypad
                      ? 'bg-[#232329] text-white border-white/40'
                      : 'bg-white/18 hover:bg-white/28 text-white border-white/25'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  Keypad
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 text-center">
              <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-white/80">
                MONTHLY OPENING FUNDS
              </p>
              <p className="mt-1 text-3xl font-light tracking-tight">
                {formatINR((Number(advInput) || 0) + (Number(resInput) || 0) + (Number(openInput) || 0))}
              </p>
              <p className="text-xs text-white/75 mt-1">
                Updates cells E1–E3 directly on "{activeTab}"
              </p>
            </div>
          )}
        </div>

        {/* Frosted Glass Form Card */}
        <form onSubmit={handleSubmit} className="mx-3 sm:mx-5 mb-4 rounded-[28px] entry-inner-glass p-4 sm:p-5 space-y-4">
          {/* Segmented Control */}
          <div className="flex p-1 rounded-full bg-white/20 border border-white/25">
            <button
              type="button"
              onClick={() => setSegment('expense')}
              className={`flex-1 py-2 rounded-full text-xs sm:text-sm font-medium transition cursor-pointer ${
                segment === 'expense' ? 'bg-white/40 text-white shadow-sm' : 'text-white/80 hover:text-white'
              }`}
            >
              Expense Entry
            </button>
            {role === 'admin' ? (
              <button
                type="button"
                onClick={() => setSegment('funds')}
                className={`flex-1 py-2 rounded-full text-xs sm:text-sm font-medium transition cursor-pointer ${
                  segment === 'funds' ? 'bg-white/40 text-white shadow-sm' : 'text-white/80 hover:text-white'
                }`}
              >
                Opening Funds & Advance
              </button>
            ) : (
              <div className="flex-1 py-2 rounded-full text-xs sm:text-sm font-medium text-center text-white/85 flex items-center justify-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                {directUserSync ? 'Direct Sheet Sync' : 'Admin Approval Flow'}
              </div>
            )}
          </div>

          {segment === 'expense' ? (
            <>
              {/* 17 Sheet Expense Heads Visual Circle Picker */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold tracking-wider uppercase text-white/85">
                    Detail of the Expense ({category})
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      catMeta.billRequired === 'Yes'
                        ? 'bg-amber-400/25 text-amber-100 border border-amber-200/40'
                        : 'bg-white/20 text-white/85'
                    }`}
                  >
                    Sheet Bill Rule: {catMeta.billRequired}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 py-1">
                  {EXPENSE_CATEGORIES.map((item) => {
                    const active = item.name === category;
                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => setCategory(item.name)}
                        className="group flex flex-col items-center gap-1.5 text-center cursor-pointer"
                        title={item.name}
                      >
                        <div
                          className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-all ${
                            active
                              ? 'bg-[#6B4CE6] text-white ring-2 ring-white scale-105 shadow-lg'
                              : 'bg-white/45 text-slate-800 hover:bg-white/65'
                          }`}
                        >
                          <CategoryIcon iconKey={item.iconKey} className="w-5 h-5" />
                          {item.billRequired === 'Yes' && (
                            <span
                              title="Bill required"
                              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-[#7f62ea]"
                            />
                          )}
                        </div>
                        <span
                          className={`text-[10px] leading-tight tracking-wide font-medium line-clamp-1 ${
                            active ? 'text-white font-semibold' : 'text-white/85'
                          }`}
                        >
                          {item.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean White Pill Inputs matching Dribbble shot */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/85 ml-1">
                    Date
                  </span>
                  <div className="mt-1 flex items-center bg-white rounded-2xl px-3.5 py-2.5 text-[#18191F] shadow-sm">
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full bg-transparent text-sm font-medium focus:outline-none"
                    />
                    <Calendar className="w-4 h-4 text-slate-400 shrink-0 pointer-events-none" />
                  </div>
                </label>

                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/85 ml-1">
                    Paid By
                  </span>
                  <div className="mt-1 flex items-center bg-white rounded-2xl px-3.5 py-2.5 text-[#18191F] shadow-sm">
                    <select
                      value={paidBy}
                      disabled={role === 'user'}
                      onChange={(e) => setPaidBy(e.target.value)}
                      className="w-full bg-transparent text-sm font-medium focus:outline-none disabled:opacity-80"
                    >
                      {paidByList.map((person) => (
                        <option key={person} value={person}>
                          {person}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
              </div>

              {/* Bill Toggle + Bills Attachment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/85 ml-1">
                    Bill - Yes/No
                  </span>
                  <div className="mt-1 flex bg-white rounded-2xl p-1 text-sm font-medium shadow-sm">
                    <button
                      type="button"
                      onClick={() => setBill(true)}
                      className={`flex-1 py-1.5 rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        bill ? 'bg-[#6744E4] text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      Yes (TRUE)
                    </button>
                    <button
                      type="button"
                      onClick={() => setBill(false)}
                      className={`flex-1 py-1.5 rounded-xl transition cursor-pointer ${
                        !bill ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      No (FALSE)
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/85 ml-1">
                    Bills Attachment (URL / Ref)
                  </span>
                  <div className="mt-1 flex items-center gap-2 bg-white rounded-2xl px-3.5 py-2.5 text-[#18191F] shadow-sm">
                    <Link2 className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={billsAttachment}
                      onChange={(e) => setBillsAttachment(e.target.value)}
                      placeholder="Drive link or receipt ref..."
                      className="w-full bg-transparent text-sm placeholder-[#8E909A] focus:outline-none"
                    />
                  </div>
                </label>
              </div>

              {catMeta.billRequired === 'Yes' && !bill && (
                <div className="rounded-2xl bg-amber-500/25 border border-amber-200/40 px-3.5 py-2 text-xs text-amber-50 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>{category}</strong> usually requires a bill in the sheet. Consider toggling Bill to Yes or noting why in Comments.
                  </span>
                </div>
              )}

              {/* Comments + Quick Note Chips */}
              <div>
                <div className="flex items-center bg-white rounded-2xl px-3.5 py-2.5 text-[#18191F] shadow-sm">
                  <input
                    type="text"
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Add a note (e.g., vegetables list, ramdev, curd 4.5L)..."
                    className="w-full bg-transparent text-sm placeholder-[#8E909A] focus:outline-none"
                  />
                </div>
                {catMeta.quickNotes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {catMeta.quickNotes.map((note) => (
                      <button
                        key={note}
                        type="button"
                        onClick={() => setComments(note)}
                        className="px-2.5 py-1 rounded-full text-[11px] bg-white/20 hover:bg-white/35 text-white transition cursor-pointer"
                      >
                        + {note}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Admin Direct Sync Switch + Projected Balance */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-black/15 rounded-2xl px-3.5 py-2.5">
                <div>
                  <span className="text-white/75">Projected Avail Balance: </span>
                  <strong className={projectedBalance < 0 ? 'text-rose-200' : 'text-emerald-200'}>
                    {formatINR(projectedBalance)}
                  </strong>
                </div>
                {role === 'admin' && (
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={syncImmediately}
                      onChange={(e) => setSyncImmediately(e.target.checked)}
                      className="accent-[#6744E4] w-4 h-4 rounded"
                    />
                    <span className="font-medium">Write directly to Google Sheet</span>
                  </label>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/85 ml-1">
                    Advance Received (E1)
                  </span>
                  <input
                    type="number"
                    value={advInput}
                    onChange={(e) => setAdvInput(e.target.value)}
                    className="mt-1 w-full bg-white rounded-2xl px-3.5 py-2.5 text-sm font-medium text-[#18191F] focus:outline-none"
                  />
                </label>
                {sheetData?.schemaType === '8col' && (
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-white/85 ml-1">
                      Reserve Fund (E2)
                    </span>
                    <input
                      type="number"
                      value={resInput}
                      onChange={(e) => setResInput(e.target.value)}
                      className="mt-1 w-full bg-white rounded-2xl px-3.5 py-2.5 text-sm font-medium text-[#18191F] focus:outline-none"
                    />
                  </label>
                )}
                <label className="block">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/85 ml-1">
                    Opening Balance
                  </span>
                  <input
                    type="number"
                    value={openInput}
                    onChange={(e) => setOpenInput(e.target.value)}
                    className="mt-1 w-full bg-white rounded-2xl px-3.5 py-2.5 text-sm font-medium text-[#18191F] focus:outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-2xl bg-rose-500/35 border border-rose-200/50 px-3.5 py-2 text-xs text-white">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-2xl bg-emerald-500/35 border border-emerald-200/50 px-3.5 py-2 text-xs text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-2xl bg-[#6744E4] hover:bg-[#5936d6] active:scale-[0.99] text-white font-semibold text-sm shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {segment === 'funds'
              ? 'Save Opening Funds to Sheet'
              : role === 'admin' && syncImmediately
                ? 'Add & Sync to Sheet'
                : directUserSync
                  ? 'Add & Sync to Sheet'
                  : 'Submit Entry for Approval'}
          </button>
        </form>

        {/* Optional Docked Dark Slate Numeric Keypad (Dribbble Right Screen Bottom) */}
        {showKeypad && segment === 'expense' && (
          <div ref={keypadRef} className="bg-[#232329] px-4 py-4 grid grid-cols-3 gap-2.5 border-t border-white/10">
            {KEYPAD_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleKeyPress(key)}
                className="py-3 rounded-xl bg-[#484654] hover:bg-[#575566] active:scale-95 text-white text-lg font-medium flex items-center justify-center transition cursor-pointer"
              >
                {key === 'BACK' ? <Delete className="w-5 h-5" /> : key}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
