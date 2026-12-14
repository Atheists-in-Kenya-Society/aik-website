<?php
declare(strict_types=1);
/**
 * Plain-PHP test runner (no Composer/PHPUnit required):
 *   php tests/run-tests.php
 * Exercises the framework-agnostic core with a fake Daraja transport.
 */
$base = dirname(__DIR__) . '/wp-content/plugins/aik-core/includes';
foreach (['PhoneNumber', 'Validation', 'PaymentLedger', 'DarajaClient',
          'NotificationService', 'MembershipService', 'DonationService',
          'EventSyncService', 'NewsletterService'] as $f) {
    require_once "$base/$f.php";
}

use AikCore\{DarajaCallback, DarajaClient, DonationService, EventSyncService,
    InMemoryAttendeeStore, InMemoryPaymentLedger, ArrayNotificationService,
    MembershipService, NewsletterService, PaymentStatus, PhoneNumber, Validation};

$pass = 0; $fail = 0;
function ok(bool $cond, string $label): void
{
    global $pass, $fail;
    if ($cond) { $pass++; echo "  PASS  $label\n"; }
    else { $fail++; echo "  FAIL  $label\n"; }
}
function throws(callable $fn, string $label): void
{
    try { $fn(); ok(false, $label . ' (no exception)'); }
    catch (Throwable) { ok(true, $label); }
}

/** Fake Daraja: OAuth + STK endpoints, captures requests. */
function fakeDaraja(array &$captured, string $checkoutId = 'ws_CO_123456'): DarajaClient
{
    $fixedTs = strtotime('2016-02-16 16:56:27 UTC');
    $transport = function (string $method, string $url, array $headers, ?string $body) use (&$captured, $checkoutId) {
        $captured[] = ['method' => $method, 'url' => $url, 'headers' => $headers, 'body' => $body];
        if (str_contains($url, '/oauth/')) {
            return ['status' => 200, 'body' => json_encode(['access_token' => 'tok123', 'expires_in' => 3599])];
        }
        if (str_contains($url, '/stkpushquery/')) {
            return ['status' => 200, 'body' => json_encode(['ResponseCode' => '0', 'ResultCode' => '0'])];
        }
        return ['status' => 200, 'body' => json_encode([
            'MerchantRequestID' => 'mr-1', 'CheckoutRequestID' => $checkoutId,
            'ResponseCode' => '0', 'ResponseDescription' => 'Success.',
        ])];
    };
    return new DarajaClient([
        'consumer_key' => 'ck', 'consumer_secret' => 'cs',
        'shortcode' => '174379',
        'passkey' => 'bfb279f9aa9bdbb841c1c163a8bccc2d102552e89571199b8530737e70014983',
        'base_url' => 'https://sandbox.safaricom.co.ke',
        'callback_url' => 'https://example.org/cb', 'timeout' => 5,
    ], $transport, fn(): int => $fixedTs);
}

echo "PhoneNumber\n";
ok(PhoneNumber::normalizeKe('0712 345 678') === '254712345678', '07… with spaces');
ok(PhoneNumber::normalizeKe('+254112345678') === '254112345678', '+254 1…');
ok(PhoneNumber::normalizeKe('712345678') === '254712345678', 'bare 7…');
ok(PhoneNumber::normalizeKe('0800123456') === null, 'invalid prefix rejected');
ok(PhoneNumber::normalizeKe('+1 555 000 1234') === null, 'non-Kenyan rejected');

echo "Validation\n";
ok(Validation::amountKsh(500) === 500, 'int amount');
ok(Validation::amountKsh('500.00') === 500, '"500.00" amount');
ok(Validation::amountKsh('10.50') === null, 'fractional KES rejected');
ok(Validation::amountKsh(0) === null && Validation::amountKsh(2_000_000) === null, 'bounds');
ok(Validation::email('a@b.co.ke') && !Validation::email('nope'), 'email');
$errs = Validation::membershipDraft(['full_name' => 'X'], true);
ok(in_array('email_invalid', $errs, true) && in_array('terms_not_accepted', $errs, true), 'final-step errors listed');

echo "DarajaClient\n";
$cap = [];
$d = fakeDaraja($cap);
ok($d->generatePassword('20160216165627') ===
    'MTc0Mzc5YmZiMjc5ZjlhYTliZGJiODQxYzFjMTYzYThiY2NjMmQxMDI1NTJlODk1NzExOTliODUzMDczN2U3MDAxNDk4MzIwMTYwMjE2MTY1NjI3',
    'password matches Safaricom docs vector');
$stk = $d->stkPush('254712345678', 1000, 'MEM-TEST1234', 'AIK Membership');
ok($stk['checkout_id'] === 'ws_CO_123456', 'checkout id returned');
$stkReq = json_decode($cap[1]['body'], true);
ok($stkReq['PartyA'] === '254712345678' && $stkReq['Amount'] === 1000
    && $stkReq['TransactionType'] === 'CustomerPayBillOnline'
    && $stkReq['AccountReference'] === 'MEM-TEST1234', 'STK payload shape + 12-char ref');

echo "DarajaCallback\n";
$successJson = json_encode(['Body' => ['stkCallback' => [
    'MerchantRequestID' => 'mr-1', 'CheckoutRequestID' => 'ws_CO_123456', 'ResultCode' => 0,
    'CallbackMetadata' => ['Item' => [
        ['Name' => 'Amount', 'Value' => 1000], ['Name' => 'MpesaReceiptNumber', 'Value' => 'QK123ABC'],
        ['Name' => 'PhoneNumber', 'Value' => 254712345678],
    ]],
]]]);
$p = DarajaCallback::parse($successJson);
ok($p['result_code'] === 0 && $p['receipt'] === 'QK123ABC' && $p['amount'] === 1000, 'success callback parsed');
$cancelJson = json_encode(['Body' => ['stkCallback' => ['CheckoutRequestID' => 'ws_CO_9', 'ResultCode' => 1032]]]);
ok(DarajaCallback::parse($cancelJson)['result_code'] === 1032, 'cancelled callback parsed');
ok(PaymentStatus::fromDarajaCode(1032) === 'cancelled'
    && PaymentStatus::fromDarajaCode(1037) === 'timeout'
    && PaymentStatus::fromDarajaCode(1) === 'failed', 'status mapping');

