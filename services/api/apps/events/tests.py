from datetime import timedelta

from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.notifications.models import Notification

from . import services
from .models import Attendee, Event

ROW = {"Timestamp": "2026-12-13 10:00:00", "Full Name": "Otieno Odhiambo",
       "Email Address": "Otieno@Example.co.ke", "Phone Number": "0733 000 111", "Guests": "2"}


def make_event(**kw):
    return Event.objects.create(title="Godless Corner", slug="godless-corner",
                                starts_at=timezone.now() + timedelta(days=7),
                                venue="Swiss-Belinn Kileleshwa", **kw)


class SyncTests(TestCase):
    def test_normalize_and_dedupe_and_ticket(self):
        ev = make_event()
        a1, new1 = services.sync_rsvp(ev, ROW)
        self.assertTrue(new1)
        self.assertEqual(a1.phone, "254733000111")
        self.assertEqual(a1.email, "otieno@example.co.ke")
        self.assertRegex(a1.ticket_code, r"^AIK-[A-Z2-9]{4}-[A-Z2-9]{4}$")
        a2, new2 = services.sync_rsvp(ev, ROW)
        self.assertFalse(new2)
        self.assertEqual(a1.ticket_code, a2.ticket_code)
        self.assertEqual(Attendee.objects.filter(event=ev).count(), 1)
        self.assertTrue(Notification.objects.filter(related_ref=a1.ticket_code).exists())

    def test_unreachable_row_rejected(self):
        with self.assertRaises(ValueError):
            services.sync_rsvp(make_event(), {"Full Name": "", "Phone": ""})

    def test_reminder_windows_and_idempotency(self):
        ev = make_event()
        services.sync_rsvp(ev, ROW)
        soon = timezone.now() + timedelta(hours=3)
        self.assertEqual(services.due_reminders(ev, soon - timedelta(hours=24 + 1)), [])
        ev.starts_at = soon
        ev.save()
        counts = services.send_due_reminders(now=soon - timedelta(hours=20))
        self.assertEqual(counts["t_24h"], 1)
        counts2 = services.send_due_reminders(now=soon - timedelta(hours=20))
        self.assertEqual(counts2["t_24h"], 0)  # flag prevents re-send


@override_settings(GOOGLE_SYNC_SECRET="s3cret")
class GoogleSyncApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.ev = make_event()

    def test_requires_secret_and_syncs(self):
        url = "/api/events/google-sync/"
        bad = self.client.post(url, {"event_id": self.ev.id, "rows": [ROW]}, format="json")
        self.assertEqual(bad.status_code, 403)
        ok = self.client.post(url, {"event_id": self.ev.id, "rows": [ROW]}, format="json",
                              HTTP_X_AIK_SYNC_SECRET="s3cret")
        self.assertEqual(ok.status_code, 200, ok.content)
        self.assertTrue(ok.json()["results"][0]["is_new"])
        self.assertEqual(Attendee.objects.count(), 1)

    def test_event_list_public_attendees_staff_only(self):
        self.assertEqual(self.client.get("/api/events/events/").status_code, 200)
        self.assertIn(b"Godless Corner", self.client.get("/api/events/events/").content)
        self.assertIn(self.client.get("/api/events/attendees/").status_code, (401, 403))


