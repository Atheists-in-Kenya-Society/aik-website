"""Branded HTML email shell shared by every AIK message.

Navy header with the society logo, orange accent rule, clean body, and a
standard society signature footer. Plain-text bodies are converted
safely (escaped, linkified, paragraphised); callers may also supply
ready-made inner HTML (e.g. ticket emails with QR images).
"""
import html as _html
import re

from django.conf import settings
from django.utils.html import escape

SIGNATURE = (
    "Team Atheists In Kenya Society\n"
    "Summit House, Moi Avenue, Nairobi · +254 799 919 666\n"
    "hello@atheistsinkenya.org · atheistsinkenya.org"
)


def logo_url() -> str:
    base = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
    return f"{base}/aik-logo.png"


def body_to_html(text: str) -> str:
    escaped = escape(text or "")
    escaped = re.sub(r"(https?://[^\s<]+)", r'<a href="\1" style="color:#7a4700;font-weight:600;">\1</a>', escaped)
    escaped = re.sub(r"([\w.+-]+@[\w-]+\.[\w.]+)", r'<a href="mailto:\1" style="color:#7a4700;">\1</a>', escaped)
    paras = [p.strip() for p in escaped.split("\n\n") if p.strip()]
    return "".join(f'<p style="margin:0 0 14px;line-height:1.65;">{p.replace(chr(10), "<br>")}</p>' for p in paras)


def shell_html(inner_html: str) -> str:
    logo = logo_url()
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f4f1ea;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1a114b;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 30px rgba(26,17,75,.12);">
        <tr><td style="background:#1a114b;padding:22px 28px;">
          <table role="presentation" width="100%"><tr>
            <td style="vertical-align:middle;"><img src="{escape(logo)}" alt="AIK logo" width="52" height="52" style="display:block;border-radius:10px;"></td>
            <td style="vertical-align:middle;padding-left:14px;">
              <div style="color:#ffffff;font-weight:800;font-size:19px;line-height:1.2;">Atheists In Kenya Society</div>
              <div style="color:#f7941e;font-size:13px;font-weight:700;">Equality · Dignity · Freedom of belief</div>
            </td>
          </tr></table>
        </td></tr>
        <tr><td style="height:6px;background:#f7941e;font-size:0;">&nbsp;</td></tr>
        <tr><td style="padding:28px;">{inner_html}</td></tr>
        <tr><td style="background:#f8f5ee;padding:20px 28px;border-top:1px solid #e6e1d8;font-size:13px;color:#5b6470;line-height:1.6;">
          <strong style="color:#1a114b;">With appreciation,<br>Team Atheists In Kenya Society</strong><br>
          Summit House, Moi Avenue, Nairobi · +254 799 919 666<br>
          <a href="mailto:hello@atheistsinkenya.org" style="color:#7a4700;">hello@atheistsinkenya.org</a> · <a href="https://www.atheistsinkenya.org" style="color:#7a4700;">atheistsinkenya.org</a><br>
          <span style="font-size:12px;">You're receiving this because you interacted with AIK (membership, donation, event, petition or subscription). Reply to this email any time.</span>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>"""


def branded_html(body_text: str) -> str:
    return shell_html(body_to_html(body_text))
