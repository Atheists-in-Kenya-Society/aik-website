"""RSVP sync + reminders. Google Forms owns data entry; this service owns
identity (dedupe), tickets and communications for every RSVP."""
import hashlib
import re
import secrets
import uuid
from datetime import datetime, timedelta

from django.utils import timezone

from apps.core.phones import normalize_ke_phone
from apps.notifications import services as notify
from .models import Attendee, Event

_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def make_ticket_code() -> str:
    raw = "".join(secrets.choice(_ALPHABET) for _ in range(8))
    return f"AIK-{raw[:4]}-{raw[4:]}"


def normalize_row(row: dict) -> dict:
    norm = {re.sub(r"[^a-z0-9]+", "", str(k).lower()): v for k, v in (row or {}).items()}

    def get(*aliases):
        for a in aliases:
            v = norm.get(a)
            if v is not None and str(v).strip() != "":
                return str(v).strip()
        return None

    phone_raw = get("phone", "phonenumber", "whatsappnumber", "tel", "mobile")
    guests = get("guests", "numberofguests", "plusones", "partysize")
    return {
        "name": get("fullname", "name", "yourname") or "",
        "email": (get("email", "emailaddress", "e-mail") or "").lower() or None,
        "phone": normalize_ke_phone(phone_raw) if phone_raw else None,
        "guests": max(0, min(10, int(guests))) if (guests or "").isdigit() else 0,
    }


def dedupe_key(attendee: dict) -> str:
    ident = attendee.get("phone") or attendee.get("email") or (attendee.get("name") or "").lower()
    raw = f"{attendee.get('phone') or ''}|{(attendee.get('email') or '').lower()}|{ident}"
    return hashlib.sha256(raw.encode()).hexdigest()


def sync_rsvp(event: Event, sheet_row: dict) -> tuple[Attendee, bool]:
    """Upsert one Google Sheet row. Returns (attendee, is_new)."""
    data = normalize_row(sheet_row)
    if not data["name"] or not (data["phone"] or data["email"]):
        raise ValueError("RSVP row needs a name and a reachable phone or email.")
    key = dedupe_key(data)
    attendee = Attendee.objects.filter(event=event, dedupe_key=key).first()
    if attendee:
        attendee.name, attendee.email, attendee.phone, attendee.guests = (
            data["name"], data["email"] or "", data["phone"] or "", data["guests"])
        attendee.save(update_fields=["name", "email", "phone", "guests", "updated_at"])
        return attendee, False
    confirmed = event.attendees.filter(status=Attendee.Status.CONFIRMED).count()
    waitlisted = bool(event.capacity and confirmed >= event.capacity)
    attendee = Attendee.objects.create(
        event=event, dedupe_key=key, name=data["name"], email=data["email"] or "",
        phone=data["phone"] or "", guests=data["guests"], ticket_code=make_ticket_code(),
        tracking_id=getattr(event, "current_tracking_id", "") or "",
        occurrence_at=getattr(event, "next_occurrence_at", None) or event.starts_at,
        status=Attendee.Status.WAITLISTED if waitlisted else Attendee.Status.CONFIRMED)
    if waitlisted:
        msg = f"AIK: {event.title} is full — you're on the waitlist (code {attendee.ticket_code}). We'll confirm if a spot opens."
        if attendee.phone:
            notify.queue_sms(attendee.phone, msg, related_ref=attendee.ticket_code)
        if attendee.email:
            notify.queue_email(attendee.email, f"Waitlist: {event.title}", msg, related_ref=attendee.ticket_code)
    else:
        send_ticket(attendee)
    return attendee, True


def send_ticket(attendee: Attendee) -> None:
    ev = attendee.event
    msg = (f"AIK: You're confirmed for {ev.title} on {ev.starts_at:%Y-%m-%d %H:%M} "
           f"at {ev.venue}. Ticket: {attendee.ticket_code}. Karibu!")
    if attendee.phone:
        notify.queue_sms(attendee.phone, msg, related_ref=attendee.ticket_code)
    if attendee.email:
        notify.queue_email(attendee.email, f"Confirmed: {ev.title} — ticket {attendee.ticket_code}",
                           msg + "\n\nPlease show this ticket code at the door.\n",
                           related_ref=attendee.ticket_code)


