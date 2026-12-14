"""Newsletter + publishing notifications."""
from apps.notifications import services as notify
from .models import Article, Subscriber, make_token

ALLOWED_TOPICS = {"statements", "events", "legal", "blog", "fundraising", "petitions", "media"}


def subscribe(email: str, topics=None, sms_opt_in=False, whatsapp_opt_in=False, base_url="") -> Subscriber:
    email = email.strip().lower()
    token = make_token(email)
    sub, _ = Subscriber.objects.update_or_create(
        email=email,
        defaults={"token": token, "status": Subscriber.Status.PENDING,
                  "topics": [t for t in (topics or []) if t in ALLOWED_TOPICS],
                  "sms_opt_in": bool(sms_opt_in), "whatsapp_opt_in": bool(whatsapp_opt_in)})
    confirm_url = f"{base_url.rstrip('/')}/api/content/newsletter/confirm/?token={token}"
    notify.queue_email(email, "Confirm your AIK newsletter subscription",
                       f"Please confirm your subscription: {confirm_url}\n", related_ref="newsletter")
    return sub


def notify_new_article(article: Article) -> int:
    """Email confirmed subscribers interested in this article's topic.
    SMS is sent only to explicit SMS opt-ins (cost control)."""
    sent = 0
    topic_map = {"statement": "statements", "legal": "legal", "event": "events"}
    subs = Subscriber.objects.filter(status=Subscriber.Status.SUBSCRIBED)
    for sub in subs:
        if sub.topics and not (topic_map.get(article.category.lower()) in sub.topics or "blog" in sub.topics):
            continue
        notify.queue_email(sub.email, f"AIK update: {article.title}",
                           f"{article.title}\n\n{article.body[:300]}\n", related_ref=article.slug)
        sent += 1
    return sent


def send_weekly_digest(now=None) -> int:
    """Email confirmed subscribers a digest of articles published in the last 7 days.
    Deduped per week via Notification.related_ref."""
    from datetime import timedelta
    from django.utils import timezone
    from apps.notifications.models import Notification
    from .models import Article
    now = now or timezone.now()
    week_ref = f"digest:{now.date() - timedelta(days=now.weekday())}"
    if Notification.objects.filter(related_ref=week_ref).exists():
        return 0
    recent = Article.objects.filter(is_published=True, published_at__gte=now - timedelta(days=7)).order_by("-published_at")
    if not recent.exists():
        return 0
    body = "This week at AIK:\n\n" + "\n".join(f"• {a.title} ({a.category})" for a in recent) + "\n"
    try:
        from apps.petitions.models import Petition
        live_petitions = Petition.objects.filter(status="live")
        if live_petitions.exists():
            body += "\nPetitions open for your signature:\n" + "\n".join(
                f"• {p.title} ({p.live_signature_count}/{p.goal_count})" for p in live_petitions) + "\n"
    except Exception:
        pass
    try:
        from apps.media.models import MediaItem
        fresh_media = MediaItem.objects.filter(is_published=True, created_at__gte=now - timedelta(days=7))
        if fresh_media.exists():
            body += "\nNew in the media library:\n" + "\n".join(
                f"• {m.title} ({m.get_kind_display()})" for m in fresh_media) + "\n"
    except Exception:
        pass
    sent = 0
    for sub in Subscriber.objects.filter(status=Subscriber.Status.SUBSCRIBED):
        if sub.topics and not ({"blog", "statements"} & set(sub.topics)):
            continue
        notify.queue_email(sub.email, "Your AIK weekly digest", body, related_ref=week_ref)
        sent += 1
    return sent
