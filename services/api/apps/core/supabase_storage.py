"""Django storage backend for Supabase Storage (REST API, service-role key).

Used when AIK_SUPABASE_ENABLED=1 and AIK_STORAGE_SUPABASE_URL /
AIK_STORAGE_SUPABASE_SERVICE_ROLE_KEY are set. The bucket (default
"aik-media") is public, matching the previous local /media/ serving
posture, and is auto-created on first use. No extra dependencies:
plain urllib, like the Google tokeninfo client in staff_auth.
"""
import email.utils
import io
import json
import mimetypes
import urllib.error
import urllib.parse
import urllib.request
from datetime import timezone as dt_timezone

from django.core.files.base import File
from django.core.files.storage import Storage


class SupabaseStorageError(OSError):
    pass


class SupabaseStorage(Storage):
    def __init__(self, bucket="aik-media", supabase_url="", api_key="", **kwargs):
        super().__init__(**kwargs)
        self.bucket = bucket
        self.base_url = (supabase_url or "").rstrip("/")
        self.api_key = api_key or ""
        self._bucket_ready = False

    # -- low-level helpers -------------------------------------------------
    def _headers(self, extra=None):
        headers = {"apikey": self.api_key, "Authorization": f"Bearer {self.api_key}"}
        if extra:
            headers.update(extra)
        return headers

    def _raw(self, method, path, data=None, extra_headers=None):
        """Return (status, body_bytes); HTTP errors are returned, not raised."""
        request = urllib.request.Request(
            f"{self.base_url}{path}", data=data, method=method,
            headers=self._headers(extra_headers))
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as exc:
            try:
                return exc.code, exc.read()
            except Exception:
                return exc.code, b""

    def _object_path(self, name):
        return f"/storage/v1/object/{urllib.parse.quote(self.bucket, safe='')}/{urllib.parse.quote(name, safe='/')}"

    def _ensure_bucket(self):
        if self._bucket_ready:
            return
        payload = json.dumps({"id": self.bucket, "name": self.bucket, "public": True}).encode()
        status, body = self._raw("POST", "/storage/v1/bucket", payload,
                                 {"Content-Type": "application/json"})
        if status >= 400 and b"exist" not in body.lower():
            raise SupabaseStorageError(
                f"Supabase bucket '{self.bucket}' unavailable ({status}): {body[:200]!r}")
        self._bucket_ready = True

    # -- Storage API --------------------------------------------------------
    def _save(self, name, content):
        self._ensure_bucket()
        try:
            content.seek(0)
        except (AttributeError, OSError):
            pass
        data = b"".join(content.chunks()) if hasattr(content, "chunks") else content.read()
        content_type = (getattr(content, "content_type", None)
                        or mimetypes.guess_type(name)[0] or "application/octet-stream")
        status, body = self._raw(
            "POST", self._object_path(name), data,
            {"Content-Type": content_type, "x-upsert": "true"})
        if status >= 400:
            raise SupabaseStorageError(f"Supabase upload failed for '{name}' ({status}): {body[:200]!r}")
        return name

    def _open(self, name, mode="rb"):
        status, body = self._raw("GET", self._object_path(name))
        if status >= 400:
            raise SupabaseStorageError(f"Supabase download failed for '{name}' ({status})")
        return File(io.BytesIO(body), name=name)

    def delete(self, name):
        payload = json.dumps({"prefixes": [name]}).encode()
        self._raw("DELETE", f"/storage/v1/object/{urllib.parse.quote(self.bucket, safe='')}",
                  payload, {"Content-Type": "application/json"})

    def exists(self, name):
        request = urllib.request.Request(
            f"{self.base_url}{self._object_path(name)}", method="HEAD", headers=self._headers())
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.status == 200
        except urllib.error.HTTPError as exc:
            return exc.code == 200
        except Exception:
            return False

    def url(self, name):
        return (f"{self.base_url}/storage/v1/object/public/"
                f"{urllib.parse.quote(self.bucket, safe='')}/{urllib.parse.quote(name, safe='/')}")

    def _head(self, name):
        request = urllib.request.Request(
            f"{self.base_url}{self._object_path(name)}", method="HEAD", headers=self._headers())
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.headers
        except Exception:
            return None

    def size(self, name):
        headers = self._head(name)
        if headers:
            try:
                return int(headers.get("Content-Length") or 0)
            except (TypeError, ValueError):
                pass
        return 0

    def get_modified_time(self, name):
        headers = self._head(name)
        last_modified = headers.get("Last-Modified") if headers else None
        if last_modified:
            try:
                parsed = email.utils.parsedate_to_datetime(last_modified)
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=dt_timezone.utc)
                return parsed
            except Exception:
                return None
        return None

    def listdir(self, path):
        prefix = path.strip("/")
        payload = json.dumps({"prefix": prefix, "limit": 100, "offset": 0}).encode()
        status, body = self._raw(
            "POST", f"/storage/v1/object/list/{urllib.parse.quote(self.bucket, safe='')}",
            payload, {"Content-Type": "application/json"})
        if status >= 400:
            return [], []
        try:
            entries = json.loads(body) or []
        except ValueError:
            return [], []
        dirs, files = [], []
        for entry in entries:
            entry_name = entry.get("name") or ""
            if not entry_name or entry_name == prefix:
                continue
            if entry.get("id") is None:  # folders carry a null id in the list API
                dirs.append(entry_name)
            else:
                files.append(entry_name)
        return dirs, files
