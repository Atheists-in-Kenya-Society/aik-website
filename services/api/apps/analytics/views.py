"""Analytics service API: staff dashboard aggregating funnels and totals
across memberships, payments, events, content and shop."""
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services


class TimeseriesView(APIView):
    """Staff: daily chart series (paid KES, initiated, members, page views, signatures, spent)."""

    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            days = 30
        return Response(services.timeseries(days=days))


class DashboardView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        """Staff dashboard. Optional ?days=7|30|90|365 (default 30)."""
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            days = 30
        return Response(services.dashboard(days=days))
