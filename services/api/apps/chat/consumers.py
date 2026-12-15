"""WebSocket consumer: joins the team group + per-DM-pair group (token auth
via ?token= query param, since browsers cannot set WS headers)."""
import urllib.parse

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from rest_framework.authtoken.models import Token


@database_sync_to_async
def _user_for_token(key: str):
    token = Token.objects.filter(key=key).select_related("user").first()
    return token.user if token and token.user.is_active and token.user.is_staff else None


class ChatConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        qs = urllib.parse.parse_qs(self.scope.get("query_string", b"").decode())
        user = await _user_for_token((qs.get("token") or [""])[0])
        if user is None:
            await self.close(code=4401)
            return
        self.user = user
        await self.channel_layer.group_add("team", self.channel_name)
        await self.accept()

    async def disconnect(self, code):
        if hasattr(self, "user"):
            await self.channel_layer.group_discard("team", self.channel_name)

    async def receive_json(self, content):
        if content.get("type") == "subscribe_dm" and content.get("user_id"):
            try:
                other = int(content["user_id"])
            except (TypeError, ValueError):
                return
            lo, hi = sorted([self.user.id, other])
            await self.channel_layer.group_add(f"dm-{lo}-{hi}", self.channel_name)
            await self.send_json({"type": "subscribed", "conversation": f"dm:{other}"})
        elif content.get("type") == "typing":
            target = content.get("conversation", "team")
            group = target if target == "team" else self._dm_group(target)
            if group:
                await self.channel_layer.group_send(group, {
                    "type": "chat.typing", "user_id": self.user.id,
                    "username": self.user.username, "conversation": target})

    def _dm_group(self, conversation: str) -> str | None:
        if not conversation.startswith("dm:"):
            return None
        try:
            other = int(conversation[3:])
        except ValueError:
            return None
        lo, hi = sorted([self.user.id, other])
        return f"dm-{lo}-{hi}"

    async def chat_message(self, event):
        await self.send_json({"type": "message", "message": event["message"]})

    async def chat_deleted(self, event):
        await self.send_json({"type": "deleted", "id": event["id"]})

    async def chat_typing(self, event):
        await self.send_json({"type": "typing", "user_id": event["user_id"],
                              "username": event.get("username", ""),
                              "conversation": event.get("conversation", "team")})
