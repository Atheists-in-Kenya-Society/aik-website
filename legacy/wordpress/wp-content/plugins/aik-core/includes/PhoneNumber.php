<?php
declare(strict_types=1);

namespace AikCore;

/** Kenyan phone normalisation for Daraja (expects 2547XXXXXXXX). */
final class PhoneNumber
{
    public static function normalizeKe(string $raw): ?string
    {
        $d = preg_replace('/[\s\-\(\)]/', '', trim($raw)) ?? '';
        if (str_starts_with($d, '+')) {
            $d = substr($d, 1);
        }
        if (preg_match('/^0([17]\d{8})$/', $d, $m)) {
            $d = '254' . $m[1];
        } elseif (preg_match('/^254([17]\d{8})$/', $d, $m)) {
            $d = '254' . $m[1];
        } elseif (preg_match('/^([17]\d{8})$/', $d, $m)) {
            $d = '254' . $m[1];
        }
        return preg_match('/^254[17]\d{8}$/', $d) ? $d : null;
    }

    public static function isValidKe(string $raw): bool
    {
        return self::normalizeKe($raw) !== null;
    }
}