class WaitlistAndRecurringTests(TestCase):
    def test_capacity_waitlist_cancel_promotes(self):
        ev = Event.objects.create(title="Small meetup", slug="small",
                                  starts_at=timezone.now() + timedelta(days=2), venue="Room", capacity=1)
        a1, _ = services.sync_rsvp(ev, ROW)
        row2 = dict(ROW, **{"Full Name": "Second Person", "Phone Number": "0700000002",
                            "Email Address": "second@example.co.ke"})
        a2, _ = services.sync_rsvp(ev, row2)
        self.assertEqual(a2.status, Attendee.Status.WAITLISTED)
        cancelled = services.cancel_attendee(a1.ticket_code, phone=a1.phone)
        self.assertEqual(cancelled.status, Attendee.Status.CANCELLED)
        a2.refresh_from_db()
        self.assertEqual(a2.status, Attendee.Status.CONFIRMED)
        self.assertTrue(Notification.objects.filter(related_ref=a2.ticket_code).exists())

    def test_cancel_requires_matching_contact(self):
        ev = make_event()
        a1, _ = services.sync_rsvp(ev, ROW)
        with self.assertRaises(ValueError):
            services.cancel_attendee(a1.ticket_code, phone="0700000099")

    def test_recurring_generation_idempotent(self):
        created = services.generate_recurring_events()
        self.assertEqual(created, 2)
        self.assertEqual(services.generate_recurring_events(), 0)
        self.assertEqual(Event.objects.filter(slug__in=["godless-corner", "atheist-wednesday"]).count(), 2)
        corner = Event.objects.get(slug="godless-corner")
        wed = Event.objects.get(slug="atheist-wednesday")
        self.assertEqual(wed.starts_at.weekday(), 2)  # Wednesday (UTC date may shift, slug carries date)
        old_tracking_id = wed.analytics_tracking_id
        services.generate_recurring_events(now=wed.starts_at + timedelta(days=1))
        wed.refresh_from_db()
        self.assertNotEqual(wed.analytics_tracking_id, old_tracking_id)
        self.assertEqual(wed.starts_at.weekday(), 2)
        self.assertEqual(corner.title, "The Godless Corner")


class SpotsLeftTests(TestCase):
    def test_spots_left_field(self):
        ev = Event.objects.create(title="Tiny", slug="tiny", starts_at=timezone.now() + timedelta(days=1),
                                  venue="Room", capacity=2)
        services.sync_rsvp(ev, ROW)
        r = APIClient().get("/api/events/events/")
        tiny = [e for e in r.json()["results"] if e["slug"] == "tiny"][0]
        self.assertEqual(tiny["spots_left"], 1)
        self.assertEqual(tiny["confirmed_count"], 1)


