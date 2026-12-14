<?php
declare(strict_types=1);

namespace AikCore\Wp;

use AikCore\DarajaCallback;
use AikCore\DarajaClient;
use AikCore\DonationService;
use AikCore\EventSyncService;
use AikCore\MembershipService;
use AikCore\NewsletterService;
use AikCore\PhoneNumber;
use AikCore\Validation;
use AikCore\WpNotificationService;
use RuntimeException;
use WP_REST_Request;
use WP_REST_Response;

function aik_settings(): array
{
    $s = get_option('aik_settings', []);
    return is_array($s) ? $s : [];
}

function aik_daraja(): DarajaClient
{
    $s = aik_settings();
    return new DarajaClient([
        'consumer_key' => (string) ($s['daraja_consumer_key'] ?? ''),
        'consumer_secret' => (string) ($s['daraja_consumer_secret'] ?? ''),
        'shortcode' => (string) ($s['daraja_shortcode'] ?? ''),
        'passkey' => (string) ($s['daraja_passkey'] ?? ''),
        'base_url' => (string) ($s['daraja_base_url'] ?? 'https://sandbox.safaricom.co.ke'),
        'callback_url' => rest_url('aik/v1/daraja/callback'),
        'timeout' => 30,
    ]);
}

function aik_ledger(): WpPaymentLedger
{
    return new WpPaymentLedger();
}

function aik_err(string $msg, int $status = 400): WP_REST_Response
{
    return new WP_REST_Response(['success' => false, 'message' => $msg], $status);
}

/** Very small per-IP rate limiter (transient-backed). */
function aik_rate_ok(string $bucket, int $limitPerMinute = 10): bool
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $key = 'aik_rl_' . md5($bucket . '|' . $ip);
    $n = (int) get_transient($key);
    if ($n >= $limitPerMinute) {
        return false;
    }
    set_transient($key, $n + 1, MINUTE_IN_SECONDS);
    return true;
}

function aik_register_routes(): void
{
    register_rest_route('aik/v1', '/daraja/callback', [
        'methods' => 'POST',
        'permission_callback' => '__return_true',
        'callback' => fn(WP_REST_Request $r) => aik_callback($r),
    ]);
    register_rest_route('aik/v1', '/payment-status/(?P<checkout>[A-Za-z0-9_\-]+)', [
        'methods' => 'GET',
        'permission_callback' => '__return_true',
        'callback' => function (WP_REST_Request $r) {
            $p = aik_ledger()->findByCheckoutId((string) $r['checkout']);
            if (!$p) return aik_err('Payment not found', 404);
            return new WP_REST_Response(['success' => true, 'status' => $p['status'],
                'reference' => $p['reference'], 'mpesa_receipt' => $p['mpesa_receipt']], 200);
        },
    ]);
    register_rest_route('aik/v1', '/membership/draft', [
        'methods' => 'POST', 'permission_callback' => '__return_true',
        'callback' => fn(WP_REST_Request $r) => aik_membership_draft($r),
    ]);
    register_rest_route('aik/v1', '/membership/apply', [
        'methods' => 'POST', 'permission_callback' => '__return_true',
        'callback' => fn(WP_REST_Request $r) => aik_membership_apply($r),
    ]);
    register_rest_route('aik/v1', '/donations', [
        'methods' => 'POST', 'permission_callback' => '__return_true',
        'callback' => fn(WP_REST_Request $r) => aik_donate($r),
    ]);
    register_rest_route('aik/v1', '/events/google-sync', [
        'methods' => 'POST', 'permission_callback' => '__return_true',
        'callback' => fn(WP_REST_Request $r) => aik_google_sync($r),
    ]);
    register_rest_route('aik/v1', '/newsletter/subscribe', [
        'methods' => 'POST', 'permission_callback' => '__return_true',
        'callback' => fn(WP_REST_Request $r) => aik_newsletter_subscribe($r),
    ]);
    register_rest_route('aik/v1', '/newsletter/confirm', [
        'methods' => 'GET', 'permission_callback' => '__return_true',
        'callback' => fn(WP_REST_Request $r) => aik_newsletter_confirm($r),
    ]);
    register_rest_route('aik/v1', '/enquiries', [
        'methods' => 'POST', 'permission_callback' => '__return_true',
        'callback' => fn(WP_REST_Request $r) => aik_enquiry($r),
    ]);
}

