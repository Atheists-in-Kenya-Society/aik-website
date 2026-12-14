<?php
declare(strict_types=1);

namespace AikCore;

use RuntimeException;

/** Newsletter subscribers with double opt-in. Storage is behind the caller (WP table). */
final class NewsletterService
{
    public static function subscribeToken(string $email): string
    {
        return hash_hmac('sha256', strtolower(trim($email)), self::signingKey());
    }

    private static function signingKey(): string
    {
        // WordPress supplies SECURE_AUTH_KEY via WpNewsletter wiring in production;
        // the constant can also be set in wp-config.php. Never hard-code a real secret.
        if (defined('AIK_NEWSLETTER_KEY')) {
            return (string) AIK_NEWSLETTER_KEY;
        }
        if (function_exists('wp_salt')) {
            return wp_salt();
        }
        return 'aik-dev-only-change-me';
    }

    /**
     * @param array<string,mixed> $data email, topics[], sms_opt_in, whatsapp_opt_in
     * @return array{email:string,status:string,token:string}
     */
    public static function buildSubscription(array $data): array
    {
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        if (!Validation::email($email)) {
            throw new RuntimeException('Invalid email');
        }
        return [
            'email' => $email,
            'status' => 'pending', // becomes 'subscribed' after confirmSubscription()
            'token' => self::subscribeToken($email),
            'topics' => array_values(array_intersect(
                (array) ($data['topics'] ?? []),
                ['statements', 'events', 'legal', 'blog', 'fundraising']
            )),
            'sms_opt_in' => !empty($data['sms_opt_in']),
            'whatsapp_opt_in' => !empty($data['whatsapp_opt_in']),
        ];
    }

    public static function confirmSubscription(array $sub, string $token): array
    {
        if (!hash_equals($sub['token'] ?? self::subscribeToken($sub['email']), $token)) {
            throw new RuntimeException('Invalid confirmation token');
        }
        $sub['status'] = 'subscribed';
        return $sub;
    }
}
