from rest_framework import serializers

from apps.core.phones import normalize_ke_phone
from .models import Member


class MemberSerializer(serializers.ModelSerializer):
    class Meta:
        model = Member
        fields = ["id", "member_ref", "full_name", "email", "phone", "county", "date_of_birth", "gender",
                  "membership_type", "role_title",
                  "status", "joined_date", "expiry_date", "sms_opt_in", "email_opt_in", "created_at"]


class ApplicationSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=190, min_length=2)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    gender = serializers.ChoiceField(
        choices=["female", "male", "non_binary", "prefer_not_to_say"], required=False, allow_blank=True, default="")
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=30)
    county = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    membership_type = serializers.ChoiceField(choices=Member.Type.choices)
    citizen_18_confirmed = serializers.BooleanField()
    terms_accepted = serializers.BooleanField()
    sms_opt_in = serializers.BooleanField(required=False, default=False)
    email_opt_in = serializers.BooleanField(required=False, default=True)
    draft_id = serializers.IntegerField(required=False, allow_null=True)

    def validate_phone(self, value):
        phone = normalize_ke_phone(value)
        if not phone:
            raise serializers.ValidationError("Enter a valid Kenyan phone number.")
        return phone

    def validate(self, attrs):
        dob = attrs.get("date_of_birth")
        if dob:
            from datetime import date
            today = date.today()
            age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
            if age < 18:
                raise serializers.ValidationError({"date_of_birth": "Membership is open to applicants aged 18 or older."})
            if age > 120:
                raise serializers.ValidationError({"date_of_birth": "Please check the date of birth."})
        if not attrs.get("citizen_18_confirmed"):
            raise serializers.ValidationError({"citizen_18_confirmed": "Membership is open to Kenyan citizens aged 18+."})
        if not attrs.get("terms_accepted"):
            raise serializers.ValidationError({"terms_accepted": "Please accept the Terms and Conditions."})
        return attrs
