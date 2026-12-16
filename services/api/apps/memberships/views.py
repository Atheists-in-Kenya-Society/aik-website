"""Memberships service API: multi-step applications, member portal,
renewals, and staff member management/exports."""
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from apps.payments.daraja import DarajaError
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.authtoken.models import Token

from apps.core.models import audit
from apps.events.models import Attendee
from apps.events.serializers import AttendeeSerializer
from apps.payments.models import Payment
from apps.payments.serializers import PaymentSerializer
from . import services
from .models import Member
from .serializers import ApplicationSerializer, MemberSerializer


class PublicWriteThrottle(AnonRateThrottle):
    scope = "public_write"


class DraftCreateView(APIView):
    """Multi-step form progress: POST partial data per step, keep the draft_id."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        if data.get("website"):  # honeypot
            return Response({"success": True}, status=status.HTTP_202_ACCEPTED)
        member = services.save_draft(data, data.get("draft_id"))
        return Response({"success": True, "draft_id": member.id}, status=status.HTTP_201_CREATED)


class ApplyView(APIView):
    """Final membership step: validate eligibility/terms, create the member,
    and send the fee STK Push. The member activates only when the Daraja
    callback confirms payment."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        if isinstance(request.data, dict) and request.data.get("website"):
            return Response({"success": True}, status=status.HTTP_202_ACCEPTED)
        serializer = ApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            member, payment = services.apply(serializer.validated_data)
        except (ValueError, DarajaError) as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        return Response({
            "success": True, "member_ref": member.member_ref, "reference": payment.reference,
            "checkout_id": payment.checkout_id, "payment_id": payment.id,
            "amount_ksh": payment.amount_ksh,
        }, status=status.HTTP_201_CREATED)


class MemberStatusView(APIView):
    """Minimal status lookup: requires the phone used at application."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request, member_ref):
        member = Member.objects.filter(member_ref=member_ref).first()
        if member is None or request.query_params.get("phone", "").replace(" ", "") not in (
                member.phone, member.phone.lstrip("254"), "0" + member.phone[3:]):
            return Response({"success": False, "message": "Member not found."}, status=404)
        return Response({"success": True, "status": member.status,
                         "membership_type": member.membership_type, "expiry_date": member.expiry_date})


class MemberListView(generics.ListAPIView):
    queryset = Member.objects.order_by("-id")
    serializer_class = MemberSerializer
    permission_classes = [permissions.IsAdminUser]
    filterset_fields = ["status", "membership_type"]
    search_fields = ["full_name", "email", "phone", "member_ref"]



class RegisterAccountView(APIView):
    """Create a portal login (non-staff user linked to a Member profile)."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        data = request.data if isinstance(request.data, dict) else {}
        username = str(data.get("username", "")).strip()
        password = str(data.get("password", ""))
        email = str(data.get("email", "")).strip()
        if not username or not password or "@" not in email:
            return Response({"success": False,
                             "message": "Username, password and a valid email are required."},
                            status=422)
        from django.contrib.auth import get_user_model as _gum
        from django.contrib.auth.password_validation import validate_password as _vp
        from django.core.exceptions import ValidationError as _PVE
        try:
            _vp(password, user=_gum()._meta.model(username=username, email=email))
        except _PVE as exc:
            return Response({"success": False,
                             "message": "Password is too weak: " + " ".join(exc.messages)},
                            status=422)
        try:
            user, _member = services.register_account(
                username, password, email,
                str(data.get("full_name", "")), str(data.get("phone", "")))
        except ValueError as exc:
            return Response({"success": False, "message": str(exc)}, status=422)
        token, _ = Token.objects.get_or_create(user=user)
        return Response({"success": True, "token": token.key}, status=status.HTTP_201_CREATED)


