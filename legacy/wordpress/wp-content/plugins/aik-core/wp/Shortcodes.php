<?php
declare(strict_types=1);

namespace AikCore\Wp;

function aik_enqueue_assets(): void
{
    $base = plugin_dir_url(dirname(__DIR__) . '/aik-core.php');
    wp_enqueue_style('aik-forms', $base . 'assets/css/aik-forms.css', [], '1.0.0');
    wp_enqueue_script('aik-forms', $base . 'assets/js/aik-forms.js', [], '1.0.0', true);
    wp_localize_script('aik-forms', 'AIK_API', ['root' => esc_url_raw(rest_url('aik/v1'))]);
}

function aik_shortcode_join(): string
{
    aik_enqueue_assets();
    $s = aik_settings();
    $iFee = (int) ($s['fee_individual_ksh'] ?? 0);
    $sFee = (int) ($s['fee_student_ksh'] ?? 0);
    ob_start(); ?>
    <div class="aik-form" data-aik-form="join">
        <ol class="aik-steps"><li data-step="1" class="active">Personal</li><li data-step="2">Contact</li><li data-step="3">Membership &amp; Terms</li><li data-step="4">Pay</li></ol>
        <form novalidate>
            <input type="text" name="website" class="aik-honeypot" tabindex="-1" autocomplete="off">
            <fieldset data-step-pane="1">
                <label>Full name *<input name="full_name" required></label>
                <label>County<input name="county"></label>
                <label><input type="checkbox" name="citizen_18_confirmed" required> I confirm I am a Kenyan citizen aged 18 or older *</label>
            </fieldset>
            <fieldset data-step-pane="2" hidden>
                <label>Email *<input type="email" name="email" required></label>
                <label>Phone (M-Pesa) *<input name="phone" inputmode="tel" placeholder="07XXXXXXXX" required></label>
                <label><input type="checkbox" name="sms_opt_in"> SMS me about membership &amp; events</label>
                <label><input type="checkbox" name="email_opt_in" checked> Email me about membership &amp; events</label>
            </fieldset>
            <fieldset data-step-pane="3" hidden>
                <label>Membership type *
                    <select name="membership_type">
                        <option value="individual">Individual — KES <?= esc_html(number_format($iFee)) ?></option>
                        <option value="student">Student — KES <?= esc_html(number_format($sFee)) ?></option>
                    </select></label>
                <p>Please read the <a href="/terms-and-conditions/" target="_blank" rel="noopener">Terms and Conditions for Membership</a> first.</p>
                <label><input type="checkbox" name="terms_accepted" required> I have read and agree to the Terms and Conditions *</label>
            </fieldset>
            <fieldset data-step-pane="4" hidden>
                <p>We will send an M-Pesa STK Push to your phone. Enter your PIN to pay the membership fee.</p>
                <p class="aik-status" role="status"></p>
            </fieldset>
            <div class="aik-nav">
                <button type="button" data-aik-prev hidden>Back</button>
                <button type="button" data-aik-next>Continue</button>
                <button type="submit" data-aik-submit hidden>Pay with M-Pesa</button>
            </div>
        </form>
    </div>
    <?php return ob_get_clean();
}

function aik_shortcode_donate(array $atts = []): string
{
    aik_enqueue_assets();
    ob_start(); ?>
    <div class="aik-form" data-aik-form="donate">
        <form>
            <input type="text" name="website" class="aik-honeypot" tabindex="-1" autocomplete="off">
            <label>Amount (KES) *
                <input type="number" name="amount_ksh" min="1" step="1" required placeholder="e.g. 500"></label>
            <div class="aik-presets">
                <?php foreach ([100, 250, 500, 1000, 2500, 5000] as $v): ?>
                <button type="button" data-amount="<?= (int) $v ?>"><?= (int) $v ?></button>
                <?php endforeach; ?>
            </div>
            <label>Phone (M-Pesa) *<input name="phone" inputmode="tel" placeholder="07XXXXXXXX" required></label>
            <label>Name<input name="name"></label>
            <label>Email (for receipt)<input type="email" name="email"></label>
            <label><input type="checkbox" name="anonymous"> Donate anonymously</label>
            <p class="aik-status" role="status"></p>
            <button type="submit">Donate with M-Pesa STK Push</button>
            <p><small>Prefer PayPal, bank transfer or manual Paybill? See the details below this form.</small></p>
        </form>
    </div>
    <?php return ob_get_clean();
}

