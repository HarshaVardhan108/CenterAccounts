import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  createMonthlyTab,
  listSheets,
  ParsedSheetData,
  readSheetTab,
  SPREADSHEET_ID,
  updateFundsInSheet,
  writeExpenseToSheet,
} from './sheetsService.js';
import { appendAudit, QueuedEntry, readStore, writeStore } from './store.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Simple in-memory cache so tab switching is snappy
const sheetCache = new Map<string, { data: ParsedSheetData; cachedAt: number }>();
let tabsCache: { data: Array<{ id: number; title: string }>; cachedAt: number } | null = null;
const CACHE_TTL_MS = 30_000;

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, spreadsheetId: SPREADSHEET_ID, account: process.env.AGY_ACCOUNT || 'umapathi2harsha@gmail.com' });
});

app.get('/api/sheets', async (req, res) => {
  try {
    const force = req.query.refresh === '1';
    if (!force && tabsCache && Date.now() - tabsCache.cachedAt < CACHE_TTL_MS * 2) {
      return res.json({ tabs: tabsCache.data, spreadsheetId: SPREADSHEET_ID });
    }
    const tabs = await listSheets();
    tabsCache = { data: tabs, cachedAt: Date.now() };
    res.json({ tabs, spreadsheetId: SPREADSHEET_ID });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to list spreadsheet tabs' });
  }
});

app.get('/api/sheet/:title', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.title);
    const force = req.query.refresh === '1';
    const cached = sheetCache.get(title);
    if (!force && cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      return res.json(cached.data);
    }
    const data = await readSheetTab(title);
    sheetCache.set(title, { data, cachedAt: Date.now() });
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to read spreadsheet tab' });
  }
});