class MeView(APIView):
    """Member self-service profile + communication preferences."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        member = services.get_member_for_user(request.user) or services.link_member_by_email(request.user)
        if member is None:
            return Response({"success": False, "message": "No member profile linked to this account yet.",
                             "has_profile": False}, status=200)
        return Response({"success": True, "has_profile": True,
                         "member": MemberSerializer(member).data})

    def patch(self, request):
        member = services.get_member_for_user(request.user)
        if member is None:
            return Response({"success": False, "message": "No member profile."}, status=404)
        for field in ("sms_opt_in", "email_opt_in", "full_name", "county", "phone"):
            if field in request.data:
                setattr(member, field, request.data[field])
        member.save(update_fields=["sms_opt_in", "email_opt_in", "full_name", "county", "phone", "updated_at"])
        audit(request.user, "member_profile_updated", member.member_ref or "")
        return Response({"success": True, "member": MemberSerializer(member).data})


class MeReceiptsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        member = services.get_member_for_user(request.user)
        if member is None:
            return Response({"success": True, "results": []})
        qs = Payment.objects.filter(member_ref=member.member_ref).order_by("-id") if member.member_ref else \
            Payment.objects.filter(phone=member.phone).order_by("-id")
        return Response({"success": True, "results": PaymentSerializer(qs[:50], many=True).data})


class MeTicketsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        member = services.get_member_for_user(request.user)
        if member is None:
            return Response({"success": True, "results": []})
        from django.db.models import Q
        qs = Attendee.objects.filter(Q(phone=member.phone) | Q(email=member.email)).order_by("-id")
        return Response({"success": True, "results": AttendeeSerializer(qs[:50], many=True).data})


class RenewView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [PublicWriteThrottle]

    def post(self, request):
        member = services.get_member_for_user(request.user)
        if member is None or not member.member_ref:
            return Response({"success": False, "message": "No active membership to renew."}, status=404)
        try:
            payment = services.renew_for_member(member)
        except (ValueError, DarajaError) as exc:
            audit(request.user, "renewal_failed", str(exc))
            return Response({"success": False, "message": str(exc)}, status=422)
        audit(request.user, "renewal_started", member.member_ref)
        return Response({"success": True, "reference": payment.reference,
                         "checkout_id": payment.checkout_id, "payment_id": payment.id,
                         "amount_ksh": payment.amount_ksh}, status=status.HTTP_201_CREATED)


class MemberStatusUpdateView(APIView):
    """Staff: PATCH membership status (active/suspended/expired)."""

    permission_classes = [permissions.IsAdminUser]

    def patch(self, request, pk):
        try:
            member = Member.objects.get(id=pk)
        except Member.DoesNotExist:
            return Response({"success": False, "message": "Member not found."}, status=404)
        updates = {}
        if "status" in request.data:
            new_status = str(request.data.get("status", ""))
            if new_status not in (Member.Status.ACTIVE.value, Member.Status.SUSPENDED.value,
                                  Member.Status.EXPIRED.value):
                return Response({"success": False, "message": "Invalid status."}, status=422)
            member.status = new_status
            updates["status"] = new_status
        if "membership_type" in request.data:
            mtype = str(request.data.get("membership_type", ""))
            if mtype not in (Member.Type.INDIVIDUAL.value, Member.Type.STUDENT.value):
                return Response({"success": False, "message": "Invalid membership type."}, status=422)
            member.membership_type = mtype
            updates["membership_type"] = mtype
        if "role_title" in request.data:
            member.role_title = str(request.data["role_title"])[:120]
            updates["role_title"] = member.role_title
        if "expiry_date" in request.data:
            import datetime as _dt
            try:
                member.expiry_date = _dt.date.fromisoformat(str(request.data["expiry_date"]))
            except ValueError:
                return Response({"success": False, "message": "expiry_date must be YYYY-MM-DD."}, status=422)
            updates["expiry_date"] = member.expiry_date
        if not updates:
            return Response({"success": False, "message": "Nothing to update."}, status=422)
        updates["updated_at"] = timezone.now()
        member.save(update_fields=list(updates.keys()))
        audit(request.user, "member_updated", f"{member.member_ref or pk}: {', '.join(sorted(updates.keys()))}")
        return Response({"success": True, "member": MemberSerializer(member).data})


class MemberExportView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        from apps.core.permissions import require_action
        denied = require_action(request, "members", "export")
        if denied: return denied
        import csv, io
        out = io.StringIO()
        w = csv.writer(out)
        w.writerow(["member_ref", "full_name", "email", "phone", "county", "membership_type",
                    "status", "joined_date", "expiry_date"])
        for m in Member.objects.order_by("id"):
            w.writerow([m.member_ref, m.full_name, m.email, m.phone, m.county,
                        m.membership_type, m.status, m.joined_date, m.expiry_date])
        audit(request.user, "export_members")
        resp = HttpResponse(out.getvalue(), content_type="text/csv")
        resp["Content-Disposition"] = 'attachment; filename="aik-members.csv"'
        return resp


class FeesView(APIView):
    """Public membership fee schedule (KES) for the Join page."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        from django.conf import settings
        return Response({"fees_ksh": settings.AIK_FEES_KSH})