function aik_callback(WP_REST_Request $r): WP_REST_Response
{
    $s = aik_settings();
    $key = (string) ($s['callback_key'] ?? '');
    if ($key !== '' && !hash_equals($key, (string) $r->get_param('aik_key'))) {
        return aik_err('Forbidden', 403);
    }
    $raw = $r->get_body();
    $parsed = DarajaCallback::parse(is_string($raw) ? $raw : '');
    if ($parsed['checkout_id'] === null) {
        aik_audit('daraja_callback_unparsed');
        return aik_err('Unparseable callback', 400);
    }
    $notify = new WpNotificationService();
    $ledger = aik_ledger();
    $svc = new DonationService($ledger, aik_daraja(), $notify);
    $don = $svc->handleCallback($parsed);
    if (!$don['recorded'] && ($don['payment']['purpose'] ?? null) !== 'membership') {
        // Try membership too (idempotent in both services).
        $fees = ['individual' => (int) ($s['fee_individual_ksh'] ?? 0), 'student' => (int) ($s['fee_student_ksh'] ?? 0)];
        $mem = (new MembershipService($ledger, aik_daraja(), $fees, $notify))->handleCallback($parsed);
        aik_membership_after_callback($mem, $parsed);
    } else {
        // Donation handled above; still mirror membership activation if it was one.
        $fees = ['individual' => (int) ($s['fee_individual_ksh'] ?? 0), 'student' => (int) ($s['fee_student_ksh'] ?? 0)];
        $mem = (new MembershipService($ledger, aik_daraja(), $fees, $notify))->handleCallback($parsed);
        aik_membership_after_callback($mem, $parsed);
    }
    aik_audit('daraja_callback', (string) $parsed['checkout_id'] . ' code=' . ($parsed['result_code'] ?? '?'));
    return new WP_REST_Response(['ResultCode' => 0, 'ResultDesc' => 'Accepted'], 200);
}

function aik_membership_after_callback(array $result, array $parsed): void
{
    if (empty($result['activated']) || empty($result['payment']['member_ref'])) {
        return;
    }
    global $wpdb;
    $now = current_time('Y-m-d H:i:s');
    $wpdb->update(aik_table('members'), [
        'status' => 'active',
        'joined_date' => current_time('Y-m-d'),
        'expiry_date' => MembershipService::expiryDate($now),
        'updated_at' => $now,
    ], ['member_ref' => $result['payment']['member_ref']]);
    aik_audit('member_activated', (string) $result['payment']['member_ref']);
}

function aik_membership_draft(WP_REST_Request $r): WP_REST_Response
{
    if (!aik_rate_ok('member_draft', 20)) return aik_err('Too many requests', 429);
    $data = $r->get_json_params() ?: [];
    if (!empty($data['website'])) { // honeypot
        return new WP_REST_Response(['success' => true], 202);
    }
    global $wpdb;
    $id = (int) ($data['draft_id'] ?? 0);
    $row = [
        'draft_data' => wp_json_encode($data),
        'updated_at' => current_time('mysql'),
    ];
    if ($id > 0) {
        $wpdb->update(aik_table('members'), $row, ['id' => $id]);
    } else {
        $row['created_at'] = current_time('mysql');
        $row['status'] = 'draft';
        $wpdb->insert(aik_table('members'), $row);
        $id = (int) $wpdb->insert_id;
    }
    return new WP_REST_Response(['success' => true, 'draft_id' => $id], 201);
}

