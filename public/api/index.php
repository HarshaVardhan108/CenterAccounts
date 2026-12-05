<?php

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

require_once __DIR__ . '/store.php';
require_once __DIR__ . '/sheets_client.php';

function jsonResponse(int $code, array $payload): void
{
    http_response_code($code);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function getJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

$configPath = file_exists(__DIR__ . '/config.php')
    ? __DIR__ . '/config.php'
    : __DIR__ . '/config.sample.php';
$config = require $configPath;

$store = new JsonStore($config['data_dir'] ?? (__DIR__ . '/data'), $config['default_admin_pin'] ?? '1080');
$sheets = new SheetsClient($config);

// Determine route from ?route=... (rewritten by .htaccess) or PATH_INFO / REQUEST_URI
$route = $_GET['route'] ?? '';
if ($route === '') {
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    if (preg_match('#/api/(.*)$#', $uriPath, $m)) {
        $route = $m[1];
    }
}
$route = trim($route, '/');
if (str_starts_with($route, 'index.php')) {
    $route = trim(substr($route, strlen('index.php')), '/');
}

$method = $_SERVER['REQUEST_METHOD'];

try {
    // GET /api/health
    if ($method === 'GET' && ($route === '' || $route === 'health')) {
        jsonResponse(200, [
            'ok' => true,
            'runtime' => 'bigrock-php',
            'phpVersion' => PHP_VERSION,
            'authMode' => $sheets->getActiveMode(),
            'spreadsheetId' => $sheets->getSpreadsheetId(),
        ]);
    }

    // GET /api/sheets
    if ($method === 'GET' && $route === 'sheets') {
        $tabs = $sheets->listSheets();
        jsonResponse(200, ['tabs' => $tabs, 'spreadsheetId' => $sheets->getSpreadsheetId()]);
    }

    // GET /api/sheet/{title}
    if ($method === 'GET' && preg_match('#^sheet/(.+)$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $data = $sheets->readSheetTab($title);
        jsonResponse(200, $data);
    }

    // POST /api/sheet/{title}/funds
    if ($method === 'POST' && preg_match('#^sheet/(.+)/funds$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $body = getJsonBody();
        $funds = [];
        if (isset($body['advanceReceived'])) $funds['advanceReceived'] = (float)$body['advanceReceived'];
        if (isset($body['reserveFund'])) $funds['reserveFund'] = (float)$body['reserveFund'];
        if (isset($body['openingBalance'])) $funds['openingBalance'] = (float)$body['openingBalance'];
        $res = $sheets->updateFundsInSheet($title, $funds);
        if (!$res['ok']) {
            jsonResponse(500, $res);
        }
        $store->appendAudit(
            'Updated Opening Funds',
            (string)($body['actor'] ?? 'Admin'),
            'admin',
            "$title funds updated"
        );
        jsonResponse(200, ['ok' => true]);
    }

    // POST /api/sheets/create
    if ($method === 'POST' && $route === 'sheets/create') {
        $body = getJsonBody();
        $title = trim((string)($body['title'] ?? ''));
        if ($title === '') {
            jsonResponse(400, ['error' => 'Tab title is required']);
        }
        $res = $sheets->createMonthlyTab(
            $title,
            (float)($body['openingBalance'] ?? 0),
            (float)($body['advanceReceived'] ?? 0),
            (float)($body['reserveFund'] ?? 0)
        );
        if (!$res['ok']) {
            jsonResponse(500, $res);
        }
        $store->appendAudit('Created Monthly Tab', (string)($body['actor'] ?? 'Admin'), 'admin', "Created sheet tab \"$title\"");
        jsonResponse(200, ['ok' => true, 'title' => $title]);
    }

    // GET /api/store
    if ($method === 'GET' && $route === 'store') {
        $data = $store->read();
        jsonResponse(200, [
            'queue' => $data['queue'],
            'auditLog' => $data['auditLog'],
            'settings' => [
                'directUserSync' => (bool)($data['settings']['directUserSync'] ?? false),
                'defaultTab' => (string)($data['settings']['defaultTab'] ?? 'Nov 2026'),
                'customPaidBy' => $data['settings']['customPaidBy'] ?? [],
                'hasPin' => !empty($data['settings']['adminPin']),
            ],
        ]);
    }

    // POST /api/auth/verify-admin
    if ($method === 'POST' && $route === 'auth/verify-admin') {
        $body = getJsonBody();
        $data = $store->read();
        $pin = (string)($data['settings']['adminPin'] ?? '');
        if ($pin === '' || (string)($body['pin'] ?? '') === $pin) {
            jsonResponse(200, ['ok' => true]);
        }
        jsonResponse(401, ['ok' => false, 'error' => 'Invalid Admin PIN']);
    }

    // POST /api/settings
    if ($method === 'POST' && $route === 'settings') {
        $body = getJsonBody();
        $data = $store->read();
        if (isset($body['directUserSync'])) {
            $data['settings']['directUserSync'] = (bool)$body['directUserSync'];
        }
        if (!empty($body['defaultTab'])) {
            $data['settings']['defaultTab'] = trim((string)$body['defaultTab']);
        }
        if (!empty($body['newPaidBy'])) {
            $name = trim((string)$body['newPaidBy']);
            if ($name !== '' && !in_array($name, $data['settings']['customPaidBy'], true)) {
                $data['settings']['customPaidBy'][] = $name;
            }
        }
        if (!empty($body['adminPin'])) {
            $data['settings']['adminPin'] = trim((string)$body['adminPin']);
        }
        $store->write($data);
        $store->appendAudit('Settings Updated', 'Admin', 'admin', 'Updated app sync or role configuration');
        jsonResponse(200, ['ok' => true, 'settings' => $data['settings']]);
    }

    // POST /api/entries
    if ($method === 'POST' && $route === 'entries') {
        $body = getJsonBody();
        $tabTitle = (string)($body['tabTitle'] ?? '');
        $date = (string)($body['date'] ?? '');
        $category = (string)($body['category'] ?? '');
        $paidBy = (string)($body['paidBy'] ?? '');
        $amount = (float)($body['amount'] ?? 0);

        if ($tabTitle === '' || $date === '' || $category === '' || $paidBy === '' || $amount <= 0) {
            jsonResponse(400, ['error' => 'Date, category, paidBy, and a positive amount are required.']);
        }

        $data = $store->read();
        $role = ($body['submittedRole'] ?? 'user') === 'admin' ? 'admin' : 'user';
        $syncImmediately = !empty($body['syncImmediately']);
        $shouldSyncNow = $role === 'admin'
            ? $syncImmediately
            : (!empty($data['settings']['directUserSync']) && $syncImmediately);

        $entry = [
            'id' => 'ent_' . time() . '_' . substr(bin2hex(random_bytes(3)), 0, 5),
            'tabTitle' => $tabTitle,
            'date' => $date,
            'category' => $category,
            'amount' => $amount,
            'bill' => !empty($body['bill']),
            'paidBy' => $paidBy,
            'billsAttachment' => (string)($body['billsAttachment'] ?? ''),
            'comments' => (string)($body['comments'] ?? ''),
            'submittedBy' => (string)($body['submittedBy'] ?? $paidBy),
            'submittedRole' => $role,
            'status' => 'pending',
            'createdAt' => gmdate('c'),
        ];

        if ($shouldSyncNow) {
            $res = $sheets->writeExpenseToSheet($entry);
            if ($res['ok']) {
                $entry['status'] = 'synced';
                $entry['sheetRowNumber'] = $res['rowNumber'];
                $entry['reviewedAt'] = gmdate('c');
                $entry['reviewedBy'] = $entry['submittedBy'];
            } else {
                $entry['status'] = 'sync_failed';
                $entry['syncError'] = $res['error'] ?? 'Sync failed';
            }
        }

        array_unshift($data['queue'], $entry);
        $store->write($data);
        $store->appendAudit(
            $entry['status'] === 'synced' ? 'Entry Synced to Sheet' : 'Entry Submitted',
            $entry['submittedBy'],
            $role,
            "₹{$entry['amount']} • {$entry['category']} ({$entry['tabTitle']})"
        );
        jsonResponse(200, ['ok' => true, 'entry' => $entry]);
    }

    // PATCH /api/entries/{id}
    if ($method === 'PATCH' && preg_match('#^entries/([^/]+)$#', $route, $m)) {
        $id = $m[1];
        $body = getJsonBody();
        $data = $store->read();
        foreach ($data['queue'] as $idx => $item) {
            if ($item['id'] === $id) {
                foreach (['date', 'category', 'paidBy', 'billsAttachment', 'comments', 'tabTitle'] as $f) {
                    if (isset($body[$f])) $data['queue'][$idx][$f] = $body[$f];
                }
                if (isset($body['amount'])) $data['queue'][$idx]['amount'] = (float)$body['amount'];
                if (isset($body['bill'])) $data['queue'][$idx]['bill'] = (bool)$body['bill'];
                $store->write($data);
                jsonResponse(200, ['ok' => true, 'entry' => $data['queue'][$idx]]);
            }
        }
        jsonResponse(404, ['error' => 'Entry not found']);
    }

    // POST /api/entries/{id}/approve
    if ($method === 'POST' && preg_match('#^entries/([^/]+)/approve$#', $route, $m)) {
        $id = $m[1];
        $body = getJsonBody();
        $reviewedBy = (string)($body['reviewedBy'] ?? 'Admin');
        $pushToSheet = !isset($body['pushToSheet']) || (bool)$body['pushToSheet'];

        $data = $store->read();
        foreach ($data['queue'] as $idx => $entry) {
            if ($entry['id'] === $id) {
                if ($pushToSheet) {
                    $res = $sheets->writeExpenseToSheet($entry);
                    if ($res['ok']) {
                        $entry['status'] = 'synced';
                        $entry['sheetRowNumber'] = $res['rowNumber'];
                        unset($entry['syncError']);
                    } else {
                        $entry['status'] = 'sync_failed';
                        $entry['syncError'] = $res['error'] ?? 'Sync failed';
                    }
                } else {
                    $entry['status'] = 'approved';
                }
                $entry['reviewedAt'] = gmdate('c');
                $entry['reviewedBy'] = $reviewedBy;
                $data['queue'][$idx] = $entry;
                $store->write($data);
                $store->appendAudit(
                    $entry['status'] === 'synced' ? 'Approved & Synced' : 'Sync Failed',
                    $reviewedBy,
                    'admin',
                    "₹{$entry['amount']} • {$entry['category']} by {$entry['paidBy']}"
                );
                jsonResponse(200, ['ok' => $entry['status'] !== 'sync_failed', 'entry' => $entry]);
            }
        }
        jsonResponse(404, ['error' => 'Entry not found']);
    }

    // POST /api/entries/{id}/reject
    if ($method === 'POST' && preg_match('#^entries/([^/]+)/reject$#', $route, $m)) {
        $id = $m[1];
        $body = getJsonBody();
        $reviewedBy = (string)($body['reviewedBy'] ?? 'Admin');
        $reason = (string)($body['reason'] ?? '');

        $data = $store->read();
        foreach ($data['queue'] as $idx => $entry) {
            if ($entry['id'] === $id) {
                $entry['status'] = 'rejected';
                $entry['reviewedAt'] = gmdate('c');
                $entry['reviewedBy'] = $reviewedBy;
                if ($reason !== '') $entry['syncError'] = $reason;
                $data['queue'][$idx] = $entry;
                $store->write($data);
                $store->appendAudit('Entry Rejected', $reviewedBy, 'admin', "₹{$entry['amount']} • {$entry['category']}");
                jsonResponse(200, ['ok' => true, 'entry' => $entry]);
            }
        }
        jsonResponse(404, ['error' => 'Entry not found']);
    }

    // DELETE /api/entries/{id}
    if ($method === 'DELETE' && preg_match('#^entries/([^/]+)$#', $route, $m)) {
        $id = $m[1];
        $data = $store->read();
        $data['queue'] = array_values(array_filter($data['queue'], fn($e) => $e['id'] !== $id));
        $store->write($data);
        jsonResponse(200, ['ok' => true]);
    }

    jsonResponse(404, ['error' => "Unknown API route: $method /$route"]);
} catch (Throwable $e) {
    jsonResponse(500, ['error' => $e->getMessage()]);
}
