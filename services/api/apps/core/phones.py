"""Kenyan phone normalisation (Daraja expects 2547XXXXXXXX / 2541XXXXXXXX)."""
import re

_KE = re.compile(r"^254[17]\d{8}$")


def normalize_ke_phone(raw: str | None) -> str | None:
    if not raw:
        return None
    digits = re.sub(r"[\s\-()]", "", str(raw).strip())
    if digits.startswith("+"):
        digits = digits[1:]
    m = re.match(r"^0([17]\d{8})$", digits)
    if m:
        digits = "254" + m.group(1)
    elif re.match(r"^254([17]\d{8})$", digits):
        digits = "254" + digits[3:]
    elif re.match(r"^([17]\d{8})$", digits):
        digits = "254" + digits
    return digits if _KE.match(digits) else None
