<?php
/**
 * Plugin Name:       AIK Core (Atheists In Kenya Society)
 * Description:       Multi-step membership + Daraja STK Push, donations, Google Forms event sync with SMS/email tickets & reminders, staff portal, newsletter.
 * Version:           0.1.0
 * Author:            Atheists In Kenya Society
 * Requires at least: 6.0
 * Requires PHP:      8.0
 */
declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

define('AIK_CORE_VERSION', '0.1.0');

$aikCoreDir = plugin_dir_path(__FILE__);
require_once $aikCoreDir . 'includes/PhoneNumber.php';
require_once $aikCoreDir . 'includes/Validation.php';
require_once $aikCoreDir . 'includes/PaymentLedger.php';
require_once $aikCoreDir . 'includes/DarajaClient.php';
require_once $aikCoreDir . 'includes/NotificationService.php';
require_once $aikCoreDir . 'includes/MembershipService.php';
require_once $aikCoreDir . 'includes/DonationService.php';
require_once $aikCoreDir . 'includes/EventSyncService.php';
require_once $aikCoreDir . 'includes/NewsletterService.php';
require_once $aikCoreDir . 'wp/WpRepository.php';
require_once $aikCoreDir . 'wp/Activation.php';
require_once $aikCoreDir . 'wp/RestEndpoints.php';
require_once $aikCoreDir . 'wp/Shortcodes.php';
require_once $aikCoreDir . 'wp/Admin.php';

register_activation_hook(__FILE__, 'AikCore\\Wp\\aik_activate');
register_deactivation_hook(__FILE__, 'AikCore\\Wp\\aik_deactivate');

add_action('rest_api_init', 'AikCore\\Wp\\aik_register_routes');
add_action('init', 'AikCore\\Wp\\aik_register_shortcodes');
add_action('admin_menu', 'AikCore\\Wp\\aik_admin_menu');
add_action('admin_post_aik_export', 'AikCore\\Wp\\aik_handle_export_post');

// Event reminders via WP-Cron (registered on activation of first schedule).
add_action('aik_hourly_reminders', 'AikCore\\Wp\\aik_send_due_reminders');
add_filter('cron_schedules', static function (array $schedules): array {
    $schedules['aik_hourly'] = ['interval' => HOUR_IN_SECONDS, 'display' => 'AIK hourly'];
    return $schedules;
});
add_action('init', static function (): void {
    if (!wp_next_scheduled('aik_hourly_reminders')) {
        wp_schedule_event(time() + 300, 'aik_hourly', 'aik_hourly_reminders');
    }
});

// CSV exports from the admin screens (logged-in only; nopriv requests get WP's default 404/403).
add_action('admin_post_nopriv_aik_export', static function (): void {
    wp_die('Forbidden');
});
