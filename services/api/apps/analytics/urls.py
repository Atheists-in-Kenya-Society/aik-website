from django.urls import path

from .views import DashboardView, TimeseriesView

urlpatterns = [
    path("dashboard/", DashboardView.as_view(), name="analytics-dashboard"),
    path("timeseries/", TimeseriesView.as_view(), name="analytics-timeseries"),
]
