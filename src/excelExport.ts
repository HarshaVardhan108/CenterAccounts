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

  ws.views = [{ state: 'frozen', ySplit: 5 }];
  ws.columns = [
    { width: 13 }, // A Date
    { width: 28 }, // B Detail of the Expense
    { width: 14 }, // C Amount
    { width: 14 }, // D Bill - Yes/No
    { width: 15 }, // E Avail Balance
    { width: 18 }, // F Paid By
    { width: 24 }, // G Bills Attachment
    { width: 30 }, // H Comments
    { width: 4 },  // I spacer
    { width: 4 },  // J spacer
    { width: 27 }, // K Expense Heads
    { width: 14 }, // L Amount
    { width: 10 }, // M Bill
  ];

  // Top summary rows (E1:E4) matching exact Google Sheet template
  ws.getCell('A1').value = 'Advance Received';
  ws.getCell('E1').value = month.advanceReceived || 0;
  ws.getCell('A2').value = 'Reserve Fund';
  ws.getCell('E2').value = month.reserveFund || 0;
  ws.getCell('A3').value = 'Opening Balance';
  ws.getCell('E3').value = month.openingBalance || 0;
  ws.getCell('A4').value = 'Total';
  ws.getCell('E4').value = { formula: 'E2+E3+E1' };

  ['A1', 'A2', 'A3', 'A4'].forEach((addr) => {
    ws.getCell(addr).font = { bold: true };
  });
  ['E1', 'E2', 'E3', 'E4'].forEach((addr) => {
    const cell = ws.getCell(addr);
    cell.font = { bold: true };
    cell.numFmt = '₹#,##0';
  });

  // Row 5 Headers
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
  const headerRow = ws.getRow(5);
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

  // Ledger Rows (Row 6+)
  const totalRows = Math.max(rows.length, 1);
  rows.forEach((entry, idx) => {
    const r = idx + 6;
    const prevCell = r === 6 ? 'E4' : `E${r - 1}`;
    const row = ws.getRow(r);
    row.getCell(1).value = entry.date;
    row.getCell(2).value = entry.category;
    row.getCell(3).value = entry.amount;
    row.getCell(3).numFmt = '₹#,##0';
    row.getCell(4).value = entry.bill;
    row.getCell(5).value = { formula: `${prevCell}-C${r}` };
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

  // Expense Heads Summary Table (Cols K-M)
  ws.getCell('K2').value = "Expense Heads  (Don't Change - FORMULA)";
  ws.getCell('K2').font = { bold: true };
  ws.getCell('K3').value = 'Details of Expense';
  ws.getCell('L3').value = 'Amount';
  ws.getCell('M3').value = 'Bill';
  ['K3', 'L3', 'M3'].forEach((addr) => {
    const c = ws.getCell(addr);
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
  });

  const sortedHeads = [...EXPENSE_CATEGORIES].sort((a, b) => a.name.localeCompare(b.name));
  sortedHeads.forEach((head, idx) => {
    const r = idx + 4;
    ws.getCell(`K${r}`).value = head.name;
    ws.getCell(`L${r}`).value = { formula: `SUMIF(B:B,K${r},C:C)` };
    ws.getCell(`L${r}`).numFmt = '₹#,##0';
    ws.getCell(`M${r}`).value = head.billRequired === 'Optional' ? '' : head.billRequired;
  });

  const totalHeadRow = 4 + sortedHeads.length + 1;
  ws.getCell(`K${totalHeadRow}`).value = 'Total';
  ws.getCell(`K${totalHeadRow}`).font = { bold: true };
  ws.getCell(`L${totalHeadRow}`).value = { formula: `SUM(L4:L${3 + sortedHeads.length})` };
  ws.getCell(`L${totalHeadRow}`).font = { bold: true };
  ws.getCell(`L${totalHeadRow}`).numFmt = '₹#,##0';

  // ADVANCES GIVEN TO block
  const advStartRow = Math.max(totalHeadRow + 3, 25);
  ws.getCell(`K${advStartRow}`).value = 'ADVANCES GIVEN TO';
  ws.getCell(`L${advStartRow}`).value = 'AMOUNT';
  ws.getCell(`K${advStartRow}`).font = { bold: true };
  ws.getCell(`L${advStartRow}`).font = { bold: true };

  const advances = month.advancesGiven || [];
  advances.forEach((adv, idx) => {
    const r = advStartRow + 1 + idx;
    ws.getCell(`K${r}`).value = adv.person;
    ws.getCell(`L${r}`).value = adv.amount;
    ws.getCell(`L${r}`).numFmt = '₹#,##0';
  });

  const advTotalRow = advStartRow + Math.max(advances.length, 1) + 2;
  ws.getCell(`J${advTotalRow}`).value = 'Total advance Given';
  ws.getCell(`J${advTotalRow}`).font = { bold: true };
  if (advances.length > 0) {
    ws.getCell(`L${advTotalRow}`).value = {
      formula: `SUM(L${advStartRow + 1}:L${advStartRow + advances.length})`,
    };
  } else {
    ws.getCell(`L${advTotalRow}`).value = 0;
  }
  ws.getCell(`L${advTotalRow}`).numFmt = '₹#,##0';
  ws.getCell(`L${advTotalRow}`).font = { bold: true };

  // Keep variable referenced so lint stays clean
  void totalRows;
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

  const summary = wb.addWorksheet('Summary');
  summary.columns = [
    { width: 20 },
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
    { width: 14 },
  ];
  const sumHeaders = [
    'Month',
    'Advance Received',
    'Reserve Fund',
    'Opening Balance',
    'Total Spent',
    'Closing Balance',
    'Entries',
  ];
  const hRow = summary.getRow(1);
  sumHeaders.forEach((h, i) => {
    const c = hRow.getCell(i + 1);
    c.value = h;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F37CB' } };
  });

  const list = Object.values(months);
  list.forEach((m, idx) => {
    const computed = computeMonthLedger(m);
    const r = summary.getRow(idx + 2);
    r.getCell(1).value = m.title;
    r.getCell(2).value = m.advanceReceived;
    r.getCell(3).value = m.reserveFund;
    r.getCell(4).value = m.openingBalance;
    r.getCell(5).value = computed.totalSpent;
    r.getCell(6).value = computed.currentBalance;
    r.getCell(7).value = computed.rows.length;
    for (let col = 2; col <= 6; col++) {
      r.getCell(col).numFmt = '₹#,##0';
    }
  });

  list.forEach((m) => {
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
