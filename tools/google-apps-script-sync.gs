/**
 * AIK Google Forms -> website sync (paste into the response Sheet's
 * Extensions > Apps Script, then run onFormSubmit once to authorize).
 *
 * Setup:
 * 1. In the Sheet linked to your event RSVP Form: Extensions > Apps Script.
 * 2. Paste this file, set SYNC_URL + SYNC_SECRET + EVENT_ID below.
 * 3. Triggers (clock icon) > Add: onFormSubmit, From spreadsheet, On form submit.
 * Every new RSVP then POSTs to the WordPress endpoint; the site dedupes,
 * issues a ticket code and sends confirmation SMS/email.
 */
const SYNC_URL = 'https://www.atheistsinkenya.org/api/events/google-sync/';
const SYNC_SECRET = 'REPLACE_WITH_THE_SAME_SECRET_AS_IN_WP_AIK_SETTINGS'; // never commit the real one
const EVENT_ID = 1; // AIK events table id (Dashboard > Events & RSVPs)

function onFormSubmit(e) {
  const sheet = e.range.getSheet();
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const values = e.values;
  const row = {};
  headers.forEach(function (h, i) { row[h] = values[i]; });
  row.event_id = EVENT_ID;
  UrlFetchApp.fetch(SYNC_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'X-AIK-Sync-Secret': SYNC_SECRET },
    payload: JSON.stringify(row),
    muteHttpExceptions: true,
  });
}
