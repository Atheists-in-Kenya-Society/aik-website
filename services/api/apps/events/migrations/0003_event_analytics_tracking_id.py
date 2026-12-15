import uuid

from django.db import migrations, models


def assign_tracking_ids(apps, schema_editor):
    Event = apps.get_model("events", "Event")
    for event in Event.objects.all():
        event.analytics_tracking_id = uuid.uuid4()
        event.save(update_fields=["analytics_tracking_id"])


class Migration(migrations.Migration):

    dependencies = [("events", "0002_attendee_status")]

    operations = [
        # Nullable first: Django's callable default is evaluated once for
        # existing rows on Postgres, which would collide on the unique index.
        migrations.AddField(
            model_name="event",
            name="analytics_tracking_id",
            field=models.UUIDField(editable=False, null=True),
        ),
        migrations.RunPython(assign_tracking_ids, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="event",
            name="analytics_tracking_id",
            field=models.UUIDField(default=uuid.uuid4, editable=False, unique=True),
        ),
    ]
