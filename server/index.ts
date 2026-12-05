import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  appendAuditToDb,
  formatSheetDate,
  LedgerEntry,
  readDb,
  UserRole,
  writeDb,
} from './store.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');

app.use(cors());
app.use(express.json({ limit: '12mb' }));
app.use('/api/uploads', express.static(UPLOADS_DIR));

const ALLOWED_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf']);

app.post('/api/upload', async (req, res) => {
  try {
    const { filename = 'receipt.jpg', dataBase64 = '' } = req.body || {};
    if (!dataBase64 || typeof dataBase64 !== 'string') {
      return res.status(400).json({ error: 'No file data provided' });
    }
    const rawExt = path.extname(String(filename)).replace('.', '').toLowerCase() || 'jpg';
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    if (!ALLOWED_EXTS.has(ext)) {
      return res.status(400).json({ error: 'Only JPG, PNG, WEBP, GIF, or PDF receipts are allowed.' });
    }
    const base64Clean = dataBase64.includes(',') ? dataBase64.split(',').pop() || '' : dataBase64;
    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
      return res.status(400).json({ error: 'File must be non-empty and under 8 MB.' });
    }
    await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
    const safeName = `bill_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
    await fs.promises.writeFile(path.join(UPLOADS_DIR, safeName), buffer);
    res.json({ ok: true, url: `api/uploads/${safeName}`, filename: safeName });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Upload failed' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, runtime: 'node-local', mode: 'excel-export' });
});

app.get('/api/bootstrap', async (_req, res) => {
  try {
    const db = await readDb();
    res.json({
      activeMonth: db.activeMonth,
      months: db.months,
      settings: {
        directUserApprove: db.settings.directUserApprove,
        customPaidBy: db.settings.customPaidBy,
        hasPin: Boolean(db.settings.adminPin),
      },
      auditLog: db.auditLog,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load database' });
  }
});

app.post('/api/auth/verify-admin', async (req, res) => {
  try {
    const { pin } = req.body || {};
    const db = await readDb();
    if (!db.settings.adminPin || String(pin || '') === db.settings.adminPin) {
      return res.json({ ok: true });
    }
    return res.status(401).json({ ok: false, error: 'Invalid Admin PIN' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Auth check failed' });
  }
});

app.post('/api/settings', async (req, res) => {
  try {
    const { directUserApprove, activeMonth, newPaidBy, adminPin } = req.body || {};
    const db = await readDb();
    if (typeof directUserApprove === 'boolean') db.settings.directUserApprove = directUserApprove;
    if (typeof activeMonth === 'string' && db.months[activeMonth]) db.activeMonth = activeMonth;
    if (typeof newPaidBy === 'string' && newPaidBy.trim()) {
      const clean = newPaidBy.trim();
      if (!db.settings.customPaidBy.includes(clean)) db.settings.customPaidBy.push(clean);
    }
    if (typeof adminPin === 'string' && adminPin.trim()) {
      db.settings.adminPin = adminPin.trim();
    }
    appendAuditToDb(db, 'Settings Updated', 'Admin', 'admin', 'Updated role or app preferences');
    await writeDb(db);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update settings' });
  }
});

app.post('/api/months', async (req, res) => {
  try {
    const { title, advanceReceived = 0, reserveFund = 0, openingBalance = 0, actor = 'Admin' } = req.body || {};
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return res.status(400).json({ error: 'Month title is required' });

    const db = await readDb();
    if (db.months[cleanTitle]) {
      return res.status(400).json({ error: `Month "${cleanTitle}" already exists.` });
    }

    db.months[cleanTitle] = {
      title: cleanTitle,
      advanceReceived: Number(advanceReceived) || 0,
      reserveFund: Number(reserveFund) || 0,
      openingBalance: Number(openingBalance) || 0,
      entries: [],
      advancesGiven: [],
    };
    db.activeMonth = cleanTitle;
    appendAuditToDb(db, 'Created Month', actor, 'admin', `Created "${cleanTitle}" (Opening ₹${openingBalance})`);
    await writeDb(db);
    res.json({ ok: true, month: db.months[cleanTitle] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to create month' });
  }
});

app.post('/api/months/:title/funds', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.title);
    const { advanceReceived, reserveFund, openingBalance, actor = 'Admin' } = req.body || {};
    const db = await readDb();
    const month = db.months[title];
    if (!month) return res.status(404).json({ error: 'Month not found' });

    if (advanceReceived !== undefined) month.advanceReceived = Number(advanceReceived) || 0;
    if (reserveFund !== undefined) month.reserveFund = Number(reserveFund) || 0;
    if (openingBalance !== undefined) month.openingBalance = Number(openingBalance) || 0;

    appendAuditToDb(
      db,
      'Updated Funds',
      actor,
      'admin',
      `${title}: Advance ₹${month.advanceReceived}, Reserve ₹${month.reserveFund}, Opening ₹${month.openingBalance}`,
    );
    await writeDb(db);
    res.json({ ok: true, month });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update funds' });
  }
});

app.post('/api/months/:title/advances', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.title);
    const { person, amount, actor = 'Admin' } = req.body || {};
    const cleanPerson = String(person || '').trim();
    const numAmount = Number(amount);
    if (!cleanPerson || !Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Person and positive amount are required' });
    }
    const db = await readDb();
    const month = db.months[title];
    if (!month) return res.status(404).json({ error: 'Month not found' });

    month.advancesGiven.push({
      id: `adv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      person: cleanPerson,
      amount: numAmount,
    });
    appendAuditToDb(db, 'Advance Given', actor, 'admin', `${title}: ₹${numAmount} → ${cleanPerson}`);
    await writeDb(db);
    res.json({ ok: true, advancesGiven: month.advancesGiven });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to add advance' });
  }
});

