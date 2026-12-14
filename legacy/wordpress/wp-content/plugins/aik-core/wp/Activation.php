<?php
declare(strict_types=1);

namespace AikCore\Wp;

function aik_activate(): void
{
    global $wpdb;
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    $c = $wpdb->get_charset_collate();

    $sql = [
        "CREATE TABLE " . aik_table('payments') . " (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            reference VARCHAR(40) NOT NULL,
            checkout_id VARCHAR(80) NULL,
            purpose VARCHAR(20) NOT NULL,
            amount_ksh INT NOT NULL,
            phone VARCHAR(20) NOT NULL,
            email VARCHAR(190) DEFAULT '',
            name VARCHAR(190) DEFAULT '',
            status VARCHAR(20) NOT NULL DEFAULT 'pending',
            result_code INT NULL,
            mpesa_receipt VARCHAR(40) NULL,
            member_ref VARCHAR(40) NULL,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY (id), UNIQUE KEY reference (reference),
            UNIQUE KEY checkout_id (checkout_id), KEY status (status), KEY purpose (purpose)
        ) $c;",
        "CREATE TABLE " . aik_table('members') . " (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            member_ref VARCHAR(40) NULL,
            wp_user_id BIGINT UNSIGNED DEFAULT 0,
            full_name VARCHAR(190) DEFAULT '',
            email VARCHAR(190) DEFAULT '',
            phone VARCHAR(20) DEFAULT '',
            county VARCHAR(80) DEFAULT '',
            membership_type VARCHAR(20) DEFAULT 'individual',
            status VARCHAR(20) NOT NULL DEFAULT 'draft',
            joined_date DATE NULL,
            expiry_date DATE NULL,
            draft_data LONGTEXT NULL,
            terms_accepted_at DATETIME NULL,
            sms_opt_in TINYINT(1) DEFAULT 0,
            email_opt_in TINYINT(1) DEFAULT 1,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY (id), UNIQUE KEY member_ref (member_ref),
            KEY email (email), KEY phone (phone), KEY status (status)
        ) $c;",
        "CREATE TABLE " . aik_table('events') . " (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            title VARCHAR(190) NOT NULL,
            slug VARCHAR(190) NOT NULL,
            starts_at DATETIME NOT NULL,
            venue VARCHAR(255) DEFAULT '',
            description TEXT NULL,
            google_form_id VARCHAR(120) DEFAULT '',
            capacity INT DEFAULT 0,
            created_at DATETIME NOT NULL,
            PRIMARY KEY (id), UNIQUE KEY slug (slug)
        ) $c;",
        "CREATE TABLE " . aik_table('attendees') . " (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            event_id BIGINT UNSIGNED NOT NULL,
            dedupe_key CHAR(64) NOT NULL,
            name VARCHAR(190) NOT NULL,
            email VARCHAR(190) DEFAULT '',
            phone VARCHAR(20) DEFAULT '',
            guests INT DEFAULT 0,
            ticket_code VARCHAR(20) NOT NULL,
            checked_in TINYINT(1) DEFAULT 0,
            reminder_t24 TINYINT(1) DEFAULT 0,
            reminder_t2 TINYINT(1) DEFAULT 0,
            source VARCHAR(30) DEFAULT 'google_forms',
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL,
            PRIMARY KEY (id), UNIQUE KEY event_dedupe (event_id, dedupe_key),
            UNIQUE KEY ticket_code (ticket_code), KEY event_id (event_id)
        ) $c;",
        "CREATE TABLE " . aik_table('subscribers') . " (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            email VARCHAR(190) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'pending',
            token CHAR(64) NOT NULL,
            topics VARCHAR(255) DEFAULT '',
            sms_opt_in TINYINT(1) DEFAULT 0,
            whatsapp_opt_in TINYINT(1) DEFAULT 0,
            created_at DATETIME NOT NULL,
            PRIMARY KEY (id), UNIQUE KEY email (email)
        ) $c;",
        "CREATE TABLE " . aik_table('enquiries') . " (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            type VARCHAR(30) NOT NULL,
            name VARCHAR(190) DEFAULT '',
            email VARCHAR(190) DEFAULT '',
            phone VARCHAR(20) DEFAULT '',
            subject VARCHAR(190) DEFAULT '',
            message TEXT NULL,
            extra LONGTEXT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'new',
            created_at DATETIME NOT NULL,
            PRIMARY KEY (id), KEY type (type), KEY status (status)
        ) $c;",
        "CREATE TABLE " . aik_table('audit_log') . " (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id BIGINT UNSIGNED DEFAULT 0,
            action VARCHAR(80) NOT NULL,
            detail VARCHAR(1000) DEFAULT '',
            created_at DATETIME NOT NULL,
            PRIMARY KEY (id), KEY created_at (created_at)
        ) $c;",
    ];
    foreach ($sql as $q) {
        dbDelta($q);
    }

    $caps = [
        'aik_manage_members', 'aik_manage_payments', 'aik_manage_events',
        'aik_manage_content', 'aik_view_reports',
    ];
    $roles = [
        'aik_super_admin' => ['AIK Super Admin', $caps],
        'aik_membership_manager' => ['AIK Membership Manager', ['aik_manage_members', 'aik_view_reports']],
        'aik_events_manager' => ['AIK Events Manager', ['aik_manage_events', 'aik_view_reports']],
        'aik_finance' => ['AIK Finance', ['aik_manage_payments', 'aik_view_reports']],
        'aik_content_editor' => ['AIK Content Editor', ['aik_manage_content']],
        'aik_auditor' => ['AIK Auditor (read-only)', ['aik_view_reports']],
    ];
    foreach ($roles as $slug => [$label, $roleCaps]) {
        $perm = array_fill_keys($roleCaps, true);
        $perm['read'] = true;
        if (get_role($slug)) {
            $role = get_role($slug);
            foreach ($perm as $cap => $v) $role->add_cap($cap, $v);
        } else {
            add_role($slug, $label, $perm);
        }
    }
    // Administrators always keep full access.
    $admin = get_role('administrator');
    if ($admin) {
        foreach ($caps as $cap) $admin->add_cap($cap, true);
    }

    if (get_option('aik_settings') === false) {
        add_option('aik_settings', [
            'fee_individual_ksh' => 1000,   // CONFIRM with AIK before go-live (Phase 0)
            'fee_student_ksh' => 500,       // CONFIRM with AIK before go-live (Phase 0)
            'daraja_env' => 'sandbox',
            'daraja_base_url' => 'https://sandbox.safaricom.co.ke',
            'daraja_shortcode' => '',
            'daraja_passkey' => '',
            'daraja_consumer_key' => '',
            'daraja_consumer_secret' => '',
            'callback_key' => '',
            'google_sync_secret' => '',
        ]);
    }
}

function aik_deactivate(): void
{
    // Data intentionally kept on deactivation; uninstall.php removes it.
}