class EventMediaTests(TestCase):
    def test_staff_uploads_media_public_lists(self):
        from django.contrib.auth import get_user_model
        from django.core.files.uploadedfile import SimpleUploadedFile
        ev = make_event()
        staff = get_user_model().objects.create_superuser("evboss", "e@x.co.ke", "password12345")
        c = APIClient(); c.force_authenticate(user=staff)
        r = c.post(f"/api/events/events/{ev.id}/media/",
                   {"kind": "image", "title": "Venue", "file": SimpleUploadedFile("v.jpg", b"x", content_type="image/jpeg")},
                   format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        listed = self.client.get(f"/api/events/events/{ev.id}/media/")
        self.assertEqual(len(listed.json()), 1)
        detail = self.client.get(f"/api/events/events/{ev.id}/")
        self.assertEqual(len(detail.json()["media_items"]), 1)


class NativeRsvpTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_free_rsvp_confirms_with_ticket_and_gcal(self):
        ev = make_event()
        r = self.client.post(f"/api/events/events/{ev.id}/rsvp/",
                             {"name": "Jane W", "phone": "0712345678", "guests": 1}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["status"], "confirmed")
        self.assertIn("calendar.google.com", r.json()["google_calendar_url"])
        attendee = Attendee.objects.get()
        self.assertEqual(attendee.source, "website_rsvp")
        notes = Notification.objects.filter(related_ref=attendee.ticket_code)
        self.assertTrue(notes.exists())
        self.assertIn("calendar.google.com", notes.first().body)

    def test_paid_rsvp_stk_then_callback_confirms(self):
        from unittest.mock import patch
        from apps.payments.tests import FakeDaraja, callback_payload
        ev = make_event(price_ksh=500)
        with patch("apps.payments.services.get_client", return_value=FakeDaraja("ws_CO_EV1")):
            r = self.client.post(f"/api/events/events/{ev.id}/rsvp/",
                                 {"name": "Paid Guest", "phone": "0712345678", "guests": 1,
                                  "email": "p@x.co.ke"}, format="json")
        self.assertEqual(r.status_code, 202, r.content)
        self.assertEqual(r.json()["amount_ksh"], 1000)  # 500 x (1 + 1 guest)
        attendee = Attendee.objects.get()
        self.assertEqual(attendee.status, Attendee.Status.PENDING_PAYMENT)
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post("/api/payments/daraja/callback/",
                             callback_payload(checkout_id="ws_CO_EV1"), format="json")
        attendee.refresh_from_db()
        self.assertEqual(attendee.status, Attendee.Status.CONFIRMED)
        self.assertTrue(Notification.objects.filter(related_ref=attendee.ticket_code).exists())

    def test_paid_event_full_waitlists_without_charge(self):
        from unittest.mock import patch
        from apps.payments.tests import FakeDaraja
        ev = make_event(price_ksh=500, capacity=1)
        services.sync_rsvp(ev, ROW)
        with patch("apps.payments.services.get_client", return_value=FakeDaraja("ws_CO_EV2")):
            r = self.client.post(f"/api/events/events/{ev.id}/rsvp/",
                                 {"name": "Late Guest", "phone": "0700000009"}, format="json")
        self.assertEqual(r.json()["status"], "waitlisted")
        self.assertIsNone(r.json()["checkout_id"])


class SlugDetailTests(TestCase):
    def test_event_by_slug(self):
        ev = make_event()
        r = self.client.get(f"/api/events/events/{ev.slug}/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["slug"], ev.slug)


class MultiGuestTotalTests(TestCase):
    def test_three_additional_guests_charge_four_seats(self):
        from unittest.mock import patch
        from apps.payments.tests import FakeDaraja
        ev = make_event(price_ksh=500)
        with patch("apps.payments.services.get_client", return_value=FakeDaraja("ws_CO_EV4")):
            r = self.client.post(f"/api/events/events/{ev.id}/rsvp/",
                                 {"name": "Group Lead", "phone": "0712000999", "guests": 3}, format="json")
        self.assertEqual(r.status_code, 202, r.content)
        self.assertEqual(r.json()["amount_ksh"], 2000)  # 500 x (1 + 3 guests), never string concatenation


class EventFormatTests(TestCase):
    """Physical vs online: online must have a link, physical must have a venue."""

    def setUp(self):
        from django.contrib.auth import get_user_model
        staff = get_user_model().objects.create_superuser("fmtboss", "fmt@x.co.ke", "password12345")
        self.client = APIClient()
        self.client.force_authenticate(user=staff)

    def _payload(self, **kw):
        payload = {"title": "Format Test", "slug": "format-test",
                   "starts_at": (timezone.now() + timedelta(days=2)).isoformat(),
                   "format": "online", "online_url": "", "venue": ""}
        payload.update(kw)
        return payload

    def test_online_without_link_rejected(self):
        r = self.client.post("/api/events/events/", self._payload(), format="json")
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("online_url", r.json())

    def test_online_with_link_accepted(self):
        r = self.client.post("/api/events/events/", self._payload(
            online_url="https://zoom.us/j/aik-format-test"), format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["format"], "online")
        self.assertEqual(r.json()["online_url"], "https://zoom.us/j/aik-format-test")

    def test_physical_without_venue_rejected(self):
        r = self.client.post("/api/events/events/", self._payload(format="physical"), format="json")
        self.assertEqual(r.status_code, 400, r.content)
        self.assertIn("venue", r.json())

    def test_physical_with_venue_accepted(self):
        r = self.client.post("/api/events/events/", self._payload(
            format="physical", venue="Summit House, Nairobi"), format="json")
        self.assertEqual(r.status_code, 201, r.content)

    def test_recurring_templates_have_formats(self):
        services.generate_recurring_events()
        wed = Event.objects.get(slug="atheist-wednesday")
        corner = Event.objects.get(slug="godless-corner")
        self.assertEqual(wed.format, Event.Format.ONLINE)
        self.assertTrue(wed.online_url.startswith("https://"))
        self.assertEqual(corner.format, Event.Format.PHYSICAL)
        self.assertIn("Swiss-Belinn", corner.venue)
        self.assertEqual(wed.location_label, "Online event")
