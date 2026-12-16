"""Shared upload validation: extension allowlists + size + magic-byte sniffing.

Extension checks alone let a renamed executable through; magic bytes catch
the common cases (images, PDF, Office-zip formats, audio/video containers)
without needing third-party scanners. Executables/scripts/archive bombs
still get no execution path: files are only stored and downloaded.
"""

IMAGE_EXTS = {"png", "jpg", "jpeg", "gif", "webp"}
AUDIO_EXTS = {"mp3", "ogg", "wav", "m4a", "aac"}
VIDEO_EXTS = {"mp4", "webm", "mov", "m4v"}
DOC_EXTS = {"pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt", "csv", "zip"}

CHAT_EXTS = IMAGE_EXTS | AUDIO_EXTS | VIDEO_EXTS | DOC_EXTS
AVATAR_EXTS = IMAGE_EXTS

MAX_CHAT_BYTES = 25 * 1024 * 1024
MAX_AVATAR_BYTES = 5 * 1024 * 1024


def _magic_ok(ext: str, head: bytes) -> bool:
    if ext == "png":
        return head.startswith(b"\x89PNG\r\n\x1a\n")
    if ext in ("jpg", "jpeg"):
        return head.startswith(b"\xff\xd8\xff")
    if ext == "gif":
        return head.startswith(b"GIF8")
    if ext == "webp":
        return head[:4] == b"RIFF" and head[8:12] == b"WEBP"
    if ext == "pdf":
        return head.startswith(b"%PDF")
    if ext in ("zip", "docx", "xlsx", "pptx"):
        return head.startswith(b"PK\x03\x04")
    if ext in ("doc", "xls", "ppt"):  # legacy OLE compound files
        return head.startswith(b"\xd0\xcf\x11\xe0")
    if ext == "mp3":
        return head.startswith(b"ID3") or head[:2] in (b"\xff\xfb", b"\xff\xf3", b"\xff\xf2")
    if ext == "wav":
        return head[:4] == b"RIFF" and head[8:12] == b"WAVE"
    if ext == "ogg":
        return head.startswith(b"OggS")
    if ext == "m4a" or ext == "aac":
        return head[4:8] == b"ftyp" or head.startswith(b"\xff\xf1") or head.startswith(b"\xff\xf9")
    if ext in ("mp4", "mov", "m4v"):
        return head[4:8] == b"ftyp"
    if ext == "webm":
        return head.startswith(b"\x1a\x45\xdf\xa3")
    return True  # txt/csv/unknown text formats: no reliable magic


def validate_upload(upload, *, allowed_exts, max_bytes, label="file"):
    """Return an error message string, or None if the upload is acceptable."""
    if upload is None:
        return None
    ext = (upload.name.rsplit(".", 1)[-1].lower() if "." in upload.name else "")
    if ext not in allowed_exts:
        allowed = ", ".join(sorted(allowed_exts))
        return f"Unsupported {label} type '.{ext}'. Allowed: {allowed}."
    size = getattr(upload, "size", None)
    if size is not None and size > max_bytes:
        mb = max_bytes // (1024 * 1024)
        return f"File is larger than {mb} MB."
    try:
        upload.seek(0)
        head = upload.read(16)
        upload.seek(0)
    except Exception:
        head = b""
    if head and not _magic_ok(ext, head):
        return f"The {label} content doesn't match its extension ('.{ext}')."
    return None
