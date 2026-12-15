"""Team chat REST API (staff only): team channel + DMs, read receipts."""
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync
from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ChatMessage, ChatReadReceipt
from .serializers import ChatMessageSerializer, StaffUserMiniSerializer

User = get_user_model()


def _pair(a: int, b: int) -> tuple[int, int]:
    return (a, b) if a < b else (b, a)


def _conversation_filter(user, conversation: str):
    if conversation == "team":
        return ChatMessage.objects.filter(kind=ChatMessage.Kind.TEAM)
    if conversation.startswith("dm:"):
        other_id = int(conversation[3:])
        lo, hi = _pair(user.id, other_id)
        return ChatMessage.objects.filter(kind=ChatMessage.Kind.DM, sender_id__in=[lo, hi],
                                          recipient_id__in=[lo, hi])
    return ChatMessage.objects.none()


ALLOWED_ATTACHMENT_EXTS = {
    "png", "jpg", "jpeg", "gif", "webp",
    "mp4", "webm", "mov",
    "mp3", "ogg", "wav", "m4a", "webm",
    "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt", "zip",
}
MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024


def _validate_attachment(upload):
    if upload is None:
        return None
    ext = (upload.name.rsplit(".", 1)[-1].lower() if "." in upload.name else "")
    if ext not in ALLOWED_ATTACHMENT_EXTS:
        return f"Unsupported file type '.{ext}'. Allowed: images, video, audio, PDF, Word, PowerPoint, Excel, txt, zip."
    if upload.size > MAX_ATTACHMENT_BYTES:
        return "File is larger than 25 MB."
    return None


def _broadcast_event(group: str, payload: dict):
    try:
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync
        layer = get_channel_layer()
        if layer is not None:
            async_to_sync(layer.group_send)(group, payload)
    except Exception:
        return


def _broadcast(message: ChatMessage):
    try:
        layer = get_channel_layer()
        if layer is None:
            return
        payload = ChatMessageSerializer(message).data
        async_to_sync(layer.group_send)("team", {"type": "chat.message", "message": payload})
        if message.kind == ChatMessage.Kind.DM and message.recipient_id:
            lo, hi = _pair(message.sender_id, message.recipient_id)
            async_to_sync(layer.group_send)(f"dm-{lo}-{hi}", {"type": "chat.message", "message": payload})
    except Exception:
        return  # chat still works via REST polling if the broker is down


class ConversationsView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        staff = User.objects.filter(is_staff=True).exclude(id=request.user.id).order_by("username")
        convs = [{"key": "team", "label": "Team channel", "kind": "team", "other": None}]
        for other in staff:
            lo, hi = _pair(request.user.id, other.id)
            last = (ChatMessage.objects.filter(kind=ChatMessage.Kind.DM, sender_id__in=[lo, hi],
                                               recipient_id__in=[lo, hi]).order_by("-id").first())
            unread = ChatMessage.objects.filter(
                kind=ChatMessage.Kind.DM, sender=other, recipient=request.user,
            ).exclude(read_receipts__user=request.user).count()
            convs.append({"key": f"dm:{other.id}", "label": other.get_full_name() or other.username,
                          "kind": "dm", "other": StaffUserMiniSerializer(other).data,
                          "last_message": ChatMessageSerializer(last).data if last else None,
                          "unread": unread})
        team_unread = ChatMessage.objects.filter(
            kind=ChatMessage.Kind.TEAM).exclude(sender=request.user).exclude(read_receipts__user=request.user).count()
        convs[0]["unread"] = team_unread
        return Response({"me": {"id": request.user.id, "username": request.user.username}, "conversations": convs})


