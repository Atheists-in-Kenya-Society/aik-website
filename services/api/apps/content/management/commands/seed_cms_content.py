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
     "is_draft": False},
    {"page_key": "about", "section_key": "humanist-international", "heading": "Member of Humanists International",
     "body": "The Atheists In Kenya Society is an associate member of **Humanists International**, the global representative body of humanist organisations, founded in 1952 and speaking for millions of non-religious people worldwide from its base in London. Through that membership AIK stands with sister organisations defending freedom of thought and belief — Kenya's story is part of a global movement.\n\nSource: humanists.international (About / membership pages).",
     "is_draft": False},
    {"page_key": "about", "section_key": "achievements", "heading": "Milestones & achievements",
     "body": "- **17 Feb 2016** — AIK is registered, becoming Kenya's first atheist organisation.\n- **2016** — Suspension by the Registrar of Societies following complaints; AIK challenges it in court.\n- **2019** — The High Court quashes the suspension (Petition 307 of 2016).\n- **2022** — A petition (E447 of 2022) sought AIK's deregistration; the High Court dismisses it.\n- **Ongoing** — Statements and litigation on freedom of religion or belief, church-state separation, cult regulation and public honesty; a weekly online community (Atheist Wednesday) and fortnightly Godless Corner meetups in Nairobi.",
     "is_draft": False},
    {"page_key": "home", "section_key": "philosophy-strip", "heading": "Reason, equality, compassion",
     "body": "We envision a country where public policy is made on the best available evidence rather than religious dogma — and where belief is never an excuse for bigotry or special treatment.",
     "is_draft": False},
]


UPDATED_SECTIONS = [{'body': 'AIK stands for reason, evidence and compassion in public life. Drawing on the humanist '
          'tradition — most fully expressed in the **Amsterdam Declaration (2002)** of Humanists '
          'International, ratified at the World Humanist Congress in Noordwijkerhout — we hold '
          'that ethical choices rest on understanding and concern for others, needing no external '
          'sanction.\n'
          '\n'
          "The Declaration's seven fundamentals shape our work:\n"
          '\n'
          '- **Ethical** — worth, dignity and autonomy of every person; morality as part of human '
          'nature\n'
          '- **Rational** — science and free inquiry applied to human welfare, tempered by human '
          'values\n'
          '- **Democratic** — democracy and human rights as matters of right, beyond government '
          'alone\n'
          '- **Liberty with responsibility** — personal freedom combined with social '
          'responsibility; education free from indoctrination\n'
          '- **An alternative to dogma** — reliable knowledge grows through observation, '
          'evaluation and revision\n'
          '- **Creative** — literature, music and the arts as essential to human flourishing\n'
          '- **A way of life** — ethical, creative living as a lifestance for everyone, '
          'everywhere\n'
          '\n'
          "Secularism, for us, protects *everyone's* freedom: the state elevates no faith, and no "
          'citizen is disadvantaged for believing, not believing, or changing their beliefs.\n'
          '\n'
          'Source: Humanists International, *Amsterdam Declaration 2002* (Noordwijkerhout).',
  'heading': 'What we stand for',
  'is_draft': False,
  'page_key': 'about',
  'section_key': 'philosophy'},
 {'body': 'The Atheists In Kenya Society is an **Associate Member of Humanists International** '
          '(since 2017) — the global representative body at the heart of the humanist movement, '
          'founded at the first World Humanist Congress in Amsterdam in 1952.\n'
          '\n'
          'Humanists International supports members like AIK with advocacy at the United Nations, '
          'its flagship *Freedom of Thought Report* documenting discrimination against the '
          'non-religious, case support when humanists are at risk, and resources from its *Freedom '
          "of Thought* podcast to its FoRB Good Practice Guide. AIK's own legal battles have been "
          'documented in its Cases of Concern programme, and in October 2025 AIK President '
          'Harrison Mumia addressed the UN Human Rights Council on freedom of religion or belief '
          'in Kenya on behalf of AIK and Humanists International.\n'
          '\n'
          "Kenya's story is part of a global movement — and AIK is proud to carry it.",
  'heading': 'Proud member of Humanists International',
  'is_draft': False,
  'page_key': 'about',
  'section_key': 'humanist-international'},
 {'body': '- **2013** — Founding campaign for a Kenyan atheist organisation gathers momentum\n'
          '- **17 Feb 2016** — AIK is registered under the Societies Act (Cap 108) — the first '
          'non-religious society registered in Kenya\n'
          '- **2016** — Registration suspended following complaints from religious groups; AIK '
          'challenges it in the High Court (Petition 307 of 2016)\n'
          "- **2019** — The High Court quashes the suspension and AIK's registration stands\n"
          '- **2017** — AIK becomes an Associate Member of Humanists International\n'
          "- **Sep 2022** — A petition (E447 of 2022) seeks AIK's deregistration, calling atheism "
          "'dangerous'; AIK defends its registration through 2023-24 hearings\n"
          '- **Dec 2024** — The High Court dismisses the deregistration petition ([2024] KEHC '
          '15298)\n'
          '- **Oct 2025** — Harrison Mumia addresses the UN Human Rights Council on FoRB in Kenya '
          'for AIK and Humanists International\n'
          '- **Every week** — Atheist Wednesday online; **every fortnight** — the Godless Corner '
          'in Nairobi; plus statements, litigation and media throughout',
  'heading': 'Milestones & achievements',
  'is_draft': False,
  'page_key': 'about',
  'section_key': 'achievements'},
 {'body': 'Since 2016 AIK has survived suspension and a deregistration petition — and won in '
          'court, twice. We are an Associate Member of Humanists International, we meet every week '
          'and every fortnight, and we speak at the United Nations. This is what persistent, '
          'peaceful advocacy looks like.',
  'heading': 'Registered. Vindicated. Still here.',
  'is_draft': False,
  'page_key': 'home',
  'section_key': 'impact-strip'}]

