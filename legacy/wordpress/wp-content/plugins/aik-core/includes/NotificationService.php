<?php
declare(strict_types=1);

namespace AikCore;

interface NotificationService
{
    public function sendEmail(string $to, string $subject, string $body): bool;
    public function sendSms(string $phone254, string $message): bool;
}

/** Records messages instead of sending — tests and local demos. */
final class ArrayNotificationService implements NotificationService
{
    /** @var array<int,array{channel:string,to:string,subject:?string,body:string}> */ public array $sent = [];

    public function sendEmail(string $to, string $subject, string $body): bool
    {
        $this->sent[] = ['channel' => 'email', 'to' => $to, 'subject' => $subject, 'body' => $body];
        return true;
    }

    public function sendSms(string $phone254, string $message): bool
    {
        $this->sent[] = ['channel' => 'sms', 'to' => $phone254, 'subject' => null, 'body' => $message];
        return true;
    }
}

/**
 * WordPress implementation. Email via wp_mail (configure SMTP properly);
 * SMS via the `aik_sms_transport` filter so any provider (Africa's Talking,
 * Twilio, …) can be plugged in without touching this plugin:
 *   add_filter('aik_sms_transport', fn($fn) => fn(string $phone, string $msg) => ...);
 * With no transport configured, SMS is logged and false is returned so the
 * caller/admin can see it in the audit log instead of silently "sending".
 */
final class WpNotificationService implements NotificationService
{
    public function sendEmail(string $to, string $subject, string $body): bool
    {
        return function_exists('wp_mail') ? (bool) wp_mail($to, $subject, $body) : false;
    }

    public function sendSms(string $phone254, string $message): bool
    {
        $transport = function_exists('apply_filters') ? apply_filters('aik_sms_transport', null) : null;
        if (!is_callable($transport)) {
            if (function_exists('error_log')) {
                error_log('[AIK] SMS not sent (no aik_sms_transport filter): ' . $phone254 . ' ' . $message);
            }
            return false;
        }
        return (bool) $transport($phone254, $message);
    }
}
