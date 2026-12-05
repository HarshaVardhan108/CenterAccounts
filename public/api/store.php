<?php

class JsonStore
{
    private string $storePath;
    private string $defaultPin;

    public function __construct(string $dataDir, string $defaultPin = '1080')
    {
        if (!is_dir($dataDir)) {
            @mkdir($dataDir, 0755, true);
        }
        $this->storePath = rtrim($dataDir, '/\\') . DIRECTORY_SEPARATOR . 'app-store.json';
        $this->defaultPin = $defaultPin;
    }

    private function defaultData(): array
    {
        return [
            'queue' => [],
            'auditLog' => [],
            'settings' => [
                'adminPin' => $this->defaultPin,
                'directUserSync' => false,
                'defaultTab' => 'Nov 2026',
                'customPaidBy' => [],
            ],
        ];
    }

    public function read(): array
    {
        if (!file_exists($this->storePath)) {
            $data = $this->defaultData();
            $this->write($data);
            return $data;
        }

        $fp = @fopen($this->storePath, 'r');
        if (!$fp) {
            return $this->defaultData();
        }
        flock($fp, LOCK_SH);
        $raw = stream_get_contents($fp);
        flock($fp, LOCK_UN);
        fclose($fp);

        $parsed = json_decode($raw ?: '{}', true);
        if (!is_array($parsed)) {
            return $this->defaultData();
        }

        $def = $this->defaultData();
        return [
            'queue' => is_array($parsed['queue'] ?? null) ? $parsed['queue'] : [],
            'auditLog' => is_array($parsed['auditLog'] ?? null) ? $parsed['auditLog'] : [],
            'settings' => array_merge($def['settings'], is_array($parsed['settings'] ?? null) ? $parsed['settings'] : []),
        ];
    }

    public function write(array $data): void
    {
        $dir = dirname($this->storePath);
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $fp = fopen($this->storePath, 'c+');
        if (!$fp) {
            throw new RuntimeException('Unable to write store file: ' . $this->storePath);
        }
        flock($fp, LOCK_EX);
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        fflush($fp);
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    public function appendAudit(string $action, string $actor, string $role, string $details): void
    {
        $store = $this->read();
        array_unshift($store['auditLog'], [
            'id' => 'log_' . time() . '_' . substr(bin2hex(random_bytes(3)), 0, 5),
            'action' => $action,
            'actor' => $actor,
            'role' => $role,
            'details' => $details,
            'timestamp' => gmdate('c'),
        ]);
        $store['auditLog'] = array_slice($store['auditLog'], 0, 120);
        $this->write($store);
    }
}
