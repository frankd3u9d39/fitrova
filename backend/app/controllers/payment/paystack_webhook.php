<?php
// backend/app/controllers/payment/paystack_webhook.php
header('Content-Type: application/json');

// Webhook payload parsing
$input = file_get_contents('php://input');

require_once __DIR__ . '/../../../config/db_config.php';
require_once __DIR__ . '/../../helpers/PaymentGuard.php';
require_once __DIR__ . '/../../helpers/PaystackHelper.php';

try {
    // Enforce global payment kill-switch.
    // For webhooks, when disabled we still return 200 to Paystack
    // (so they don't retry) but we skip all DB mutations.
    $paymentsGateStmt = $pdo->query("SELECT setting_value FROM system_settings WHERE setting_key = 'payments_enabled' LIMIT 1");
    $paymentsEnabled  = $paymentsGateStmt ? $paymentsGateStmt->fetchColumn() : 'true';
    if ($paymentsEnabled === 'false') {
        http_response_code(200);
        echo json_encode(['status' => 'success', 'message' => 'Webhook acknowledged (payments paused)']);
        exit();
    }
    // 1. Fetch Paystack secret key from system_settings to verify signature
    $settingsStmt = $pdo->query("SELECT setting_value FROM system_settings WHERE setting_key = 'paystack_secret_key'");
    $paystackSecretKey = $settingsStmt->fetchColumn();

    if (empty($paystackSecretKey)) {
        http_response_code(500);
        echo json_encode(['status' => 'error', 'message' => 'Paystack webhook verification key not found']);
        exit();
    }

    // 2. Validate Paystack Signature Header
    $paystackHeaderSignature = $_SERVER['HTTP_X_PAYSTACK_SIGNATURE'] ?? '';
    $calculatedSignature = hash_hmac('sha512', $input, $paystackSecretKey);

    if (!hash_equals($calculatedSignature, $paystackHeaderSignature)) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'Unauthorized signature mismatch']);
        exit();
    }

    // 3. Process the event payload
    $event = json_decode($input, true);
    $eventType = $event['event'] ?? '';

    if ($eventType === 'charge.success') {
        // Same ledger-backed validation as paystack_verify.php (amount, currency, idempotency).
        // A rejected/unknown payment is logged and acknowledged with 200 so Paystack stops retrying.
        try {
            paystackActivateSubscription($pdo, $event['data'] ?? [], $input);
        } catch (Exception $e) {
            error_log('Paystack webhook rejected: ' . $e->getMessage());
        }
    }

    // Paystack requires responding with 200 OK to acknowledge all webhook deliveries
    http_response_code(200);
    echo json_encode(['status' => 'success', 'message' => 'Event acknowledged']);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => $e->getMessage()]);
}
?>
