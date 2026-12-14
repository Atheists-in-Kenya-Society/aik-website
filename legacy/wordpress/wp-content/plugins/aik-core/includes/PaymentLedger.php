<?php
declare(strict_types=1);

namespace AikCore;

/**
 * Payment record shape:
 * array{id:int,reference:string,checkout_id:?string,purpose:'membership'|'donation',
 *       amount_ksh:int,phone:string,email:string,name:string,status:string,
 *       result_code:?int,mpesa_receipt:?string,member_ref:?string,created_at:string,updated_at:string}
 */
interface PaymentLedger
{
    public function save(array $payment): array;
    public function findByCheckoutId(string $checkoutId): ?array;
    public function findByReference(string $reference): ?array;
    public function update(int $id, array $fields): ?array;
    /** @return array<int,array> */
    public function all(): array;
}

/** In-memory ledger: used in tests and local demos. WordPress uses WpPaymentLedger. */
final class InMemoryPaymentLedger implements PaymentLedger
{
    /** @var array<int,array> */ private array $rows = [];
    private int $seq = 0;

    public function save(array $p): array
    {
        $p['id'] = ++$this->seq;
        $now = gmdate('c');
        $p += ['checkout_id' => null, 'status' => 'pending', 'result_code' => null,
               'mpesa_receipt' => null, 'member_ref' => null, 'created_at' => $now, 'updated_at' => $now];
        $this->rows[$p['id']] = $p;
        return $p;
    }

    public function findByCheckoutId(string $id): ?array
    {
        foreach ($this->rows as $r) {
            if (($r['checkout_id'] ?? null) === $id) return $r;
        }
        return null;
    }

    public function findByReference(string $ref): ?array
    {
        foreach ($this->rows as $r) {
            if ($r['reference'] === $ref) return $r;
        }
        return null;
    }

    public function update(int $id, array $fields): ?array
    {
        if (!isset($this->rows[$id])) return null;
        $fields['updated_at'] = gmdate('c');
        $this->rows[$id] = array_merge($this->rows[$id], $fields);
        return $this->rows[$id];
    }

    public function all(): array { return array_values($this->rows); }
}

/** Maps Daraja result codes to our statuses. */
final class PaymentStatus
{
    public const PENDING = 'pending';
    public const PAID = 'paid';
    public const FAILED = 'failed';
    public const CANCELLED = 'cancelled';
    public const TIMEOUT = 'timeout';

    public static function fromDarajaCode(int $code): string
    {
        return match ($code) {
            0 => self::PAID,
            1032 => self::CANCELLED,
            1037, 1001 => self::TIMEOUT,
            default => self::FAILED,
        };
    }
}