app.delete('/api/months/:title/advances/:id', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.title);
    const db = await readDb();
    const month = db.months[title];
    if (!month) return res.status(404).json({ error: 'Month not found' });
    month.advancesGiven = month.advancesGiven.filter((a) => a.id !== req.params.id);
    await writeDb(db);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to delete advance' });
  }
});

app.post('/api/months/:title/import', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.title);
    const { rows = [], actor = 'Admin' } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'No rows provided to import' });
    }
    const db = await readDb();
    const month = db.months[title];
    if (!month) return res.status(404).json({ error: 'Month not found' });

    let added = 0;
    for (const r of rows) {
      const amount = Number(r.amount);
      if (!r.category || !Number.isFinite(amount) || amount <= 0) continue;
      month.entries.push({
        id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        date: formatSheetDate(String(r.date || '')),
        category: String(r.category).trim(),
        amount,
        bill: Boolean(r.bill),
        paidBy: String(r.paidBy || 'Other Devotee').trim(),
        billsAttachment: String(r.billsAttachment || '').trim(),
        comments: String(r.comments || '').trim(),
        submittedBy: actor,
        submittedRole: 'admin',
        status: 'approved',
        createdAt: new Date().toISOString(),
        reviewedAt: new Date().toISOString(),
        reviewedBy: actor,
      });
      added++;
    }
    appendAuditToDb(db, 'Imported Entries', actor, 'admin', `Imported ${added} rows into "${title}"`);
    await writeDb(db);
    res.json({ ok: true, added });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Import failed' });
  }
});

