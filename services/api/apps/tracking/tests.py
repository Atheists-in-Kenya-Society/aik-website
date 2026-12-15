from datetime import timedelta

from django.test import RequestFactory, TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from . import services
from .models import TrackingEvent


class TrackingTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.factory = RequestFactory()

    def test_ingest_stores_and_hashes(self):
        req = self.factory.post("/api/tracking/events/", {}, content_type="application/json",
                                REMOTE_ADDR="203.0.113.9", HTTP_USER_AGENT="Mozilla Mobile Safari")
        out = services.ingest([{"visitor_id": "v1", "session_id": "s1", "event_type": "page_view",
                                "path": "/", "consent": True},
                               {"visitor_id": "v1", "session_id": "s1", "event_type": "bogus"}], req)
        self.assertEqual(out["accepted"], 1)
        ev = TrackingEvent.objects.get()
        self.assertNotIn("203.0.113.9", ev.ip_hash)
        self.assertEqual(ev.device, "mobile")

    def test_bot_events_discarded(self):
        req = self.factory.post("/", {}, REMOTE_ADDR="1.2.3.4", HTTP_USER_AGENT="Googlebot")
        out = services.ingest([{"visitor_id": "v", "session_id": "s", "event_type": "page_view"}], req)
        self.assertEqual(out["accepted"], 0)
        self.assertEqual(TrackingEvent.objects.count(), 0)

    def test_api_and_stats(self):
        r = self.client.post("/api/tracking/events/",
                             {"events": [{"visitor_id": "v9", "session_id": "s9",
                                          "event_type": "donate_submit", "path": "/donate",
                                          "utm_campaign": "coffee", "consent": True}]},
                             format="json", HTTP_USER_AGENT="Desktop Chrome")
        self.assertEqual(r.status_code, 202, r.content)
        stats = services.visitor_stats(days=7)
        self.assertEqual(stats["unique_visitors"], 1)
        self.assertEqual(stats["funnel"]["donate_submit"], 1)
        self.assertEqual(stats["top_campaigns"][0]["utm_campaign"], "coffee")

    def test_purge_old(self):
        ev = TrackingEvent.objects.create(visitor_id="v", session_id="s", event_type="page_view")
        TrackingEvent.objects.filter(id=ev.id).update(created_at=timezone.now() - timedelta(days=400))
        self.assertEqual(services.purge_old_events(days=365), 1)


class VisitSemanticsTests(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.client = APIClient()

    def test_one_visit_per_session_and_device(self):
        req = self.factory.post("/", {}, REMOTE_ADDR="1.2.3.4", HTTP_USER_AGENT="Mobile Safari")
        events = [
            {"visitor_id": "dev1", "device_id": "dev1", "session_id": "s1", "event_type": "page_view", "path": "/"},
            {"visitor_id": "dev1", "device_id": "dev1", "session_id": "s1", "event_type": "page_view", "path": "/donate"},
            {"visitor_id": "dev1", "device_id": "dev1", "session_id": "s1", "event_type": "form_abandon",
             "path": "/donate", "metadata": {"form": "donate", "reason": "closed_tab", "password": "should-not-store"}},
        ]
        out = services.ingest(events, req)
        self.assertEqual(out["accepted"], 3)
        stats = services.visitor_stats(days=7)
        self.assertEqual(stats["visits"], 1)
        self.assertEqual(stats["unique_devices"], 1)
        stored = TrackingEvent.objects.get(event_type="form_abandon")
        self.assertNotIn("password", stored.metadata)
        self.assertEqual(stored.metadata.get("reason"), "closed_tab")