RESOURCE_SEEDS = [{'external_url': 'https://humanists.international/policy/amsterdam-declaration-2002',
  'kind': 'forb',
  'slug': 'amsterdam-declaration-2002',
  'summary': 'The democratic, defining statement of world humanism (Humanists International, '
             'Noordwijkerhout 2002): ethical, rational, democratic, liberty with responsibility, '
             'anti-dogmatic, creative, a way of life.',
  'title': 'Amsterdam Declaration 2002 — the fundamentals of modern Humanism',
  'topic': 'Humanism'},
 {'external_url': 'https://humanists.international/case-of-concern/atheists-in-kenya-society',
  'kind': 'legal',
  'slug': 'aik-case-of-concern',
  'summary': "Full history of AIK's registration, suspension and the 2022-24 court battle, "
             'documented by Humanists International.',
  'title': 'Atheists in Kenya Society — Humanists International case of concern',
  'topic': 'Legal cases',
  'year': 2024},
 {'external_url': 'https://kenyalaw.org/akn/ke/act/2010/constitution',
  'kind': 'forb',
  'slug': 'constitution-of-kenya-forb',
  'summary': 'Article 8 (no state religion), Article 27 (equality), Article 32 (freedom of '
             'conscience, religion, belief and opinion), Article 33 (expression) and Article 36 '
             '(association) — the constitutional foundations AIK defends.',
  'title': 'Constitution of Kenya — freedom of religion or belief',
  'topic': 'Constitution'},
 {'external_url': 'https://humanists.international/what-we-do/freedom-of-thought-report/',
  'kind': 'report',
  'slug': 'freedom-of-thought-report',
  'summary': 'The flagship global report recording discrimination against the non-religious, '
             'including country data on Kenya.',
  'title': 'Freedom of Thought Report (Humanists International)',
  'topic': 'Reports'},
 {'external_url': 'https://humanists.international/podcast-freedom-of-thought/',
  'kind': 'media',
  'slug': 'freedom-of-thought-podcast',
  'summary': 'Weekly conversations on freedom of belief, expression and human rights worldwide '
             'from Humanists International.',
  'title': 'Freedom of Thought podcast',
  'topic': 'Podcasts'},
 {'external_url': 'https://humanists.international/what-we-do/advocacy/forb-good-practice-guide/',
  'kind': 'forb',
  'slug': 'forb-good-practice-guide',
  'summary': 'Practical guidance for defending freedom of religion or belief — including the right '
             'not to believe — in advocacy and litigation.',
  'title': 'FoRB Good Practice Guide (Humanists International)',
  'topic': 'FoRB resources'}]