function aik_membership_apply(WP_REST_Request $r): WP_REST_Response
{
    if (!aik_rate_ok('member_apply', 5)) return aik_err('Too many requests', 429);
    $data = $r->get_json_params() ?: [];
    if (!empty($data['website'])) {
        return new WP_REST_Response(['success' => true], 202);
    }
    $s = aik_settings();
    $fees = ['individual' => (int) ($s['fee_individual_ksh'] ?? 0), 'student' => (int) ($s['fee_student_ksh'] ?? 0)];
    try {
        $svc = new MembershipService(aik_ledger(), aik_daraja(), $fees, new WpNotificationService());
        $out = $svc->apply($data);
    } catch (RuntimeException $e) {
        return aik_err($e->getMessage(), 422);
    }
    global $wpdb;
    $phone = PhoneNumber::normalizeKe((string) ($data['phone'] ?? '')) ?? '';
    $now = current_time('mysql');
    $wpdb->update(aik_table('members'), [
        'member_ref' => $out['member_ref'],
        'full_name' => sanitize_text_field((string) $data['full_name']),
        'email' => sanitize_email((string) $data['email']),
        'phone' => $phone,
        'county' => sanitize_text_field((string) ($data['county'] ?? '')),
        'membership_type' => sanitize_text_field((string) $data['membership_type']),
        'status' => 'pending_payment',
        'terms_accepted_at' => $now,
        'sms_opt_in' => !empty($data['sms_opt_in']) ? 1 : 0,
        'email_opt_in' => !empty($data['email_opt_in']) ? 1 : 0,
        'updated_at' => $now,
    ], ['id' => (int) ($data['draft_id'] ?? 0)]);

    if ((int) ($data['draft_id'] ?? 0) <= 0) {
        $wpdb->insert(aik_table('members'), [
            'member_ref' => $out['member_ref'],
            'full_name' => sanitize_text_field((string) $data['full_name']),
            'email' => sanitize_email((string) $data['email']),
            'phone' => $phone,
            'county' => sanitize_text_field((string) ($data['county'] ?? '')),
            'membership_type' => sanitize_text_field((string) $data['membership_type']),
            'status' => 'pending_payment',
            'terms_accepted_at' => $now,
            'sms_opt_in' => !empty($data['sms_opt_in']) ? 1 : 0,
            'email_opt_in' => !empty($data['email_opt_in']) ? 1 : 0,
            'created_at' => $now, 'updated_at' => $now,
        ]);
    }
    aik_audit('member_applied', $out['member_ref']);
    return new WP_REST_Response(['success' => true] + $out, 201);
}

function aik_donate(WP_REST_Request $r): WP_REST_Response
{
    if (!aik_rate_ok('donate', 5)) return aik_err('Too many requests', 429);
    $data = $r->get_json_params() ?: [];
    if (!empty($data['website'])) {
        return new WP_REST_Response(['success' => true], 202);
    }
    try {
        $svc = new DonationService(aik_ledger(), aik_daraja(), new WpNotificationService());
        $out = $svc->donate($data);
    } catch (RuntimeException $e) {
        return aik_err($e->getMessage(), 422);
    }
    aik_audit('donation_started', $out['reference'] . ' KES ' . $out['amount_ksh']);
    return new WP_REST_Response(['success' => true] + $out, 201);
}

