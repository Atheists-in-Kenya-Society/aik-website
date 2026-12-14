<?php
declare(strict_types=1);

namespace AikCore\Wp;

function aik_admin_menu(): void
{
    add_menu_page('AIK Society', 'AIK Society', 'aik_view_reports', 'aik-dashboard', 'AikCore\\Wp\\aik_admin_dashboard', 'dashicons-groups', 25);
    add_submenu_page('aik-dashboard', 'Dashboard', 'Dashboard', 'aik_view_reports', 'aik-dashboard', 'AikCore\\Wp\\aik_admin_dashboard');
    add_submenu_page('aik-dashboard', 'Members', 'Members', 'aik_manage_members', 'aik-members', 'AikCore\\Wp\\aik_admin_members');
    add_submenu_page('aik-dashboard', 'Payments', 'Payments', 'aik_manage_payments', 'aik-payments', 'AikCore\\Wp\\aik_admin_payments');
    add_submenu_page('aik-dashboard', 'Events & RSVPs', 'Events & RSVPs', 'aik_manage_events', 'aik-events-admin', 'AikCore\\Wp\\aik_admin_events');
    add_submenu_page('aik-dashboard', 'Subscribers', 'Subscribers', 'aik_manage_content', 'aik-subscribers', 'AikCore\\Wp\\aik_admin_subscribers');
    add_submenu_page('aik-dashboard', 'Enquiries', 'Enquiries', 'aik_view_reports', 'aik-enquiries', 'AikCore\\Wp\\aik_admin_enquiries');
    add_submenu_page('aik-dashboard', 'Settings', 'Settings', 'aik_manage_payments', 'aik-settings', 'AikCore\\Wp\\aik_admin_settings');
}

function aik_admin_nonce(): void
{
    check_admin_referer('aik_admin_action');
}

function aik_handle_export_post(): void
{
    $type = sanitize_text_field(wp_unslash($_REQUEST['type'] ?? 'payments'));
    aik_export_csv($type);
}

