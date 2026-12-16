"""AIK API settings. Configuration comes from the environment (12-factor)."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "dev-only-insecure-key-change-me")
DEBUG = os.environ.get("DJANGO_DEBUG", "1") == "1"
ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "*").split(",")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework.authtoken",
    "drf_spectacular",
    "django_filters",
    "corsheaders",
    "apps.core",
    "apps.notifications",
    "apps.payments",
    "apps.memberships",
    "apps.events",
    "apps.content",
    "apps.shop",
    "apps.analytics",
    "apps.tracking",
    "apps.petitions",
    "apps.media",
    "apps.chat",
    "channels",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {"hosts": [os.environ.get("REDIS_URL", "redis://redis:6379/0")]},
    } if os.environ.get("REDIS_URL") or os.environ.get("DB_ENGINE") == "postgres" else {
        "BACKEND": "channels.layers.InMemoryChannelLayer",
    },
}
TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "DIRS": [], "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]

def _env(name, default=""):
    """Read an env var, tolerating values dumped with surrounding quotes."""
    value = os.environ.get(name, default)
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        value = value[1:-1]
    return value


# --- Supabase (AIK storage platform) -----------------------------------
# Active only when AIK_SUPABASE_ENABLED=1 (the bundled docker-compose stack
# pins it to 0 and uses the local Postgres container instead). Explicit
# DB_ENGINE=sqlite always wins, which keeps the test suite hermetic.
SUPABASE_URL = _env("AIK_STORAGE_SUPABASE_URL")
# Prefer the new-style sb_secret key (server-side credential); fall back to
# the legacy service_role JWT. (The service_role value originally pasted
# into .env failed signature verification against the project.)
SUPABASE_SERVICE_KEY = (_env("AIK_STORAGE_SUPABASE_SECRET_KEY")
                        or _env("AIK_STORAGE_SUPABASE_SERVICE_ROLE_KEY"))
SUPABASE_BUCKET = _env("AIK_STORAGE_BUCKET", "aik-media")
SUPABASE_ACTIVE = (
    _env("AIK_SUPABASE_ENABLED", "0") == "1"
    and bool(SUPABASE_URL and SUPABASE_SERVICE_KEY)
    and os.environ.get("DB_ENGINE") != "sqlite"
)
_SUPABASE_DB_URL = (_env("AIK_STORAGE_POSTGRES_URL_NON_POOLING")
                    or _env("AIK_STORAGE_POSTGRES_URL"))

if os.environ.get("DB_ENGINE") == "sqlite":
    DATABASES = {"default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }}
elif SUPABASE_ACTIVE and _SUPABASE_DB_URL:
    from urllib.parse import unquote as _unquote
    from urllib.parse import urlparse as _urlparse
    _db = _urlparse(_SUPABASE_DB_URL)
    DATABASES = {"default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": _db.path.lstrip("/"),
        "USER": _unquote(_db.username or "postgres"),
        "PASSWORD": _unquote(_db.password or ""),
        "HOST": _db.hostname or "",
        "PORT": str(_db.port or 5432),
        # psycopg3 prepared statements break under PgBouncer transaction pooling.
        "OPTIONS": {"prepare_threshold": None},
        "CONN_HEALTH_CHECKS": True,
    }}
elif os.environ.get("DB_ENGINE") == "postgres":
    DATABASES = {"default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_DB", "aik"),
        "USER": os.environ.get("POSTGRES_USER", "aik"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "aik"),
        "HOST": os.environ.get("POSTGRES_HOST", "db"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
    }}
else:
    DATABASES = {"default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }}

# Uploaded files: Supabase Storage when active, local media volume otherwise.
STORAGES = {
    "default": (
        {"BACKEND": "apps.core.supabase_storage.SupabaseStorage",
         "OPTIONS": {"bucket": SUPABASE_BUCKET, "supabase_url": SUPABASE_URL,
                     "api_key": SUPABASE_SERVICE_KEY}}
        if SUPABASE_ACTIVE else
        {"BACKEND": "django.core.files.storage.FileSystemStorage"}
    ),
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
     "OPTIONS": {"min_length": 12}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
AUTH_TOKEN_TTL_DAYS = int(os.environ.get("AUTH_TOKEN_TTL_DAYS", "30"))
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Africa/Nairobi"
USE_I18N = True
USE_TZ = True
STATIC_URL = "static/"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticatedOrReadOnly"],
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "apps.core.authentication.MandatorySetupTokenAuthentication",
        "rest_framework.authentication.SessionAuthentication",
        "rest_framework.authentication.BasicAuthentication",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.StandardResultsSetPagination",
    "PAGE_SIZE": 15,
    "DEFAULT_THROTTLE_RATES": {"anon": "100/hour", "public_write": "60/min", "tracking": "600/min", "staff_auth": "10/min", "staff_verify": "10/min", "login": "10/min", "pwd_reset": "10/min"},
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
}

# Security headers/cookies (safe defaults in production; relaxed when DEBUG=1 locally)
SECURE_HSTS_SECONDS = int(os.environ.get("SECURE_HSTS_SECONDS", "0" if DEBUG else "31536000"))
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "SAMEORIGIN"
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https") if not DEBUG else None

CORS_ALLOWED_ORIGINS = os.environ.get(
    "CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:4173"
).split(",")
CORS_ALLOW_ALL_ORIGINS = os.environ.get("CORS_ALLOW_ALL_ORIGINS", "0") == "1"

EMAIL_HOST = os.environ.get("EMAIL_HOST", "")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "1" if EMAIL_PORT == 587 else "0") == "1"
EMAIL_USE_SSL = os.environ.get("EMAIL_USE_SSL", "1" if EMAIL_PORT == 465 else "0") == "1"
EMAIL_TIMEOUT = int(os.environ.get("EMAIL_TIMEOUT", "20"))
EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND",
    "django.core.mail.backends.smtp.EmailBackend" if EMAIL_HOST else "django.core.mail.backends.console.EmailBackend",
)
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "AIK <hello@atheistsinkenya.org>")

# --- AIK business configuration -------------------------------------------------
AIK_FEES_KSH = {
    "individual": int(os.environ.get("FEE_INDIVIDUAL_KSH", "1000")),  # CONFIRM before go-live
    "student": int(os.environ.get("FEE_STUDENT_KSH", "500")),          # CONFIRM before go-live
}
AIK_MEMBERSHIP_MONTHS = int(os.environ.get("MEMBERSHIP_MONTHS", "12"))

DARAJA = {
    "env": os.environ.get("DARAJA_ENV", "sandbox"),
    "base_url": os.environ.get("DARAJA_BASE_URL", "https://sandbox.safaricom.co.ke"),
    "consumer_key": os.environ.get("DARAJA_CONSUMER_KEY", ""),
    "consumer_secret": os.environ.get("DARAJA_CONSUMER_SECRET", ""),
    "shortcode": os.environ.get("DARAJA_SHORTCODE", "174379"),
    "passkey": os.environ.get("DARAJA_PASSKEY", ""),
    "callback_url": os.environ.get("DARAJA_CALLBACK_URL", "http://localhost:8000/api/payments/daraja/callback/"),
    "callback_key": os.environ.get("DARAJA_CALLBACK_KEY", ""),
    "timeout": int(os.environ.get("DARAJA_TIMEOUT", "30")),
}

GOOGLE_SYNC_SECRET = os.environ.get("GOOGLE_SYNC_SECRET", "")
GOOGLE_OAUTH_CLIENT_ID = os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "") or os.environ.get("GOOGLE_CLIENT_ID", "")
INBOUND_EMAIL_WEBHOOK_SECRET = os.environ.get("INBOUND_EMAIL_WEBHOOK_SECRET", "")
STAFF_OTP_TTL_MINUTES = int(os.environ.get("STAFF_OTP_TTL_MINUTES", "10"))
SMS_PROVIDER = os.environ.get("SMS_PROVIDER", "")  # e.g. "africastalking"
SMS_SENDER_ID = os.environ.get("SMS_SENDER_ID", "AIK")
AFRICASTALKING_API_KEY = os.environ.get("AFRICASTALKING_API_KEY", "")
AFRICASTALKING_USERNAME = os.environ.get("AFRICASTALKING_USERNAME", "")
AIK_REPORT_EMAILS = [e for e in os.environ.get("AIK_REPORT_EMAILS", "").split(",") if e]
AIK_WHATSAPP = os.environ.get("AIK_WHATSAPP", "+254799919666")


SPECTACULAR_SETTINGS = {
    "TITLE": "Atheists In Kenya Society API",
    "DESCRIPTION": (
        "Service-oriented API for atheistsinkenya.org: memberships with M-Pesa "
        "STK Push fees, donations, events (Google Forms RSVP sync, tickets, "
        "reminders), SMS/email notifications, articles & newsletter, shop, "
        "and staff analytics. Public write endpoints are throttled; staff "
        "endpoints require a Django staff account token (`Authorization: Token …`)."
    ),
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
}

MEDIA_URL = "/media/"
MEDIA_ROOT = os.environ.get("MEDIA_ROOT", str(BASE_DIR / "media"))
TRACKING_SALT = os.environ.get("TRACKING_SALT", SECRET_KEY)
OTP_TTL_MINUTES = int(os.environ.get("OTP_TTL_MINUTES", "10"))

FRONTEND_BASE_URL = os.environ.get("FRONTEND_BASE_URL", "http://localhost:5173")
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
GOOGLE_CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET", "")
GOOGLE_REDIRECT_URI = os.environ.get(
    "GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback/")
GOOGLE_STAFF_AUTO_CREATE = os.environ.get("GOOGLE_STAFF_AUTO_CREATE", "0") == "1"

CLOUDINARY_CLOUD_NAME = os.environ.get("CLOUDINARY_CLOUD_NAME", "")
CLOUDINARY_API_KEY = os.environ.get("CLOUDINARY_API_KEY", "")
CLOUDINARY_API_SECRET = os.environ.get("CLOUDINARY_API_SECRET", "")
CLOUDINARY_UPLOAD_FOLDER = os.environ.get("CLOUDINARY_UPLOAD_FOLDER", "aik")
IMAP_HOST = os.environ.get("IMAP_HOST", "")
