import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("core", "0001_initial"), migrations.swappable_dependency(settings.AUTH_USER_MODEL)]
    operations = [
        migrations.CreateModel(name="StaffSecurity", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("created_at", models.DateTimeField(auto_now_add=True)), ("updated_at", models.DateTimeField(auto_now=True)),
            ("totp_secret", models.CharField(blank=True, max_length=64)), ("totp_enabled", models.BooleanField(default=False)),
            ("user", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="aik_security", to=settings.AUTH_USER_MODEL)),
        ]),
        migrations.CreateModel(name="StaffChallenge", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("created_at", models.DateTimeField(auto_now_add=True)), ("updated_at", models.DateTimeField(auto_now=True)),
            ("code_hash", models.CharField(max_length=64)), ("expires_at", models.DateTimeField(db_index=True)),
            ("method", models.CharField(default="email", max_length=8)),
            ("attempts", models.PositiveSmallIntegerField(default=0)),
            ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to=settings.AUTH_USER_MODEL)),
        ]),
        migrations.CreateModel(name="StaffInvite", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("created_at", models.DateTimeField(auto_now_add=True)), ("updated_at", models.DateTimeField(auto_now=True)),
            ("email", models.EmailField(db_index=True, max_length=254)), ("role", models.CharField(max_length=80)),
            ("token_hash", models.CharField(max_length=64, unique=True)), ("expires_at", models.DateTimeField(db_index=True)),
            ("accepted_at", models.DateTimeField(blank=True, null=True)),
            ("invited_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to=settings.AUTH_USER_MODEL)),
        ]),
    ]
