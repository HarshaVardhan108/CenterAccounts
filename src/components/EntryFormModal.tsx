import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Delete,
  ExternalLink,
  FileCheck2,
  Keyboard,
  Link2,
  Loader2,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../api';
import { ThemeMode } from '../App';
import { EXPENSE_CATEGORIES, formatINR, getCategoryMeta } from '../constants';
import { computeMonthLedger } from '../excelExport';
import { LedgerEntry, MonthLedger, UserRole } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface Props {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  role: UserRole;
  currentUser: string;
  month: MonthLedger | null;
  paidByList: string[];
  directUserApprove: boolean;
  onSubmitExpense: (payload: {
    monthTitle: string;
    date: string;
    category: string;
    amount: number;
    bill: boolean;
    paidBy: string;
    billsAttachment: string;
    comments: string;
    approveImmediately: boolean;
  }) => Promise<LedgerEntry>;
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
  theme,
  role,
  currentUser,
  month,
  paidByList,
  directUserApprove,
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
  const [approveImmediately, setApproveImmediately] = useState(role === 'admin' || directUserApprove);
  const [uploadingBill, setUploadingBill] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const keypadRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [advInput, setAdvInput] = useState('0');
  const [resInput, setResInput] = useState('0');
  const [openInput, setOpenInput] = useState('0');

  useEffect(() => {
    if (showKeypad && keypadRef.current) {
      keypadRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [showKeypad]);

  useEffect(() => {
    if (open) {
      setPaidBy(currentUser);
      setApproveImmediately(role === 'admin' || directUserApprove);
      setError(null);
      setSuccessMsg(null);
      if (month) {
        setAdvInput(String(month.advanceReceived));
        setResInput(String(month.reserveFund));
        setOpenInput(String(month.openingBalance));
      }
    }
  }, [open, currentUser, role, directUserApprove, month]);

  const catMeta = useMemo(() => getCategoryMeta(category), [category]);
  const computed = useMemo(() => (month ? computeMonthLedger(month) : null), [month]);

  useEffect(() => {
    setBill(catMeta.billRequired === 'Yes');
  }, [catMeta]);

  if (!open || !month) return null;

  const isDark = theme === 'dark';
  const numericAmount = Number(amountStr) || 0;
  const projectedBalance = (computed?.currentBalance ?? 0) - numericAmount;

  const inputBoxClass = isDark
    ? 'bg-[#0F1320] border border-slate-700 text-slate-100'
    : 'bg-white text-[#0F172A] shadow-sm';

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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingBill(true);
    try {
      const res = await api.uploadReceipt(file);
      setBillsAttachment(res.url);
      setBill(true);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload receipt');
    } finally {
      setUploadingBill(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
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
        setSuccessMsg(`Updated opening funds for "${month.title}"`);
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
        monthTitle: month.title,
        date,
        category,
        amount: numericAmount,
        bill,
        paidBy,
        billsAttachment,
        comments,
        approveImmediately,
      });

      setSuccessMsg(
        entry.status === 'approved'
          ? `Added & approved in "${month.title}" — ready for Excel export!`
          : 'Submitted to Admin Approval Queue!',
      );
      setAmountStr('0');
      setComments('');
      setBillsAttachment('');
    } catch (err: any) {
      setError(err?.message || 'Could not save entry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-md">
      <div
        className={`relative w-full max-w-2xl max-h-[94dvh] overflow-y-auto rounded-t-[30px] sm:rounded-[34px] ${
          isDark ? 'entry-dark-bg border-slate-700/80' : 'entry-violet-bg border-white/30'
        } text-white shadow-2xl border`}
      >
        {/* Mobile drag handle indicator */}
        <div className="sm:hidden flex justify-center pt-2.5">
          <span className="w-10 h-1 rounded-full bg-white/30" />
        </div>

        <div className="px-4 sm:px-6 pt-4 sm:pt-6 pb-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-white/15 border border-white/25 text-white">
                {month.title}
              </span>
              <span className="px-3 py-1 rounded-full text-[11px] font-medium bg-white/12 border border-white/20 text-slate-100">
                {role === 'admin' ? 'Admin Mode' : 'User Entry'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close entry form"
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {segment === 'expense' ? (
            <div className="mt-3 sm:mt-4 text-center">
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-slate-200">
                ENTER AMOUNT
              </p>
              <div className="mt-1 flex items-center justify-center gap-1">
                <span className="text-3xl sm:text-4xl font-light text-slate-200">₹</span>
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
                  className="w-48 sm:w-64 bg-transparent text-center text-4xl sm:text-5xl font-light tracking-tight text-white placeholder-white/40 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                {[50, 100, 250, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => addQuickAmount(amt)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold bg-white/15 hover:bg-white/25 border border-white/25 text-white transition cursor-pointer"
                  >
                    +₹{amt}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowKeypad((v) => !v)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition flex items-center gap-1 cursor-pointer ${
                    showKeypad
                      ? 'bg-[#6D4AFF] text-white border-purple-300/60'
                      : 'bg-white/15 hover:bg-white/25 text-white border-white/25'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  Keypad
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 sm:mt-4 text-center">
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-slate-200">
                MONTHLY OPENING FUNDS
              </p>
              <p className="mt-1 text-3xl font-light tracking-tight text-white">
                {formatINR((Number(advInput) || 0) + (Number(resInput) || 0) + (Number(openInput) || 0))}
              </p>
              <p className="text-xs text-slate-200 mt-1">
                Sets Advance, Reserve & Opening Balance for {month.title}
              </p>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className={`mx-2.5 sm:mx-5 mb-4 rounded-[26px] ${
            isDark ? 'entry-inner-dark' : 'entry-inner-glass'
          } p-3.5 sm:p-5 space-y-4`}
        >
          <div className="flex p-1 rounded-full bg-black/25 border border-white/15">
            <button
              type="button"
              onClick={() => setSegment('expense')}
              className={`flex-1 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                segment === 'expense' ? 'bg-[#6D4AFF] text-white shadow-sm' : 'text-slate-200 hover:text-white'
              }`}
            >
              Expense Entry
            </button>
            {role === 'admin' ? (
              <button
                type="button"
                onClick={() => setSegment('funds')}
                className={`flex-1 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  segment === 'funds' ? 'bg-[#6D4AFF] text-white shadow-sm' : 'text-slate-200 hover:text-white'
                }`}
              >
                Opening Funds
              </button>
            ) : (
              <div className="flex-1 py-2 rounded-full text-xs sm:text-sm font-medium text-center text-slate-200 flex items-center justify-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                {directUserApprove ? 'Auto-Approved' : 'Admin Approval'}
              </div>
            )}
          </div>

          {segment === 'expense' ? (
            <>
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-100">
                    Details of Expense
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                      catMeta.billRequired === 'Yes'
                        ? 'bg-amber-500/30 text-amber-100 border border-amber-300/45'
                        : 'bg-white/15 text-slate-100'
                    }`}
                  >
                    Bill Rule: {catMeta.billRequired}
                  </span>
                </div>

                {/* Exact Dropdown matching sheet's Details of Expense */}
                <div className={`mb-2.5 flex items-center rounded-2xl px-3.5 py-2.5 ${inputBoxClass}`}>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    aria-label="Details of Expense"
                    className={`w-full bg-transparent text-base sm:text-sm font-medium focus:outline-none ${
                      isDark ? 'text-slate-100' : 'text-[#0F172A]'
                    }`}
                  >
                    {EXPENSE_CATEGORIES.map((item) => (
                      <option
                        key={item.name}
                        value={item.name}
                        className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}
                      >
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Full-Name Tappable Chips (Exact 17 Sheet Categories) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pr-1 py-0.5">
                  {EXPENSE_CATEGORIES.map((item) => {
                    const active = item.name === category;
                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => setCategory(item.name)}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium transition cursor-pointer border ${
                          active
                            ? 'bg-[#6D4AFF] text-white border-white/60 shadow-md'
                            : isDark
                              ? 'bg-[#23293C] text-slate-100 hover:bg-[#2E354D] border-slate-600/60'
                              : 'bg-white/85 text-slate-900 hover:bg-white border-white/50'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-white/20 text-white'
                              : isDark
                                ? 'bg-white/10 text-slate-200'
                                : 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          <CategoryIcon iconKey={item.iconKey} className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-[11px] leading-snug break-words">{item.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200 ml-1">
                    Date
                  </span>
                  <div className={`mt-1 flex items-center rounded-2xl px-3.5 py-2.5 ${inputBoxClass}`}>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full bg-transparent text-base sm:text-sm font-medium focus:outline-none"
                    />
                    <Calendar className="w-4 h-4 opacity-60 shrink-0 pointer-events-none" />
                  </div>
                </label>

                <label className="block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200 ml-1">
                    Paid By
                  </span>
                  <div className={`mt-1 flex items-center rounded-2xl px-3.5 py-2.5 ${inputBoxClass}`}>
                    <select
                      value={paidBy}
                      disabled={role === 'user'}
                      onChange={(e) => setPaidBy(e.target.value)}
                      className={`w-full bg-transparent text-base sm:text-sm font-medium focus:outline-none disabled:opacity-80 ${
                        isDark ? 'text-slate-100' : 'text-[#0F172A]'
                      }`}
                    >
                      {paidByList.map((person) => (
                        <option key={person} value={person} className={isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>
                          {person}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200 ml-1">
                    Bill - Yes/No
                  </span>
                  <div className={`mt-1 flex rounded-2xl p-1 text-sm font-semibold ${inputBoxClass}`}>
                    <button
                      type="button"
                      onClick={() => setBill(true)}
                      className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        bill
                          ? 'bg-[#6D4AFF] text-white'
                          : isDark
                            ? 'text-slate-300 hover:bg-white/10'
                            : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      Yes (TRUE)
                    </button>
                    <button
                      type="button"
                      onClick={() => setBill(false)}
                      className={`flex-1 py-2 rounded-xl transition cursor-pointer ${
                        !bill
                          ? 'bg-slate-700 text-white'
                          : isDark
                            ? 'text-slate-300 hover:bg-white/10'
                            : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      No (FALSE)
                    </button>
                  </div>
                </div>

                <div className="block">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200 ml-1">
                    Bills Attachment (Upload / URL)
                  </span>
                  <div className={`mt-1 flex items-center gap-1.5 rounded-2xl px-2.5 py-1.5 ${inputBoxClass}`}>
                    <Link2 className="w-4 h-4 opacity-60 shrink-0 ml-1" />
                    <input
                      type="text"
                      value={billsAttachment}
                      onChange={(e) => setBillsAttachment(e.target.value)}
                      placeholder="Paste link or upload..."
                      className="w-full min-w-0 bg-transparent text-base sm:text-sm py-1 focus:outline-none placeholder-slate-400"
                    />
                    {billsAttachment && (
                      <button
                        type="button"
                        onClick={() => setBillsAttachment('')}
                        title="Clear attachment"
                        className="p-1 rounded-full hover:bg-black/15 opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingBill}
                      onClick={() => fileInputRef.current?.click()}
                      className="shrink-0 px-2.5 py-1.5 rounded-xl bg-[#6D4AFF] hover:bg-[#5b38e6] text-white text-xs font-semibold flex items-center gap-1 transition cursor-pointer disabled:opacity-60"
                    >
                      {uploadingBill ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      Upload
                    </button>
                  </div>

                  {billsAttachment && (billsAttachment.startsWith('api/uploads/') || billsAttachment.startsWith('http')) && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-xs text-emerald-100">
                      <span className="truncate">
                        {billsAttachment.startsWith('api/uploads/') ? 'Uploaded receipt attached' : 'Link attached'}
                      </span>
                      <a
                        href={billsAttachment}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline shrink-0"
                      >
                        Preview <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {catMeta.billRequired === 'Yes' && !bill && (
                <div className="rounded-2xl bg-amber-500/25 border border-amber-300/45 px-3.5 py-2.5 text-xs text-amber-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    <strong>{category}</strong> usually requires a bill. Toggle Bill to Yes or note why in Comments.
                  </span>
                </div>
              )}

              <div>
                <div className={`flex items-center rounded-2xl px-3.5 py-2.5 ${inputBoxClass}`}>
                  <input
                    type="text"
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Add a note (e.g., vegetables list, ramdev, curd 4.5L)..."
                    className="w-full bg-transparent text-base sm:text-sm placeholder-slate-400 focus:outline-none"
                  />
                </div>
                {catMeta.quickNotes.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {catMeta.quickNotes.map((note) => (
                      <button
                        key={note}
                        type="button"
                        onClick={() => setComments(note)}
                        className="px-2.5 py-1 rounded-full text-xs bg-white/15 hover:bg-white/25 text-slate-100 border border-white/15 transition cursor-pointer"
                      >
                        + {note}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-black/25 rounded-2xl px-3.5 py-2.5 border border-white/10">
                <div>
                  <span className="text-slate-200">Projected Balance: </span>
                  <strong className={projectedBalance < 0 ? 'text-rose-300' : 'text-emerald-300'}>
                    {formatINR(projectedBalance)}
                  </strong>
                </div>
                {role === 'admin' && (
                  <label className="flex items-center gap-2 cursor-pointer select-none text-slate-100">
                    <input
                      type="checkbox"
                      checked={approveImmediately}
                      onChange={(e) => setApproveImmediately(e.target.checked)}
                      className="accent-[#6D4AFF] w-4 h-4 rounded"
                    />
                    <span className="font-medium">Approve immediately</span>
                  </label>
                )}
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200 ml-1">
                  Advance Received
                </span>
                <input
                  type="number"
                  value={advInput}
                  onChange={(e) => setAdvInput(e.target.value)}
                  className={`mt-1 w-full rounded-2xl px-3.5 py-2.5 text-base sm:text-sm font-medium focus:outline-none ${inputBoxClass}`}
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200 ml-1">
                  Reserve Fund
                </span>
                <input
                  type="number"
                  value={resInput}
                  onChange={(e) => setResInput(e.target.value)}
                  className={`mt-1 w-full rounded-2xl px-3.5 py-2.5 text-base sm:text-sm font-medium focus:outline-none ${inputBoxClass}`}
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200 ml-1">
                  Opening Balance
                </span>
                <input
                  type="number"
                  value={openInput}
                  onChange={(e) => setOpenInput(e.target.value)}
                  className={`mt-1 w-full rounded-2xl px-3.5 py-2.5 text-base sm:text-sm font-medium focus:outline-none ${inputBoxClass}`}
                />
              </label>
            </div>
          )}

          {error && (
            <div className="rounded-2xl bg-rose-600/40 border border-rose-300/50 px-3.5 py-2.5 text-xs text-white">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-2xl bg-emerald-600/40 border border-emerald-300/50 px-3.5 py-2.5 text-xs text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-2xl bg-[#6D4AFF] hover:bg-[#5936d6] active:scale-[0.99] text-white font-semibold text-sm sm:text-base shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {segment === 'funds'
              ? 'Save Opening Funds'
              : role === 'admin' && approveImmediately
                ? 'Add Expense Entry'
                : directUserApprove
                  ? 'Add Expense Entry'
                  : 'Submit Entry for Approval'}
          </button>
        </form>

        {showKeypad && segment === 'expense' && (
          <div ref={keypadRef} className="bg-[#181B26] px-4 py-4 grid grid-cols-3 gap-2.5 border-t border-white/15">
            {KEYPAD_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleKeyPress(key)}
                className="py-3.5 rounded-xl bg-[#2B3146] hover:bg-[#38405A] active:scale-95 text-white text-lg font-medium flex items-center justify-center transition cursor-pointer"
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
