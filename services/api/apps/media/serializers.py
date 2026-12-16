import re

from rest_framework import serializers

from .models import MediaItem


def _normalise_embed(item) -> str:
    """Turn YouTube/Spotify watch URLs into embeddable player URLs."""
    url = item.embed_url or ""
    if url:
        return url
    ext = item.external_url or ""
    m = re.search(r"(?:youtube\.com/(?:watch\?v=|shorts/)|youtu\.be/)([\w-]{6,})", ext)
    if m:
        return f"https://www.youtube-nocookie.com/embed/{m.group(1)}"
    m = re.search(r"open\.spotify\.com/(track|album|episode|show|playlist)/([\w]+)", ext)
    if m:
        return f"https://open.spotify.com/embed/{m.group(1)}/{m.group(2)}"
    return ""


class MediaItemSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()
    embed_url = serializers.SerializerMethodField()

    def get_embed_url(self, obj):
        return _normalise_embed(obj)

    class Meta:
        model = MediaItem
        fields = ["id", "title", "slug", "kind", "origin", "creator", "description",
                  "external_url", "embed_url", "file", "file_url", "cloudinary_public_id",
                  "cloudinary_url", "image_url", "transcript",
                  "duration_minutes", "published_date", "series", "topics", "featured",
                  "access", "is_published", "plays_count", "created_at"]

    def get_file_url(self, obj):
        # Members-only uploads are hidden from anonymous responses.
        request = self.context.get("request")
        if obj.access == MediaItem.Access.MEMBERS and not (request and request.user.is_authenticated):
            return None
        return obj.file.url if obj.file else None
