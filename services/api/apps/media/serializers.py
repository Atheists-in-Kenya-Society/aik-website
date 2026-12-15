from rest_framework import serializers

from .models import MediaItem


class MediaItemSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()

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