UPDATED_SECTIONS += [{'body': 'AIK exists because in Kenya, saying “I do not believe” can still cost people their '
          'safety, their livelihoods and their legal standing. We defend a secular state — not '
          'against religion, but against religion *in power*: compulsory, unaccountable and '
          'privileged. Freedom of religion or belief protects everyone equally, and that '
          'protection is strongest when no faith is established above others.',
  'heading': 'Why AIK exists',
  'is_draft': False,
  'page_key': 'why',
  'section_key': 'intro'}]
RESOURCE_SEEDS += [{'external_url': 'https://www.pewresearch.org/religion/2025/06/09/how-the-global-religious-landscape-changed-from-2010-to-2020/',
  'kind': 'report',
  'slug': 'pew-global-religious-landscape-2025',
  'summary': 'Christians 28.8% (2.3B), Muslims 25.6% (2.0B, fastest-growing), unaffiliated 24.2% '
             '(1.9B, third-largest category, growing mainly through switching).',
  'title': 'How the Global Religious Landscape Changed, 2010–2020 (Pew Research Center, 2025)',
  'topic': 'Demographics',
  'year': 2025},
 {'external_url': 'https://www.pewresearch.org/religion/feature/-religious-composition-by-country-2010-2020/',
  'kind': 'report',
  'slug': 'pew-kenya-religious-composition',
  'summary': 'Kenya 2020: Christians 85.7% (44.7m), Muslims 10.9% (5.7m), other religions 1.7%, '
             'religiously unaffiliated 1.6% (~840,000 people).',
  'title': 'Religious Composition by Country: Kenya (Pew, 2025)',
  'topic': 'Demographics',
  'year': 2025},
 {'external_url': 'https://www.knbs.or.ke/reports/kdhs-2022/',
  'kind': 'report',
  'slug': 'kdhs-2022-gbv-fgm',
  'summary': '34% of women 15–49 have experienced physical violence since age 15; 41% of '
             'ever-partnered women report intimate-partner violence; FGM at 15% of women 15–49, '
             'and 96% of those who heard of FGM do not believe their religion requires it.',
  'title': 'Kenya Demographic and Health Survey 2022 — violence & FGM (KNBS)',
  'topic': 'GBV & FGM',
  'year': 2023},
 {'external_url': 'https://www.childabuseroyalcommission.gov.au/religious-institutions',
  'kind': 'report',
  'slug': 'australia-royal-commission-abuse',
  'summary': '4,444 claimants against Catholic Church authorities (1980–2015); about 7% of '
             'Catholic priests accused since the 1950s — a landmark study in institutional '
             'accountability failure.',
  'title': 'Royal Commission into Institutional Responses to Child Sexual Abuse (Australia, 2017)',
  'topic': 'Abuse & accountability',
  'year': 2017},
 {'external_url': 'https://www.bbc.com/news/articles/cm5yne5984l0o',
  'kind': 'legal',
  'slug': 'shakahola-verdicts-2026',
  'summary': 'Paul Mackenzie convicted of murdering 190 children and one adult and sentenced to '
             "200 years, with further manslaughter convictions — the case that forced Kenya's "
             'church-regulation debate.',
  'title': 'Shakahola: Mackenzie convicted over 191 deaths (2026 reporting)',
  'topic': 'Shakahola',
  'year': 2026},
 {'external_url': 'https://primecs.go.ke/sites/default/files/THE%20RELIGIOUS%20ORGANIZATIONS%20POLICY%2C%202024.pdf',
  'kind': 'legal',
  'slug': 'kenya-religious-organisations-policy-2024',
  'summary': 'Post-Shakahola policy framework following the presidential taskforce: '
             'self-regulation plus government oversight, transparency and protection of religious '
             'freedom.',
  'title': 'Religious Organisations Policy, 2024 (Kenya)',
  'topic': 'Church regulation',
  'year': 2024},
 {'external_url': 'https://www.sciencedirect.com/science/article/pii/S2590136222001012',
  'kind': 'report',
  'slug': 'religiosity-vaccination-study-2022',
  'summary': 'Across 23 global regions, higher religiosity/spirituality was associated with lower '
             'vaccination rates — evidence that faith framing can impede public-health uptake '
             '(association, not individual causation).',
  'title': 'Spirituality, religiosity and COVID-19 vaccination rates (2022 study)',
  'topic': 'Science & health',
  'year': 2022}]

