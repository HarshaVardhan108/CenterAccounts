import { exec, execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

export const SPREADSHEET_ID = '1-HgtV_s4eJoDm_1sklS4DrNFPv6IRyp_LwHdIX6CoWA';

export interface SheetTabMeta {
  id: number;
  title: string;
}

export interface SheetTransaction {
  rowNumber: number;
  date: string;
  category: string;
  amount: number;
  bill: boolean;
  availBalance: number;
  paidBy: string;
  billsAttachment: string;
  comments: string;
}

export interface ExpenseHeadSummary {
  name: string;
  amount: number;
  billRequired: 'Yes' | 'No' | 'Optional';
}

export interface AdvanceGivenRow {
  person: string;
  amount: number;
}

export interface ParsedSheetData {
  tabTitle: string;
  schemaType: '7col' | '8col';
  headerRowNumber: number;
  dataStartRow: number;
  firstEmptyRowNumber: number;
  advanceReceived: number;
  reserveFund: number;
  openingBalance: number;
  totalFunds: number;
  totalSpent: number;
  currentBalance: number;
  transactions: SheetTransaction[];
  expenseHeads: ExpenseHeadSummary[];
  advancesGiven: AdvanceGivenRow[];
  totalAdvanceGiven: number;
  paidByOptions: string[];
  fetchedAt: string;
}

const DEFAULT_EXPENSE_HEADS: Array<{ name: string; billRequired: 'Yes' | 'No' | 'Optional' }> = [
  { name: 'Adhoc Grocery', billRequired: 'Yes' },
  { name: 'Auto Charges', billRequired: 'No' },
  { name: 'Bus Charges', billRequired: 'Yes' },
  { name: 'Cook Salary', billRequired: 'Yes' },
  { name: 'Electricity Bill', billRequired: 'Yes' },
  { name: 'Flowers for the Deity', billRequired: 'No' },
  { name: 'Followup Prasadam', billRequired: 'No' },
  { name: 'Fruits', billRequired: 'No' },
  { name: 'Fuel for 2 wheelers', billRequired: 'Yes' },
  { name: 'Gas Cylinder', billRequired: 'Yes' },
  { name: 'Milk & Curd', billRequired: 'No' },
  { name: 'Other', billRequired: 'No' },
  { name: 'Rent', billRequired: 'Yes' },
  { name: 'Water Cans', billRequired: 'No' },
  { name: 'Stationary (Xerox)', billRequired: 'Yes' },
  { name: 'Two Wheeler Maintainance', billRequired: 'Yes' },
  { name: 'Vegetables', billRequired: 'Yes' },
];

const DEFAULT_PAID_BY = [
  'Harsha Pr',
  'Umesh Pr',
  'Avinash pr',
  'Ys Jyoteesh',
  'Koshik Pr',
  'Sai Krishna pr',
  'Yaswanth Pr',
  'Vinod Pr',
  'Madhav Pr',
  'Narendra pr',
  'Sivakasi pr',
  'Charan pr',
  'Gautam pr',
  'Other Devotee',
];

function parseNumeric(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val !== 'string') return 0;
  const cleaned = val.replace(/[₹,\s]/g, '').trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val !== 'string') return false;
  const upper = val.trim().toUpperCase();
  return upper === 'TRUE' || upper === 'YES' || upper === '1';
}

function quoteSheetName(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export function formatSheetDate(inputDate: string): string {
  const trimmed = inputDate.trim();
  if (/^\d{1,2}-[A-Za-z]{3}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parsed.getDate()}-${months[parsed.getMonth()]}`;
}

function quoteWinArg(arg: string): string {
  if (!/[\s"&|<>^()!']/.test(arg)) return arg;
  return `"${arg.replace(/"/g, '\\"')}"`;
}

async function runGsheets(args: string[]): Promise<string> {
  const env = {
    ...process.env,
    AGY_ACCOUNT: process.env.AGY_ACCOUNT || 'umapathi2harsha@gmail.com',
  };
  try {
    const isWin = process.platform === 'win32';
    const { stdout } = isWin
      ? await execAsync(`gsheets ${args.map(quoteWinArg).join(' ')}`, {
          env,
          maxBuffer: 10 * 1024 * 1024,
          windowsHide: true,
        })
      : await execFileAsync('gsheets', args, {
          env,
          maxBuffer: 10 * 1024 * 1024,
        });
    return stdout;
  } catch (err: any) {
    const stderr = err?.stderr ? String(err.stderr) : '';
    const stdout = err?.stdout ? String(err.stdout) : '';
    const msg = [stderr, stdout, err?.message].filter(Boolean).join('\n').trim();
    const error = new Error(msg || 'gsheets CLI execution failed');
    (error as any).isPermissionError =
      msg.includes('violates the current security policy') || msg.includes('gsheets.write');
    throw error;
  }
}

