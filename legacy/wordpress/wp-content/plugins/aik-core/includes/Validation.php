<?php
declare(strict_types=1);

namespace AikCore;

final class Validation
{
    public static function email(string $v): bool
    {
        return filter_var(trim($v), FILTER_VALIDATE_EMAIL) !== false;
    }

    public static function amountKsh(mixed $v): ?int
    {
        if (is_string($v) && str_contains($v, '.')) {
            // Donations/fees are whole KES amounts.
            if (!preg_match('/^\d+\.00$/', trim($v))) {
                return null;
            }
            $v = (int) trim($v);
        }
        if (!is_int($v) && !(is_string($v) && preg_match('/^\d+$/', trim((string) $v)))) {
            return null;
        }
        $n = (int) $v;
        return ($n >= 1 && $n <= 1_000_000) ? $n : null;
    }

    public static function name(string $v): bool
    {
        $v = trim($v);
        return strlen($v) >= 2 && strlen($v) <= 120;
    }

    /** @param array<string,mixed> $data @return string[] error codes */
    public static function membershipDraft(array $data, bool $finalStep = false): array
    {
        $e = [];
        if (!isset($data['full_name']) || !self::name((string) $data['full_name'])) {
            $e[] = 'full_name_invalid';
        }
        if (!isset($data['email']) || !self::email((string) $data['email'])) {
            $e[] = 'email_invalid';
        }
        if (!isset($data['phone']) || !PhoneNumber::isValidKe((string) $data['phone'])) {
            $e[] = 'phone_invalid';
        }
        if ($finalStep) {
            if (empty($data['citizen_18_confirmed'])) {
                $e[] = 'eligibility_not_confirmed';
            }
            if (empty($data['terms_accepted'])) {
                $e[] = 'terms_not_accepted';
            }
            if (!isset($data['membership_type']) || !in_array($data['membership_type'], ['individual', 'student'], true)) {
                $e[] = 'membership_type_invalid';
            }
        }
        return $e;
    }
}
