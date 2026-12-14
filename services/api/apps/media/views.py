"""Media library API: public catalogue (member-gated items hidden from
anonymous users), play tracking, staff upload/link management."""
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from apps.core.permissions import staff_role
from .models import MediaItem
from .serializers import MediaItemSerializer

MediaWrite = staff_role("Media Manager", "Content Editor", "AIK Super Admin")


class PublicThrottle(AnonRateThrottle):
    scope = "public_write"


class MediaItemViewSet(viewsets.ModelViewSet):
    serializer_class = MediaItemSerializer
    lookup_field = "slug"
    filterset_fields = ["kind", "origin", "featured", "access", "is_published"]
    search_fields = ["title", "creator", "description"]

    def get_permissions(self):
        if self.action == "play":
            return [permissions.AllowAny()]
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [MediaWrite()]

    def get_queryset(self):
        qs = MediaItem.objects.order_by("-featured", "-published_date", "-id")
        user = self.request.user
        if user and user.is_authenticated:
            return qs
        # Anonymous: published, public items only
        return qs.filter(is_published=True, access=MediaItem.Access.PUBLIC)

    @action(detail=True, methods=["post"], throttle_classes=[PublicThrottle])
    def play(self, request, slug=None):
        """Record a play/click and return the playable URL (embed, file, or external)."""
        item = MediaItem.objects.filter(slug=slug, is_published=True).first()
        if item is None or (item.access == MediaItem.Access.MEMBERS
                            and not (request.user and request.user.is_authenticated)):
            return Response({"success": False, "message": "Not available."}, status=404)
        MediaItem.objects.filter(pk=item.pk).update(plays_count=item.plays_count + 1)
        return Response({
            "success": True,
            "embed_url": item.embed_url or None,
            "external_url": item.external_url or None,
            "file_url": item.file.url if item.file else None,
        })
