import ExcelJS from 'exceljs';
import { EXPENSE_CATEGORIES } from './constants';
import { ComputedRow, MonthLedger } from './types';

export function computeMonthLedger(month: MonthLedger) {
  const totalFunds =
    (month.advanceReceived || 0) + (month.reserveFund || 0) + (month.openingBalance || 0);
  const approvedEntries = month.entries.filter((e) => e.status === 'approved');
  const pendingEntries = month.entries.filter((e) => e.status === 'pending');

  let running = totalFunds;
  const rows: ComputedRow[] = approvedEntries.map((entry, idx) => {
    running -= entry.amount;
    return {
      ...entry,
      rowNumber: idx + 6, // Row 6 matches Google Sheet 8-column layout
      availBalance: running,
    };
  });

  const totalSpent = approvedEntries.reduce((s, e) => s + e.amount, 0);
  const currentBalance = totalFunds - totalSpent;
  const totalAdvanceGiven = (month.advancesGiven || []).reduce((s, a) => s + a.amount, 0);

  const expenseHeads = EXPENSE_CATEGORIES.map((head) => ({
    name: head.name,
    billRequired: head.billRequired,
    amount: approvedEntries
      .filter((e) => e.category.toLowerCase() === head.name.toLowerCase())
      .reduce((s, e) => s + e.amount, 0),
  }));

  return {
    totalFunds,
    totalSpent,
    currentBalance,
    totalAdvanceGiven,
    rows,
    pendingEntries,
    expenseHeads,
  };
}

function populateMonthWorksheet(ws: ExcelJS.Worksheet, month: MonthLedger) {
  const { rows } = computeMonthLedger(month);

  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.columns = [
    { width: 14 }, // A Date
    { width: 28 }, // B Detail of the Expense
    { width: 14 }, // C Amount 
    { width: 14 }, // D Bill - Yes/No
    { width: 15 }, // E Avail Balance
    { width: 18 }, // F Paid By
    { width: 26 }, // G Bills Attachment
    { width: 32 }, // H Comments
  ];

  // Row 1: Exact 8-column headers only
  const headers = [
    'Date',
    'Detail of the Expense',
    'Amount ',
    'Bill - Yes/No',
    'Avail Balance',
    'Paid By',
    'Bills Attachment',
    'Comments',
  ];
  const headerRow = ws.getRow(1);
  headers.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = label;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4F37CB' },
    };
    cell.alignment = { vertical: 'middle', horizontal: idx === 2 || idx === 4 ? 'right' : 'left' };
  });

  // Rows 2+: Transaction rows in the exact 8 columns
  rows.forEach((entry, idx) => {
    const row = ws.getRow(idx + 2);
    row.getCell(1).value = entry.date;
    row.getCell(2).value = entry.category;
    row.getCell(3).value = entry.amount;
    row.getCell(3).numFmt = '₹#,##0';
    row.getCell(4).value = entry.bill;
    row.getCell(5).value = entry.availBalance;
    row.getCell(5).numFmt = '₹#,##0';
    row.getCell(6).value = entry.paidBy;
    row.getCell(7).value = entry.billsAttachment || '';
    row.getCell(8).value = entry.comments || '';

    for (let c = 1; c <= 8; c++) {
      row.getCell(c).border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    }
  });
}

function triggerDownload(buffer: ArrayBuffer, fileName: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function sanitizeSheetName(title: string): string {
  return title.replace(/[\\/*?:[\]]/g, '-').slice(0, 31) || 'Month';
}

export async function downloadMonthExcel(month: MonthLedger): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sreyas Center Finance Tracker';
  wb.created = new Date();
  const ws = wb.addWorksheet(sanitizeSheetName(month.title));
  populateMonthWorksheet(ws, month);
  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, `${month.title.replace(/\s+/g, '_')}_Expense_Note.xlsx`);
}

export async function downloadAllMonthsExcel(months: Record<string, MonthLedger>): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sreyas Center Finance Tracker';
  wb.created = new Date();

  Object.values(months).forEach((m) => {
    const ws = wb.addWorksheet(sanitizeSheetName(m.title));
    populateMonthWorksheet(ws, m);
  });

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, `Sreyas_Center_All_Months_Expense_Note.xlsx`);
}

export function buildPasteRowsTsv(month: MonthLedger): string {
  const { rows } = computeMonthLedger(month);
  return rows
    .map((r) =>
      [
        r.date,
        r.category,
        r.amount,
        r.bill ? 'TRUE' : 'FALSE',
        r.availBalance,
        r.paidBy,
        r.billsAttachment || '',
        r.comments || '',
      ].join('\t'),
    )
    .join('\n');
}
