<?php
// backend/app/helpers/PaystackHelper.php
// Shared, security-critical logic for turning a Paystack transaction into a subscription.
// Used by both paystack_verify.php (client-triggered) and paystack_webhook.php (Paystack-triggered)
// so the two paths can never disagree about what counts as a valid payment.

if (!function_exists('paystackActivateSubscription')) {
    /**
     * Validate a successful Paystack transaction against OUR ledger and activate the subscription.
     *
     * Trust model: the ledger row created by paystack_initialize.php is the source of truth for
     * user, tier, amount and currency. Paystack metadata is never trusted for those.
     *
     * @param PDO    $pdo
     * @param array  $paystackData  The `data` object from Paystack (verify response or webhook event).
     * @param string $rawJson       Raw JSON to store in payment_transactions.paystack_response.
     * @return array {user_id, subscription_tier, subscription_expiry, currency, amount_kobo, already_processed}
     * @throws Exception when the transaction cannot be trusted.
     */
    function paystackActivateSubscription(PDO $pdo, array $paystackData, string $rawJson): array {
        $reference = trim($paystackData['reference'] ?? '');
        if ($reference === '') {
            throw new Exception('Transaction reference missing');
        }

        if (($paystackData['status'] ?? '') !== 'success') {
            throw new Exception('Transaction not successful');
        }

        $pdo->beginTransaction();
        try {
            // Lock the ledger row so concurrent verify + webhook calls can't double-process.
            $stmt = $pdo->prepare("SELECT user_id, subscription_tier, amount, currency, status FROM payment_transactions WHERE reference = ? FOR UPDATE");
            $stmt->execute([$reference]);
            $ledger = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$ledger) {
                throw new Exception('Unknown transaction reference');
            }

            $expectedKobo     = (int) round(((float) $ledger['amount']) * 100);
            $paidKobo         = (int) ($paystackData['amount'] ?? 0);
            $expectedCurrency = strtoupper($ledger['currency'] ?: 'NGN');
            $paidCurrency     = strtoupper($paystackData['currency'] ?? '');

            if ($paidKobo !== $expectedKobo || $paidCurrency !== $expectedCurrency) {
                $pdo->prepare("UPDATE payment_transactions SET status = 'failed', paystack_response = ? WHERE reference = ? AND status <> 'success'")
                    ->execute([$rawJson, $reference]);
                $pdo->commit();
                throw new Exception('Payment amount or currency does not match the order');
            }

            $userId = (int) $ledger['user_id'];
            $tier   = strtolower($ledger['subscription_tier']);

            // Idempotency: a reference can only grant 30 days once.
            if ($ledger['status'] === 'success') {
                $profile = $pdo->prepare("SELECT subscription_expiry FROM user_profiles WHERE user_id = ?");
                $profile->execute([$userId]);
                $pdo->commit();
                return [
                    'user_id'             => $userId,
                    'subscription_tier'   => $tier,
                    'subscription_expiry' => $profile->fetchColumn() ?: null,
                    'currency'            => $paidCurrency,
                    'amount_kobo'         => $paidKobo,
                    'already_processed'   => true,
                ];
            }

            $expiryDate = date('Y-m-d H:i:s', strtotime('+30 days'));

            $pdo->prepare("UPDATE payment_transactions SET status = 'success', paystack_response = ? WHERE reference = ?")
                ->execute([$rawJson, $reference]);

            $pdo->prepare("UPDATE user_profiles SET subscription_tier = ?, subscription_expiry = ?, ai_engine = 'premium' WHERE user_id = ?")
                ->execute([$tier, $expiryDate, $userId]);

            $pdo->commit();

            return [
                'user_id'             => $userId,
                'subscription_tier'   => $tier,
                'subscription_expiry' => $expiryDate,
                'currency'            => $paidCurrency,
                'amount_kobo'         => $paidKobo,
                'already_processed'   => false,
            ];
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e instanceof Exception ? $e : new Exception($e->getMessage());
        }
    }
}

if (!function_exists('paystackCorsOrigin')) {
    /**
     * CORS origin for payment endpoints. Set ALLOWED_ORIGINS (comma-separated) in the
     * environment to restrict it; if unset it stays '*' so existing clients keep working.
     */
    function paystackCorsOrigin(): string {
        $allowed = getenv('ALLOWED_ORIGINS');
        if (!$allowed) {
            return '*';
        }
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        $list = array_map('trim', explode(',', $allowed));
        return in_array($origin, $list, true) ? $origin : $list[0];
    }
}
?>
