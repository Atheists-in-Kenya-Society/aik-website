"""Media library API: public catalogue (member-gated items hidden from
anonymous users), play tracking, staff upload/link management."""
from rest_framework import permissions, viewsets
from rest_framework.views import APIView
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
    def perform_create(self, serializer):
        if self.request.FILES:
            from apps.core.permissions import require_action
            denied = require_action(self.request, "media", "upload")
            if denied:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied(denied.data)
        serializer.save()
    serializer_class = MediaItemSerializer
    lookup_field = "slug"
    filterset_fields = ["kind", "origin", "featured", "access", "is_published"]
    search_fields = ["title", "creator", "description"]

    def get_permissions(self):
        if self.action == "file":
            return [permissions.AllowAny()]  # authenticated users or a valid signed URL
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
        from .serializers import _normalise_embed
        return Response({
            "success": True,
            "embed_url": _normalise_embed(item) or None,
            "external_url": item.external_url or None,
            "file_url": (signed_file_url(item)
                         if item.access == MediaItem.Access.MEMBERS and item.file
                         else (item.file.url if item.file else None)),
        })

    @action(detail=True, methods=["get"], url_path="file")
    def file(self, request, slug=None):
        """Stream a media file; members-only items need sign-in or a valid signed URL."""
        import mimetypes
        from django.core import signing
        from django.http import FileResponse
        from django.shortcuts import get_object_or_404
        item = get_object_or_404(MediaItem, slug=slug, is_published=True)
        if item.access == MediaItem.Access.MEMBERS and not request.user.is_authenticated:
            sig = request.query_params.get("sig", "")
            valid = False
            if sig:
                try:
                    valid = signing.loads(sig, salt="media-file", max_age=3600).get("slug") == item.slug
                except signing.BadSignature:
                    valid = False
            if not valid:
                return Response({"success": False, "message": "Members only."}, status=403)
        if not item.file:
            return Response({"success": False, "message": "No file for this item."}, status=404)
        content_type = mimetypes.guess_type(item.file.name)[0] or "application/octet-stream"
        return FileResponse(item.file.open("rb"), content_type=content_type,
                            filename=item.file.name.rsplit("/", 1)[-1])


class CloudinarySignatureView(APIView):
    """Staff: signed-upload parameters for direct-to-Cloudinary browser uploads
    (with progress). Falls back gracefully when Cloudinary is not configured."""

    permission_classes = [MediaWrite]

    def post(self, request):
        import hashlib, time
        from django.conf import settings
        if not (settings.CLOUDINARY_CLOUD_NAME and settings.CLOUDINARY_API_KEY and settings.CLOUDINARY_API_SECRET):
            return Response({"configured": False,
                             "message": "Cloudinary is not configured — uploads will use local storage."}, status=503)
        timestamp = int(time.time())
        folder = getattr(settings, "CLOUDINARY_UPLOAD_FOLDER", "aik")
        to_sign = f"folder={folder}&timestamp={timestamp}{settings.CLOUDINARY_API_SECRET}"
        signature = hashlib.sha1(to_sign.encode()).hexdigest()
        return Response({
            "configured": True,
            "cloud_name": settings.CLOUDINARY_CLOUD_NAME,
            "api_key": settings.CLOUDINARY_API_KEY,
            "timestamp": timestamp,
            "signature": signature,
            "folder": folder,
            "upload_url": f"https://api.cloudinary.com/v1_1/{settings.CLOUDINARY_CLOUD_NAME}/auto/upload",
        })
