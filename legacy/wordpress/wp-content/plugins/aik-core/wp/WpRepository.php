<?php
declare(strict_types=1);

namespace AikCore\Wp;

use AikCore\AttendeeStore;
use AikCore\PaymentLedger;

function aik_table(string $name): string
{
    global $wpdb;
    return $wpdb->prefix . 'aik_' . $name;
}

function aik_audit(string $action, string $detail = ''): void
{
    global $wpdb;
    $wpdb->insert(aik_table('audit_log'), [
        'user_id' => function_exists('get_current_user_id') ? get_current_user_id() : 0,
        'action' => $action,
        'detail' => substr($detail, 0, 1000),
        'created_at' => current_time('mysql'),
    ]);
}

final class WpPaymentLedger implements PaymentLedger
{
    public function save(array $p): array
    {
        global $wpdb;
        $row = [
            'reference' => $p['reference'],
            'checkout_id' => $p['checkout_id'] ?? null,
            'purpose' => $p['purpose'],
            'amount_ksh' => (int) $p['amount_ksh'],
            'phone' => $p['phone'],
            'email' => $p['email'] ?? '',
            'name' => $p['name'] ?? '',
            'status' => $p['status'] ?? 'pending',
            'result_code' => $p['result_code'] ?? null,
            'mpesa_receipt' => $p['mpesa_receipt'] ?? null,
            'member_ref' => $p['member_ref'] ?? null,
            'created_at' => current_time('mysql'),
            'updated_at' => current_time('mysql'),
        ];
        $wpdb->insert(aik_table('payments'), $row);
        $row['id'] = (int) $wpdb->insert_id;
        return self::normalize($row);
    }

    public function findByCheckoutId(string $checkoutId): ?array
    {
        global $wpdb;
        $r = $wpdb->get_row($wpdb->prepare(
            'SELECT * FROM ' . aik_table('payments') . ' WHERE checkout_id = %s', $checkoutId), ARRAY_A);
        return $r ? self::normalize($r) : null;
    }

    public function findByReference(string $reference): ?array
    {
        global $wpdb;
        $r = $wpdb->get_row($wpdb->prepare(
            'SELECT * FROM ' . aik_table('payments') . ' WHERE reference = %s', $reference), ARRAY_A);
        return $r ? self::normalize($r) : null;
    }

    public function update(int $id, array $fields): ?array
    {
        global $wpdb;
        $allowed = ['checkout_id', 'status', 'result_code', 'mpesa_receipt'];
        $fields = array_intersect_key($fields, array_flip($allowed));
        $fields['updated_at'] = current_time('mysql');
        $wpdb->update(aik_table('payments'), $fields, ['id' => $id]);
        $r = $wpdb->get_row($wpdb->prepare(
            'SELECT * FROM ' . aik_table('payments') . ' WHERE id = %d', $id), ARRAY_A);
        return $r ? self::normalize($r) : null;
    }

    public function all(): array
    {
        global $wpdb;
        $rows = $wpdb->get_results('SELECT * FROM ' . aik_table('payments') . ' ORDER BY id DESC LIMIT 500', ARRAY_A);
        return array_map(fn($r) => self::normalize($r), $rows ?: []);
    }

    private static function normalize(array $r): array
    {
        $r['id'] = (int) $r['id'];
        $r['amount_ksh'] = (int) $r['amount_ksh'];
        $r['result_code'] = $r['result_code'] === null ? null : (int) $r['result_code'];
        $r['created_at'] = (string) ($r['created_at'] ?? '');
        $r['updated_at'] = (string) ($r['updated_at'] ?? '');
        return $r;
    }
}

final class WpAttendeeStore implements AttendeeStore
{
    public function findByDedupeKey(int $eventId, string $key): ?array
    {
        global $wpdb;
        $r = $wpdb->get_row($wpdb->prepare(
            'SELECT * FROM ' . aik_table('attendees') . ' WHERE event_id = %d AND dedupe_key = %s',
            $eventId, $key), ARRAY_A);
        return $r ? self::normalize($r) : null;
    }

    public function save(array $a): array
    {
        global $wpdb;
        $row = [
            'event_id' => (int) $a['event_id'],
            'dedupe_key' => $a['dedupe_key'],
            'name' => $a['name'],
            'email' => $a['email'] ?? '',
            'phone' => $a['phone'] ?? '',
            'guests' => (int) ($a['guests'] ?? 0),
            'ticket_code' => $a['ticket_code'],
            'checked_in' => !empty($a['checked_in']) ? 1 : 0,
            'source' => $a['source'] ?? 'google_forms',
        ];
        if (!empty($a['id'])) {
            $row['updated_at'] = current_time('mysql');
            $wpdb->update(aik_table('attendees'), $row, ['id' => (int) $a['id']]);
            $row['id'] = (int) $a['id'];
        } else {
            $row['created_at'] = current_time('mysql');
            $row['updated_at'] = $row['created_at'];
            $wpdb->insert(aik_table('attendees'), $row);
            $row['id'] = (int) $wpdb->insert_id;
        }
        return self::normalize($row);
    }

    public function forEvent(int $eventId): array
    {
        global $wpdb;
        $rows = $wpdb->get_results($wpdb->prepare(
            'SELECT * FROM ' . aik_table('attendees') . ' WHERE event_id = %d ORDER BY id', $eventId), ARRAY_A);
        return array_map(fn($r) => self::normalize($r), $rows ?: []);
    }

    private static function normalize(array $r): array
    {
        $r['id'] = (int) $r['id'];
        $r['event_id'] = (int) $r['event_id'];
        $r['guests'] = (int) $r['guests'];
        $r['checked_in'] = (bool) $r['checked_in'];
        return $r;
    }
}
