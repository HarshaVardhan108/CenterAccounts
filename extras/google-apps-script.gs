/**
 * Google Apps Script Bridge for BigRock PHP Finance Tracker
 *
 * Setup (1 minute):
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Paste this entire file into Code.gs and save.
 * 3. (Optional) Set SHARED_SECRET below and put the same value in api/config.php.
 * 4. Click Deploy -> New deployment -> Type: Web app
 *    - Execute as: Me (your Google account)
 *    - Who has access: Anyone
 * 5. Copy the Web App URL (https://script.google.com/macros/s/.../exec)
 *    and paste it into `apps_script_url` inside `api/config.php` on BigRock.
 */

const SHARED_SECRET = '';

function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (SHARED_SECRET && req.secret !== SHARED_SECRET) {
      return jsonOut({ ok: false, error: 'Unauthorized secret' });
    }

    const ss = req.spreadsheetId
      ? SpreadsheetApp.openById(req.spreadsheetId)
      : SpreadsheetApp.getActiveSpreadsheet();

    switch (req.action) {
      case 'listSheets': {
        const tabs = ss.getSheets().map(function (s) {
          return { id: s.getSheetId(), title: s.getName() };
        });
        return jsonOut({ ok: true, tabs: tabs });
      }

      case 'readRange': {
        const range = ss.getRange(req.range);
        const values =
          req.valueRenderOption === 'FORMULA'
            ? range.getFormulas()
            : range.getDisplayValues();
        return jsonOut({ ok: true, values: values });
      }

      case 'batchWrite': {
        const ops = req.data || [];
        ops.forEach(function (op) {
          const r = ss.getRange(op.range);
          r.setValues(op.values);
        });
        SpreadsheetApp.flush();
        return jsonOut({ ok: true });
      }

      case 'addSheet': {
        const created = ss.insertSheet(req.title);
        return jsonOut({ ok: true, sheetId: created.getSheetId(), title: created.getName() });
      }

      default:
        return jsonOut({ ok: false, error: 'Unknown action: ' + req.action });
    }
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