app.get('/api/store', async (_req, res) => {
  try {
    const store = await readStore();
    res.json({
      queue: store.queue,
      auditLog: store.auditLog,
      settings: {
        directUserSync: store.settings.directUserSync,
        defaultTab: store.settings.defaultTab,
        customPaidBy: store.settings.customPaidBy,
        hasPin: Boolean(store.settings.adminPin),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load store' });
  }
});

app.post('/api/auth/verify-admin', async (req, res) => {
  try {
    const { pin } = req.body || {};
    const store = await readStore();
    if (!store.settings.adminPin || String(pin || '') === store.settings.adminPin) {
      return res.json({ ok: true });
    }
    return res.status(401).json({ ok: false, error: 'Invalid Admin PIN' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Auth check failed' });
  }
});

app.post('/api/settings', async (req, res) => {
  try {
    const { directUserSync, defaultTab, newPaidBy, adminPin } = req.body || {};
    const store = await readStore();
    if (typeof directUserSync === 'boolean') store.settings.directUserSync = directUserSync;
    if (typeof defaultTab === 'string' && defaultTab.trim()) store.settings.defaultTab = defaultTab.trim();
    if (typeof newPaidBy === 'string' && newPaidBy.trim()) {
      if (!store.settings.customPaidBy.includes(newPaidBy.trim())) {
        store.settings.customPaidBy.push(newPaidBy.trim());
      }
    }
    if (typeof adminPin === 'string' && adminPin.trim()) {
      store.settings.adminPin = adminPin.trim();
    }
    await writeStore(store);
    await appendAudit('Settings Updated', 'Admin', 'admin', 'Updated app sync or role configuration');
    res.json({ ok: true, settings: store.settings });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update settings' });
  }
});

app.post('/api/entries', async (req, res) => {
  try {
    const {
      tabTitle,
      date,
      category,
      amount,
      bill,
      paidBy,
      billsAttachment = '',
      comments = '',
      submittedBy,
      submittedRole = 'user',
      syncImmediately = false,
    } = req.body || {};

    const numAmount = Number(amount);
    if (!tabTitle || !date || !category || !paidBy || !Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Date, category, paidBy, and a positive amount are required.' });
    }

    const store = await readStore();
    const shouldSyncNow =
      submittedRole === 'admin' ? Boolean(syncImmediately) : store.settings.directUserSync && Boolean(syncImmediately);

    const entry: QueuedEntry = {
      id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tabTitle,
      date,
      category,
      amount: numAmount,
      bill: Boolean(bill),
      paidBy,
      billsAttachment: String(billsAttachment || ''),
      comments: String(comments || ''),
      submittedBy: String(submittedBy || paidBy),
      submittedRole: submittedRole === 'admin' ? 'admin' : 'user',
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    if (shouldSyncNow) {
      const result = await writeExpenseToSheet({
        tabTitle: entry.tabTitle,
        date: entry.date,
        category: entry.category,
        amount: entry.amount,
        bill: entry.bill,
        paidBy: entry.paidBy,
        billsAttachment: entry.billsAttachment,
        comments: entry.comments,
      });

      if (result.ok) {
        entry.status = 'synced';
        entry.sheetRowNumber = result.rowNumber;
        entry.reviewedAt = new Date().toISOString();
        entry.reviewedBy = entry.submittedBy;
        sheetCache.delete(entry.tabTitle);
      } else {
        entry.status = 'sync_failed';
        entry.syncError = result.error;
      }
    }

    store.queue.unshift(entry);
    await writeStore(store);
    await appendAudit(
      entry.status === 'synced' ? 'Entry Synced to Sheet' : 'Entry Submitted',
      entry.submittedBy,
      entry.submittedRole,
      `₹${entry.amount} • ${entry.category} (${entry.tabTitle})${entry.sheetRowNumber ? ` → Row ${entry.sheetRowNumber}` : ''}`,
    );

    res.json({ ok: true, entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to submit entry' });
  }
});

app.patch('/api/entries/:id', async (req, res) => {
  try {
    const store = await readStore();
    const idx = store.queue.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Entry not found' });

    const existing = store.queue[idx];
    const updates = req.body || {};
    store.queue[idx] = {
      ...existing,
      date: updates.date ?? existing.date,
      category: updates.category ?? existing.category,
      amount: updates.amount !== undefined ? Number(updates.amount) : existing.amount,
      bill: updates.bill !== undefined ? Boolean(updates.bill) : existing.bill,
      paidBy: updates.paidBy ?? existing.paidBy,
      billsAttachment: updates.billsAttachment ?? existing.billsAttachment,
      comments: updates.comments ?? existing.comments,
      tabTitle: updates.tabTitle ?? existing.tabTitle,
    };

    await writeStore(store);
    res.json({ ok: true, entry: store.queue[idx] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update entry' });
  }
});

app.post('/api/entries/:id/approve', async (req, res) => {
  try {
    const { reviewedBy = 'Admin', pushToSheet = true } = req.body || {};
    const store = await readStore();
    const idx = store.queue.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Entry not found' });

    const entry = store.queue[idx];
    if (pushToSheet) {
      const result = await writeExpenseToSheet({
        tabTitle: entry.tabTitle,
        date: entry.date,
        category: entry.category,
        amount: entry.amount,
        bill: entry.bill,
        paidBy: entry.paidBy,
        billsAttachment: entry.billsAttachment,
        comments: entry.comments,
      });

      if (result.ok) {
        entry.status = 'synced';
        entry.sheetRowNumber = result.rowNumber;
        entry.syncError = undefined;
        sheetCache.delete(entry.tabTitle);
      } else {
        entry.status = 'sync_failed';
        entry.syncError = result.error;
      }
    } else {
      entry.status = 'approved';
    }

    entry.reviewedAt = new Date().toISOString();
    entry.reviewedBy = reviewedBy;
    store.queue[idx] = entry;
    await writeStore(store);

    await appendAudit(
      entry.status === 'synced' ? 'Approved & Synced' : entry.status === 'approved' ? 'Approved Locally' : 'Sync Failed',
      reviewedBy,
      'admin',
      `₹${entry.amount} • ${entry.category} by ${entry.paidBy} (${entry.tabTitle})`,
    );

    res.json({ ok: entry.status !== 'sync_failed', entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to approve entry' });
  }
});

app.post('/api/entries/:id/reject', async (req, res) => {
  try {
    const { reviewedBy = 'Admin', reason = '' } = req.body || {};
    const store = await readStore();
    const idx = store.queue.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Entry not found' });

    const entry = store.queue[idx];
    entry.status = 'rejected';
    entry.reviewedAt = new Date().toISOString();
    entry.reviewedBy = reviewedBy;
    if (reason) entry.syncError = reason;

    await writeStore(store);
    await appendAudit('Entry Rejected', reviewedBy, 'admin', `₹${entry.amount} • ${entry.category} (${reason || 'No reason'})`);
    res.json({ ok: true, entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to reject entry' });
  }
});

app.delete('/api/entries/:id', async (req, res) => {
  try {
    const store = await readStore();
    store.queue = store.queue.filter((e) => e.id !== req.params.id);
    await writeStore(store);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to delete entry' });
  }
});

app.post('/api/sheet/:title/funds', async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.title);
    const { advanceReceived, reserveFund, openingBalance, actor = 'Admin' } = req.body || {};
    const result = await updateFundsInSheet(title, {
      advanceReceived: advanceReceived !== undefined ? Number(advanceReceived) : undefined,
      reserveFund: reserveFund !== undefined ? Number(reserveFund) : undefined,
      openingBalance: openingBalance !== undefined ? Number(openingBalance) : undefined,
    });
    if (result.ok) {
      sheetCache.delete(title);
      await appendAudit(
        'Updated Opening Funds',
        actor,
        'admin',
        `${title}: Advance ₹${advanceReceived ?? '-'}, Reserve ₹${reserveFund ?? '-'}, Opening ₹${openingBalance ?? '-'}`,
      );
      return res.json({ ok: true });
    }
    return res.status(result.permissionRequired ? 403 : 500).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update funds' });
  }
});

app.post('/api/sheets/create', async (req, res) => {
  try {
    const { title, openingBalance = 0, advanceReceived = 0, reserveFund = 0, actor = 'Admin' } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Tab title is required' });
    }
    const cleanTitle = String(title).trim();
    const result = await createMonthlyTab(cleanTitle, Number(openingBalance), Number(advanceReceived), Number(reserveFund));
    if (result.ok) {
      tabsCache = null;
      await appendAudit('Created Monthly Tab', actor, 'admin', `Created sheet tab "${cleanTitle}"`);
      return res.json({ ok: true, title: cleanTitle });
    }
    return res.status(result.permissionRequired ? 403 : 500).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to create monthly tab' });
  }
});

// Serve static production build when present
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
