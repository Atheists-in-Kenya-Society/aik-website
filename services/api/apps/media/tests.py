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


class MembersOnlyFileTests(TestCase):
    def setUp(self):
        from django.contrib.auth import get_user_model
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.user = get_user_model().objects.create_user("medmember", "med@x.co.ke", "password12345")
        self.item = MediaItem.objects.create(
            title="Members Doc", slug="members-doc", kind="document",
            file=SimpleUploadedFile("secret.pdf", b"%PDF-1.4 secret", content_type="application/pdf"),
            access=MediaItem.Access.MEMBERS, is_published=True)

    def test_anonymous_never_sees_direct_file_url(self):
        r = APIClient().get("/api/media/items/")
        slugs = [x["slug"] for x in r.json()["results"]]
        self.assertNotIn("members-doc", slugs)  # queryset hides members items from anon entirely
        self.assertEqual(APIClient().get("/api/media/items/members-doc/").status_code, 404)

    def test_member_gets_streaming_endpoint_not_storage_url(self):
        c = APIClient()
        c.force_authenticate(user=self.user)
        r = c.get("/api/media/items/")
        row = [x for x in r.json()["results"] if x["slug"] == "members-doc"][0]
        self.assertTrue(row["file_url"].startswith("/api/media/items/members-doc/file/?sig="), row["file_url"])
        self.assertEqual(row["file"], row["file_url"])
        f = c.get("/api/media/items/members-doc/file/")
        self.assertEqual(f.status_code, 200, b"".join(f.streaming_content)[:200])
        self.assertIn("pdf", f.get("Content-Type", ""))
        anon = APIClient().get("/api/media/items/members-doc/file/")
        self.assertIn(anon.status_code, (401, 403))
        # The signed URL makes members-only files playable in <audio>/<video>,
        # which cannot send auth headers, while expiring after an hour.
        signed = APIClient().get(row["file_url"])
        self.assertEqual(signed.status_code, 200)
        tampered = APIClient().get("/api/media/items/members-doc/file/?sig=forged")
        self.assertEqual(tampered.status_code, 403)
