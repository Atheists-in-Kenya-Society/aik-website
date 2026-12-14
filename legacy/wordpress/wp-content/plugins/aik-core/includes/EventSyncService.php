<?php
declare(strict_types=1);

namespace AikCore;

use RuntimeException;

/** Attendee storage abstraction (WordPress: wp_aik_attendees; tests: in-memory). */
interface AttendeeStore
{
    public function findByDedupeKey(int $eventId, string $key): ?array;
    public function save(array $attendee): array;
    /** @return array<int,array> */
    public function forEvent(int $eventId): array;
}

final class InMemoryAttendeeStore implements AttendeeStore
{
    /** @var array<int,array> */ private array $rows = [];
    private int $seq = 0;

    public function findByDedupeKey(int $eventId, string $key): ?array
    {
        foreach ($this->rows as $r) {
            if ($r['event_id'] === $eventId && $r['dedupe_key'] === $key) return $r;
        }
        return null;
    }

    public function save(array $a): array
    {
        if (isset($a['id']) && isset($this->rows[$a['id']])) {
            $a['updated_at'] = gmdate('c');
            $this->rows[$a['id']] = array_merge($this->rows[$a['id']], $a);
            return $this->rows[$a['id']];
        }
        $a['id'] = ++$this->seq;
        $a['created_at'] = $a['updated_at'] = gmdate('c');
        $this->rows[$a['id']] = $a;
        return $a;
    }

    public function forEvent(int $eventId): array
    {
        return array_values(array_filter($this->rows, fn($r) => $r['event_id'] === $eventId));
    }
}

/**
 * Google Forms → DB sync.
 *
 * Google Forms has no native webhook. The supported flow (see
 * docs/daraja-runbook.md): Form responses land in a linked Google Sheet;
 * an Apps Script `onFormSubmit` trigger (or a timed Sheet poll) POSTs each
 * row as JSON to POST /wp-json/aik/v1/events/google-sync with a shared
 * secret. Each row is normalised, deduped and given a ticket code here;
 * confirmation/reminder messages are sent by the caller (WP layer).
 */
final class EventSyncService
{
    /** @var callable */ private $rng;

    public function __construct(private AttendeeStore $store, ?callable $rng = null)
    {
        $this->rng = $rng ?? fn(int $n): string => random_bytes($n);
    }

    /** Map a Google Sheet row (header => value) to an attendee. */
    public static function normalizeRow(array $row): array
    {
        $get = static function (array $aliases) use ($row): ?string {
            $norm = [];
            foreach ($row as $k => $v) {
                $norm[preg_replace('/[^a-z0-9]+/', '', strtolower((string) $k))] = $v;
            }
            foreach ($aliases as $a) {
                if (isset($norm[strtolower($a)]) && trim((string) $norm[strtolower($a)]) !== '') {
                    return trim((string) $norm[strtolower($a)]);
                }
            }
            return null;
        };
        $email = $get(['email', 'emailaddress', 'e-mail']);
        $phoneRaw = $get(['phone', 'phonenumber', 'whatsappnumber', 'tel', 'mobile']);
        $guests = $get(['guests', 'numberofguests', 'plusones', 'partySize']);
        return [
            'name' => $get(['fullname', 'name', 'yourname']) ?? '',
            'email' => $email ? strtolower($email) : null,
            'phone' => $phoneRaw ? PhoneNumber::normalizeKe($phoneRaw) : null,
            'phone_raw' => $phoneRaw,
            'guests' => max(0, min(10, (int) ($guests ?? 0))),
            'submitted_at' => $get(['timestamp', 'submittedat']),
        ];
    }

    public static function dedupeKey(array $attendee): string
    {
        $id = $attendee['phone'] ?: ($attendee['email'] ?? strtolower($attendee['name'] ?? ''));
        return hash('sha256', ($attendee['phone'] ?? '') . '|' . strtolower((string) ($attendee['email'] ?? '')) . '|' . $id);
    }

    public function ticketCode(): string
    {
        $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
        $bytes = ($this->rng)(8);
        $code = '';
        for ($i = 0; $i < 8; $i++) {
            $code .= $alphabet[ord($bytes[$i]) % strlen($alphabet)];
        }
        return 'AIK-' . substr($code, 0, 4) . '-' . substr($code, 4, 4);
    }

    /**
     * Upsert one synced RSVP. Returns the attendee plus whether it is new.
     * @return array{attendee:array,is_new:bool}
     */
    public function syncRsvp(int $eventId, array $sheetRow): array
    {
        $a = self::normalizeRow($sheetRow);
        if ($a['name'] === '' || ($a['phone'] === null && $a['email'] === null)) {
            throw new RuntimeException('RSVP row missing name and reachable contact (phone or email)');
        }
        $key = self::dedupeKey($a);
        $existing = $this->store->findByDedupeKey($eventId, $key);
        if ($existing !== null) {
            $updated = $this->store->save(array_merge($existing, [
                'name' => $a['name'], 'email' => $a['email'], 'phone' => $a['phone'], 'guests' => $a['guests'],
            ]));
            return ['attendee' => $updated, 'is_new' => false];
        }
        $saved = $this->store->save([
            'event_id' => $eventId,
            'dedupe_key' => $key,
            'name' => $a['name'],
            'email' => $a['email'],
            'phone' => $a['phone'],
            'guests' => $a['guests'],
            'ticket_code' => $this->ticketCode(),
            'checked_in' => false,
            'source' => 'google_forms',
        ]);
        return ['attendee' => $saved, 'is_new' => true];
    }

    /**
     * Which reminders are due for an event at $now?
     * @return string[] subset of ['t_24h','t_2h']
     */
    public static function dueReminders(\DateTimeImmutable $eventStart, \DateTimeImmutable $now): array
    {
        $startsIn = $eventStart->getTimestamp() - $now->getTimestamp();
        $due = [];
        if ($startsIn <= 24 * 3600 && $startsIn > 2 * 3600) {
            $due[] = 't_24h';
        }
        if ($startsIn <= 2 * 3600 && $startsIn > 0) {
            $due[] = 't_2h';
        }
        return $due;
    }
}
