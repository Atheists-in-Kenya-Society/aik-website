from apps.core.models import TimeStampedModel
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Fund(TimeStampedModel):
    """A donation appeal/fund. Progress is always computed from the ledger."""

    slug = models.SlugField(max_length=80, unique=True)
    title = models.CharField(max_length=190)
    description = models.TextField(blank=True)
    goal_ksh = models.PositiveIntegerField(null=True, blank=True, help_text="null = open-ended")
    image_url = models.URLField(blank=True)
    allows_in_kind = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)

    def __str__(self):  # pragma: no cover - trivial
        return self.title


class SponsorshipCase(TimeStampedModel):
    """A privacy-safe sponsorship need (e.g. sponsor a needy atheist)."""

    fund = models.ForeignKey(Fund, on_delete=models.CASCADE, related_name="cases")
    title = models.CharField(max_length=190, help_text="Pseudonymised, e.g. 'Student in Nairobi — exam fees'")
    need_summary = models.TextField(blank=True)
    target_ksh = models.PositiveIntegerField(null=True, blank=True)
    status = models.CharField(max_length=12, default="active", db_index=True,
                              choices=[("active", "Active"), ("fulfilled", "Fulfilled"), ("closed", "Closed")])

    def __str__(self):  # pragma: no cover - trivial
        return self.title[:60]


class Payment(TimeStampedModel):
    """One ledger row per STK Push attempt (membership fee, donation, shop…)."""

    class Purpose(models.TextChoices):
        MEMBERSHIP = "membership"
        DONATION = "donation"
        SHOP = "shop"
        EVENT = "event"

    class Status(models.TextChoices):
        PENDING = "pending"
        PAID = "paid"
        FAILED = "failed"
        CANCELLED = "cancelled"
        TIMEOUT = "timeout"

    reference = models.CharField(max_length=40, unique=True, db_index=True)
    checkout_id = models.CharField(max_length=80, unique=True, null=True, blank=True)
    purpose = models.CharField(max_length=20, choices=Purpose.choices, db_index=True)
    amount_ksh = models.PositiveIntegerField(validators=[MinValueValidator(1), MaxValueValidator(1_000_000)])
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    name = models.CharField(max_length=190, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING, db_index=True)
    result_code = models.IntegerField(null=True, blank=True)
    mpesa_receipt = models.CharField(max_length=40, null=True, blank=True)
    member_ref = models.CharField(max_length=40, blank=True, db_index=True,
                                  help_text="Loose coupling to memberships.Member.member_ref")
    external_ref = models.CharField(max_length=40, blank=True, db_index=True,
                                    help_text="Owning service's object ref (e.g. SHOP order reference)")
    fund = models.ForeignKey(Fund, null=True, blank=True, on_delete=models.SET_NULL, related_name="payments")
    updates_consent = models.BooleanField(default=False, help_text="Donor opted in to fund-usage updates")
    sponsorship_case = models.ForeignKey(SponsorshipCase, null=True, blank=True,
                                         on_delete=models.SET_NULL, related_name="payments")

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.reference} KES {self.amount_ksh} [{self.status}]"


class Pledge(TimeStampedModel):
    """A promise to give: money later, books, items, time or skills."""

    class Kind(models.TextChoices):
        MONEY = "money"
        BOOKS = "books"
        ITEMS = "items"
        TIME = "time"
        SKILLS = "skills"
        OTHER = "other"

    class Status(models.TextChoices):
        NEW = "new"
        CONTACTED = "contacted"
        FULFILLED = "fulfilled"
        DECLINED = "declined"

    fund = models.ForeignKey(Fund, null=True, blank=True, on_delete=models.SET_NULL, related_name="pledges")
    sponsorship_case = models.ForeignKey(SponsorshipCase, null=True, blank=True,
                                         on_delete=models.SET_NULL, related_name="pledges")
    kind = models.CharField(max_length=12, choices=Kind.choices, default=Kind.MONEY, db_index=True)
    description = models.TextField(help_text="e.g. '12 science books for the Karura library corner'")
    quantity = models.PositiveIntegerField(null=True, blank=True)
    estimated_value_ksh = models.PositiveIntegerField(null=True, blank=True)
    donor_name = models.CharField(max_length=190)
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.NEW, db_index=True)


class Expense(TimeStampedModel):
    """Money out per fund. Only treasurer-verified rows count in balances."""

    class Status(models.TextChoices):
        DRAFT = "draft"
        VERIFIED = "verified"
        REJECTED = "rejected"

    fund = models.ForeignKey(Fund, null=True, blank=True, on_delete=models.SET_NULL, related_name="expenses")
    title = models.CharField(max_length=190)
    category = models.CharField(max_length=40, db_index=True, default="operations",
                                help_text="operations/events/media/legal/welfare/travel/equipment/other")
    amount_ksh = models.PositiveIntegerField()
    payee = models.CharField(max_length=190, help_text="Staff-only; never shown on public transparency pages")
    expense_date = models.DateField()
    method = models.CharField(max_length=40, blank=True, help_text="mpesa/bank/cash/card…")
    receipt_ref = models.CharField(max_length=120, blank=True)
    entered_by = models.ForeignKey("auth.User", null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="entered_expenses")
    verified_by = models.ForeignKey("auth.User", null=True, blank=True, on_delete=models.SET_NULL,
                                    related_name="verified_expenses")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT, db_index=True)
    notes = models.TextField(blank=True)

    def __str__(self):  # pragma: no cover - trivial
        return f"{self.title} KES {self.amount_ksh} [{self.status}]"