export async function listSheets(): Promise<SheetTabMeta[]> {
  const out = await runGsheets(['readonly', 'list-sheets', SPREADSHEET_ID, '--json']);
  const parsed = JSON.parse(out);
  return Array.isArray(parsed) ? parsed : [];
}

export async function readSheetTab(tabTitle: string): Promise<ParsedSheetData> {
  const range = `${quoteSheetName(tabTitle)}!A1:N260`;
  const out = await runGsheets(['readonly', 'read', SPREADSHEET_ID, range, '--json']);
  const rows: string[][] = JSON.parse(out);

  const is8Col = (rows[1]?.[0] || '').trim().toLowerCase() === 'reserve fund';
  const schemaType: '7col' | '8col' = is8Col ? '8col' : '7col';
  const headerRowIndex = is8Col ? 4 : 3;
  const headerRowNumber = headerRowIndex + 1;
  const dataStartIndex = headerRowIndex + 1;
  const dataStartRow = dataStartIndex + 1;

  const advanceReceived = parseNumeric(rows[0]?.[4]);
  const reserveFund = is8Col ? parseNumeric(rows[1]?.[4]) : 0;
  const openingBalance = is8Col ? parseNumeric(rows[2]?.[4]) : parseNumeric(rows[1]?.[4]);
  const totalFundsCell = is8Col ? parseNumeric(rows[3]?.[4]) : parseNumeric(rows[2]?.[4]);
  const totalFunds = totalFundsCell || advanceReceived + reserveFund + openingBalance;

  const transactions: SheetTransaction[] = [];
  let firstEmptyRowNumber = -1;
  const seenPaidBy = new Set<string>(DEFAULT_PAID_BY);

  for (let i = dataStartIndex; i < rows.length; i++) {
    const row = rows[i] || [];
    const date = (row[0] || '').trim();
    const category = (row[1] || '').trim();
    const amountRaw = (row[2] || '').trim();
    const paidBy = (row[5] || '').trim();
    const billsAttachment = is8Col ? (row[6] || '').trim() : '';
    const comments = is8Col ? (row[7] || '').trim() : (row[6] || '').trim();

    const hasEntryData = Boolean(date || category || amountRaw || paidBy || comments || billsAttachment);

    if (!hasEntryData) {
      if (firstEmptyRowNumber === -1) {
        firstEmptyRowNumber = i + 1;
      }
      continue;
    }

    if (paidBy) seenPaidBy.add(paidBy);

    transactions.push({
      rowNumber: i + 1,
      date,
      category,
      amount: parseNumeric(amountRaw),
      bill: parseBool(row[3]),
      availBalance: parseNumeric(row[4]),
      paidBy,
      billsAttachment,
      comments,
    });
  }

  if (firstEmptyRowNumber === -1) {
    firstEmptyRowNumber = Math.max(dataStartRow, rows.length + 1);
  }

  // Parse Expense Heads summary table (cols J-L in 7col, K-M in 8col)
  const headCol = is8Col ? 10 : 9;
  const headStartRow = is8Col ? 3 : 2;
  const parsedHeads: ExpenseHeadSummary[] = [];

  for (let r = headStartRow; r < headStartRow + 20 && r < rows.length; r++) {
    const row = rows[r] || [];
    const name = (row[headCol] || '').trim();
    if (!name || name.toLowerCase().includes('total') || name.toLowerCase().includes('details of expense')) {
      continue;
    }
    const amt = parseNumeric(row[headCol + 1]);
    const billRaw = (row[headCol + 2] || '').trim().toLowerCase();
    const billRequired: 'Yes' | 'No' | 'Optional' =
      billRaw === 'yes' ? 'Yes' : billRaw === 'no' ? 'No' : 'Optional';
    parsedHeads.push({ name, amount: amt, billRequired });
  }

  const expenseHeads =
    parsedHeads.length > 0
      ? parsedHeads
      : DEFAULT_EXPENSE_HEADS.map((head) => ({
          ...head,
          amount: transactions
            .filter((t) => t.category.toLowerCase() === head.name.toLowerCase())
            .reduce((sum, t) => sum + t.amount, 0),
        }));

  // Parse ADVANCES GIVEN TO block
  const advancesGiven: AdvanceGivenRow[] = [];
  let totalAdvanceGiven = 0;
  const advLabelCol = is8Col ? 10 : 9;
  const advStartIdx = rows.findIndex(
    (r) => (r?.[advLabelCol] || '').trim().toUpperCase() === 'ADVANCES GIVEN TO',
  );
  if (advStartIdx !== -1) {
    for (let r = advStartIdx + 1; r < rows.length && r < advStartIdx + 20; r++) {
      const row = rows[r] || [];
      const label = (row[advLabelCol] || '').trim();
      const totalLabel = (row[advLabelCol - 1] || '').trim().toLowerCase();
      if (totalLabel.includes('total advance')) {
        totalAdvanceGiven = parseNumeric(row[advLabelCol + 1]);
        break;
      }
      if (label) {
        const amt = parseNumeric(row[advLabelCol + 1]);
        advancesGiven.push({ person: label, amount: amt });
      }
    }
  }
  if (!totalAdvanceGiven && advancesGiven.length > 0) {
    totalAdvanceGiven = advancesGiven.reduce((s, a) => s + a.amount, 0);
  }

  const totalSpent = transactions.reduce((sum, t) => sum + t.amount, 0);
  const lastTx = transactions[transactions.length - 1];
  const currentBalance = lastTx ? lastTx.availBalance : totalFunds - totalSpent;

  return {
    tabTitle,
    schemaType,
    headerRowNumber,
    dataStartRow,
    firstEmptyRowNumber,
    advanceReceived,
    reserveFund,
    openingBalance,
    totalFunds,
    totalSpent,
    currentBalance,
    transactions,
    expenseHeads,
    advancesGiven,
    totalAdvanceGiven,
    paidByOptions: Array.from(seenPaidBy),
    fetchedAt: new Date().toISOString(),
  };
}