function aik_export_csv(string $type): void
{
    if (!isset($_GET['_wpnonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_GET['_wpnonce'])), 'aik_export_' . $type)) {
        wp_die('Invalid nonce');
    }
    $caps = ['payments' => 'aik_manage_payments', 'members' => 'aik_manage_members', 'attendees' => 'aik_manage_events'];
    if (!current_user_can($caps[$type] ?? 'aik_view_reports')) {
        wp_die('Forbidden');
    }
    global $wpdb;
    $table = ['payments' => 'payments', 'members' => 'members', 'attendees' => 'attendees'][$type] ?? 'payments';
    $rows = $wpdb->get_results('SELECT * FROM ' . aik_table($table) . ' ORDER BY id DESC LIMIT 5000', ARRAY_A) ?: [];
    header('Content-Type: text/csv');
    header('Content-Disposition: attachment; filename="aik-' . $type . '-' . gmdate('Ymd') . '.csv"');
    $out = fopen('php://output', 'w');
    if ($rows) {
        fputcsv($out, array_keys($rows[0]));
        foreach ($rows as $r) fputcsv($out, $r);
    }
    fclose($out);
    aik_audit('export_' . $type);
    exit;
}

function aik_table_html(array $rows, array $cols): void
{
    if (!$rows) {
        echo '<p>No records yet.</p>';
        return;
    }
    echo '<table class="widefat striped"><thead><tr>';
    foreach ($cols as $c) echo '<th>' . esc_html($c) . '</th>';
    echo '</tr></thead><tbody>';
    foreach ($rows as $r) {
        echo '<tr>';
        foreach ($cols as $c) echo '<td>' . esc_html((string) ($r[$c] ?? '')) . '</td>';
        echo '</tr>';
    }
    echo '</tbody></table>';
}

function aik_admin_dashboard(): void
{
    if (!current_user_can('aik_view_reports')) wp_die('Forbidden');
    global $wpdb;
    $count = fn(string $t, string $where = '1=1') => (int) $wpdb->get_var(
        "SELECT COUNT(*) FROM " . aik_table($t) . " WHERE $where");
    $paidTotal = (int) ($wpdb->get_var(
        "SELECT COALESCE(SUM(amount_ksh),0) FROM " . aik_table('payments') . " WHERE status='paid'") ?? 0);
    $pending = $count('payments', "status='pending'");
    $events = $wpdb->get_results(
        "SELECT e.title, e.starts_at, COUNT(a.id) AS attendees FROM " . aik_table('events') . " e
         LEFT JOIN " . aik_table('attendees') . " a ON a.event_id = e.id
         GROUP BY e.id ORDER BY e.starts_at DESC LIMIT 8", ARRAY_A) ?: [];
    ?>
    <div class="wrap"><h1>AIK Society — Dashboard</h1>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem;max-width:900px">
      <?php foreach ([
          'Active members' => $count('members', "status='active'"),
          'Pending payments' => $pending,
          'Confirmed subscribers' => $count('subscribers', "status='subscribed'"),
          'New enquiries' => $count('enquiries', "status='new'"),
          'Total paid (KES)' => number_format($paidTotal),
          'Donations paid' => $count('payments', "status='paid' AND purpose='donation'"),
      ] as $label => $val): ?>
      <div style="background:#fff;border:1px solid #ccd0d4;padding:1rem;border-radius:6px">
        <div style="font-size:1.6rem;font-weight:700"><?= esc_html((string) $val) ?></div>
        <div><?= esc_html($label) ?></div></div>
      <?php endforeach; ?>
    </div>
    <h2>Recent events</h2>
    <?php aik_table_html($events, ['title', 'starts_at', 'attendees']); ?>
    <p>Pending STK payments need follow-up: check the Payments screen and contact members who did not enter their PIN.</p>
    </div>
    <?php
}

function aik_admin_members(): void
{
    if (!current_user_can('aik_manage_members')) wp_die('Forbidden');
    global $wpdb;
    if (isset($_POST['aik_action']) && ($_POST['aik_action'] ?? '') === 'set_status') {
        aik_admin_nonce();
        $id = (int) ($_POST['member_id'] ?? 0);
        $status = sanitize_text_field(wp_unslash($_POST['status'] ?? ''));
        if (in_array($status, ['active', 'suspended', 'expired'], true)) {
            $wpdb->update(aik_table('members'), ['status' => $status, 'updated_at' => current_time('mysql')], ['id' => $id]);
            aik_audit('member_status_' . $status, 'id=' . $id);
        }
    }
    $rows = $wpdb->get_results(
        "SELECT id, member_ref, full_name, email, phone, county, membership_type, status, expiry_date
         FROM " . aik_table('members') . " ORDER BY id DESC LIMIT 200", ARRAY_A) ?: [];
    $exportUrl = add_query_arg(['action' => 'aik_export', 'type' => 'members', '_wpnonce' => wp_create_nonce('aik_export_members')], admin_url('admin-post.php'));
    echo '<div class="wrap"><h1>Members</h1>'
        . '<p><a class="button" href="' . esc_url($exportUrl) . '">Export CSV</a></p>';
    aik_table_html($rows, ['member_ref', 'full_name', 'email', 'phone', 'county', 'membership_type', 'status', 'expiry_date']);
    echo '<h2>Update status</h2><form method="post">';
    wp_nonce_field('aik_admin_action');
    echo '<input type="hidden" name="aik_action" value="set_status">
    Member ID <input name="member_id" type="number" required>
    <select name="status"><option>active</option><option>suspended</option><option>expired</option></select>
    <button class="button">Update</button></form></div>';
}

function aik_admin_payments(): void
{
    if (!current_user_can('aik_manage_payments')) wp_die('Forbidden');
    global $wpdb;
    $rows = $wpdb->get_results(
        "SELECT reference, checkout_id, purpose, amount_ksh, phone, email, name, status, mpesa_receipt, created_at
         FROM " . aik_table('payments') . " ORDER BY id DESC LIMIT 200", ARRAY_A) ?: [];
    $exportUrl = add_query_arg(['action' => 'aik_export', 'type' => 'payments', '_wpnonce' => wp_create_nonce('aik_export_payments')], admin_url('admin-post.php'));
    echo '<div class="wrap"><h1>Payments</h1>'
        . '<p><a class="button" href="' . esc_url($exportUrl) . '">Export CSV for reconciliation</a></p>';
    aik_table_html($rows, ['reference', 'checkout_id', 'purpose', 'amount_ksh', 'phone', 'email', 'name', 'status', 'mpesa_receipt', 'created_at']);
    echo '</div>';
}

function aik_admin_events(): void
{
    if (!current_user_can('aik_manage_events')) wp_die('Forbidden');
    global $wpdb;
    if (($_POST['aik_action'] ?? '') === 'create_event') {
        aik_admin_nonce();
        $wpdb->insert(aik_table('events'), [
            'title' => sanitize_text_field(wp_unslash($_POST['title'] ?? '')),
            'slug' => sanitize_title(wp_unslash($_POST['title'] ?? '')),
            'starts_at' => sanitize_text_field(wp_unslash($_POST['starts_at'] ?? '')),
            'venue' => sanitize_text_field(wp_unslash($_POST['venue'] ?? '')),
            'description' => sanitize_textarea_field(wp_unslash($_POST['description'] ?? '')),
            'google_form_id' => sanitize_text_field(wp_unslash($_POST['google_form_id'] ?? '')),
            'capacity' => (int) ($_POST['capacity'] ?? 0),
            'created_at' => current_time('mysql'),
        ]);
        aik_audit('event_created', (string) ($_POST['title'] ?? ''));
    }
    $events = $wpdb->get_results(
        "SELECT e.id, e.title, e.starts_at, e.venue, e.google_form_id, e.capacity, COUNT(a.id) AS attendees
         FROM " . aik_table('events') . " e LEFT JOIN " . aik_table('attendees') . " a ON a.event_id=e.id
         GROUP BY e.id ORDER BY e.starts_at DESC LIMIT 50", ARRAY_A) ?: [];
    echo '<div class="wrap"><h1>Events &amp; RSVPs</h1>';
    aik_table_html($events, ['id', 'title', 'starts_at', 'venue', 'google_form_id', 'capacity', 'attendees']);
    echo '<h2>Create event</h2><form method="post">';
    wp_nonce_field('aik_admin_action');
    echo '<input type="hidden" name="aik_action" value="create_event">
    Title <input name="title" required> Starts <input name="starts_at" type="datetime-local" required>
    Venue <input name="venue"> Capacity <input name="capacity" type="number" value="0">
    Google Form ID <input name="google_form_id">
    Description <textarea name="description"></textarea>
    <button class="button">Create</button></form>
    <p>Google Form sync: after creating the Form, point its response Sheet script at
    <code>POST /wp-json/aik/v1/events/google-sync</code> with <code>event_id</code> and the sync secret (Settings). See docs/daraja-runbook.md.</p></div>';
}

function aik_admin_subscribers(): void
{
    if (!current_user_can('aik_manage_content')) wp_die('Forbidden');
    global $wpdb;
    $rows = $wpdb->get_results('SELECT email, status, topics, sms_opt_in, whatsapp_opt_in, created_at FROM '
        . aik_table('subscribers') . ' ORDER BY id DESC LIMIT 500', ARRAY_A) ?: [];
    echo '<div class="wrap"><h1>Newsletter subscribers</h1>';
    aik_table_html($rows, ['email', 'status', 'topics', 'sms_opt_in', 'whatsapp_opt_in', 'created_at']);
    echo '</div>';
}

function aik_admin_enquiries(): void
{
    if (!current_user_can('aik_view_reports')) wp_die('Forbidden');
    global $wpdb;
    $rows = $wpdb->get_results('SELECT type, name, email, phone, subject, message, status, created_at FROM '
        . aik_table('enquiries') . ' ORDER BY id DESC LIMIT 200', ARRAY_A) ?: [];
    echo '<div class="wrap"><h1>Contact &amp; volunteer enquiries</h1>';
    aik_table_html($rows, ['type', 'name', 'email', 'phone', 'subject', 'message', 'status', 'created_at']);
    echo '</div>';
}

function aik_admin_settings(): void
{
    if (!current_user_can('aik_manage_payments')) wp_die('Forbidden');
    if (($_POST['aik_action'] ?? '') === 'save_settings') {
        aik_admin_nonce();
        $current = aik_settings();
        $fields = ['fee_individual_ksh', 'fee_student_ksh', 'daraja_env', 'daraja_base_url',
            'daraja_shortcode', 'daraja_passkey', 'daraja_consumer_key', 'daraja_consumer_secret',
            'callback_key', 'google_sync_secret'];
        foreach ($fields as $f) {
            $current[$f] = sanitize_text_field(wp_unslash($_POST[$f] ?? $current[$f] ?? ''));
        }
        update_option('aik_settings', $current);
        aik_audit('settings_updated');
        echo '<div class="notice notice-success"><p>Settings saved.</p></div>';
    }
    $s = aik_settings();
    $field = fn(string $label, string $name, string $type = 'text') =>
        '<p><label>' . esc_html($label) . '<br><input type="' . esc_attr($type) . '" name="' . esc_attr($name)
        . '" value="' . esc_attr((string) ($s[$name] ?? '')) . '" size="60"></label></p>';
    echo '<div class="wrap"><h1>AIK Settings</h1><form method="post">';
    wp_nonce_field('aik_admin_action');
    echo '<input type="hidden" name="aik_action" value="save_settings">';
    echo $field('Individual membership fee (KES)', 'fee_individual_ksh', 'number');
    echo $field('Student membership fee (KES)', 'fee_student_ksh', 'number');
    echo '<p><label>Daraja environment<br><select name="daraja_env">'
        . '<option value="sandbox"' . selected($s['daraja_env'] ?? 'sandbox', 'sandbox', false) . '>Sandbox</option>'
        . '<option value="production"' . selected($s['daraja_env'] ?? '', 'production', false) . '>Production</option></select></label></p>';
    echo $field('Daraja base URL', 'daraja_base_url');
    echo $field('Daraja shortcode (Paybill)', 'daraja_shortcode');
    echo $field('Daraja passkey', 'daraja_passkey', 'password');
    echo $field('Daraja consumer key', 'daraja_consumer_key');
    echo $field('Daraja consumer secret', 'daraja_consumer_secret', 'password');
    echo $field('Callback key (?aik_key=)', 'callback_key', 'password');
    echo $field('Google Forms sync secret', 'google_sync_secret', 'password');
    echo '<p class="description">Secrets are stored in wp_options — restrict this screen to Finance/Super Admin only. Never commit them to git.</p>';
    echo '<button class="button button-primary">Save</button></form></div>';
}