app.post('/api/entries', async (req, res) => {
  try {
    const {
      monthTitle,
      date,
      category,
      amount,
      bill,
      paidBy,
      billsAttachment = '',
      comments = '',
      submittedBy,
      submittedRole = 'user',
      approveImmediately = false,
    } = req.body || {};

    const numAmount = Number(amount);
    if (!monthTitle || !date || !category || !paidBy || !Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Date, category, paidBy, and a positive amount are required.' });
    }

    const db = await readDb();
    const month = db.months[monthTitle];
    if (!month) return res.status(404).json({ error: `Month "${monthTitle}" not found.` });

    const role: UserRole = submittedRole === 'admin' ? 'admin' : 'user';
    const isApproved =
      role === 'admin' ? Boolean(approveImmediately) : db.settings.directUserApprove;

    const entry: LedgerEntry = {
      id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: formatSheetDate(String(date)),
      category: String(category).trim(),
      amount: numAmount,
      bill: Boolean(bill),
      paidBy: String(paidBy).trim(),
      billsAttachment: String(billsAttachment || '').trim(),
      comments: String(comments || '').trim(),
      submittedBy: String(submittedBy || paidBy),
      submittedRole: role,
      status: isApproved ? 'approved' : 'pending',
      createdAt: new Date().toISOString(),
      ...(isApproved ? { reviewedAt: new Date().toISOString(), reviewedBy: role === 'admin' ? 'Admin' : 'Auto-Approved' } : {}),
    };

    month.entries.push(entry);
    appendAuditToDb(
      db,
      isApproved ? 'Entry Added' : 'Entry Submitted',
      entry.submittedBy,
      role,
      `₹${entry.amount} • ${entry.category} (${monthTitle})`,
    );
    await writeDb(db);
    res.json({ ok: true, entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to save entry' });
  }
});

app.patch('/api/entries/:monthTitle/:id', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.monthTitle);
    const db = await readDb();
    const month = db.months[title];
    if (!month) return res.status(404).json({ error: 'Month not found' });

    const idx = month.entries.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Entry not found' });

    const u = req.body || {};
    const existing = month.entries[idx];
    month.entries[idx] = {
      ...existing,
      date: u.date !== undefined ? formatSheetDate(String(u.date)) : existing.date,
      category: u.category ?? existing.category,
      amount: u.amount !== undefined ? Number(u.amount) : existing.amount,
      bill: u.bill !== undefined ? Boolean(u.bill) : existing.bill,
      paidBy: u.paidBy ?? existing.paidBy,
      billsAttachment: u.billsAttachment ?? existing.billsAttachment,
      comments: u.comments ?? existing.comments,
    };
    await writeDb(db);
    res.json({ ok: true, entry: month.entries[idx] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update entry' });
  }
});

app.post('/api/entries/:monthTitle/:id/approve', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.monthTitle);
    const { reviewedBy = 'Admin' } = req.body || {};
    const db = await readDb();
    const month = db.months[title];
    if (!month) return res.status(404).json({ error: 'Month not found' });

    const entry = month.entries.find((e) => e.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });

    entry.status = 'approved';
    entry.reviewedAt = new Date().toISOString();
    entry.reviewedBy = reviewedBy;
    delete entry.rejectReason;

    appendAuditToDb(db, 'Entry Approved', reviewedBy, 'admin', `₹${entry.amount} • ${entry.category} (${title})`);
    await writeDb(db);
    res.json({ ok: true, entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to approve entry' });
  }
});

app.post('/api/entries/:monthTitle/:id/reject', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.monthTitle);
    const { reviewedBy = 'Admin', reason = '' } = req.body || {};
    const db = await readDb();
    const month = db.months[title];
    if (!month) return res.status(404).json({ error: 'Month not found' });

    const entry = month.entries.find((e) => e.id === req.params.id);
    if (!entry) return res.status(404).json({ error: 'Entry not found' });

    entry.status = 'rejected';
    entry.reviewedAt = new Date().toISOString();
    entry.reviewedBy = reviewedBy;
    entry.rejectReason = reason;

    appendAuditToDb(db, 'Entry Rejected', reviewedBy, 'admin', `₹${entry.amount} • ${entry.category} (${title})`);
    await writeDb(db);
    res.json({ ok: true, entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to reject entry' });
  }
});

app.delete('/api/entries/:monthTitle/:id', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.monthTitle);
    const db = await readDb();
    const month = db.months[title];
    if (!month) return res.status(404).json({ error: 'Month not found' });

    month.entries = month.entries.filter((e) => e.id !== req.params.id);
    await writeDb(db);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to delete entry' });
  }
});

const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Sreyas Finance Tracker API listening on http://localhost:${PORT}`);
});
