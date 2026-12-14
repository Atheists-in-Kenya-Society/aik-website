from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.payments.models import Payment


class AnalyticsTests(TestCase):
    def test_dashboard_staff_only_and_shape(self):
        Payment.objects.create(reference="DON-1", purpose="donation", amount_ksh=500,
                               phone="254712345678", status=Payment.Status.PAID)
        user = get_user_model().objects.create_superuser("boss", "b@x.co.ke", "secret123")
        anon = APIClient()
        self.assertIn(anon.get("/api/analytics/dashboard/").status_code, (401, 403))
        authed = APIClient()
        authed.force_authenticate(user=user)
        r = authed.get("/api/analytics/dashboard/")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["payments"]["paid_total_ksh"], 500)
        self.assertEqual(data["payments"]["donation_funnel"]["conversion_pct"], 100.0)


class PeriodTests(TestCase):
    def test_days_parameter_echoed(self):
        user = get_user_model().objects.create_superuser("boss3", "b3@x.co.ke", "secret123")
        c = APIClient(); c.force_authenticate(user=user)
        r = c.get("/api/analytics/dashboard/?days=7")
        self.assertEqual(r.json()["payments"]["period_days"], 7)
