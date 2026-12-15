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


class CmsAndInboxTests(TestCase):
    def setUp(self):
        from django.contrib.auth import get_user_model
        self.staff = get_user_model().objects.create_superuser("cmsboss", "c@x.co.ke", "password12345")
        self.editor = APIClient(); self.editor.force_authenticate(user=self.staff)

    def test_public_cms_page_hides_drafts(self):
        from .models import HeroSlide, PageSection
        HeroSlide.objects.create(page_key="home", title="Welcome", sort_order=1)
        PageSection.objects.create(page_key="home", section_key="story", heading="Story", body="Hi", is_draft=False)
        PageSection.objects.create(page_key="home", section_key="secret", heading="Secret", body="Draft", is_draft=True)
        r = self.client.get("/api/content/pages/home/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(r.json()["hero_slides"]), 1)
        keys = [s["section_key"] for s in r.json()["sections"]]
        self.assertIn("story", keys)
        self.assertNotIn("secret", keys)

    def test_enquiry_reply_and_mailbox_access(self):
        from django.contrib.auth import get_user_model
        from django.contrib.auth.models import Group
        from .models import Enquiry
        eq = Enquiry.objects.create(type="contact", name="Visitor", email="v@x.co.ke",
                                    subject="Question", message="Hello", mailbox="finance")
        editor = get_user_model().objects.create_user("ed", "e@x.co.ke", "password12345")
        editor.is_staff = True
        g, _ = Group.objects.get_or_create(name="Content Editor")
        editor.groups.add(g); editor.save()
        c = APIClient(); c.force_authenticate(user=editor)
        denied = c.post(f"/api/content/enquiries/{eq.id}/reply/", {"body": "Hi"}, format="json")
        self.assertIn(denied.status_code, (403, 404))  # finance mailbox not in editor scope
        ok = self.editor.post(f"/api/content/enquiries/{eq.id}/reply/",
                              {"body": "Thanks for writing — here is the answer."}, format="json")
        self.assertEqual(ok.status_code, 201, ok.content)
        eq.refresh_from_db()
        self.assertEqual(eq.status, "replied")
        self.assertEqual(eq.thread_messages.count(), 1)

    def test_canned_response_crud(self):
        r = self.editor.post("/api/content/canned-responses/",
                             {"title": "Membership thanks", "category": "membership",
                              "subject": "Welcome to AIK", "body": "Asante {{name}}!"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)


class ArticleDetailEngagementTests(TestCase):
    def setUp(self):
        self.article = Article.objects.create(
            title="Slug story", slug="slug-story", category="blog", body="<p>Hello <strong>world</strong></p>",
            body_html="<p>Hello <strong>world</strong></p>", is_published=True,
            published_at=timezone.now(), theme_color="navy")

    def test_detail_by_slug_and_counts(self):
        r = self.client.get("/api/content/articles/slug-story/")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["like_count"], 0)

    def test_like_toggle_and_comment_thread(self):
        r = self.client.post("/api/content/articles/slug-story/like/", {"visitor_id": "dev-1"}, format="json")
        self.assertEqual(r.json(), {"liked": True, "count": 1})
        r2 = self.client.post("/api/content/articles/slug-story/like/", {"visitor_id": "dev-1"}, format="json")
        self.assertEqual(r2.json()["liked"], False)
        c = self.client.post("/api/content/articles/slug-story/comments/",
                             {"author_name": "Reader", "body": "Great piece"}, format="json")
        self.assertEqual(c.status_code, 201, c.content)
        listed = self.client.get("/api/content/articles/slug-story/comments/")
        self.assertEqual(len(listed.json()), 1)
        self.assertEqual(listed.json()[0]["author_name"], "Reader")

    def test_draft_detail_hidden_from_public(self):
        Article.objects.create(title="Draft", slug="hidden-draft", body="x", category="blog")
        self.assertEqual(self.client.get("/api/content/articles/hidden-draft/").status_code, 404)


class CmsPublishSeedTests(TestCase):
    def test_seed_publishes_about_sections(self):
        from django.core.management import call_command
        call_command("seed_cms_content")
        from .models import PageSection
        about = PageSection.objects.filter(page_key="about")
        self.assertTrue(about.exists())
        self.assertFalse(about.filter(is_draft=True).exists())
        intros = PageSection.objects.filter(section_key="intro")
        self.assertGreaterEqual(intros.count(), 8)