def due_reminders(event: Event, now=None) -> list[str]:
    now = now or timezone.now()
    starts_in = event.starts_at - now
    due = []
    if timedelta(hours=2) < starts_in <= timedelta(hours=24):
        due.append("t_24h")
    if timedelta(0) < starts_in <= timedelta(hours=2):
        due.append("t_2h")
    return due


def send_due_reminders(now=None) -> dict:
    """Idempotent: flips per-attendee flags so repeats never re-send."""
    counts = {"t_24h": 0, "t_2h": 0}
    now = now or timezone.now()
    upcoming = Event.objects.filter(starts_at__gte=now, starts_at__lte=now + timedelta(hours=25))
    for event in upcoming:
        for kind in due_reminders(event, now):
            flag = "reminder_t24_sent" if kind == "t_24h" else "reminder_t2_sent"
            label = "tomorrow" if kind == "t_24h" else "in under 2 hours"
            pending = Attendee.objects.filter(event=event, status=Attendee.Status.CONFIRMED, **{flag: False})
            for attendee in pending:
                msg = (f"Reminder: {event.title} is {label} "
                       f"({event.starts_at:%Y-%m-%d %H:%M}, {event.venue}). Ticket: {attendee.ticket_code}.")
                if attendee.phone:
                    notify.queue_sms(attendee.phone, msg, related_ref=attendee.ticket_code)
                if attendee.email:
                    notify.queue_email(attendee.email, f"Reminder: {event.title}", msg,
                                       related_ref=attendee.ticket_code)
                setattr(attendee, flag, True)
                attendee.save(update_fields=[flag, "updated_at"])
                counts[kind] += 1
    return counts


def event_ics(event: Event) -> str:
    stamp = event.starts_at.strftime("%Y%m%dT%H%M%SZ")
    return "\r\n".join([
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AIK//Events//EN",
        "BEGIN:VEVENT", f"UID:{event.slug}@atheistsinkenya.org", f"DTSTART:{stamp}",
        f"SUMMARY:{event.title}", f"LOCATION:{event.venue}", "END:VEVENT", "END:VCALENDAR", "",
    ])


def cancel_attendee(ticket_code: str, phone: str = "", email: str = "") -> Attendee:
    """Self-service cancellation by ticket + matching phone/email; promotes the waitlist head."""
    from apps.core.phones import normalize_ke_phone
    attendee = Attendee.objects.filter(ticket_code=(ticket_code or "").strip()).first()
    if attendee is None:
        raise ValueError("Unknown ticket code.")
    phone_n = normalize_ke_phone(phone) if phone else None
    if not ((phone_n and phone_n == attendee.phone) or (email and email.strip().lower() == attendee.email.lower())):
        raise ValueError("Ticket does not match the phone/email provided.")
    was_confirmed = attendee.status == Attendee.Status.CONFIRMED
    attendee.status = Attendee.Status.CANCELLED
    attendee.save(update_fields=["status", "updated_at"])
    if was_confirmed:
        nxt = attendee.event.attendees.filter(status=Attendee.Status.WAITLISTED).order_by("created_at").first()
        if nxt:
            nxt.status = Attendee.Status.CONFIRMED
            nxt.save(update_fields=["status", "updated_at"])
            send_ticket(nxt)
    return attendee


def _nth_weekday(year: int, month: int, weekday: int, n: int):
    import datetime as _dt
    first = _dt.date(year, month, 1)
    offset = (weekday - first.weekday()) % 7
    return first + timedelta(days=offset + 7 * (n - 1))



def _new_tracking_id() -> str:
    return "TRK-" + secrets.token_hex(4).upper()


