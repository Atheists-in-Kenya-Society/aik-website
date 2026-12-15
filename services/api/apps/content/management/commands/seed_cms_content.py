from django.core.management.base import BaseCommand

from apps.content.models import HeroSlide, PageSection

HERO_SLIDES = [
    {"page_key": "home", "eyebrow": "Atheists In Kenya Society",
     "title": "Dedicated to equality for atheists and other non-religious Kenyans.",
     "text": "We promote equality, dignity and recognition for atheists and other non-religious individuals across Kenya — through advocacy, education and community.",
     "cta_label": "Join AIK", "cta_url": "/join", "sort_order": 1},
    {"page_key": "home", "eyebrow": "Community",
     "title": "The Godless Corner & Atheist Wednesday",
     "text": "Fortnightly in-person meetups in Nairobi and a weekly online gathering — welcoming atheists, agnostics, humanists, skeptics and the simply curious.",
     "cta_label": "See events", "cta_url": "/events", "sort_order": 2},
    {"page_key": "home", "eyebrow": "Freedom of belief",
     "title": "Evidence over dogma in public policy",
     "text": "Registered in 2016 and vindicated in court in 2019 and 2022, we defend a secular, neutral state where belief is never a condition for equal rights.",
     "cta_label": "Our resources", "cta_url": "/resources", "sort_order": 3},
]

# Draft researched content for AIK approval before publishing (is_draft=True).
SECTIONS = [
    {"page_key": "about", "section_key": "philosophy", "heading": "What we stand for",
     "body": "AIK stands for reason, evidence and compassion in public life. Drawing on the humanist tradition — most fully expressed in the Amsterdam Declaration (2002) of Humanists International — we hold that ethical choices should rest on reason, empathy and a concern for human welfare, not on scripture or religious authority. Secularism, for us, protects *everyone's* freedom: the state elevates no faith, and no citizen is disadvantaged for believing, not believing, or changing their beliefs.\n\n- **Reason & evidence** over dogma in policy\n- **Equality** — no special treatment for any belief group\n- **Compassion** — morality rooted in empathy and human rights\n- **Freedom** of thought, conscience, expression and assembly",
     "is_draft": True},
    {"page_key": "about", "section_key": "humanist-international", "heading": "Member of Humanists International",
     "body": "The Atheists In Kenya Society is an associate member of **Humanists International**, the global representative body of humanist organisations, founded in 1952 and speaking for millions of non-religious people worldwide from its base in London. Through that membership AIK stands with sister organisations defending freedom of thought and belief — Kenya's story is part of a global movement.\n\nSource: humanists.international (About / membership pages).",
     "is_draft": True},
    {"page_key": "about", "section_key": "achievements", "heading": "Milestones & achievements",
     "body": "- **17 Feb 2016** — AIK is registered, becoming Kenya's first atheist organisation.\n- **2016** — Suspension by the Registrar of Societies following complaints; AIK challenges it in court.\n- **2019** — The High Court quashes the suspension (Petition 307 of 2016).\n- **2022** — A petition (E447 of 2022) sought AIK's deregistration; the High Court dismisses it.\n- **Ongoing** — Statements and litigation on freedom of religion or belief, church-state separation, cult regulation and public honesty; a weekly online community (Atheist Wednesday) and fortnightly Godless Corner meetups in Nairobi.",
     "is_draft": True},
    {"page_key": "home", "section_key": "philosophy-strip", "heading": "Reason, equality, compassion",
     "body": "We envision a country where public policy is made on the best available evidence rather than religious dogma — and where belief is never an excuse for bigotry or special treatment.",
     "is_draft": False},
]


class Command(BaseCommand):
    help = "Seed editable homepage hero slides and draft About/philosophy sections (idempotent)."

    def handle(self, *args, **options):
        created = 0
        for spec in HERO_SLIDES:
            _, was = HeroSlide.objects.get_or_create(
                page_key=spec["page_key"], sort_order=spec["sort_order"], defaults=spec)
            created += int(was)
        for spec in SECTIONS:
            _, was = PageSection.objects.get_or_create(
                page_key=spec["page_key"], section_key=spec["section_key"], defaults=spec)
            created += int(was)
        self.stdout.write(f"Created {created} CMS item(s). Draft sections need approval in the portal before they appear publicly.")
