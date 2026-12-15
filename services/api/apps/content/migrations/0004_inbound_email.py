import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("content", "0003_article_attachment_article_cover_image")]
    operations = [migrations.CreateModel(name="InboundEmail", fields=[
        ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
        ("created_at", models.DateTimeField(auto_now_add=True)), ("updated_at", models.DateTimeField(auto_now=True)),
        ("message_id", models.CharField(max_length=255, unique=True)), ("sender", models.EmailField(max_length=254)),
        ("sender_name", models.CharField(blank=True, max_length=190)), ("subject", models.CharField(blank=True, max_length=255)),
        ("body", models.TextField(blank=True)), ("received_at", models.DateTimeField(db_index=True)),
        ("status", models.CharField(choices=[("new", "New"), ("handled", "Handled")], db_index=True, default="new", max_length=10)),
    ])]
