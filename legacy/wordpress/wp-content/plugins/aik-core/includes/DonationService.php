<?php
declare(strict_types=1);

namespace AikCore;

use RuntimeException;

/** One-off donations: amount -> immediate STK Push -> receipt on callback. */
final class DonationService
{
    public function __construct(
        private PaymentLedger $ledger,
        private DarajaClient $daraja,
        private ?NotificationService $notify = null,
    ) {}

    /**
     * @param array<string,mixed> $data amount_ksh,phone,email,name,anonymous
     * @return array{reference:string,checkout_id:string,payment_id:int,amount_ksh:int}
     */
    public function donate(array $data): array
    {
        $amount = Validation::amountKsh($data['amount_ksh'] ?? null);
        if ($amount === null) {
            throw new RuntimeException('Invalid donation amount');
        }
        if (empty($data['phone']) || !($phone = PhoneNumber::normalizeKe((string) $data['phone']))) {
            throw new RuntimeException('Invalid phone for STK Push');
        }
        $anonymous = !empty($data['anonymous']);
        $name = $anonymous ? 'Anonymous donor' : trim((string) ($data['name'] ?? ''));
        if (!$anonymous && !Validation::name($name)) {
            throw new RuntimeException('Donor name required (or choose anonymous)');
        }
        $email = trim((string) ($data['email'] ?? ''));
        if ($email !== '' && !Validation::email($email)) {
            throw new RuntimeException('Invalid email');
        }
        $reference = 'DON-' . strtoupper(bin2hex(random_bytes(6)));
        $payment = $this->ledger->save([
            'reference' => $reference,
            'purpose' => 'donation',
            'amount_ksh' => $amount,
            'phone' => $phone,
            'email' => $email,
            'name' => $name,
        ]);
        $stk = $this->daraja->stkPush($phone, $amount, $reference, 'AIK Donation');
        $this->ledger->update($payment['id'], ['checkout_id' => $stk['checkout_id']]);
        return [
            'reference' => $reference,
            'checkout_id' => $stk['checkout_id'],
            'payment_id' => $payment['id'],
            'amount_ksh' => $amount,
        ];
    }

    /** Idempotent callback handling; sends receipt only once. */
    public function handleCallback(array $parsed): array
    {
        if (empty($parsed['checkout_id'])) {
            return ['recorded' => false, 'payment' => null];
        }
        $payment = $this->ledger->findByCheckoutId((string) $parsed['checkout_id']);
        if ($payment === null || $payment['purpose'] !== 'donation') {
            return ['recorded' => false, 'payment' => $payment];
        }
        if (($payment['status'] ?? null) === PaymentStatus::PAID) {
            return ['recorded' => false, 'payment' => $payment];
        }
        $status = PaymentStatus::fromDarajaCode((int) ($parsed['result_code'] ?? 1));
        $updated = $this->ledger->update($payment['id'], [
            'status' => $status,
            'result_code' => isset($parsed['result_code']) ? (int) $parsed['result_code'] : null,
            'mpesa_receipt' => $parsed['receipt'] ?? null,
        ]);
        if ($status === PaymentStatus::PAID && $this->notify !== null) {
            $this->notify->sendSms($payment['phone'],
                "Asante sana! Your donation of KES {$payment['amount_ksh']} to AIK is confirmed. Receipt: {$parsed['receipt']}.");
            if (!empty($payment['email'])) {
                $this->notify->sendEmail($payment['email'], 'Thank you for donating to AIK',
                    "Hello {$payment['name']},\n\nThank you for your donation of KES {$payment['amount_ksh']}. M-Pesa receipt: {$parsed['receipt']}.\n");
            }
        }
        return ['recorded' => $status === PaymentStatus::PAID, 'payment' => $updated];
    }
}
