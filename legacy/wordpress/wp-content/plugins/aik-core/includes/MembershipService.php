<?php
declare(strict_types=1);

namespace AikCore;

use RuntimeException;

/**
 * Membership applications: multi-step draft -> fee payment -> activation.
 * Status flow: draft -> pending_payment -> active | failed/cancelled (retryable) -> expired
 */
final class MembershipService
{
    /** @param array{individual:int,student:int} $fees KES fee per tier (from AIK settings) */
    public function __construct(
        private PaymentLedger $ledger,
        private DarajaClient $daraja,
        private array $fees,
        private ?NotificationService $notify = null,
    ) {}

    /**
     * Final-step submission: validate, create payment, trigger STK Push.
     * @param array<string,mixed> $data full_name,email,phone,county,membership_type,terms_accepted,citizen_18_confirmed
     * @return array{member_ref:string,reference:string,checkout_id:string,payment_id:int,amount_ksh:int}
     */
    public function apply(array $data): array
    {
        $errors = Validation::membershipDraft($data, true);
        if ($errors) {
            throw new RuntimeException('Membership validation failed: ' . implode(',', $errors));
        }
        $type = (string) $data['membership_type'];
        $fee = $this->fees[$type] ?? null;
        if ($fee === null || $fee < 1) {
            throw new RuntimeException('No fee configured for membership type: ' . $type);
        }
        $phone = PhoneNumber::normalizeKe((string) $data['phone']);
        $memberRef = 'AIK-' . gmdate('Y') . '-' . strtoupper(bin2hex(random_bytes(4)));
        $reference = 'MEM-' . strtoupper(bin2hex(random_bytes(6)));
        $payment = $this->ledger->save([
            'reference' => $reference,
            'purpose' => 'membership',
            'amount_ksh' => $fee,
            'phone' => $phone,
            'email' => trim((string) $data['email']),
            'name' => trim((string) $data['full_name']),
            'member_ref' => $memberRef,
        ]);
        $stk = $this->daraja->stkPush($phone, $fee, $reference, 'AIK Membership');
        $this->ledger->update($payment['id'], ['checkout_id' => $stk['checkout_id']]);
        return [
            'member_ref' => $memberRef,
            'reference' => $reference,
            'checkout_id' => $stk['checkout_id'],
            'payment_id' => $payment['id'],
            'amount_ksh' => $fee,
        ];
    }

    /**
     * Apply a Daraja callback. Idempotent: a duplicate success callback does
     * not re-activate or re-notify.
     * @return array{activated:bool,payment:?array}
     */
    public function handleCallback(array $parsed): array
    {
        if (empty($parsed['checkout_id'])) {
            return ['activated' => false, 'payment' => null];
        }
        $payment = $this->ledger->findByCheckoutId((string) $parsed['checkout_id']);
        if ($payment === null || $payment['purpose'] !== 'membership') {
            return ['activated' => false, 'payment' => $payment];
        }
        if (($payment['status'] ?? null) === PaymentStatus::PAID) {
            return ['activated' => false, 'payment' => $payment]; // duplicate callback
        }
        $status = PaymentStatus::fromDarajaCode((int) ($parsed['result_code'] ?? 1));
        $updated = $this->ledger->update($payment['id'], [
            'status' => $status,
            'result_code' => isset($parsed['result_code']) ? (int) $parsed['result_code'] : null,
            'mpesa_receipt' => $parsed['receipt'] ?? null,
        ]);
        $activated = $status === PaymentStatus::PAID;
        if ($activated && $this->notify !== null) {
            $this->notify->sendSms($payment['phone'],
                "Karibu AIK! Your membership ({$payment['member_ref']}) is active. Receipt: {$parsed['receipt']}.");
            $this->notify->sendEmail($payment['email'], 'Your AIK membership is active',
                "Hello {$payment['name']},\n\nYour Atheists In Kenya Society membership {$payment['member_ref']} is now active. M-Pesa receipt: {$parsed['receipt']}.\n");
        }
        return ['activated' => $activated, 'payment' => $updated];
    }

    /** Expiry for a one-year membership (configurable by caller). */
    public static function expiryDate(string $paidAtIso, int $months = 12): string
    {
        return (new \DateTimeImmutable($paidAtIso))->modify("+{$months} months")->format('Y-m-d');
    }
}