def _advance(starts: datetime, recurrence: str):
    delta = timedelta(days=7) if recurrence == "weekly" else timedelta(days=14)
    return starts + delta


def ensure_recurring_templates(now=None) -> dict:
    """The society has exactly two standing recurring meetings. They are
    single Event rows updated in place: `next_occurrence_at` rolls forward
    automatically and `current_tracking_id` is renewed per edition so
    analytics can tell editions apart while RSVPs stay on one event."""
    from zoneinfo import ZoneInfo
    import datetime as _dt
    tz = ZoneInfo("Africa/Nairobi")
    now_aware = (now or timezone.now()).astimezone(tz) if hasattr((now or timezone.now()), "astimezone") else timezone.now()
    if timezone.is_naive(now_aware):
        now_aware = timezone.make_aware(now_aware, tz)

    def next_weekday(weekday: int, hour: int):
        day = now_aware.date()
        while True:
            candidate = timezone.make_aware(_dt.datetime(day.year, day.month, day.day, hour, 0), tz)
            if day.weekday() == weekday and candidate > now_aware:
                return candidate
            day += timedelta(days=1)

    specs = [
        {"slug": "atheist-wednesday", "title": "Atheist Wednesday",
         "recurrence": Event.Recurrence.WEEKLY, "venue": "Zoom (link sent after RSVP)",
         "description": "Weekly online meetup with guest speakers, community updates and ideas on strengthening AIK's impact.",
         "first": next_weekday(2, 22)},   # Wednesday 22:00 EAT
        {"slug": "godless-corner", "title": "The Godless Corner",
         "recurrence": Event.Recurrence.FORTNIGHTLY, "venue": "Swiss-Belinn Hotel, Kileleshwa, Nairobi",
         "description": "Fortnightly in-person meetup for atheists, agnostics, humanists and the curious. Entry is free — please carry ~KES 1,000 for your own drinks/refreshments.",
         "first": next_weekday(6, 16)},   # Sunday 16:00 EAT
    ]
    created = updated = 0
    for spec in specs:
        first = spec.pop("first")
        event, was_created = Event.objects.get_or_create(
            slug=spec["slug"],
            defaults={**spec, "is_template": True, "starts_at": first,
                      "next_occurrence_at": first, "current_tracking_id": _new_tracking_id()})
        if was_created:
            created += 1
            continue
        changed = False
        nxt = event.next_occurrence_at or event.starts_at
        if timezone.is_naive(nxt):
            nxt = timezone.make_aware(nxt, tz)
        nxt = nxt.astimezone(tz)
        # Normalise legacy rows to the meeting's weekday/time (Wed 22:00 / Sun 16:00 EAT)
        if nxt.weekday() != first.weekday() or (nxt.hour, nxt.minute) != (first.hour, first.minute):
            nxt = first
            event.current_tracking_id = _new_tracking_id()
            changed = True
        while nxt <= now_aware:
            nxt = _advance(nxt, event.recurrence or spec["recurrence"])
            event.current_tracking_id = _new_tracking_id()  # renewed per edition
            event.analytics_tracking_id = uuid.uuid4()
            changed = True
        if not event.current_tracking_id:
            event.current_tracking_id = _new_tracking_id()
            changed = True
        if event.recurrence != spec["recurrence"]:
            event.recurrence = spec["recurrence"]
            changed = True
        if event.next_occurrence_at != nxt or event.starts_at != nxt or not event.is_template:
            event.next_occurrence_at = nxt
            event.starts_at = nxt
            event.is_template = True
            changed = True
        if changed:
            event.save(update_fields=["next_occurrence_at", "starts_at", "current_tracking_id",
                                      "analytics_tracking_id", "is_template", "recurrence", "updated_at"])
            updated += 1
    return {"created": created, "updated": updated}


def generate_recurring_events(now=None) -> int:
    """Backward-compatible entry point (management command): maintain the
    two recurring templates and return how many were created/updated."""
    result = ensure_recurring_templates(now=now)
    return result["created"] + result["updated"]