class MeOrdersView(APIView):
    """Member portal: shop order history + shipment progress for this member."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.shop.models import Order
        from apps.shop.serializers import OrderSerializer
        member = services.get_member_for_user(request.user) or services.link_member_by_email(request.user)
        emails = {request.user.email.lower()} | ({member.email.lower()} if member and member.email else set())
        phones = {member.phone} if member and member.phone else set()
        qs = Order.objects.select_related("product", "bundle").order_by("-created_at")
        from django.db.models import Q
        cond = Q()
        for e in emails:
            cond |= Q(email__iexact=e)
        for ph in phones:
            cond |= Q(phone=ph)
        steps = ["pending_payment", "paid", "processing", "shipped", "delivered"]
        results = []
        for o in qs.filter(cond)[:25]:
            results.append({**OrderSerializer(o).data,
                            "progress_step": steps.index(o.status) if o.status in steps else -1,
                            "progress_steps": steps})
        return Response({"success": True, "results": results})


class MeNotificationsView(APIView):
    """Member portal: notifications sent to this member (email/phone match)."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.notifications.models import Notification
        from apps.notifications.serializers import NotificationSerializer
        member = services.get_member_for_user(request.user) or services.link_member_by_email(request.user)
        recipients = {request.user.email.lower()}
        if member:
            if member.email:
                recipients.add(member.email.lower())
            if member.phone:
                recipients.add(member.phone)
        qs = Notification.objects.filter(recipient__in=recipients).order_by("-id")[:50]
        return Response({"success": True, "results": NotificationSerializer(qs, many=True).data})


class MeActivityView(APIView):
    """Member portal: what's new this week (articles, media, petitions, events)."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from datetime import timedelta
        from django.utils import timezone
        from apps.content.models import Article
        from apps.content.serializers import ArticleSerializer
        from apps.events.models import Event
        from apps.events.serializers import EventSerializer
        from apps.media.models import MediaItem
        from apps.media.serializers import MediaItemSerializer
        from apps.petitions.models import Petition
        from apps.petitions.serializers import PetitionSerializer
        since = timezone.now() - timedelta(days=7)
        return Response({
            "success": True,
            "articles": ArticleSerializer(
                Article.objects.filter(is_published=True, published_at__gte=since).order_by("-published_at")[:5],
                many=True, context={"request": request}).data,
            "media": MediaItemSerializer(
                MediaItem.objects.filter(is_published=True, created_at__gte=since).order_by("-created_at")[:5],
                many=True, context={"request": request}).data,
            "petitions": PetitionSerializer(
                Petition.objects.filter(status="live").order_by("-created_at")[:5], many=True).data,
            "events": EventSerializer(
                Event.objects.filter(is_archived=False, starts_at__gte=timezone.now()).order_by("starts_at")[:5],
                many=True).data,
        })


class MeEnquiriesView(APIView):
    """Member portal: my website enquiries with threaded staff replies."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from apps.content.models import Enquiry
        from apps.content.serializers import EnquirySerializer
        member = services.get_member_for_user(request.user) or services.link_member_by_email(request.user)
        emails = {request.user.email.lower()} | ({member.email.lower()} if member and member.email else set())
        qs = Enquiry.objects.filter(email__in=emails).order_by("-id")[:25]
        return Response({"success": True, "results": EnquirySerializer(qs, many=True).data})

    def post(self, request, pk=None):
        from apps.content import services as content_services
        from apps.content.models import Enquiry
        member = services.get_member_for_user(request.user) or services.link_member_by_email(request.user)
        emails = {request.user.email.lower()} | ({member.email.lower()} if member and member.email else set())
        enquiry = Enquiry.objects.filter(id=pk, email__in=emails).first()
        if enquiry is None:
            return Response({"success": False, "message": "Enquiry not found."}, status=404)
        body = str(request.data.get("body", "")).strip()
        upload = request.FILES.get("attachment") or request.FILES.get("file")
        if upload is not None:
            from apps.core.uploads import CHAT_EXTS, MAX_CHAT_BYTES, validate_upload
            _err = validate_upload(upload, allowed_exts=CHAT_EXTS, max_bytes=MAX_CHAT_BYTES, label="attachment")
            if _err:
                return Response({"success": False, "message": _err}, status=422)
        if not body and upload is None:
            return Response({"success": False, "message": "Reply text or a file is required."}, status=422)
        # Member reply: recorded as an internal-channel thread message from the member
        message = content_services.send_enquiry_reply(
            enquiry=enquiry, body=body, author=request.user, channel="internal", subject="",
            attachment=upload)
        return Response({"success": True, "id": message.id}, status=201)
