<?php

class SheetsClient
{
    private array $config;
    private string $spreadsheetId;

    private const DEFAULT_EXPENSE_HEADS = [
        ['name' => 'Adhoc Grocery', 'billRequired' => 'Yes'],
        ['name' => 'Auto Charges', 'billRequired' => 'No'],
        ['name' => 'Bus Charges', 'billRequired' => 'Yes'],
        ['name' => 'Cook Salary', 'billRequired' => 'Yes'],
        ['name' => 'Electricity Bill', 'billRequired' => 'Yes'],
        ['name' => 'Flowers for the Deity', 'billRequired' => 'No'],
        ['name' => 'Followup Prasadam', 'billRequired' => 'No'],
        ['name' => 'Fruits', 'billRequired' => 'No'],
        ['name' => 'Fuel for 2 wheelers', 'billRequired' => 'Yes'],
        ['name' => 'Gas Cylinder', 'billRequired' => 'Yes'],
        ['name' => 'Milk & Curd', 'billRequired' => 'No'],
        ['name' => 'Other', 'billRequired' => 'No'],
        ['name' => 'Rent', 'billRequired' => 'Yes'],
        ['name' => 'Water Cans', 'billRequired' => 'No'],
        ['name' => 'Stationary (Xerox)', 'billRequired' => 'Yes'],
        ['name' => 'Two Wheeler Maintainance', 'billRequired' => 'Yes'],
        ['name' => 'Vegetables', 'billRequired' => 'Yes'],
    ];