export interface WriteEntryPayload {
  tabTitle: string;
  date: string;
  category: string;
  amount: number;
  bill: boolean;
  paidBy: string;
  billsAttachment?: string;
  comments?: string;
}

export async function writeExpenseToSheet(
  payload: WriteEntryPayload,
): Promise<{ ok: boolean; rowNumber?: number; error?: string; permissionRequired?: boolean }> {
  try {
    const sheet = await readSheetTab(payload.tabTitle);
    const row = sheet.firstEmptyRowNumber;
    const sheetPrefix = quoteSheetName(payload.tabTitle);
    const formattedDate = formatSheetDate(payload.date);

    // Check if Avail Balance cell already has a formula
    const formulaCheckOut = await runGsheets([
      'readonly',
      'read',
      SPREADSHEET_ID,
      `${sheetPrefix}!E${row}:E${row}`,
      '--value-render-option',
      'FORMULA',
      '--json',
    ]);
    const formulaRows: string[][] = JSON.parse(formulaCheckOut);
    const existingE = (formulaRows?.[0]?.[0] || '').toString().trim();

    const ops: Array<{ op: 'write'; range: string; data: unknown[][] }> = [
      {
        op: 'write',
        range: `${sheetPrefix}!A${row}:D${row}`,
        data: [[formattedDate, payload.category, payload.amount, payload.bill]],
      },
    ];

    if (!existingE.startsWith('=')) {
      const prevCell = row === sheet.dataStartRow ? `E${sheet.headerRowNumber - 1}` : `E${row - 1}`;
      ops.push({
        op: 'write',
        range: `${sheetPrefix}!E${row}`,
        data: [[`=${prevCell}-C${row}`]],
      });
    }

    if (sheet.schemaType === '8col') {
      ops.push({
        op: 'write',
        range: `${sheetPrefix}!F${row}:H${row}`,
        data: [[payload.paidBy, payload.billsAttachment || '', payload.comments || '']],
      });
    } else {
      ops.push({
        op: 'write',
        range: `${sheetPrefix}!F${row}:G${row}`,
        data: [[payload.paidBy, payload.comments || '']],
      });
    }

    const tmpFile = path.join(os.tmpdir(), `gsheets-batch-${Date.now()}.json`);
    await fs.writeFile(tmpFile, JSON.stringify(ops, null, 2), 'utf8');
    try {
      await runGsheets(['mutate', 'batch', SPREADSHEET_ID, '-f', tmpFile]);
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }

    return { ok: true, rowNumber: row };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Failed to write to Google Sheet',
      permissionRequired: Boolean(err?.isPermissionError),
    };
  }
}

