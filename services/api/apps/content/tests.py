from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from . import services
from .models import Article, Subscriber


class NewsletterTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_subscribe_pending_then_confirm(self):
        r = self.client.post("/api/content/newsletter/subscribe/",
                             {"email": "Fan@Example.com", "topics": ["events", "hacking"]}, format="json")
        self.assertEqual(r.status_code, 201)
        sub = Subscriber.objects.get(email="fan@example.com")
        self.assertEqual(sub.status, Subscriber.Status.PENDING)
        self.assertEqual(sub.topics, ["events"])
        r = self.client.get("/api/content/newsletter/confirm/", {"token": sub.token})
        self.assertEqual(r.json()["success"], True)
        sub.refresh_from_db()
        self.assertEqual(sub.status, Subscriber.Status.SUBSCRIBED)

    def test_enquiry_create(self):
        r = self.client.post("/api/content/contact/",
                             {"type": "volunteer", "name": "Jane Doe", "email": "j@x.co.ke",
                              "phone": "0712345678", "message": "I can help with events"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)

    def test_article_notify_only_matching_subscribers(self):
        sub = services.subscribe("blogfan@example.co.ke", topics=["blog"])
        sub.status = Subscriber.Status.SUBSCRIBED
        sub.save()
        other = services.subscribe("legalonly@example.co.ke", topics=["legal"])
        other.status = Subscriber.Status.SUBSCRIBED
        other.save()
        article = Article.objects.create(title="Karura walk", slug="karura", body="Great walk",
                                         category="blog", is_published=True)
        sent = services.notify_new_article(article)
        # blogfan matches via "blog"; legal-only subscriber does not match a blog post
        self.assertEqual(sent, 1)


class HubTests(TestCase):
    def test_resources_legal_medakit_feed_digest(self):
        from .models import LegalCase, Resource
        Resource.objects.create(title="FoRB explainer", slug="forb-explainer", kind="forb",
                                summary="Freedom of religion or belief explained")
        Resource.objects.create(title="Draft secret", slug="draft", kind="press", is_published=False)
        Resource.objects.create(title="AIK logo pack", slug="logo", kind="media")
        LegalCase.objects.create(title="AIK v Registrar of Societies", court="High Court", year=2019,
                                 outcome="Suspension quashed")
        c = self.client
        r = c.get("/api/content/resources/")
        titles = [x["title"] for x in r.json()["results"]]
        self.assertIn("FoRB explainer", titles)
        self.assertNotIn("Draft secret", titles)
        self.assertEqual(c.get("/api/content/legal-cases/").json()["results"][0]["year"], 2019)
        mk = c.get("/api/content/media-kit/").json()
        self.assertIn("Atheists In Kenya Society", mk["boilerplate"])
        self.assertEqual(len(mk["assets"]), 1)

        Article.objects.create(title="Digest story", slug="digest-story", body="Body",
                               category="blog", is_published=True, published_at=timezone.now())
        sub = services.subscribe("digest@example.co.ke", topics=["blog"])
        sub.status = Subscriber.Status.SUBSCRIBED; sub.save()
        self.assertEqual(services.send_weekly_digest(), 1)
        self.assertEqual(services.send_weekly_digest(), 0)  # same-week dedupe

        feed = c.get("/api/content/feed.xml")
        self.assertEqual(feed.status_code, 200)
        self.assertIn(b"Digest story", feed.content)


class ArticleUploadTests(TestCase):
    def test_draft_with_cover_then_publish(self):
        from django.contrib.auth import get_user_model
        from django.core.files.uploadedfile import SimpleUploadedFile
        staff = get_user_model().objects.create_superuser("editor", "e@x.co.ke", "secret123")
        c = APIClient(); c.force_authenticate(user=staff)
        import io
        from PIL import Image
        buf = io.BytesIO()
        Image.new("RGB", (8, 8), "orange").save(buf, format="PNG")
        cover = SimpleUploadedFile("cover.png", buf.getvalue(), content_type="image/png")
        r = c.post("/api/content/articles/",
                   {"title": "Draft story", "slug": "draft-story", "category": "blog",
                    "body": "Draft body", "is_published": False, "cover_image": cover},
                   format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        # anonymous cannot see the draft
        anon_slugs = [a["slug"] for a in self.client.get("/api/content/articles/").json()["results"]]
        self.assertNotIn("draft-story", anon_slugs)
        # publish via PATCH multipart-less JSON works and stamps published_at
        r = c.patch(f"/api/content/articles/{r.json()['id']}/", {"is_published": True}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIsNotNone(r.json()["published_at"])
        slugs = [a["slug"] for a in self.client.get("/api/content/articles/").json()["results"]]
        self.assertIn("draft-story", slugs)