class Command(BaseCommand):
    help = "Seed editable homepage hero slides and draft About/philosophy sections (idempotent)."

    def handle(self, *args, **options):
        created = 0
        for spec in HERO_SLIDES:
            _, was = HeroSlide.objects.get_or_create(
                page_key=spec["page_key"], sort_order=spec["sort_order"], defaults=spec)
            created += int(was)
        for spec in SECTIONS + PAGE_INTROS + UPDATED_SECTIONS:
            obj, was = PageSection.objects.get_or_create(
                page_key=spec["page_key"], section_key=spec["section_key"], defaults=spec)
            created += int(was)
            if not was and (obj.is_draft or obj.body != spec.get("body", obj.body)):
                obj.is_draft = False
                obj.is_active = True
                if spec.get("body"):
                    obj.body = spec["body"]
                if spec.get("heading"):
                    obj.heading = spec["heading"]
                obj.save(update_fields=["is_draft", "is_active", "body", "heading", "updated_at"])
        from apps.content.models import Resource
        for spec in RESOURCE_SEEDS:
            _, was = Resource.objects.get_or_create(slug=spec["slug"], defaults=spec)
            created += int(was)
        self.stdout.write(f"Created {created} CMS item(s) (hero slides, sections, resources).")


PAGE_INTROS = [
    {"page_key": "events", "section_key": "intro", "heading": "Gather with us",
     "body": "The Godless Corner meets every second Sunday in Nairobi, and Atheist Wednesday gathers online every week. Both are free, friendly and open to the simply curious — RSVP so we can send your ticket and reminders.", "sort_order": 1},
    {"page_key": "petitions", "section_key": "intro", "heading": "Sign for change",
     "body": "These are the petitions AIK is leading or endorsing. Signing asks for a national ID + one-time code so every signature is real, countable and hard to dismiss — your ID number is stored only as a secure hash.", "sort_order": 1},
    {"page_key": "media", "section_key": "intro", "heading": "Watch, listen, read",
     "body": "Books, podcasts, playlists, masterclasses, courses and recordings from AIK and creators we endorse — for freethinkers who want to go deeper.", "sort_order": 1},
    {"page_key": "resources", "section_key": "intro", "heading": "Freedom of religion or belief",
     "body": "Kenya's Constitution (Articles 8, 27, 32 and 33) promises a neutral state and equal freedom of belief. Our legal library tracks the cases — including AIK's own 2016 registration fight — that give those words meaning.", "sort_order": 1},
    {"page_key": "shop", "section_key": "intro", "heading": "Wear the cause",
     "body": "Every purchase funds advocacy, legal work and community gatherings. Bundles and discount codes are announced here first.", "sort_order": 1},
    {"page_key": "news", "section_key": "intro", "heading": "Statements & weekly thinking",
     "body": "Press statements, legal analysis and weekly essays from the AIK community — subscribe above to get each new piece by email.", "sort_order": 1},
    {"page_key": "donate", "section_key": "intro", "heading": "Every shilling is accounted for",
     "body": "Choose a fund, give by M-Pesa STK Push, and follow its progress bar in real time. Verified spending is published per fund, and you can also pledge books, items or time.", "sort_order": 1},
    {"page_key": "join", "section_key": "intro", "heading": "Membership that means something",
     "body": "Membership is open to Kenyans aged 18+ who support a secular, tolerant Kenya. Fees keep the lights on for court cases, meetups and media — and your details stay private.", "sort_order": 1},
    {"page_key": "contact", "section_key": "intro", "heading": "Talk to a human",
     "body": "Questions about membership, media enquiries, legal-help referrals or volunteering — write here, on WhatsApp (+254 799 919 666), or visit us at Summit House, Moi Avenue, Nairobi.", "sort_order": 1},
]
