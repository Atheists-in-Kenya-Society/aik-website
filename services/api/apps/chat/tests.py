from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import ChatMessage


class ChatRestTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.a = User.objects.create_superuser("cha", "a@x.co.ke", "password12345")
        self.b = User.objects.create_user("chb", "b@x.co.ke", "password12345")
        self.b.is_staff = True; self.b.save()
        self.ca = APIClient(); self.ca.force_authenticate(user=self.a)
        self.cb = APIClient(); self.cb.force_authenticate(user=self.b)

    def test_team_and_dm_flow(self):
        r = self.ca.post("/api/chat/messages/", {"conversation": "team", "body": "Hello team"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        listed = self.cb.get("/api/chat/messages/?conversation=team")
        self.assertEqual(len(listed.json()["results"]), 1)
        self.assertEqual(self.cb.get("/api/chat/unread/").json()["unread"], 0)  # reading marked it
        dm = self.cb.post("/api/chat/messages/", {"conversation": f"dm:{self.a.id}", "body": "Hi boss"}, format="json")
        self.assertEqual(dm.status_code, 201)
        convs = self.ca.get("/api/chat/conversations/").json()["conversations"]
        dm_conv = [c for c in convs if c["kind"] == "dm"][0]
        self.assertEqual(dm_conv["unread"], 1)
        self.assertEqual(ChatMessage.objects.filter(kind="dm").count(), 1)


@override_settings(CHANNEL_LAYERS={"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}})
class ChatWebSocketTests(TestCase):
    async def test_ws_team_broadcast(self):
        # Database access from async context requires sync wrappers in consumers;
        # channels' test communicator + database_sync_to_async handles the ORM.
        from channels.testing import WebsocketCommunicator
        from django.contrib.auth import get_user_model
        from rest_framework.authtoken.models import Token

        from .consumers import ChatConsumer

        token_a = await self._make("wsa")
        token_b = await self._make("wsb")
        comm_a = WebsocketCommunicator(ChatConsumer.as_asgi(), f"/ws/chat/?token={token_a}")
        comm_b = WebsocketCommunicator(ChatConsumer.as_asgi(), f"/ws/chat/?token={token_b}")
        connected_a, _ = await comm_a.connect()
        connected_b, _ = await comm_b.connect()
        self.assertTrue(connected_a and connected_b)
        # Persist like the REST endpoint does, then broadcast manually (same payload shape)
        from .serializers import ChatMessageSerializer
        from .models import ChatMessage
        from asgiref.sync import sync_to_async as _s2a
        _User = get_user_model()
        _u = await _s2a(_User.objects.get)(username="wsa")
        msg = await self._create_message(_u, "WS hello")
        import json as _json
        await comm_a.send_to(_json.dumps({"type": "ping"}))
        await comm_b.send_to(_json.dumps({"type": "ping"}))
        # Broadcast exactly like the REST layer does (async-native here)
        from channels.layers import get_channel_layer
        from .serializers import ChatMessageSerializer
        layer = get_channel_layer()
        from asgiref.sync import sync_to_async as _s2a2
        _payload = await _s2a2(lambda: ChatMessageSerializer(msg).data)()
        await layer.group_send("team", {"type": "chat.message", "message": _payload})
        response = await comm_b.receive_json_from(timeout=5)
        self.assertEqual(response["type"], "message")
        self.assertEqual(response["message"]["body"], "WS hello")
        await comm_a.disconnect()
        await comm_b.disconnect()

    async def _make(self, name):
        from django.contrib.auth import get_user_model
        from rest_framework.authtoken.models import Token

        def _mk():
            user = get_user_model().objects.create_user(name, f"{name}@x.co.ke", "password12345")
            user.is_staff = True
            user.save()
            token, _ = Token.objects.get_or_create(user=user)
            return token.key

        from asgiref.sync import sync_to_async
        return await sync_to_async(_mk)()

    async def _create_message(self, user, body):
        from .models import ChatMessage
        from asgiref.sync import sync_to_async
        return await sync_to_async(ChatMessage.objects.create)(
            kind=ChatMessage.Kind.TEAM, sender=user, body=body)


class ChatAttachmentTests(TestCase):
    def test_multipart_file_message(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        user = get_user_model().objects.create_superuser("attachboss", "ab@x.co.ke", "password12345")
        c = APIClient(); c.force_authenticate(user=user)
        f = SimpleUploadedFile("note.txt", b"hello attachment", content_type="text/plain")
        r = c.post("/api/chat/messages/", {"conversation": "team", "body": "see attached", "file": f}, format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        msg = ChatMessage.objects.get()
        self.assertIn("note", msg.attachment_file.name)
        self.assertTrue(msg.attachment_file.name.endswith(".txt"))


class ChatDeleteTests(TestCase):
    def test_only_sender_can_delete(self):
        a = get_user_model().objects.create_superuser("dela", "da@x.co.ke", "password12345")
        b = get_user_model().objects.create_user("delb", "db@x.co.ke", "password12345")
        b.is_staff = True; b.save()
        ca = APIClient(); ca.force_authenticate(user=a)
        cb = APIClient(); cb.force_authenticate(user=b)
        msg = ca.post("/api/chat/messages/", {"conversation": "team", "body": "delete me"}, format="json").json()
        self.assertEqual(cb.delete(f"/api/chat/messages/{msg['id']}/").status_code, 403)
        self.assertEqual(ca.delete(f"/api/chat/messages/{msg['id']}/").status_code, 200)


class ReplyForwardAttachTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.a = User.objects.create_superuser("repa", "ra@x.co.ke", "password12345")
        self.b = User.objects.create_user("repb", "rb@x.co.ke", "password12345")
        self.b.is_staff = True; self.b.save()
        self.ca = APIClient(); self.ca.force_authenticate(user=self.a)

    def test_reply_and_forward(self):
        first = self.ca.post("/api/chat/messages/", {"conversation": "team", "body": "original"}, format="json").json()
        reply = self.ca.post("/api/chat/messages/",
                             {"conversation": "team", "body": "my reply", "reply_to": first["id"]}, format="json")
        self.assertEqual(reply.status_code, 201, reply.content)
        self.assertEqual(reply.json()["reply_to_data"]["body"], "original")
        fwd = self.ca.post(f"/api/chat/messages/{first['id']}/forward/",
                           {"conversation": f"dm:{self.b.id}"}, format="json")
        self.assertEqual(fwd.status_code, 201, fwd.content)
        self.assertTrue(fwd.json()["is_forwarded"])
        self.assertEqual(fwd.json()["forwarded_from"], first["id"])

    def test_rejects_executable_attachment(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        bad = SimpleUploadedFile("evil.exe", b"MZ", content_type="application/octet-stream")
        r = self.ca.post("/api/chat/messages/", {"conversation": "team", "file": bad}, format="multipart")
        self.assertEqual(r.status_code, 422)


class ChatAttachmentUploadTests(TestCase):
    def setUp(self):
        from django.contrib.auth import get_user_model
        staff = get_user_model().objects.create_superuser("chatboss", "chat@x.co.ke", "password12345")
        self.client = APIClient()
        self.client.force_authenticate(user=staff)

    def test_pdf_document_upload(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        pdf = SimpleUploadedFile("report.pdf", b"%PDF-1.4 body-bytes", content_type="application/pdf")
        r = self.client.post("/api/chat/messages/",
                             {"conversation": "team", "body": "Report attached", "file": pdf},
                             format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertGreater(r.json()["attachment_size"], 0)
        self.assertEqual(r.json()["attachment_name"], "report.pdf")

    def test_executable_rejected_and_fake_image_rejected(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        exe = SimpleUploadedFile("evil.exe", b"MZ bytes", content_type="application/octet-stream")
        r = self.client.post("/api/chat/messages/",
                             {"conversation": "team", "body": "", "file": exe}, format="multipart")
        self.assertEqual(r.status_code, 422, r.content)
        fake = SimpleUploadedFile("photo.png", b"not a png at all", content_type="image/png")
        r2 = self.client.post("/api/chat/messages/",
                              {"conversation": "team", "body": "", "file": fake}, format="multipart")
        self.assertEqual(r2.status_code, 422, r2.content)
