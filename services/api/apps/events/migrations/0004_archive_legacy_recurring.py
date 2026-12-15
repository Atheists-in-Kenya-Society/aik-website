from django.db import migrations, models


def archive_legacy_recurring(apps, schema_editor):
    Event = apps.get_model("events", "Event")
    Event.objects.filter(slug__startswith="godless-corner-").update(is_archived=True)
    Event.objects.filter(slug__startswith="atheist-wednesday-").update(is_archived=True)


class Migration(migrations.Migration):
    dependencies = [("events", "0003_event_analytics_tracking_id")]
    operations = [
        migrations.AddField(model_name="event", name="is_archived", field=models.BooleanField(db_index=True, default=False)),
        migrations.RunPython(archive_legacy_recurring, migrations.RunPython.noop),
    ]
