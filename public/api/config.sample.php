<?php
/**
 * Copy this file to `api/config.php` before uploading to BigRock cPanel.
 * `.htaccess` blocks direct web access to `config.php`, `credentials.json`, and `data/`.
 */
return [
    // Google Spreadsheet ID from:
    // https://docs.google.com/spreadsheets/d/1-HgtV_s4eJoDm_1sklS4DrNFPv6IRyp_LwHdIX6CoWA/edit
    'spreadsheet_id' => '1-HgtV_s4eJoDm_1sklS4DrNFPv6IRyp_LwHdIX6CoWA',

    // Choose 'auto', 'service_account', or 'apps_script'
    // - 'service_account': Uses Google Cloud Service Account credentials.json (native PHP openssl + curl, no Composer needed)
    // - 'apps_script': Uses a deployed Google Apps Script Web App URL (no Google Cloud project needed)
    // - 'auto': Uses credentials.json if present, otherwise falls back to apps_script_url
    'auth_mode' => 'auto',

    // Path to Google Service Account JSON key file (share the Google Sheet with its client_email as Editor)
    'service_account_json' => __DIR__ . '/credentials.json',

    // Optional: Google Apps Script Web App URL (see extras/google-apps-script.gs)
    'apps_script_url' => '',

    // Shared secret token if you set one in extras/google-apps-script.gs (optional)
    'apps_script_secret' => '',

    // Default Admin PIN for unlocking Admin Console on first boot (saved to data/app-store.json)
    'default_admin_pin' => '1080',

    // Local writable folder for queue, audit log, and OAuth token cache
    'data_dir' => __DIR__ . '/data',
];
