<?php
// backend/app/controllers/payment/paystack_verify.php
require_once __DIR__ . '/../../helpers/PaystackHelper.php';
header('Access-Control-Allow-Origin: ' . paystackCorsOrigin());
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json');

// Prevent warnings breaking JSON output
error_reporting(0);
ini_set('display_errors', 0);

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

require_once __DIR__ . '/../../../config/db_config.php';
require_once __DIR__ . '/../../helpers/PaymentGuard.php';

try {
    // Enforce global payment kill-switch before any processing
    enforcePaymentGate($pdo);
    $input = json_decode(file_get_contents('php://input'), true);
    $reference = isset($input['reference']) ? trim($input['reference']) : null;

    if (empty($reference)) {
        throw new Exception('Transaction reference is required');
    }

    // 1. Fetch Paystack keys from system_settings
    $settingsStmt = $pdo->query("SELECT setting_value FROM system_settings WHERE setting_key = 'paystack_secret_key'");
    $paystackSecretKey = $settingsStmt->fetchColumn();

    if (empty($paystackSecretKey)) {
        throw new Exception('Paystack billing system is temporarily unconfigured');
    }

    // 2. Query Paystack Transaction Verification Endpoint
    $url = "https://api.paystack.co/transaction/verify/" . urlencode($reference);

    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "Authorization: Bearer " . $paystackSecretKey,
        "Cache-Control: no-cache"
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    if ($httpCode !== 200) {
        throw new Exception("Paystack Verification request failed: HTTP {$httpCode} | {$curlError}");
    }

    $result = json_decode($response, true);
    if (!$result['status'] || $result['data']['status'] !== 'success') {
        // Mark transaction as failed locally if Paystack marks it failed (never downgrade a success)
        $updateFail = $pdo->prepare("UPDATE payment_transactions SET status = 'failed', paystack_response = ? WHERE reference = ? AND status <> 'success'");
        $updateFail->execute([$response, $reference]);
        
        throw new Exception("Transaction verification failed: " . ($result['data']['gateway_response'] ?? 'Not successful'));
    }

    // 3. Validate against our ledger (user/tier/amount/currency) and activate, idempotently.
    //    User and tier come from OUR ledger row, never from Paystack metadata.
    $activation = paystackActivateSubscription($pdo, $result['data'], $response);

    echo json_encode([
        'status' => 'success',
        'message' => 'Payment verified and subscription activated successfully',
        'data' => [
            'reference' => $reference,
            'user_id' => $activation['user_id'],
            'subscription_tier' => $activation['subscription_tier'],
            'subscription_expiry' => $activation['subscription_expiry'],
            'currency' => $activation['currency'],
            'amount_kobo' => $activation['amount_kobo']
        ]
    ]);

} catch (Exception $e) {
    http_response_code(400);
    echo json_encode([
        'status' => 'error',
        'message' => $e->getMessage()
    ]);
}
?>