function aik_shortcode_events(): string
{
    global $wpdb;
    $events = $wpdb->get_results(
        "SELECT * FROM " . aik_table('events') . " WHERE starts_at >= DATE_SUB(NOW(), INTERVAL 1 DAY) ORDER BY starts_at ASC LIMIT 12",
        ARRAY_A) ?: [];
    if (!$events) {
        return '<p>No upcoming events scheduled yet — join the WhatsApp community or subscribe to the newsletter for announcements.</p>';
    }
    ob_start(); ?>
    <div class="aik-events">
    <?php foreach ($events as $e): ?>
        <article class="aik-event">
            <h3><?= esc_html($e['title']) ?></h3>
            <p><strong><?= esc_html($e['starts_at']) ?></strong> · <?= esc_html($e['venue']) ?></p>
            <p><?= wp_kses_post($e['description'] ?? '') ?></p>
            <?php if (!empty($e['google_form_id'])): ?>
            <p><a class="button" target="_blank" rel="noopener"
                  href="https://docs.google.com/forms/d/e/<?= esc_attr($e['google_form_id']) ?>/viewform">RSVP — confirm attendance</a></p>
            <?php endif; ?>
        </article>
    <?php endforeach; ?>
    </div>
    <?php return ob_get_clean();
}

function aik_shortcode_newsletter(): string
{
    aik_enqueue_assets();
    ob_start(); ?>
    <div class="aik-form" data-aik-form="newsletter">
        <form>
            <input type="text" name="website" class="aik-honeypot" tabindex="-1" autocomplete="off">
            <label>Email *<input type="email" name="email" required></label>
            <label>Topics
                <label><input type="checkbox" name="topics" value="statements" checked> Press statements</label>
                <label><input type="checkbox" name="topics" value="events" checked> Events</label>
                <label><input type="checkbox" name="topics" value="legal"> Legal work</label>
                <label><input type="checkbox" name="topics" value="blog" checked> Weekly blog</label>
            </label>
            <label><input type="checkbox" name="sms_opt_in"> Also send me SMS alerts</label>
            <p class="aik-status" role="status"></p>
            <button type="submit">Subscribe</button>
        </form>
    </div>
    <?php return ob_get_clean();
}

function aik_shortcode_enquiry(array $atts = []): string
{
    aik_enqueue_assets();
    $type = sanitize_text_field($atts['type'] ?? 'contact');
    ob_start(); ?>
    <div class="aik-form" data-aik-form="enquiry" data-type="<?= esc_attr($type) ?>">
        <form>
            <input type="text" name="website" class="aik-honeypot" tabindex="-1" autocomplete="off">
            <input type="hidden" name="type" value="<?= esc_attr($type) ?>">
            <label>Full name *<input name="name" required></label>
            <label>Email<input type="email" name="email"></label>
            <label>Phone<input name="phone" inputmode="tel"></label>
            <?php if ($type === 'volunteer'): ?>
            <label>Area of interest
                <select name="interest">
                    <option>Communications</option><option>IT / Digital</option><option>Legal</option>
                    <option>Events</option><option>Marketing / PR</option><option>Admin</option><option>Other</option>
                </select></label>
            <label>Skills &amp; availability<textarea name="skills"></textarea></label>
            <?php else: ?>
            <label>Subject<input name="subject"></label>
            <label>Message<textarea name="message"></textarea></label>
            <?php endif; ?>
            <p class="aik-status" role="status"></p>
            <button type="submit"><?= $type === 'volunteer' ? 'Apply to volunteer' : 'Send message' ?></button>
        </form>
    </div>
    <?php return ob_get_clean();
}

function aik_register_shortcodes(): void
{
    add_shortcode('aik_join', fn() => aik_shortcode_join());
    add_shortcode('aik_donate', fn($a = []) => aik_shortcode_donate(is_array($a) ? $a : []));
    add_shortcode('aik_events', fn() => aik_shortcode_events());
    add_shortcode('aik_newsletter', fn() => aik_shortcode_newsletter());
    add_shortcode('aik_contact', fn($a = []) => aik_shortcode_enquiry(is_array($a) ? $a : []));
    add_shortcode('aik_volunteer', fn() => aik_shortcode_enquiry(['type' => 'volunteer']));
}
