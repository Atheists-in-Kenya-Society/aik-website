from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from django.test import TestCase

from .models import MediaItem


class MediaAccessTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.public_item = MediaItem.objects.create(
            title="Godless Corner recording", slug="godless-rec", kind="conference_recording",
            origin="created", external_url="https://youtube.example/watch?v=1", is_published=True)
        self.members_item = MediaItem.objects.create(
            title="Masterclass: FoRB law", slug="forb-masterclass", kind="masterclass",
            origin="created", embed_url="https://youtube.example/embed/2",
            access=MediaItem.Access.MEMBERS, is_published=True)
        user = get_user_model().objects.create_user("member1", "m@x.co.ke", "secret123")
        self.authed = APIClient(); self.authed.force_authenticate(user=user)

    def test_anonymous_sees_public_only(self):
        slugs = [x["slug"] for x in self.client.get("/api/media/items/").json()["results"]]
        self.assertIn("godless-rec", slugs)
        self.assertNotIn("forb-masterclass", slugs)
        slugs_auth = [x["slug"] for x in self.authed.get("/api/media/items/").json()["results"]]
        self.assertIn("forb-masterclass", slugs_auth)

    def test_play_counts_and_gates(self):
        r = self.client.post("/api/media/items/godless-rec/play/", {}, format="json")
        self.assertEqual(r.status_code, 200)
        self.public_item.refresh_from_db()
        self.assertEqual(self.public_item.plays_count, 1)
        denied = self.client.post("/api/media/items/forb-masterclass/play/", {}, format="json")
        self.assertEqual(denied.status_code, 404)

    def test_staff_upload_create(self):
        staff = get_user_model().objects.create_superuser("media-boss", "mb@x.co.ke", "secret123")
        c = APIClient(); c.force_authenticate(user=staff)
        f = SimpleUploadedFile("notes.txt", b"transcript-ish", content_type="text/plain")
        r = c.post("/api/media/items/",
                   {"title": "Uploaded talk", "slug": "uploaded-talk", "kind": "audio",
                    "file": f, "is_published": True}, format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertIn("file_url", r.json())