function aik_google_sync(WP_REST_Request $r): WP_REST_Response
{
    $s = aik_settings();
    $secret = (string) ($r->get_header('x_aik_sync_secret') ?? $r->get_param('secret') ?? '');
    $expected = (string) ($s['google_sync_secret'] ?? '');
    if ($expected === '' || !hash_equals($expected, $secret)) {
        return aik_err('Forbidden', 403);
    }
    $rows = $r->get_json_params() ?: [];
    $eventId = (int) ($rows['event_id'] ?? $r->get_param('event_id') ?? 0);
    $items = isset($rows['rows']) && is_array($rows['rows']) ? $rows['rows'] : [$rows];
    if ($eventId <= 0) return aik_err('event_id required', 422);

    $sync = new EventSyncService(new WpAttendeeStore());
    $results = [];
    foreach ($items as $row) {
        if (!is_array($row)) continue;
        try {
            $res = $sync->syncRsvp($eventId, $row);
            $a = $res['attendee'];
            if ($res['is_new']) {
                aik_send_ticket($a, $eventId);
            }
            $results[] = ['ok' => true, 'is_new' => $res['is_new'], 'ticket_code' => $a['ticket_code'] ?? null,
                'name' => $a['name'] ?? null];
        } catch (RuntimeException $e) {
            $results[] = ['ok' => false, 'message' => $e->getMessage()];
        }
    }
    aik_audit('google_sync', 'event=' . $eventId . ' rows=' . count($results));
    return new WP_REST_Response(['success' => true, 'results' => $results], 200);
}

function aik_send_ticket(array $attendee, int $eventId): void
{
    global $wpdb;
    $event = $wpdb->get_row($wpdb->prepare(
        'SELECT * FROM ' . aik_table('events') . ' WHERE id = %d', $eventId), ARRAY_A);
    $title = $event['title'] ?? 'AIK event';
    $when = $event['starts_at'] ?? '';
    $where = $event['venue'] ?? '';
    $msg = "AIK: You're confirmed for {$title} on {$when} at {$where}. Ticket: {$attendee['ticket_code']}. Karibu!";
    $notify = new WpNotificationService();
    if (!empty($attendee['phone'])) $notify->sendSms((string) $attendee['phone'], $msg);
    if (!empty($attendee['email'])) {
        $notify->sendEmail((string) $attendee['email'], "Confirmed: {$title} — ticket {$attendee['ticket_code']}",
            $msg . "\n\nPlease show this ticket code at the door.\n");
    }
}

function aik_newsletter_subscribe(WP_REST_Request $r): WP_REST_Response
{
    if (!aik_rate_ok('newsletter', 10)) return aik_err('Too many requests', 429);
    $data = $r->get_json_params() ?: [];
    try {
        $sub = NewsletterService::buildSubscription($data);
    } catch (RuntimeException $e) {
        return aik_err($e->getMessage(), 422);
    }
    global $wpdb;
    $existing = $wpdb->get_var($wpdb->prepare(
        'SELECT id FROM ' . aik_table('subscribers') . ' WHERE email = %s', $sub['email']));
    $row = ['email' => $sub['email'], 'status' => 'pending', 'token' => $sub['token'],
        'topics' => implode(',', $sub['topics']),
        'sms_opt_in' => $sub['sms_opt_in'] ? 1 : 0,
        'whatsapp_opt_in' => $sub['whatsapp_opt_in'] ? 1 : 0];
    if ($existing) {
        $wpdb->update(aik_table('subscribers'), $row, ['email' => $sub['email']]);
    } else {
        $row['created_at'] = current_time('mysql');
        $wpdb->insert(aik_table('subscribers'), $row);
    }
    $confirmUrl = add_query_arg(['token' => $sub['token']],
        rest_url('aik/v1/newsletter/confirm'));
    (new WpNotificationService())->sendEmail($sub['email'], 'Confirm your AIK newsletter subscription',
        "Please confirm your subscription: {$confirmUrl}\n");
    return new WP_REST_Response(['success' => true, 'message' => 'Please check your email to confirm.'], 201);
}

