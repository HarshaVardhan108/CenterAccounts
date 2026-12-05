<?php

class FinanceStore
{
    private string $dbPath;
    private string $defaultPin;

    public function __construct(string $dataDir, string $defaultPin = '1080')
    {
        if (!is_dir($dataDir)) {
            @mkdir($dataDir, 0755, true);
        }
        $this->dbPath = rtrim($dataDir, '/\\') . DIRECTORY_SEPARATOR . 'finance-db.json';
        $this->defaultPin = $defaultPin;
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

    private function emptyMonth(string $title): array
    {
        return [
            'title' => $title,
            'advanceReceived' => 0,
            'reserveFund' => 0,
            'openingBalance' => 0,
            'entries' => [],
            'advancesGiven' => [],
        ];
    }

    private function getCurrentAndPrevTitles(): array
    {
        $current = date('M Y');
        $prev = date('M Y', strtotime('first day of last month'));
        return [$current, $prev];
    }

    private function defaultDb(): array
    {
        [$currentMonth, $previousMonth] = $this->getCurrentAndPrevTitles();
        return [
            'activeMonth' => $currentMonth,
            'months' => [
                $previousMonth => $this->emptyMonth($previousMonth),
                $currentMonth => $this->emptyMonth($currentMonth),
            ],
            'settings' => [
                'adminPin' => $this->defaultPin,
                'directUserApprove' => false,
                'customPaidBy' => [],
            ],
            'auditLog' => [],
        ];
    }

    public function read(): array
    {
        if (!file_exists($this->dbPath)) {
            $def = $this->defaultDb();
            $this->write($def);
            return $def;
        }

        $fp = @fopen($this->dbPath, 'r');
        if (!$fp) return $this->defaultDb();
        flock($fp, LOCK_SH);
        $raw = stream_get_contents($fp);
        flock($fp, LOCK_UN);
        fclose($fp);

        $parsed = json_decode($raw ?: '{}', true);
        if (!is_array($parsed)) return $this->defaultDb();

        $def = $this->defaultDb();
        [$currentMonth, $previousMonth] = $this->getCurrentAndPrevTitles();
        $months = is_array($parsed['months'] ?? null) ? $parsed['months'] : [];

        $mutated = false;
        if (!isset($months[$previousMonth])) {
            $months[$previousMonth] = $this->emptyMonth($previousMonth);
            $mutated = true;
        }
        if (!isset($months[$currentMonth])) {
            $months[$currentMonth] = $this->emptyMonth($currentMonth);
            $mutated = true;
        }

        $active = (!empty($parsed['activeMonth']) && ($parsed['activeMonth'] === $currentMonth || $parsed['activeMonth'] === $previousMonth))
            ? $parsed['activeMonth']
            : $currentMonth;

        $db = [
            'activeMonth' => $active,
            'months' => $months,
            'settings' => array_merge($def['settings'], is_array($parsed['settings'] ?? null) ? $parsed['settings'] : []),
            'auditLog' => is_array($parsed['auditLog'] ?? null) ? $parsed['auditLog'] : [],
        ];
        if ($mutated) {
            $this->write($db);
        }
        return $db;
    }

    public function write(array $db): void
    {
        $dir = dirname($this->dbPath);
        if (!is_dir($dir)) @mkdir($dir, 0755, true);

        $fp = fopen($this->dbPath, 'c+');
        if (!$fp) {
            throw new RuntimeException('Unable to write database file: ' . $this->dbPath);
        }
        flock($fp, LOCK_EX);
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($db, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    public function appendAudit(array &$db, string $action, string $actor, string $role, string $details): void
    {
        array_unshift($db['auditLog'], [
            'id' => 'log_' . time() . '_' . substr(bin2hex(random_bytes(3)), 0, 5),
            'action' => $action,
            'actor' => $actor,
            'role' => $role,
            'details' => $details,
            'timestamp' => gmdate('c'),
        ]);
        $db['auditLog'] = array_slice($db['auditLog'], 0, 150);
    }
}
