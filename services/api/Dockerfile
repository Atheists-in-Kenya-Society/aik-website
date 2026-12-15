FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000
CMD ["sh", "-c", "python manage.py migrate --noinput && (command -v daphne >/dev/null 2>&1 && daphne -b 0.0.0.0 -p 8000 config.asgi || gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 3)"]