function aik_newsletter_confirm(WP_REST_Request $r): WP_REST_Response
{
    global $wpdb;
    $token = (string) $r->get_param('token');
    $row = $wpdb->get_row($wpdb->prepare(
        'SELECT * FROM ' . aik_table('subscribers') . ' WHERE token = %s', $token), ARRAY_A);
    if (!$row) return aik_err('Invalid token', 404);
    $sub = ['email' => $row['email'], 'token' => $row['token'], 'status' => $row['status']];
    $sub = NewsletterService::confirmSubscription($sub, $token);
    $wpdb->update(aik_table('subscribers'), ['status' => $sub['status']], ['id' => (int) $row['id']]);
    return new WP_REST_Response(['success' => true, 'message' => 'Subscription confirmed. Asante!'], 200);
}

function aik_enquiry(WP_REST_Request $r): WP_REST_Response
{
    if (!aik_rate_ok('enquiry', 10)) return aik_err('Too many requests', 429);
    $data = $r->get_json_params() ?: [];
    if (!empty($data['website'])) {
        return new WP_REST_Response(['success' => true], 202);
    }
    $type = in_array($data['type'] ?? '', ['contact', 'volunteer', 'media'], true)
        ? (string) $data['type'] : 'contact';
    if (empty($data['name']) || !Validation::name((string) $data['name'])) {
        return aik_err('Name required', 422);
    }
    if (!empty($data['email']) && !Validation::email((string) $data['email'])) {
        return aik_err('Invalid email', 422);
    }
    if (!empty($data['phone']) && !PhoneNumber::isValidKe((string) $data['phone'])) {
        return aik_err('Invalid phone', 422);
    }
    global $wpdb;
    $wpdb->insert(aik_table('enquiries'), [
        'type' => $type,
        'name' => sanitize_text_field((string) $data['name']),
        'email' => sanitize_email((string) ($data['email'] ?? '')),
        'phone' => PhoneNumber::normalizeKe((string) ($data['phone'] ?? '')) ?? '',
        'subject' => sanitize_text_field((string) ($data['subject'] ?? '')),
        'message' => sanitize_textarea_field((string) ($data['message'] ?? '')),
        'extra' => wp_json_encode(array_diff_key($data, array_flip(
            ['name', 'email', 'phone', 'subject', 'message', 'type', 'website']))),
        'status' => 'new',
        'created_at' => current_time('mysql'),
    ]);
    aik_audit('enquiry_' . $type, (string) ($data['name'] ?? ''));
    return new WP_REST_Response(['success' => true, 'message' => 'Asante — we have received your message.'], 201);
}

/** WP-Cron: send T-24h / T-2h reminders for upcoming events (flags prevent duplicates). */
function aik_send_due_reminders(): void
{
    global $wpdb;
    $events = $wpdb->get_results($wpdb->prepare(
        "SELECT * FROM " . aik_table('events') . " WHERE starts_at BETWEEN %s AND %s",
        current_time('mysql'), gmdate('Y-m-d H:i:s', time() + 25 * 3600)), ARRAY_A) ?: [];
    $notify = new WpNotificationService();
    foreach ($events as $ev) {
        $start = new \DateTimeImmutable((string) $ev['starts_at']);
        $due = EventSyncService::dueReminders($start, new \DateTimeImmutable('now'));
        if (!$due) continue;
        $attendees = (new WpAttendeeStore())->forEvent((int) $ev['id']);
        foreach ($attendees as $a) {
            foreach ($due as $kind) {
                $col = $kind === 't_24h' ? 'reminder_t24' : 'reminder_t2';
                if (!empty($a[$col])) continue;
                $whenLabel = $kind === 't_24h' ? 'tomorrow' : 'in under 2 hours';
                $msg = "Reminder: {$ev['title']} is {$whenLabel} ({$ev['starts_at']}, {$ev['venue']}). Ticket: {$a['ticket_code']}.";
                if (!empty($a['phone'])) $notify->sendSms((string) $a['phone'], $msg);
                if (!empty($a['email'])) $notify->sendEmail((string) $a['email'], "Reminder: {$ev['title']}", $msg);
                $wpdb->update(aik_table('attendees'), [$col => 1], ['id' => (int) $a['id']]);
            }
        }
    }
}
