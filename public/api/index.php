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

$store = new FinanceStore($config['data_dir'] ?? (__DIR__ . '/data'), $config['default_admin_pin'] ?? '1080');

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
            'mode' => 'excel-export',
        ]);
    }

    // POST /api/upload (base64 receipt image or PDF)
    if ($method === 'POST' && $route === 'upload') {
        $body = getJsonBody();
        $filename = (string)($body['filename'] ?? 'receipt.jpg');
        $dataBase64 = (string)($body['dataBase64'] ?? '');
        if ($dataBase64 === '') {
            jsonResponse(400, ['error' => 'No file data provided']);
        }
        $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION) ?: 'jpg');
        if ($ext === 'jpeg') $ext = 'jpg';
        $allowed = ['jpg', 'png', 'webp', 'gif', 'pdf'];
        if (!in_array($ext, $allowed, true)) {
            jsonResponse(400, ['error' => 'Only JPG, PNG, WEBP, GIF, or PDF receipts are allowed.']);
        }
        if (str_contains($dataBase64, ',')) {
            $parts = explode(',', $dataBase64, 2);
            $dataBase64 = $parts[1] ?? '';
        }
        $binary = base64_decode($dataBase64, true);
        if ($binary === false || strlen($binary) === 0 || strlen($binary) > 8 * 1024 * 1024) {
            jsonResponse(400, ['error' => 'File must be valid and under 8 MB.']);
        }
        $uploadsDir = __DIR__ . '/uploads';
        if (!is_dir($uploadsDir)) {
            @mkdir($uploadsDir, 0755, true);
        }
        $safeName = 'bill_' . time() . '_' . substr(bin2hex(random_bytes(3)), 0, 5) . '.' . $ext;
        if (file_put_contents($uploadsDir . '/' . $safeName, $binary) === false) {
            jsonResponse(500, ['error' => 'Unable to save uploaded file on server.']);
        }
        jsonResponse(200, [
            'ok' => true,
            'url' => 'api/uploads/' . $safeName,
            'filename' => $safeName,
        ]);
    }

    // GET /api/bootstrap
    if ($method === 'GET' && $route === 'bootstrap') {
        $db = $store->read();
        jsonResponse(200, [
            'activeMonth' => $db['activeMonth'],
            'months' => $db['months'],
            'settings' => [
                'directUserApprove' => (bool)($db['settings']['directUserApprove'] ?? false),
                'customPaidBy' => $db['settings']['customPaidBy'] ?? [],
                'hasPin' => !empty($db['settings']['adminPin']),
            ],
            'auditLog' => $db['auditLog'],
        ]);
    }

    // POST /api/auth/verify-admin
    if ($method === 'POST' && $route === 'auth/verify-admin') {
        $body = getJsonBody();
        $db = $store->read();
        $pin = (string)($db['settings']['adminPin'] ?? '');
        if ($pin === '' || (string)($body['pin'] ?? '') === $pin) {
            jsonResponse(200, ['ok' => true]);
        }
        jsonResponse(401, ['ok' => false, 'error' => 'Invalid Admin PIN']);
    }

    // POST /api/settings
    if ($method === 'POST' && $route === 'settings') {
        $body = getJsonBody();
        $db = $store->read();
        if (isset($body['directUserApprove'])) {
            $db['settings']['directUserApprove'] = (bool)$body['directUserApprove'];
        }
        if (!empty($body['activeMonth']) && isset($db['months'][$body['activeMonth']])) {
            $db['activeMonth'] = (string)$body['activeMonth'];
        }
        if (!empty($body['newPaidBy'])) {
            $clean = trim((string)$body['newPaidBy']);
            if ($clean !== '' && !in_array($clean, $db['settings']['customPaidBy'], true)) {
                $db['settings']['customPaidBy'][] = $clean;
            }
        }
        if (!empty($body['adminPin'])) {
            $db['settings']['adminPin'] = trim((string)$body['adminPin']);
        }
        $store->appendAudit($db, 'Settings Updated', 'Admin', 'admin', 'Updated role or app preferences');
        $store->write($db);
        jsonResponse(200, ['ok' => true]);
    }

    // POST /api/months
    if ($method === 'POST' && $route === 'months') {
        $body = getJsonBody();
        $cleanTitle = trim((string)($body['title'] ?? ''));
        if ($cleanTitle === '') {
            jsonResponse(400, ['error' => 'Month title is required']);
        }
        $db = $store->read();
        if (isset($db['months'][$cleanTitle])) {
            jsonResponse(400, ['error' => "Month \"$cleanTitle\" already exists."]);
        }
        $opening = (float)($body['openingBalance'] ?? 0);
        $db['months'][$cleanTitle] = [
            'title' => $cleanTitle,
            'advanceReceived' => (float)($body['advanceReceived'] ?? 0),
            'reserveFund' => (float)($body['reserveFund'] ?? 0),
            'openingBalance' => $opening,
            'entries' => [],
            'advancesGiven' => [],
        ];
        $db['activeMonth'] = $cleanTitle;
        $actor = (string)($body['actor'] ?? 'Admin');
        $store->appendAudit($db, 'Created Month', $actor, 'admin', "Created \"$cleanTitle\" (Opening ₹{$opening})");
        $store->write($db);
        jsonResponse(200, ['ok' => true, 'month' => $db['months'][$cleanTitle]]);
    }

    // POST /api/months/{title}/funds
    if ($method === 'POST' && preg_match('#^months/([^/]+)/funds$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $body = getJsonBody();
        $db = $store->read();
        if (!isset($db['months'][$title])) {
            jsonResponse(404, ['error' => 'Month not found']);
        }
        if (isset($body['advanceReceived'])) $db['months'][$title]['advanceReceived'] = (float)$body['advanceReceived'];
        if (isset($body['reserveFund'])) $db['months'][$title]['reserveFund'] = (float)$body['reserveFund'];
        if (isset($body['openingBalance'])) $db['months'][$title]['openingBalance'] = (float)$body['openingBalance'];

        $actor = (string)($body['actor'] ?? 'Admin');
        $adv = $db['months'][$title]['advanceReceived'];
        $res = $db['months'][$title]['reserveFund'];
        $open = $db['months'][$title]['openingBalance'];
        $store->appendAudit($db, 'Updated Funds', $actor, 'admin', "$title: Advance ₹$adv, Reserve ₹$res, Opening ₹$open");
        $store->write($db);
        jsonResponse(200, ['ok' => true, 'month' => $db['months'][$title]]);
    }

    // POST /api/months/{title}/advances
    if ($method === 'POST' && preg_match('#^months/([^/]+)/advances$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $body = getJsonBody();
        $person = trim((string)($body['person'] ?? ''));
        $amount = (float)($body['amount'] ?? 0);
        if ($person === '' || $amount <= 0) {
            jsonResponse(400, ['error' => 'Person and positive amount are required']);
        }
        $db = $store->read();
        if (!isset($db['months'][$title])) {
            jsonResponse(404, ['error' => 'Month not found']);
        }
        $db['months'][$title]['advancesGiven'][] = [
            'id' => 'adv_' . time() . '_' . substr(bin2hex(random_bytes(3)), 0, 5),
            'person' => $person,
            'amount' => $amount,
        ];
        $store->appendAudit($db, 'Advance Given', (string)($body['actor'] ?? 'Admin'), 'admin', "$title: ₹$amount → $person");
        $store->write($db);
        jsonResponse(200, ['ok' => true, 'advancesGiven' => $db['months'][$title]['advancesGiven']]);
    }

    // DELETE /api/months/{title}/advances/{id}
    if ($method === 'DELETE' && preg_match('#^months/([^/]+)/advances/([^/]+)$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $id = $m[2];
        $db = $store->read();
        if (!isset($db['months'][$title])) {
            jsonResponse(404, ['error' => 'Month not found']);
        }
        $db['months'][$title]['advancesGiven'] = array_values(
            array_filter($db['months'][$title]['advancesGiven'], fn($a) => $a['id'] !== $id)
        );
        $store->write($db);
        jsonResponse(200, ['ok' => true]);
    }

    // POST /api/months/{title}/import
    if ($method === 'POST' && preg_match('#^months/([^/]+)/import$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $body = getJsonBody();
        $rows = $body['rows'] ?? [];
        if (!is_array($rows) || count($rows) === 0) {
            jsonResponse(400, ['error' => 'No rows provided to import']);
        }
        $db = $store->read();
        if (!isset($db['months'][$title])) {
            jsonResponse(404, ['error' => 'Month not found']);
        }
        $actor = (string)($body['actor'] ?? 'Admin');
        $added = 0;
        foreach ($rows as $r) {
            $amt = (float)($r['amount'] ?? 0);
            $cat = trim((string)($r['category'] ?? ''));
            if ($cat === '' || $amt <= 0) continue;
            $db['months'][$title]['entries'][] = [
                'id' => 'ent_' . time() . '_' . substr(bin2hex(random_bytes(3)), 0, 5) . $added,
                'date' => $store->formatSheetDate((string)($r['date'] ?? '')),
                'category' => $cat,
                'amount' => $amt,
                'bill' => !empty($r['bill']),
                'paidBy' => trim((string)($r['paidBy'] ?? 'Other Devotee')),
                'billsAttachment' => trim((string)($r['billsAttachment'] ?? '')),
                'comments' => trim((string)($r['comments'] ?? '')),
                'submittedBy' => $actor,
                'submittedRole' => 'admin',
                'status' => 'approved',
                'createdAt' => gmdate('c'),
                'reviewedAt' => gmdate('c'),
                'reviewedBy' => $actor,
            ];
            $added++;
        }
        $store->appendAudit($db, 'Imported Entries', $actor, 'admin', "Imported $added rows into \"$title\"");
        $store->write($db);
        jsonResponse(200, ['ok' => true, 'added' => $added]);
    }

    // POST /api/entries
    if ($method === 'POST' && $route === 'entries') {
        $body = getJsonBody();
        $monthTitle = (string)($body['monthTitle'] ?? '');
        $date = (string)($body['date'] ?? '');
        $category = trim((string)($body['category'] ?? ''));
        $paidBy = trim((string)($body['paidBy'] ?? ''));
        $amount = (float)($body['amount'] ?? 0);

        if ($monthTitle === '' || $date === '' || $category === '' || $paidBy === '' || $amount <= 0) {
            jsonResponse(400, ['error' => 'Date, category, paidBy, and a positive amount are required.']);
        }

        $db = $store->read();
        if (!isset($db['months'][$monthTitle])) {
            jsonResponse(404, ['error' => "Month \"$monthTitle\" not found."]);
        }

        $role = ($body['submittedRole'] ?? 'user') === 'admin' ? 'admin' : 'user';
        $isApproved = $role === 'admin'
            ? !empty($body['approveImmediately'])
            : !empty($db['settings']['directUserApprove']);

        $entry = [
            'id' => 'ent_' . time() . '_' . substr(bin2hex(random_bytes(3)), 0, 5),
            'date' => $store->formatSheetDate($date),
            'category' => $category,
            'amount' => $amount,
            'bill' => !empty($body['bill']),
            'paidBy' => $paidBy,
            'billsAttachment' => trim((string)($body['billsAttachment'] ?? '')),
            'comments' => trim((string)($body['comments'] ?? '')),
            'submittedBy' => (string)($body['submittedBy'] ?? $paidBy),
            'submittedRole' => $role,
            'status' => $isApproved ? 'approved' : 'pending',
            'createdAt' => gmdate('c'),
        ];
        if ($isApproved) {
            $entry['reviewedAt'] = gmdate('c');
            $entry['reviewedBy'] = $role === 'admin' ? 'Admin' : 'Auto-Approved';
        }

        $db['months'][$monthTitle]['entries'][] = $entry;
        $store->appendAudit(
            $db,
            $isApproved ? 'Entry Added' : 'Entry Submitted',
            $entry['submittedBy'],
            $role,
            "₹{$entry['amount']} • {$entry['category']} ($monthTitle)"
        );
        $store->write($db);
        jsonResponse(200, ['ok' => true, 'entry' => $entry]);
    }

    // PATCH /api/entries/{monthTitle}/{id}
    if ($method === 'PATCH' && preg_match('#^entries/([^/]+)/([^/]+)$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $id = $m[2];
        $body = getJsonBody();
        $db = $store->read();
        if (!isset($db['months'][$title])) {
            jsonResponse(404, ['error' => 'Month not found']);
        }
        foreach ($db['months'][$title]['entries'] as $idx => $item) {
            if ($item['id'] === $id) {
                if (isset($body['date'])) $db['months'][$title]['entries'][$idx]['date'] = $store->formatSheetDate((string)$body['date']);
                foreach (['category', 'paidBy', 'billsAttachment', 'comments'] as $f) {
                    if (isset($body[$f])) $db['months'][$title]['entries'][$idx][$f] = trim((string)$body[$f]);
                }
                if (isset($body['amount'])) $db['months'][$title]['entries'][$idx]['amount'] = (float)$body['amount'];
                if (isset($body['bill'])) $db['months'][$title]['entries'][$idx]['bill'] = (bool)$body['bill'];
                $store->write($db);
                jsonResponse(200, ['ok' => true, 'entry' => $db['months'][$title]['entries'][$idx]]);
            }
        }
        jsonResponse(404, ['error' => 'Entry not found']);
    }

    // POST /api/entries/{monthTitle}/{id}/approve
    if ($method === 'POST' && preg_match('#^entries/([^/]+)/([^/]+)/approve$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $id = $m[2];
        $body = getJsonBody();
        $reviewedBy = (string)($body['reviewedBy'] ?? 'Admin');
        $db = $store->read();
        if (!isset($db['months'][$title])) {
            jsonResponse(404, ['error' => 'Month not found']);
        }
        foreach ($db['months'][$title]['entries'] as $idx => $entry) {
            if ($entry['id'] === $id) {
                $db['months'][$title]['entries'][$idx]['status'] = 'approved';
                $db['months'][$title]['entries'][$idx]['reviewedAt'] = gmdate('c');
                $db['months'][$title]['entries'][$idx]['reviewedBy'] = $reviewedBy;
                unset($db['months'][$title]['entries'][$idx]['rejectReason']);
                $store->appendAudit($db, 'Entry Approved', $reviewedBy, 'admin', "₹{$entry['amount']} • {$entry['category']} ($title)");
                $store->write($db);
                jsonResponse(200, ['ok' => true, 'entry' => $db['months'][$title]['entries'][$idx]]);
            }
        }
        jsonResponse(404, ['error' => 'Entry not found']);
    }

    // POST /api/entries/{monthTitle}/{id}/reject
    if ($method === 'POST' && preg_match('#^entries/([^/]+)/([^/]+)/reject$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $id = $m[2];
        $body = getJsonBody();
        $reviewedBy = (string)($body['reviewedBy'] ?? 'Admin');
        $reason = (string)($body['reason'] ?? '');
        $db = $store->read();
        if (!isset($db['months'][$title])) {
            jsonResponse(404, ['error' => 'Month not found']);
        }
        foreach ($db['months'][$title]['entries'] as $idx => $entry) {
            if ($entry['id'] === $id) {
                $db['months'][$title]['entries'][$idx]['status'] = 'rejected';
                $db['months'][$title]['entries'][$idx]['reviewedAt'] = gmdate('c');
                $db['months'][$title]['entries'][$idx]['reviewedBy'] = $reviewedBy;
                $db['months'][$title]['entries'][$idx]['rejectReason'] = $reason;
                $store->appendAudit($db, 'Entry Rejected', $reviewedBy, 'admin', "₹{$entry['amount']} • {$entry['category']} ($title)");
                $store->write($db);
                jsonResponse(200, ['ok' => true, 'entry' => $db['months'][$title]['entries'][$idx]]);
            }
        }
        jsonResponse(404, ['error' => 'Entry not found']);
    }

    // DELETE /api/entries/{monthTitle}/{id}
    if ($method === 'DELETE' && preg_match('#^entries/([^/]+)/([^/]+)$#', $route, $m)) {
        $title = rawurldecode($m[1]);
        $id = $m[2];
        $db = $store->read();
        if (!isset($db['months'][$title])) {
            jsonResponse(404, ['error' => 'Month not found']);
        }
        $db['months'][$title]['entries'] = array_values(
            array_filter($db['months'][$title]['entries'], fn($e) => $e['id'] !== $id)
        );
        $store->write($db);
        jsonResponse(200, ['ok' => true]);
    }

    jsonResponse(404, ['error' => "Unknown API route: $method /$route"]);
} catch (Throwable $e) {
    jsonResponse(500, ['error' => $e->getMessage()]);
}