class MessagesView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        conversation = request.query_params.get("conversation", "team")
        qs = _conversation_filter(request.user, conversation)
        before_id = request.query_params.get("before_id")
        if before_id:
            qs = qs.filter(id__lt=int(before_id))
        try:
            limit = max(1, min(100, int(request.query_params.get("limit", 50))))
        except ValueError:
            limit = 50
        messages = list(qs.order_by("-id")[:limit])[::-1]
        # Mark everything in this conversation read
        for m in messages:
            if m.sender_id != request.user.id:
                ChatReadReceipt.objects.get_or_create(message=m, user=request.user)
        return Response({"conversation": conversation, "results": ChatMessageSerializer(messages, many=True).data})

    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        conversation = str(request.data.get("conversation", "team"))
        body = str(request.data.get("body", "")).strip()
        upload = request.FILES.get("file")
        attach_error = _validate_attachment(upload)
        if attach_error:
            return Response({"message": attach_error}, status=422)
        if not body and upload is None:
            return Response({"message": "Message body is required."}, status=400)
        reply_to = None
        if request.data.get("reply_to"):
            reply_to = ChatMessage.objects.filter(id=request.data["reply_to"]).first()
        if conversation == "team":
            message = ChatMessage.objects.create(kind=ChatMessage.Kind.TEAM, sender=request.user, body=body,
                                                 reply_to=reply_to,
                                                 attachment_url=str(request.data.get("attachment_url", "")),
                                                 attachment_name=str(request.data.get("attachment_name", "")),
                                                 attachment_file=upload)
        elif conversation.startswith("dm:"):
            other = User.objects.filter(id=int(conversation[3:]), is_staff=True).first()
            if other is None or other.id == request.user.id:
                return Response({"message": "Unknown staff user."}, status=400)
            message = ChatMessage.objects.create(kind=ChatMessage.Kind.DM, sender=request.user,
                                                 recipient=other, body=body, reply_to=reply_to,
                                                 attachment_url=str(request.data.get("attachment_url", "")),
                                                 attachment_name=str(request.data.get("attachment_name", "")),
                                                 attachment_file=upload)
        else:
            return Response({"message": "Unknown conversation."}, status=400)
        ChatReadReceipt.objects.get_or_create(message=message, user=request.user)
        _broadcast(message)
        return Response(ChatMessageSerializer(message).data, status=status.HTTP_201_CREATED)


class UnreadCountView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        unread = ChatMessage.objects.filter().exclude(sender=request.user).exclude(read_receipts__user=request.user).count()
        return Response({"unread": unread})


class ChatMessageForwardView(APIView):
    """Forward a message (text + attachment) to the team channel or a DM."""

    permission_classes = [permissions.IsAdminUser]

    def post(self, request, pk):
        source = ChatMessage.objects.filter(id=pk).first()
        if source is None:
            return Response({"message": "Message not found."}, status=404)
        conversation = str(request.data.get("conversation", "team"))
        kwargs = {
            "sender": request.user, "body": source.body,
            "attachment_url": source.attachment_url, "attachment_name": source.attachment_name,
            "forwarded_from": source,
        }
        if source.attachment_file:
            kwargs["attachment_file"] = source.attachment_file
        if conversation == "team":
            message = ChatMessage.objects.create(kind=ChatMessage.Kind.TEAM, **kwargs)
        elif conversation.startswith("dm:"):
            other = User.objects.filter(id=int(conversation[3:]), is_staff=True).first()
            if other is None or other.id == request.user.id:
                return Response({"message": "Unknown staff user."}, status=400)
            message = ChatMessage.objects.create(kind=ChatMessage.Kind.DM, recipient=other, **kwargs)
        else:
            return Response({"message": "Unknown conversation."}, status=400)
        ChatReadReceipt.objects.get_or_create(message=message, user=request.user)
        _broadcast(message)
        return Response(ChatMessageSerializer(message).data, status=201)


class ChatMessageDeleteView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def delete(self, request, pk):
        message = ChatMessage.objects.filter(id=pk).first()
        if message is None:
            return Response({"message": "Message not found."}, status=404)
        if message.sender_id != request.user.id and not request.user.is_superuser:
            return Response({"message": "You can only delete your own messages."}, status=403)
        kind, recipient_id, sender_id = message.kind, message.recipient_id, message.sender_id
        message.delete()
        _broadcast_event("team", {"type": "chat.deleted", "id": pk})
        if kind == ChatMessage.Kind.DM and recipient_id:
            lo, hi = _pair(sender_id, recipient_id)
            _broadcast_event(f"dm-{lo}-{hi}", {"type": "chat.deleted", "id": pk})
        return Response({"success": True})
