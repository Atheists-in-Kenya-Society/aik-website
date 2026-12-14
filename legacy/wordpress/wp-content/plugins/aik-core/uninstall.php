<?php
declare(strict_types=1);
// Only runs when the plugin is deleted from wp-admin. Drops AIK tables.
// Export CSVs from the admin dashboard first — this is irreversible.
if (!defined('WP_UNINSTALL_PLUGIN')) {
    exit;
}
global $wpdb;
foreach (['payments', 'members', 'events', 'attendees', 'subscribers', 'enquiries', 'audit_log'] as $t) {
    $wpdb->query('DROP TABLE IF EXISTS ' . $wpdb->prefix . 'aik_' . $t);
}
delete_option('aik_settings');
wp_clear_scheduled_hook('aik_hourly_reminders');