    private const DEFAULT_PAID_BY = [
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

    public function __construct(array $config)
    {
        $this->config = $config;
        $this->spreadsheetId = $config['spreadsheet_id'] ?? '1-HgtV_s4eJoDm_1sklS4DrNFPv6IRyp_LwHdIX6CoWA';
    }

    public function getSpreadsheetId(): string
    {
        return $this->spreadsheetId;
    }

    public function getActiveMode(): string
    {
        $mode = $this->config['auth_mode'] ?? 'auto';
        $saPath = $this->config['service_account_json'] ?? '';
        $hasSa = $saPath && file_exists($saPath);
        $hasScript = !empty($this->config['apps_script_url']);

        if ($mode === 'service_account') {
            return $hasSa ? 'service_account' : 'unconfigured';
        }
        if ($mode === 'apps_script') {
            return $hasScript ? 'apps_script' : 'unconfigured';
        }
        if ($hasSa) return 'service_account';
        if ($hasScript) return 'apps_script';
        return 'unconfigured';
    }

    private function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private function httpRequest(string $method, string $url, array $headers = [], ?string $body = null): array
    {
        if (!function_exists('curl_init')) {
            throw new RuntimeException('PHP cURL extension is required on BigRock hosting.');
        }
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_TIMEOUT => 25,
            CURLOPT_HTTPHEADER => $headers,
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        $resp = curl_exec($ch);
        $err = curl_error($ch);
        $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($resp === false) {
            throw new RuntimeException('HTTP request failed: ' . $err);
        }
        $decoded = json_decode($resp, true);
        if ($status >= 400) {
            $msg = $decoded['error']['message'] ?? $decoded['error'] ?? $resp;
            throw new RuntimeException("Google Sheets API error ($status): $msg");
        }
        return is_array($decoded) ? $decoded : ['raw' => $resp];
    }

    private function getServiceAccountToken(): string
    {
        $saPath = $this->config['service_account_json'] ?? '';
        if (!$saPath || !file_exists($saPath)) {
            throw new RuntimeException('Missing api/credentials.json (or set apps_script_url in api/config.php).');
        }

        $dataDir = $this->config['data_dir'] ?? (__DIR__ . '/data');
        if (!is_dir($dataDir)) @mkdir($dataDir, 0755, true);
        $cachePath = rtrim($dataDir, '/\\') . DIRECTORY_SEPARATOR . 'token-cache.json';

        if (file_exists($cachePath)) {
            $cached = json_decode(file_get_contents($cachePath) ?: '{}', true);
            if (!empty($cached['access_token']) && ($cached['expires_at'] ?? 0) > time() + 60) {
                return $cached['access_token'];
            }
        }

        $creds = json_decode(file_get_contents($saPath) ?: '{}', true);
        $clientEmail = $creds['client_email'] ?? '';
        $privateKey = $creds['private_key'] ?? '';
        if (!$clientEmail || !$privateKey) {
            throw new RuntimeException('Invalid credentials.json: missing client_email or private_key.');
        }

        $now = time();
        $header = $this->base64UrlEncode(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
        $claims = $this->base64UrlEncode(json_encode([
            'iss' => $clientEmail,
            'scope' => 'https://www.googleapis.com/auth/spreadsheets',
            'aud' => 'https://oauth2.googleapis.com/token',
            'exp' => $now + 3600,
            'iat' => $now,
        ]));

        $signature = '';
        $ok = openssl_sign("$header.$claims", $signature, $privateKey, OPENSSL_ALGO_SHA256);
        if (!$ok) {
            throw new RuntimeException('OpenSSL failed to sign Service Account JWT.');
        }
        $jwt = "$header.$claims." . $this->base64UrlEncode($signature);

        $tokenResp = $this->httpRequest(
            'POST',
            'https://oauth2.googleapis.com/token',
            ['Content-Type: application/x-www-form-urlencoded'],
            http_build_query([
                'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                'assertion' => $jwt,
            ])
        );

        $accessToken = $tokenResp['access_token'] ?? '';
        if (!$accessToken) {
            throw new RuntimeException('Failed to obtain Google OAuth access token.');
        }

        @file_put_contents($cachePath, json_encode([
            'access_token' => $accessToken,
            'expires_at' => $now + intval($tokenResp['expires_in'] ?? 3500),
        ]));

        return $accessToken;
    }

    private function callAppsScript(string $action, array $payload = []): array
    {
        $url = $this->config['apps_script_url'] ?? '';
        if (!$url) {
            throw new RuntimeException('Google Apps Script URL is not configured in api/config.php.');
        }
        $body = json_encode(array_merge($payload, [
            'action' => $action,
            'spreadsheetId' => $this->spreadsheetId,
            'secret' => $this->config['apps_script_secret'] ?? '',
        ]));
        $resp = $this->httpRequest('POST', $url, ['Content-Type: application/json'], $body);
        if (isset($resp['ok']) && $resp['ok'] === false) {
            throw new RuntimeException($resp['error'] ?? 'Apps Script error');
        }
        return $resp;
    }

    private function parseNumeric($val): float
    {
        if (is_int($val) || is_float($val)) return (float)$val;
        if (!is_string($val)) return 0.0;
        $cleaned = trim(str_replace(['₹', ',', ' '], '', $val));
        if ($cleaned === '' || !is_numeric($cleaned)) return 0.0;
        return (float)$cleaned;
    }

    private function parseBool($val): bool
    {
        if (is_bool($val)) return $val;
        if (!is_string($val)) return false;
        $u = strtoupper(trim($val));
        return $u === 'TRUE' || $u === 'YES' || $u === '1';
    }

    private function quoteSheetName(string $title): string
    {
        return "'" . str_replace("'", "''", $title) . "'";
    }

    public function formatSheetDate(string $inputDate): string
    {
        $trimmed = trim($inputDate);
        if (preg_match('/^\d{1,2}-[A-Za-z]{3}$/', $trimmed)) {
            return $trimmed;
        }
        $ts = strtotime($trimmed);
        if ($ts === false) return $trimmed;
        return date('j-M', $ts);
    }

    public function listSheets(): array
    {
        $mode = $this->getActiveMode();
        if ($mode === 'unconfigured') {
            throw new RuntimeException(
                'BigRock PHP is not connected to Google Sheets yet. Upload api/credentials.json or set apps_script_url in api/config.php.'
            );
        }
        if ($mode === 'apps_script') {
            $resp = $this->callAppsScript('listSheets');
            return $resp['tabs'] ?? [];
        }

        $token = $this->getServiceAccountToken();
        $url = "https://sheets.googleapis.com/v4/spreadsheets/{$this->spreadsheetId}?fields=sheets.properties(sheetId,title)";
        $resp = $this->httpRequest('GET', $url, ["Authorization: Bearer $token"]);
        $tabs = [];
        foreach (($resp['sheets'] ?? []) as $sheet) {
            $props = $sheet['properties'] ?? [];
            $tabs[] = [
                'id' => (int)($props['sheetId'] ?? 0),
                'title' => (string)($props['title'] ?? ''),
            ];
        }
        return $tabs;
    }

    private function readRange(string $range, string $renderOption = 'FORMATTED_VALUE'): array
    {
        $mode = $this->getActiveMode();
        if ($mode === 'apps_script') {
            $resp = $this->callAppsScript('readRange', ['range' => $range, 'valueRenderOption' => $renderOption]);
            return $resp['values'] ?? [];
        }

        $token = $this->getServiceAccountToken();
        $encodedRange = rawurlencode($range);
        $url = "https://sheets.googleapis.com/v4/spreadsheets/{$this->spreadsheetId}/values/{$encodedRange}?valueRenderOption={$renderOption}";
        $resp = $this->httpRequest('GET', $url, ["Authorization: Bearer $token"]);
        return $resp['values'] ?? [];
    }

    private function batchWriteValues(array $dataOps): void
    {
        $mode = $this->getActiveMode();
        if ($mode === 'apps_script') {
            $this->callAppsScript('batchWrite', ['data' => $dataOps]);
            return;
        }

        $token = $this->getServiceAccountToken();
        $url = "https://sheets.googleapis.com/v4/spreadsheets/{$this->spreadsheetId}/values:batchUpdate";
        $payload = json_encode([
            'valueInputOption' => 'USER_ENTERED',
            'data' => $dataOps,
        ]);
        $this->httpRequest('POST', $url, [
            "Authorization: Bearer $token",
            'Content-Type: application/json',
        ], $payload);
    }

    public function readSheetTab(string $tabTitle): array
    {
        if ($this->getActiveMode() === 'unconfigured') {
            throw new RuntimeException(
                'BigRock PHP is not connected to Google Sheets yet. Upload api/credentials.json or set apps_script_url in api/config.php.'
            );
        }

        $range = $this->quoteSheetName($tabTitle) . '!A1:N260';
        $rows = $this->readRange($range, 'FORMATTED_VALUE');

        $is8Col = strtolower(trim((string)($rows[1][0] ?? ''))) === 'reserve fund';
        $schemaType = $is8Col ? '8col' : '7col';
        $headerRowIndex = $is8Col ? 4 : 3;
        $headerRowNumber = $headerRowIndex + 1;
        $dataStartIndex = $headerRowIndex + 1;
        $dataStartRow = $dataStartIndex + 1;

        $advanceReceived = $this->parseNumeric($rows[0][4] ?? 0);
        $reserveFund = $is8Col ? $this->parseNumeric($rows[1][4] ?? 0) : 0.0;
        $openingBalance = $is8Col ? $this->parseNumeric($rows[2][4] ?? 0) : $this->parseNumeric($rows[1][4] ?? 0);
        $totalFundsCell = $is8Col ? $this->parseNumeric($rows[3][4] ?? 0) : $this->parseNumeric($rows[2][4] ?? 0);
        $totalFunds = $totalFundsCell ?: ($advanceReceived + $reserveFund + $openingBalance);

        $transactions = [];
        $firstEmptyRowNumber = -1;
        $seenPaidBy = array_fill_keys(self::DEFAULT_PAID_BY, true);

        $rowCount = count($rows);
        for ($i = $dataStartIndex; $i < $rowCount; $i++) {
            $row = $rows[$i] ?? [];
            $date = trim((string)($row[0] ?? ''));
            $category = trim((string)($row[1] ?? ''));
            $amountRaw = trim((string)($row[2] ?? ''));
            $paidBy = trim((string)($row[5] ?? ''));
            $billsAttachment = $is8Col ? trim((string)($row[6] ?? '')) : '';
            $comments = $is8Col ? trim((string)($row[7] ?? '')) : trim((string)($row[6] ?? ''));

            $hasEntryData = ($date !== '' || $category !== '' || $amountRaw !== '' || $paidBy !== '' || $comments !== '' || $billsAttachment !== '');
            if (!$hasEntryData) {
                if ($firstEmptyRowNumber === -1) {
                    $firstEmptyRowNumber = $i + 1;
                }
                continue;
            }

            if ($paidBy !== '') {
                $seenPaidBy[$paidBy] = true;
            }

            $transactions[] = [
                'rowNumber' => $i + 1,
                'date' => $date,
                'category' => $category,
                'amount' => $this->parseNumeric($amountRaw),
                'bill' => $this->parseBool($row[3] ?? false),
                'availBalance' => $this->parseNumeric($row[4] ?? 0),
                'paidBy' => $paidBy,
                'billsAttachment' => $billsAttachment,
                'comments' => $comments,
            ];
        }

        if ($firstEmptyRowNumber === -1) {
            $firstEmptyRowNumber = max($dataStartRow, $rowCount + 1);
        }

        // Parse Expense Heads summary (cols J-L or K-M)
        $headCol = $is8Col ? 10 : 9;
        $headStartRow = $is8Col ? 3 : 2;
        $parsedHeads = [];

        for ($r = $headStartRow; $r < $headStartRow + 20 && $r < $rowCount; $r++) {
            $row = $rows[$r] ?? [];
            $name = trim((string)($row[$headCol] ?? ''));
            $lower = strtolower($name);
            if ($name === '' || str_contains($lower, 'total') || str_contains($lower, 'details of expense')) {
                continue;
            }
            $amt = $this->parseNumeric($row[$headCol + 1] ?? 0);
            $billRaw = strtolower(trim((string)($row[$headCol + 2] ?? '')));
            $billReq = $billRaw === 'yes' ? 'Yes' : ($billRaw === 'no' ? 'No' : 'Optional');
            $parsedHeads[] = [
                'name' => $name,
                'amount' => $amt,
                'billRequired' => $billReq,
            ];
        }

        if (count($parsedHeads) === 0) {
            foreach (self::DEFAULT_EXPENSE_HEADS as $head) {
                $sum = 0.0;
                foreach ($transactions as $t) {
                    if (strcasecmp($t['category'], $head['name']) === 0) {
                        $sum += $t['amount'];
                    }
                }
                $parsedHeads[] = [
                    'name' => $head['name'],
                    'amount' => $sum,
                    'billRequired' => $head['billRequired'],
                ];
            }
        }

        // Parse ADVANCES GIVEN TO block
        $advancesGiven = [];
        $totalAdvanceGiven = 0.0;
        $advLabelCol = $is8Col ? 10 : 9;
        $advStartIdx = -1;
        foreach ($rows as $idx => $r) {
            if (strtoupper(trim((string)($r[$advLabelCol] ?? ''))) === 'ADVANCES GIVEN TO') {
                $advStartIdx = $idx;
                break;
            }
        }
        if ($advStartIdx !== -1) {
            for ($r = $advStartIdx + 1; $r < $rowCount && $r < $advStartIdx + 20; $r++) {
                $row = $rows[$r] ?? [];
                $label = trim((string)($row[$advLabelCol] ?? ''));
                $totalLabel = strtolower(trim((string)($row[$advLabelCol - 1] ?? '')));
                if (str_contains($totalLabel, 'total advance')) {
                    $totalAdvanceGiven = $this->parseNumeric($row[$advLabelCol + 1] ?? 0);
                    break;
                }
                if ($label !== '') {
                    $advancesGiven[] = [
                        'person' => $label,
                        'amount' => $this->parseNumeric($row[$advLabelCol + 1] ?? 0),
                    ];
                }
            }
        }
        if ($totalAdvanceGiven === 0.0 && count($advancesGiven) > 0) {
            foreach ($advancesGiven as $a) {
                $totalAdvanceGiven += $a['amount'];
            }
        }

        $totalSpent = 0.0;
        foreach ($transactions as $t) {
            $totalSpent += $t['amount'];
        }
        $lastTx = count($transactions) > 0 ? $transactions[count($transactions) - 1] : null;
        $currentBalance = $lastTx ? $lastTx['availBalance'] : ($totalFunds - $totalSpent);

        return [
            'tabTitle' => $tabTitle,
            'schemaType' => $schemaType,
            'headerRowNumber' => $headerRowNumber,
            'dataStartRow' => $dataStartRow,
            'firstEmptyRowNumber' => $firstEmptyRowNumber,
            'advanceReceived' => $advanceReceived,
            'reserveFund' => $reserveFund,
            'openingBalance' => $openingBalance,
            'totalFunds' => $totalFunds,
            'totalSpent' => $totalSpent,
            'currentBalance' => $currentBalance,
            'transactions' => $transactions,
            'expenseHeads' => $parsedHeads,
            'advancesGiven' => $advancesGiven,
            'totalAdvanceGiven' => $totalAdvanceGiven,
            'paidByOptions' => array_keys($seenPaidBy),
            'fetchedAt' => gmdate('c'),
        ];
    }

    public function writeExpenseToSheet(array $payload): array
    {
        try {
            $sheet = $this->readSheetTab($payload['tabTitle']);
            $row = $sheet['firstEmptyRowNumber'];
            $prefix = $this->quoteSheetName($payload['tabTitle']);
            $formattedDate = $this->formatSheetDate($payload['date']);

            $formulaRows = $this->readRange("{$prefix}!E{$row}:E{$row}", 'FORMULA');
            $existingE = trim((string)($formulaRows[0][0] ?? ''));

            $ops = [
                [
                    'range' => "{$prefix}!A{$row}:D{$row}",
                    'values' => [[$formattedDate, $payload['category'], (float)$payload['amount'], (bool)$payload['bill']]],
                ],
            ];

            if (!str_starts_with($existingE, '=')) {
                $prevCell = $row === $sheet['dataStartRow']
                    ? 'E' . ($sheet['headerRowNumber'] - 1)
                    : 'E' . ($row - 1);
                $ops[] = [
                    'range' => "{$prefix}!E{$row}",
                    'values' => [["={$prevCell}-C{$row}"]],
                ];
            }

            if ($sheet['schemaType'] === '8col') {
                $ops[] = [
                    'range' => "{$prefix}!F{$row}:H{$row}",
                    'values' => [[$payload['paidBy'], $payload['billsAttachment'] ?? '', $payload['comments'] ?? '']],
                ];
            } else {
                $ops[] = [
                    'range' => "{$prefix}!F{$row}:G{$row}",
                    'values' => [[$payload['paidBy'], $payload['comments'] ?? '']],
                ];
            }

            $this->batchWriteValues($ops);
            return ['ok' => true, 'rowNumber' => $row];
        } catch (Throwable $e) {
            return ['ok' => false, 'error' => $e->getMessage()];
        }
    }

    public function updateFundsInSheet(string $tabTitle, array $funds): array
    {
        try {
            $sheet = $this->readSheetTab($tabTitle);
            $prefix = $this->quoteSheetName($tabTitle);
            $ops = [];

            if (isset($funds['advanceReceived'])) {
                $ops[] = ['range' => "{$prefix}!E1", 'values' => [[(float)$funds['advanceReceived']]]];
            }
            if ($sheet['schemaType'] === '8col') {
                if (isset($funds['reserveFund'])) {
                    $ops[] = ['range' => "{$prefix}!E2", 'values' => [[(float)$funds['reserveFund']]]];
                }
                if (isset($funds['openingBalance'])) {
                    $ops[] = ['range' => "{$prefix}!E3", 'values' => [[(float)$funds['openingBalance']]]];
                }
            } elseif (isset($funds['openingBalance'])) {
                $ops[] = ['range' => "{$prefix}!E2", 'values' => [[(float)$funds['openingBalance']]]];
            }

            if (count($ops) > 0) {
                $this->batchWriteValues($ops);
            }
            return ['ok' => true];
        } catch (Throwable $e) {
            return ['ok' => false, 'error' => $e->getMessage()];
        }
    }

    public function createMonthlyTab(string $newTitle, float $opening = 0, float $advance = 0, float $reserve = 0): array
    {
        try {
            $mode = $this->getActiveMode();
            if ($mode === 'apps_script') {
                $this->callAppsScript('addSheet', ['title' => $newTitle]);
            } else {
                $token = $this->getServiceAccountToken();
                $url = "https://sheets.googleapis.com/v4/spreadsheets/{$this->spreadsheetId}:batchUpdate";
                $this->httpRequest('POST', $url, [
                    "Authorization: Bearer $token",
                    'Content-Type: application/json',
                ], json_encode([
                    'requests' => [['addSheet' => ['properties' => ['title' => $newTitle]]]],
                ]));
            }

            $prefix = $this->quoteSheetName($newTitle);
            $headRows = [];
            foreach (self::DEFAULT_EXPENSE_HEADS as $idx => $head) {
                $rowNum = $idx + 4;
                $headRows[] = [
                    $head['name'],
                    "=sumif(B:B,K{$rowNum},C:C)",
                    $head['billRequired'] === 'Optional' ? '' : $head['billRequired'],
                ];
            }

            $templateRows = [];
            for ($r = 6; $r <= 45; $r++) {
                $prev = $r === 6 ? 'E4' : 'E' . ($r - 1);
                $templateRows[] = ['', '', '', false, "={$prev}-C{$r}"];
            }

            $this->batchWriteValues([
                [
                    'range' => "{$prefix}!A1:E5",
                    'values' => [
                        ['Advance Received', '', '', '', $advance],
                        ['Reserve Fund', '', '', '', $reserve],
                        ['Opening Balance', '', '', '', $opening],
                        ['Total', '', '', '', '=E2+E3+E1'],
                        ['Date', 'Detail of the Expense', 'Amount ', 'Bill - Yes/No', 'Avail Balance'],
                    ],
                ],
                [
                    'range' => "{$prefix}!F5:H5",
                    'values' => [['Paid By', 'Bills Attachment', 'Comments']],
                ],
                [
                    'range' => "{$prefix}!K2:M22",
                    'values' => array_merge(
                        [
                            ["Expense Heads  (Don't Change - FORMULA)", '', ''],
                            ['Details of Expense', 'Amount', 'Bill'],
                        ],
                        $headRows,
                        [
                            ['', '', ''],
                            ['Total', '=SUM(L4:L20)', ''],
                        ]
                    ),
                ],
                [
                    'range' => "{$prefix}!A6:E45",
                    'values' => $templateRows,
                ],
            ]);

            return ['ok' => true];
        } catch (Throwable $e) {
            return ['ok' => false, 'error' => $e->getMessage()];
        }
    }
}
