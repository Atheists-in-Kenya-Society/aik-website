"""Safaricom Daraja (Lipa Na M-Pesa Online) client.

Transport is injectable for tests:
    fn(method, url, headers: list[str], body: str|None) -> (http_status, body_str)
"""
import base64
import json
import time
import urllib.error
import urllib.request

from django.conf import settings

from apps.core.phones import normalize_ke_phone


class DarajaError(RuntimeError):
    pass


def _urllib_transport(method, url, headers, body):
    req = urllib.request.Request(
        url, data=body.encode() if body else None, method=method, headers=dict(
            h.split(": ", 1) for h in headers))
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:  # noqa: S310 - Safaricom URL from settings
            return resp.status, resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


class DarajaClient:
    def __init__(self, config=None, transport=None, clock=None):
        self.config = {**settings.DARAJA, **(config or {})}
        self.transport = transport or _urllib_transport
        self.clock = clock or time.time
        self._token, self._token_expires = None, 0

    def generate_password(self, timestamp: str) -> str:
        raw = self.config["shortcode"] + self.config["passkey"] + timestamp
        return base64.b64encode(raw.encode()).decode()

    def access_token(self) -> str:
        now = int(self.clock())
        if self._token and now < self._token_expires - 60:
            return self._token
        basic = base64.b64encode(
            f"{self.config['consumer_key']}:{self.config['consumer_secret']}".encode()).decode()
        status, body = self.transport(
            "GET", self.config["base_url"].rstrip("/") + "/oauth/v1/generate?grant_type=client_credentials",
            [f"Authorization: Basic {basic}"], None)
        data = json.loads(body or "{}")
        if status != 200 or not data.get("access_token"):
            raise DarajaError(f"Daraja OAuth failed (HTTP {status}): {body}")
        self._token = data["access_token"]
        self._token_expires = now + max(60, int(data.get("expires_in", 3600)))
        return self._token

    def _post(self, path, payload):
        return self.transport(
            "POST", self.config["base_url"].rstrip("/") + path,
            [f"Authorization: Bearer {self.access_token()}", "Content-Type: application/json"],
            json.dumps(payload))

    def stk_push(self, phone254: str, amount_ksh: int, account_ref: str, description: str) -> dict:
        if not normalize_ke_phone(phone254):
            raise DarajaError(f"Invalid phone for STK Push: {phone254}")
        if amount_ksh < 1:
            raise DarajaError("Invalid amount for STK Push")
        ts = time.strftime("%Y%m%d%H%M%S", time.gmtime(int(self.clock())))
        payload = {
            "BusinessShortCode": self.config["shortcode"],
            "Password": self.generate_password(ts),
            "Timestamp": ts,
            "TransactionType": "CustomerPayBillOnline",
            "Amount": amount_ksh,
            "PartyA": phone254,
            "PartyB": self.config["shortcode"],
            "PhoneNumber": phone254,
            "CallBackURL": self.config["callback_url"],
            "AccountReference": account_ref[:12],
            "TransactionDesc": description[:13],
        }
        status, body = self._post("/mpesa/stkpush/v1/processrequest", payload)
        data = json.loads(body or "{}")
        if status != 200 or data.get("ResponseCode") != "0" or not data.get("CheckoutRequestID"):
            raise DarajaError(f"STK Push rejected (HTTP {status}): {body}")
        return {"checkout_id": data["CheckoutRequestID"],
                "merchant_request_id": data.get("MerchantRequestID", ""),
                "response_description": data.get("ResponseDescription", "")}

    def stk_status(self, checkout_id: str) -> dict:
        ts = time.strftime("%Y%m%d%H%M%S", time.gmtime(int(self.clock())))
        status, body = self._post("/mpesa/stkpushquery/v1/query", {
            "BusinessShortCode": self.config["shortcode"],
            "Password": self.generate_password(ts),
            "Timestamp": ts,
            "CheckoutRequestID": checkout_id,
        })
        try:
            return json.loads(body or "{}")
        except json.JSONDecodeError:
            return {"error": body, "http_status": status}


def get_client() -> DarajaClient:
    return DarajaClient()


def parse_callback(payload: dict) -> dict:
    """Pure parser for Daraja STK callback JSON."""
    cb = (payload or {}).get("Body", {}).get("stkCallback") or {}
    meta = {}
    for item in (cb.get("CallbackMetadata") or {}).get("Item", []):
        if "Name" in item:
            meta[item["Name"]] = item.get("Value")
    return {
        "checkout_id": cb.get("CheckoutRequestID"),
        "result_code": int(cb["ResultCode"]) if cb.get("ResultCode") is not None else None,
        "receipt": meta.get("MpesaReceiptNumber"),
        "amount": int(round(float(meta["Amount"]))) if meta.get("Amount") is not None else None,
        "phone": str(meta["PhoneNumber"]) if meta.get("PhoneNumber") else None,
    }


def status_from_result_code(code: int | None) -> str:
    return {0: "paid", 1032: "cancelled", 1037: "timeout", 1001: "timeout"}.get(code, "failed")
