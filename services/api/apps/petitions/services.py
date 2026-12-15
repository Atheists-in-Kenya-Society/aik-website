"""Petition signing: OTP contact proof + hashed-ID dedupe (strong standard)."""
import hashlib
import hmac
import re
import secrets
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from apps.core.phones import normalize_ke_phone
from apps.notifications import services as notify
from .models import OtpChallenge, Petition, Signature

_ID_RE = re.compile(r"^(\d{8}|[A-Z]\d{7,8}|\d{10,12})$")


def _hmac(value: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), value.encode(), hashlib.sha256).hexdigest()


def normalize_contact(contact_type: str, value: str) -> str | None:
    value = (value or "").strip()
    if contact_type == "phone":
        return normalize_ke_phone(value)
    return value.lower() if "@" in value else None


def normalize_id_number(raw: str) -> str | None:
    cleaned = re.sub(r"[\s-]", "", (raw or "").upper())
    return cleaned if _ID_RE.match(cleaned) else None


def request_otp(contact_type: str, value: str) -> OtpChallenge:
    contact = normalize_contact(contact_type, value)
    if contact is None:
        raise ValueError("Enter a valid phone number or email for the code.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    challenge = OtpChallenge.objects.create(
        contact_type=contact_type, contact_value=contact, code_hash=_hmac(f"otp:{code}"),
        expires_at=timezone.now() + timedelta(minutes=settings.OTP_TTL_MINUTES))
    msg = f"AIK petition code: {code} (expires in {settings.OTP_TTL_MINUTES} minutes). Do not share it."
    if contact_type == "phone":
        notify.queue_sms(contact, msg, related_ref="petition-otp")
    else:
        notify.queue_email(contact, "Your AIK petition code", msg + "\n", related_ref="petition-otp")
    return challenge


def verify_otp(contact_type: str, value: str, code: str) -> bool:
    contact = normalize_contact(contact_type, value)
    if contact is None or not re.fullmatch(r"\d{6}", code or ""):
        return False
    challenge = (OtpChallenge.objects.filter(contact_type=contact_type, contact_value=contact,
                                             consumed_at__isnull=True)
                 .order_by("-created_at").first())
    if challenge is None or challenge.expires_at < timezone.now():
        return False
    challenge.attempts += 1
    challenge.save(update_fields=["attempts", "updated_at"])
    if challenge.attempts > 5 or not hmac.compare_digest(challenge.code_hash, _hmac(f"otp:{code}")):
        return False
    challenge.consumed_at = timezone.now()
    challenge.save(update_fields=["consumed_at", "updated_at"])
    return True


def sign_petition(petition: Petition, *, full_name: str, id_number: str,
                  phone: str = "", email: str = "", otp_code: str = "",
                  county: str = "", constituency: str = "", consent_comms: bool = False,
                  is_member: bool = False) -> tuple[Signature, str]:
    """Returns (signature, withdraw_token). Withdraw token is shown once."""
    if petition.status != Petition.Status.LIVE:
        raise ValueError("This petition is not currently open for signing.")
    clean_id = normalize_id_number(id_number)
    if clean_id is None:
        raise ValueError("Enter a valid national ID number.")
    phone_n = normalize_ke_phone(phone) if phone else ""
    email_n = (email or "").strip().lower()
    if not phone_n and not email_n:
        raise ValueError("Provide a phone number or email so we can verify you.")
    if len((full_name or "").strip()) < 2:
        raise ValueError("Enter your full name as on your ID.")
    phone_verified = bool(phone_n and otp_code and verify_otp("phone", phone_n, otp_code))
    email_verified = bool(email_n and otp_code and verify_otp("email", email_n, otp_code))
    if not (phone_verified or email_verified):
        raise ValueError("Enter the 6-digit code sent to your phone/email to verify.")
    id_hash = _hmac(f"petition:{petition.id}:{clean_id}")
    if Signature.objects.filter(petition=petition, id_hash=id_hash).exists():
        raise ValueError("This ID has already signed this petition.")
    withdraw_token = secrets.token_urlsafe(24)
    signature = Signature.objects.create(
        petition=petition, full_name=full_name.strip(), id_hash=id_hash,
        id_last4=clean_id[-4:], phone=phone_n or "", email=email_n,
        county=county, constituency=constituency,
        phone_verified=phone_verified, email_verified=email_verified,
        consent_comms=bool(consent_comms), is_member=bool(is_member),
        withdraw_token_hash=_hmac(f"withdraw:{withdraw_token}"))
    contact = phone_n or email_n
    if phone_n:
        notify.queue_sms(phone_n, f"Asante {full_name.split()[0]}! You've signed '{petition.title}'. "
                                  f"To withdraw, use your withdrawal code from the website confirmation.",
                        related_ref=f"petition:{petition.slug}")
    return signature, withdraw_token


def withdraw_signature(petition: Petition, withdraw_token: str) -> Signature:
    sig = Signature.objects.filter(
        petition=petition, withdraw_token_hash=_hmac(f"withdraw:{withdraw_token or ''}")).first()
    if sig is None:
        raise ValueError("Invalid withdrawal code.")
    sig.status = Signature.Status.WITHDRAWN
    sig.save(update_fields=["status", "updated_at"])
    return sig