echo "MembershipService\n";
$cap = []; $ledger = new InMemoryPaymentLedger(); $notify = new ArrayNotificationService();
$mem = new MembershipService($ledger, fakeDaraja($cap), ['individual' => 1000, 'student' => 500], $notify);
$out = $mem->apply([
    'full_name' => 'Jane Wanjiru', 'email' => 'jane@example.co.ke', 'phone' => '0712345678',
    'county' => 'Nairobi', 'membership_type' => 'individual',
    'citizen_18_confirmed' => true, 'terms_accepted' => true,
]);
ok(str_starts_with($out['member_ref'], 'AIK-') && $out['amount_ksh'] === 1000, 'application created with fee');
ok($ledger->findByReference($out['reference'])['status'] === 'pending', 'payment pending after STK push');
$res = $mem->handleCallback(DarajaCallback::parse($successJson));
ok($res['activated'] === true && $res['payment']['status'] === 'paid', 'callback activates membership');
ok(count($notify->sent) === 2, 'SMS + email receipt sent');
$res2 = $mem->handleCallback(DarajaCallback::parse($successJson));
ok($res2['activated'] === false && count($notify->sent) === 2, 'duplicate callback is idempotent');
throws(fn() => $mem->apply(['full_name' => 'Jane Wanjiru', 'email' => 'bad', 'phone' => '0712345678',
    'membership_type' => 'individual', 'citizen_18_confirmed' => true, 'terms_accepted' => true]),
    'invalid application rejected');
throws(fn() => $mem->apply(['full_name' => 'Jane Wanjiru', 'email' => 'j@x.co.ke', 'phone' => '0712345678',
    'membership_type' => 'individual', 'terms_accepted' => true]),
    'missing 18+/citizenship confirmation rejected');

echo "DonationService\n";
$cap = []; $ledger = new InMemoryPaymentLedger(); $notify = new ArrayNotificationService();
$don = new DonationService($ledger, fakeDaraja($cap, 'ws_CO_DON1'), $notify);
$out = $don->donate(['amount_ksh' => 250, 'phone' => '0112345678', 'name' => '', 'anonymous' => true, 'email' => '']);
ok($out['amount_ksh'] === 250, 'anonymous donation created');
$donJson = str_replace('ws_CO_123456', 'ws_CO_DON1', $successJson);
$res = $don->handleCallback(DarajaCallback::parse($donJson));
ok($res['recorded'] === true && $res['payment']['status'] === 'paid'
    && $res['payment']['name'] === 'Anonymous donor', 'donation recorded paid');
throws(fn() => $don->donate(['amount_ksh' => 'lots', 'phone' => '0712345678']), 'bad amount rejected');
throws(fn() => $don->donate(['amount_ksh' => 100, 'phone' => '123']), 'bad phone rejected');

echo "EventSyncService\n";
$store = new InMemoryAttendeeStore();
$sync = new EventSyncService($store, fn(int $n): string => str_repeat("\x01", $n));
$row = ['Timestamp' => '2026-12-13 10:00:00', 'Full Name' => 'Otieno Odhiambo',
        'Email Address' => 'Otieno@Example.co.ke', 'Phone Number' => '0733 000 111', 'Guests' => '2'];
$r1 = $sync->syncRsvp(7, $row);
ok($r1['is_new'] && $r1['attendee']['phone'] === '254733000111'
    && $r1['attendee']['email'] === 'otieno@example.co.ke' && $r1['attendee']['guests'] === 2, 'row normalised');
ok((bool) preg_match('/^AIK-[A-Z2-9]{4}-[A-Z2-9]{4}$/', $r1['attendee']['ticket_code']), 'ticket code format');
$r2 = $sync->syncRsvp(7, $row);
ok(!$r2['is_new'] && $r2['attendee']['ticket_code'] === $r1['attendee']['ticket_code']
    && count($store->forEvent(7)) === 1, 're-sync dedupes, same ticket');
$start = new DateTimeImmutable('2026-12-14 16:00:00');
ok(EventSyncService::dueReminders($start, new DateTimeImmutable('2026-12-13 17:00:00')) === ['t_24h'], 'T-24h window');
ok(EventSyncService::dueReminders($start, new DateTimeImmutable('2026-12-14 15:00:00')) === ['t_2h'], 'T-2h window');
ok(EventSyncService::dueReminders($start, new DateTimeImmutable('2026-12-10 15:00:00')) === [], 'no reminder too early');
throws(fn() => $sync->syncRsvp(7, ['Full Name' => '', 'Phone' => '']), 'unreachable RSVP rejected');

echo "NewsletterService\n";
$sub = NewsletterService::buildSubscription(['email' => 'Fan@Example.com', 'topics' => ['events', 'hacking'], 'sms_opt_in' => true]);
ok($sub['email'] === 'fan@example.com' && $sub['status'] === 'pending' && $sub['topics'] === ['events'], 'subscription built, topics filtered');
ok(NewsletterService::confirmSubscription($sub, $sub['token'])['status'] === 'subscribed', 'double opt-in confirm');
throws(fn() => NewsletterService::confirmSubscription($sub, 'wrong-token'), 'bad token rejected');

echo "\n$pass passed, $fail failed\n";
exit($fail > 0 ? 1 : 0);
