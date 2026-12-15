"""Poll the society mailbox (IMAP) and import unseen mail as email-sourced enquiries.

Env: IMAP_HOST, IMAP_PORT (993), IMAP_USER, IMAP_PASSWORD, IMAP_MAILBOX (INBOX), IMAP_LIMIT (50).
Run via cron, e.g. every 15 minutes. Dedupe is by Message-ID.
"""
import email
import imaplib
import os

from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.content.models import InboundEmail


def _body_text(msg) -> str:
    if msg.is_multipart():
        for part in msg.walk():
            if part.get_content_type() == "text/plain" and not part.get("Content-Disposition"):
                payload = part.get_payload(decode=True) or b""
                return payload.decode(errors="replace")[:5000]
        return ""
    payload = msg.get_payload(decode=True) or b""
    return payload.decode(errors="replace")[:5000]


def fetch(limit: int = 50) -> dict:
    host = os.environ.get("IMAP_HOST", "")
    user = os.environ.get("IMAP_USER", "")
    password = os.environ.get("IMAP_PASSWORD", "")
    if not host or not user or not password:
        raise RuntimeError("IMAP_HOST/IMAP_USER/IMAP_PASSWORD are not configured.")
    counts = {"imported": 0, "skipped": 0}
    with imaplib.IMAP4_SSL(host, int(os.environ.get("IMAP_PORT", "993"))) as box:
        box.login(user, password)
        box.select(os.environ.get("IMAP_MAILBOX", "INBOX"))
        _, data = box.search(None, "ALL")
        ids = (data[0].split() if data and data[0] else [])[-limit:]
        for num in ids:
            _, raw = box.fetch(num, "(RFC822)")
            msg = email.message_from_bytes(raw[0][1])
            from email.utils import parseaddr
            sender_name, sender_email = parseaddr(str(msg.get("From", "")))
            if not str(msg.get("Message-ID", "")).strip():
                counts["skipped"] += 1
                continue
            _, created = InboundEmail.objects.get_or_create(
                message_id=str(msg.get("Message-ID", "")).strip(),
                defaults={"sender": sender_email, "sender_name": sender_name,
                          "subject": str(msg.get("Subject", "")), "body": _body_text(msg),
                          "received_at": timezone.now()})
            counts["imported" if created else "skipped"] += 1
    return counts


class Command(BaseCommand):
    help = "Import mailbox mail as email-sourced enquiries (deduped by Message-ID)."

    def handle(self, *args, **options):
        try:
            counts = fetch(int(os.environ.get("IMAP_LIMIT", "50")))
        except Exception as exc:
            self.stderr.write(f"IMAP fetch failed: {exc}")
            raise SystemExit(1)
        self.stdout.write(f"Email queries: {counts}")
