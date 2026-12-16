"""Outbound providers. Email via Django mail; SMS via configured provider.

SMS providers are intentionally small: implement `send(phone254, message) ->
provider_ref` and register it in PROVIDERS. With none configured, messages are
recorded as LOGGED instead of silently dropped (safe dev default).
"""
import json
import urllib.request

from django.conf import settings
from django.core.mail import EmailMultiAlternatives, send_mail


class SmsNotConfigured(RuntimeError):
    pass


def send_email(to: str, subject: str, body: str, html_body: str = "") -> str:
    if html_body:
        msg = EmailMultiAlternatives(subject, body, settings.DEFAULT_FROM_EMAIL, [to])
        msg.attach_alternative(html_body, "text/html")
        sent = msg.send(fail_silently=False)
    else:
        sent = send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to], fail_silently=False)
    return f"mail:{sent}"


def _africastalking_send(phone254: str, message: str) -> str:
    payload = json.dumps({
        "username": settings.AFRICASTALKING_USERNAME,
        "to": "+" + phone254,
        "from": settings.SMS_SENDER_ID,
        "message": message,
    }).encode()
    req = urllib.request.Request(
        "https://api.africastalking.com/version1/messaging",
        data=payload, method="POST",
        headers={"Content-Type": "application/json", "apiKey": settings.AFRICASTALKING_API_KEY},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:  # noqa: S310 - fixed provider URL
        data = json.loads(resp.read().decode())
    return str(data.get("SMSMessageData", {}).get("Recipients", [{}])[0].get("messageId", ""))


PROVIDERS = {}
if settings.SMS_PROVIDER == "africastalking":
    PROVIDERS["sms"] = _africastalking_send


def send_sms(phone254: str, message: str) -> str:
    fn = PROVIDERS.get("sms")
    if fn is None:
        raise SmsNotConfigured("No SMS provider configured (set SMS_PROVIDER)")
    return fn(phone254, message)
