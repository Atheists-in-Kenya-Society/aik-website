<?php
/**
 * Plugin Name: AIK Hardening & performance (must-use)
 * Safe defaults from the site audit: security headers, less script bloat,
 * limited revisions. Does not change content or checkout behaviour.
 */
declare(strict_types=1);

add_action('send_headers', static function (): void {
    if (!headers_sent()) {
        header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
        header('X-Content-Type-Options: nosniff');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('X-Frame-Options: SAMEORIGIN');
    }
});

// Performance quick wins (homepage audit: 127 scripts, 141 assets).
add_filter('emoji_svg_url', '__return_false');
remove_action('wp_head', 'print_emoji_detection_script', 7);
remove_action('wp_print_styles', 'print_emoji_styles');
add_filter('wp_revisions_to_keep', static fn() => 5);
add_filter('autosave_interval', static fn() => 180);

// Do not advertise the REST API index to casual scanners (endpoints still work).
remove_action('wp_head', 'rest_output_link_wp_head', 10);
