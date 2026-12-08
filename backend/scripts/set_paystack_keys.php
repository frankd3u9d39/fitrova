<?php
// backend/scripts/set_paystack_keys.php
// Writes the Paystack keys into system_settings on the Aiven database.
// Keys are read from environment variables ONLY, so they never land in git or shell history files.
//
// Usage (PowerShell):
//   $env:AIVEN_DB_HOST='...'; $env:AIVEN_DB_PORT='...'; $env:AIVEN_DB_NAME='defaultdb'
//   $env:AIVEN_DB_USER='avnadmin'; $env:AIVEN_DB_PASS='...'
//   $env:PAYSTACK_SECRET_KEY='sk_live_...'; $env:PAYSTACK_PUBLIC_KEY='pk_live_...'
//   php backend/scripts/set_paystack_keys.php
//
// Optional: AIVEN_DB_CA = path to Aiven's ca.pem to verify the server certificate.

if (php_sapi_name() !== 'cli') {
    http_response_code(404);
    exit();
}

function requireEnv(string $name): string {
    $v = getenv($name);
    if ($v === false || $v === '') {
        fwrite(STDERR, "Missing environment variable: $name\n");
        exit(1);
    }
    return $v;
}

$secret = trim(requireEnv('PAYSTACK_SECRET_KEY'));
$public = trim(requireEnv('PAYSTACK_PUBLIC_KEY'));

if (strpos($secret, 'sk_live_') !== 0 || strpos($public, 'pk_live_') !== 0) {
    fwrite(STDERR, "Refusing to continue: expected sk_live_... and pk_live_... keys.\n");
    exit(1);
}

$host = requireEnv('AIVEN_DB_HOST');
$port = getenv('AIVEN_DB_PORT') ?: '3306';
$name = getenv('AIVEN_DB_NAME') ?: 'defaultdb';
$user = getenv('AIVEN_DB_USER') ?: 'avnadmin';
$pass = requireEnv('AIVEN_DB_PASS');

$options = [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
];
if ($ca = getenv('AIVEN_DB_CA')) {
    $options[PDO::MYSQL_ATTR_SSL_CA] = $ca;
}

try {
    $pdo = new PDO("mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4", $user, $pass, $options);

    $stmt = $pdo->prepare(
        "INSERT INTO system_settings (setting_key, setting_value, description, category)
         VALUES (?, ?, ?, 'system')
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)"
    );
    $stmt->execute(['paystack_secret_key', $secret, 'Paystack secret key']);
    $stmt->execute(['paystack_public_key', $public, 'Paystack public key']);

    $rows = $pdo->query(
        "SELECT setting_key, setting_value FROM system_settings WHERE setting_key IN ('paystack_secret_key','paystack_public_key')"
    )->fetchAll();

    foreach ($rows as $r) {
        $v = $r['setting_value'];
        echo $r['setting_key'] . ' = ' . substr($v, 0, 8) . '...' . substr($v, -4) . "\n";
    }
    echo "Done on $host/$name.\n";
} catch (PDOException $e) {
    fwrite(STDERR, 'Database error: ' . $e->getMessage() . "\n");
    exit(1);
}