def notify_petition_launch(petition: Petition) -> int:
    """Email subscribers who opted into petitions + active members (email opt-in)."""
    from apps.content.models import Subscriber
    from apps.memberships.models import Member
    sent = 0
    subject = f"New AIK petition: {petition.title}"
    body = f"{petition.summary}\n\nThe ask: {petition.the_ask}\nTarget: {petition.target_authority}\n"
    for sub in Subscriber.objects.filter(status="subscribed"):
        if sub.topics and "petitions" not in sub.topics:
            continue
        notify.queue_email(sub.email, subject, body, related_ref=f"petition-launch:{petition.slug}")
        sent += 1
    for m in Member.objects.filter(status="active", email_opt_in=True).exclude(email=""):
        notify.queue_email(m.email, subject, body, related_ref=f"petition-launch:{petition.slug}")
        sent += 1
    return sent


# --- File import (CSV / JSON / TXT / DOCX) -----------------------------------
_FIELD_ALIASES = {
    "title": ["title", "name", "petition"],
    "slug": ["slug"],
    "summary": ["summary", "description", "overview"],
    "the_ask": ["theask", "ask", "demand", "request"],
    "target_authority": ["targetauthority", "target", "authority", "addressee"],
    "goal_count": ["goalcount", "goal", "signatures", "targetsignatures"],
    "body": ["body", "details", "text"],
}


def _norm_key(k: str) -> str:
    return "".join(ch for ch in str(k).lower() if ch.isalnum())


def _map_row(row: dict) -> dict:
    norm = {_norm_key(k): v for k, v in row.items()}
    out = {}
    for field, aliases in _FIELD_ALIASES.items():
        for a in aliases:
            if norm.get(a) not in (None, ""):
                out[field] = norm[a]
                break
    return out


def _docx_text(data: bytes) -> str:
    import io, re, zipfile
    import xml.etree.ElementTree as ET
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        xml = zf.read("word/document.xml")
    root = ET.fromstring(xml)
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    paras = []
    for p in root.iter("{%s}p" % ns["w"]):
        paras.append("".join(n.text or "" for n in p.iter("{%s}t" % ns["w"])))
    return "\n".join(paras)


def _labelled_text(text: str) -> dict:
    out = {}
    current = None
    for line in text.splitlines():
        m = re.match(r"\s*(title|summary|description|the ask|ask|target(?: authority)?|goal(?: count)?|body)\s*:\s*(.*)", line, re.I)
        if m:
            key = _norm_key(m.group(1)).replace("authority", "authority")
            current = {"title": "title", "summary": "summary", "description": "summary",
                       "theask": "the_ask", "ask": "the_ask", "target": "target_authority",
                       "targetauthority": "target_authority", "goal": "goal_count",
                       "goalcount": "goal_count", "body": "body"}.get(key)
            if current:
                out[current] = m.group(2).strip()
                continue
        if current and line.strip():
            out[current] = (out.get(current, "") + " " + line.strip()).strip()
    if not out.get("title"):
        first = next((l.strip() for l in text.splitlines() if l.strip()), "")
        out["title"] = first
        out.setdefault("summary", text[:500])
    return out


def parse_import_file(uploaded) -> list[dict]:
    """Parse an uploaded CSV/JSON/TXT/DOCX petition file into normalised rows."""
    name = getattr(uploaded, "name", "").lower()
    data = uploaded.read()
    if hasattr(uploaded, "seek"):
        uploaded.seek(0)
    raw_rows: list[dict] = []
    if name.endswith(".json"):
        import json as _json
        payload = _json.loads(data.decode("utf-8-sig"))
        raw_rows = payload.get("petitions", payload) if isinstance(payload, dict) else payload
    elif name.endswith(".csv"):
        import csv, io
        text = data.decode("utf-8-sig", errors="replace")
        raw_rows = list(csv.DictReader(io.StringIO(text)))
    elif name.endswith(".docx"):
        raw_rows = [_labelled_text(_docx_text(data))]
    else:  # txt and anything else: labelled text
        raw_rows = [_labelled_text(data.decode("utf-8-sig", errors="replace"))]
    return [_map_row(r) if isinstance(r, dict) else {} for r in raw_rows]


def validate_import_row(row: dict) -> list[str]:
    errors = []
    for field in ("title", "summary", "the_ask", "target_authority"):
        if not str(row.get(field, "")).strip():
            errors.append(f"missing {field}")
    goal = row.get("goal_count")
    if goal not in (None, ""):
        try:
            int(goal)
        except (TypeError, ValueError):
            errors.append("goal_count must be a number")
    return errors


def import_petitions(rows: list[dict]) -> dict:
    from django.utils.text import slugify
    created, skipped, seen_slugs = [], [], set()
    for i, row in enumerate(rows, start=1):
        errors = validate_import_row(row)
        if errors:
            skipped.append({"row": i, "errors": errors})
            continue
        base = slugify(str(row.get("slug") or row["title"]))[:220] or f"petition-{i}"
        slug, n = base, 2
        while slug in seen_slugs or Petition.objects.filter(slug=slug).exists():
            slug = f"{base}-{n}"[:220]
            n += 1
        seen_slugs.add(slug)
        petition = Petition.objects.create(
            title=str(row["title"])[:220], slug=slug, summary=str(row["summary"]),
            the_ask=str(row["the_ask"]), target_authority=str(row["target_authority"])[:200],
            body=str(row.get("body", "")), goal_count=int(row.get("goal_count") or 1000),
            status=Petition.Status.DRAFT)
        created.append({"slug": petition.slug, "title": petition.title})
    return {"created": created, "skipped": skipped}
