# Deploying Sreyas Finance Tracker on BigRock PHP Hosting

This project builds into a static React bundle (`dist/`) paired with a **zero-dependency PHP 7.4/8.x backend** (`dist/api/`) that connects natively to your Google Sheet using **cURL + OpenSSL** (no Composer or Node.js required on BigRock).

---

## 1. Build the Production Bundle

Run locally in `e:\Projects\Accounts`:

```bash
npm run build
```

Everything you need for BigRock cPanel is generated inside **`dist/`** (including `index.html`, `assets/`, `.htaccess`, and `api/`).

---

## 2. Upload to BigRock cPanel

1. Open **BigRock cPanel → File Manager** and navigate to `public_html/` (or a subfolder like `public_html/accounts/`).
2. Upload all contents of `dist/` (make sure hidden dotfiles like `.htaccess` and `api/data/.htaccess` are included).
3. Inside `api/`, rename `config.sample.php` to **`config.php`**.
4. Ensure `api/data/` has write permissions (`755`).

---

## 3. Connect BigRock PHP to Google Sheets (Pick One Option)

### Option A: Google Cloud Service Account (Recommended for Production)
1. In [Google Cloud Console](https://console.cloud.google.com/), enable **Google Sheets API**.
2. Create a **Service Account** and download its JSON key file.
3. Upload that key file as **`api/credentials.json`** on BigRock (`.htaccess` automatically blocks direct browser downloads).
4. Open your Google Sheet and click **Share** → add the Service Account's `client_email` (`...@...iam.gserviceaccount.com`) as **Editor**.

### Option B: Google Apps Script Web App (Fastest 1-Minute Setup)
1. Open your Google Sheet → **Extensions → Apps Script**.
2. Copy everything from `extras/google-apps-script.gs` into `Code.gs` and click **Save**.
3. Click **Deploy → New deployment → Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
4. Copy the generated `https://script.google.com/macros/s/.../exec` URL.
5. Paste it into `'apps_script_url'` inside **`api/config.php`** on BigRock.

---

## 4. Verify Live Connection

Open:
- `https://your-domain.com/api/health` → should return `{"ok":true,"runtime":"bigrock-php","authMode":"service_account" ...}` (or `"apps_script"`).
- `https://your-domain.com/` → loads the Finance Tracker connected live to your Google Sheet!

Default **Admin PIN** is `1080` (you can change it anytime in `api/config.php` or `api/data/app-store.json`).
