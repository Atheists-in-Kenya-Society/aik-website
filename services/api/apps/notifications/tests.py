from django.test import TestCase

from . import services
from .models import Notification


class OutboxTests(TestCase):
    def test_sms_without_provider_is_logged_not_sent(self):
        n = services.queue_sms("254712345678", "hello")
        self.assertEqual(n.status, Notification.Status.LOGGED)

    def test_email_recorded_sent(self):
        n = services.queue_email("a@b.co.ke", "Hi", "Body")
        self.assertEqual(n.status, Notification.Status.SENT)


class ProviderStatusTests(TestCase):
    def test_providers_endpoint_staff_only(self):
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        from .models import Notification as N
        user = get_user_model().objects.create_superuser("boss2", "b2@x.co.ke", "secret123")
        c = APIClient(); c.force_authenticate(user=user)
        r = c.get("/api/notifications/providers/")
        self.assertEqual(r.status_code, 200)
        self.assertIn("sms_available", r.json())
        self.assertIn(APIClient().get("/api/notifications/providers/").status_code, (401, 403))


class TemplateAndStatsTests(TestCase):
    def test_template_render_and_stats(self):
        from .models import NotificationTemplate
        NotificationTemplate.objects.create(key="welcome", name="Welcome", channel="email",
                                            subject="Karibu {{name}}", body="Hello {{name}}, welcome to AIK.")
        n = services.queue_email("a@b.co.ke", template_key="welcome", context={"name": "Jane"})
        self.assertEqual(n.subject, "Karibu Jane")
        self.assertIn("Hello Jane", n.body)
        self.assertEqual(n.template_key, "welcome")
        stats = services.notification_stats(days=7)
        self.assertEqual(stats["total"], Notification.objects.count())
        self.assertIn("email", stats["by_channel"])


class CampaignStatsTests(TestCase):
    def test_campaign_tagged_and_counted(self):
        services.queue_email("c@x.co.ke", "Hi", "Body", campaign="coffee-launch")
        stats = services.notification_stats(days=7)
        campaigns = {r["campaign"]: r["n"] for r in stats["by_campaign"]}
        self.assertIn("coffee-launch", campaigns)
