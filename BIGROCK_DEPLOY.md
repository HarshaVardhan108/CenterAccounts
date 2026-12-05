# Deploying Sreyas Finance Tracker on BigRock PHP Hosting

This project builds into a static React bundle (`dist/`) paired with a **zero-dependency PHP 7.4/8.x backend** (`dist/api/`) — no Node.js, Composer, or Google API keys needed!

Monthly expenses are stored cleanly in `api/data/finance-db.json` and exported as **Excel (`.xlsx`) workbooks** (with live running balance & `SUMIF` formulas) or **one-click copy-paste rows** ready to paste straight into your Google Sheet.

---

## 1. Build the Production Bundle

Run locally in `e:\Projects\Accounts`:

```bash
npm run build
```

Everything you need for BigRock cPanel is generated inside **`dist/`** (`index.html`, `assets/`, `.htaccess`, and `api/`).

---

## 2. Upload to BigRock cPanel

1. Open **BigRock cPanel → File Manager** and navigate to `public_html/` (or a subfolder like `public_html/accounts/`).
2. Upload all contents of `dist/` (make sure hidden dotfiles like `.htaccess` and `api/data/.htaccess` are included).
3. Ensure `api/data/` has write permissions (`755`).
4. *(Optional)* Copy `api/config.sample.php` to `api/config.php` if you want to customize `default_admin_pin` before first launch.

---

## 3. Verify Live

- Visit `https://your-domain.com/api/health` → should return `{"ok":true,"runtime":"bigrock-php","mode":"excel-export"}`.
- Visit `https://your-domain.com/` → loads the Finance Tracker!

Default **Admin PIN**: `1080` (unlock inside the **Roles** tab).
