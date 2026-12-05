<?php
/**
 * Optional configuration override for BigRock PHP hosting.
 * Copy to `api/config.php` if you want to customize the initial Admin PIN or data path.
 * Works out-of-the-box even without copying!
 */
return [
    'default_admin_pin' => '1080',
    'data_dir' => __DIR__ . '/data',
];