export async function updateFundsInSheet(
  tabTitle: string,
  funds: { advanceReceived?: number; reserveFund?: number; openingBalance?: number },
): Promise<{ ok: boolean; error?: string; permissionRequired?: boolean }> {
  try {
    const sheet = await readSheetTab(tabTitle);
    const sheetPrefix = quoteSheetName(tabTitle);
    const ops: Array<{ op: 'write'; range: string; data: unknown[][] }> = [];

    if (typeof funds.advanceReceived === 'number') {
      ops.push({ op: 'write', range: `${sheetPrefix}!E1`, data: [[funds.advanceReceived]] });
    }
    if (sheet.schemaType === '8col') {
      if (typeof funds.reserveFund === 'number') {
        ops.push({ op: 'write', range: `${sheetPrefix}!E2`, data: [[funds.reserveFund]] });
      }
      if (typeof funds.openingBalance === 'number') {
        ops.push({ op: 'write', range: `${sheetPrefix}!E3`, data: [[funds.openingBalance]] });
      }
    } else if (typeof funds.openingBalance === 'number') {
      ops.push({ op: 'write', range: `${sheetPrefix}!E2`, data: [[funds.openingBalance]] });
    }

    if (ops.length === 0) return { ok: true };

    const tmpFile = path.join(os.tmpdir(), `gsheets-funds-${Date.now()}.json`);
    await fs.writeFile(tmpFile, JSON.stringify(ops, null, 2), 'utf8');
    try {
      await runGsheets(['mutate', 'batch', SPREADSHEET_ID, '-f', tmpFile]);
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
    return { ok: true };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Failed to update funds',
      permissionRequired: Boolean(err?.isPermissionError),
    };
  }
}

export async function createMonthlyTab(
  newTitle: string,
  openingBalance = 0,
  advanceReceived = 0,
  reserveFund = 0,
): Promise<{ ok: boolean; error?: string; permissionRequired?: boolean }> {
  try {
    await runGsheets(['mutate', 'add-sheet', SPREADSHEET_ID, '--title', newTitle]);
    const sheetPrefix = quoteSheetName(newTitle);
    const ops: Array<{ op: 'write'; range: string; data: unknown[][] }> = [
      {
        op: 'write',
        range: `${sheetPrefix}!A1:E5`,
        data: [
          ['Advance Received', '', '', '', advanceReceived],
          ['Reserve Fund', '', '', '', reserveFund],
          ['Opening Balance', '', '', '', openingBalance],
          ['Total', '', '', '', '=E2+E3+E1'],
          ['Date', 'Detail of the Expense', 'Amount ', 'Bill - Yes/No', 'Avail Balance'],
        ],
      },
      {
        op: 'write',
        range: `${sheetPrefix}!F5:H5`,
        data: [['Paid By', 'Bills Attachment', 'Comments']],
      },
      {
        op: 'write',
        range: `${sheetPrefix}!K2:M24`,
        data: [
          ["Expense Heads  (Don't Change - FORMULA)", '', ''],
          ['Details of Expense', 'Amount', 'Bill'],
          ...DEFAULT_EXPENSE_HEADS.map((head, idx) => [
            head.name,
            `=sumif(B:B,K${idx + 4},C:C)`,
            head.billRequired === 'Optional' ? '' : head.billRequired,
          ]),
          ['', '', ''],
          ['Total', '=SUM(L4:L20)', ''],
        ],
      },
    ];

    // Pre-fill 40 template rows with FALSE checkbox and running balance formula
    const templateRows: unknown[][] = [];
    for (let r = 6; r <= 45; r++) {
      const prev = r === 6 ? 'E4' : `E${r - 1}`;
      templateRows.push(['', '', '', false, `=${prev}-C${r}`]);
    }
    ops.push({
      op: 'write',
      range: `${sheetPrefix}!A6:E45`,
      data: templateRows,
    });

    const tmpFile = path.join(os.tmpdir(), `gsheets-newtab-${Date.now()}.json`);
    await fs.writeFile(tmpFile, JSON.stringify(ops, null, 2), 'utf8');
    try {
      await runGsheets(['mutate', 'batch', SPREADSHEET_ID, '-f', tmpFile]);
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
    return { ok: true };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Failed to create monthly tab',
      permissionRequired: Boolean(err?.isPermissionError),
    };
  }
}
