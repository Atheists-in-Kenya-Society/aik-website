import CmsSections from "../components/CmsSections";

const STATS: [string, string, string][] = [
  ["85.7%", "Christians in Kenya (2020)", "44.7 million people — Pew Research Center"],
  ["1.6%", "Religiously unaffiliated in Kenya", "~840,000 people — a real minority whose rights need defending"],
  ["24.2%", "Unaffiliated worldwide (2020)", "1.9 billion — the third-largest category globally"],
  ["34%", "Kenyan women who have faced physical violence", "KDHS 2022 (women 15–49, since age 15)"],
  ["191", "Deaths in Mackenzie's 2026 murder conviction", "190 children and one adult, Shakahola"],
  ["4,444", "Australian Catholic abuse claimants (1980–2015)", "Royal Commission — an accountability landmark"],
];

const HARM_CARDS: [string, string, string][] = [
  [
    "When authority can't be questioned",
    "“God told me” is the one claim no evidence can challenge — and that is exactly what makes it dangerous in the wrong hands. In Shakahola, followers were taught that starving to death was the route to heaven. Hundreds died; Paul Mackenzie was convicted in 2026 of murdering 190 children and one adult and sentenced to 200 years, with further manslaughter convictions following. Unaccountable spiritual authority — not personal faith — was the mechanism.",
    "Shakahola verdicts, 2026 (BBC/Guardian reporting)",
  ],
  [
    "Abuse and institutional protection",
    "Australia's Royal Commission received 4,444 claims against Catholic Church authorities (1980–2015); about 7% of Catholic priests had been accused since the 1950s, and most survivors of religious-institution abuse were in Catholic settings (61.4%). The pattern across countries is not only the abuse — it is institutions shielding perpetrators from the criminal law for decades.",
    "Royal Commission into Institutional Responses to Child Sexual Abuse (2017)",
  ],
  [
    "Violence against women & girls",
    "Kenya's 2022 Demographic and Health Survey found 34% of women aged 15–49 have experienced physical violence since age 15, 13% sexual violence, and 41% of ever-partnered women report intimate-partner violence. FGM still affects 15% of women 15–49. Tellingly, 96% of Kenyans who have heard of FGM say their religion does *not* require it — harmful practices survive on authority and tradition, and education (a secular tool) is what is ending them: prevalence fell from 38% (1998) to 15% (2022).",
    "KDHS 2022 (KNBS/The DHS Program)",
  ],
  [
    "When faith framing blocks medicine",
    "A 23-region global study found higher religiosity/spirituality associated with lower COVID-19 vaccination rates (association, not individual causation). Research on science denial shows groups rarely reject all science — they selectively reject specific claims (evolution, vaccines, age of the earth) that conflict with doctrine. In a pandemic, that selectivity costs lives far beyond the faith community.",
    "Martens et al. (2022); Ding et al., PNAS Nexus (2024)",
  ],
  [
    "Slavery, and “morality” by command",
    "Ancient scriptures regulated slavery rather than prohibiting it — and pro-slavery theologians quoted those texts for centuries. Abolition came when people argued that human dignity outranked inherited command, often *against* religious authority. The philosophical root is older still: Plato's Euthyphro dilemma asks whether the good is good because God commands it (then morality is arbitrary power) or God commands it because it is good (then goodness stands independent of command). Either way, “God said so” cannot be the final word on morality.",
    "Amsterdam Declaration scholarship; Euthyphro problem (philosophy)",
  ],
  [
    "Discrimination with a halo",
    "Where one faith enjoys state privilege, minorities pay: blasphemy and anti-apostasy laws, discriminatory family laws, and social hostilities. Pew's global studies consistently find government restrictions and social hostilities around religion rising in many countries — and the non-religious are among the most targeted minorities worldwide, which is precisely why Humanists International documents them in its Freedom of Thought Report.",
    "Pew Research Center FoRB indices; Freedom of Thought Report",
  ],
];

const ARGUMENTS: [string, string, string][] = [
  [
    "Why believe at all?",
    "Cosmological and fine-tuning arguments claim the universe's existence and life-permitting constants point to a designer — the strongest philosophical case for theism.",
    "No consensus exists among philosophers or physicists; “we don't know yet” is not the same as “God did it”, and the designer hypothesis raises its own regress (who designed the designer?). AIK's position: the honest answer to ultimate questions may be “we don't know” — and that is livable.",
  ],
  [
    "Where does morality come from?",
    "Without God, objective moral values seem groundless — the moral argument for theism in its strongest form.",
    "The Euthyphro dilemma shows divine command must either be arbitrary or defer to an independent standard. Secular ethics grounds duties in human welfare, dignity and rights — the basis of the Universal Declaration of Human Rights, which religious and non-religious drafters built together.",
  ],
  [
    "Comfort, meaning and hope",
    "Religion demonstrably comforts many people; Pew (2019) found the actively religious happier than the unaffiliated in about half of countries studied, with striking gaps in places like the US (36% vs 25% “very happy”).",
    "The benefit is real — but its ingredients (community, ritual, purpose, support in crisis) are replicable without doctrine. The most secular countries on Earth (Finland, Denmark, Sweden, the Netherlands) consistently top the World Happiness Report, where wellbeing tracks trust, safety and welfare rather than belief.",
  ],
  [
    "Community & cohesion",
    "Since Durkheim, sociologists have seen religion bind societies around shared rites and stories — a genuine social function.",
    "Cohesion built on shared belief excludes those who can't share it. Civic communities — meetups, unions, societies like ours, sports and mutual-aid networks — generate the same belonging without the doctrinal entry fee.",
  ],
  [
    "Historical contributions",
    "Religious institutions built schools, hospitals, universities and preserved art and scholarship; religious abolitionists and reformers also fought slavery and injustice.",
    "Credit where due — and weigh the full ledger: the same authorities also defended slavery, persecution and censorship for centuries. Moral progress repeatedly came from *challenging* entrenched religious authority with reason and rights, including from within faiths.",
  ],
  [
    "Pascal's wager",
    "Belief is a rational bet: finite cost, infinite payoff if God exists.",
    "The wager assumes one specific god among thousands of incompatible doctrines — the “many gods” problem — and values belief as a transaction rather than honesty about evidence. AIK holds that intellectual honesty matters more than hedging.",
  ],
];

const REFS: [string, string][] = [
  ["Pew Research Center (2025), “How the Global Religious Landscape Changed From 2010 to 2020”", "https://www.pewresearch.org/religion/2025/06/09/how-the-global-religious-landscape-changed-from-2010-to-2020/"],
  ["Pew Research Center (2025), Religious Composition by Country (Kenya: Christians 85.7%, Muslims 10.9%, unaffiliated 1.6%)", "https://www.pewresearch.org/religion/feature/-religious-composition-by-country-2010-2020/"],
  ["Kenya National Bureau of Statistics / The DHS Program (2022), Kenya Demographic and Health Survey", "https://www.knbs.or.ke/reports/kdhs-2022/"],
  ["Royal Commission into Institutional Responses to Child Sexual Abuse (Australia, 2017), religious institutions findings", "https://www.childabuseroyalcommission.gov.au/religious-institutions"],
  ["Humanists International (2002), Amsterdam Declaration", "https://humanists.international/policy/amsterdam-declaration-2002"],
  ["Humanists International, Case of Concern: Atheists in Kenya Society (updated Dec 2024)", "https://humanists.international/case-of-concern/atheists-in-kenya-society"],
  ["Martens et al. (2022), spirituality/religiosity and COVID-19 vaccination rates", "https://www.sciencedirect.com/science/article/pii/S2590136222001012"],
  ["Kenya Religious Organisations Policy (2024), post-Shakahola taskforce framework", "https://primecs.go.ke/sites/default/files/THE%20RELIGIOUS%20ORGANIZATIONS%20POLICY%2C%202024.pdf"],
  ["Pew Research Center (2019), “Are religious people happier, healthier?”", "https://www.pewresearch.org/short-reads/2019/01/31/are-religious-people-happier-healthier-our-new-global-study-explores-this-question"],
  ["Constitution of Kenya (2010), Articles 8, 27, 32, 33, 36 (Kenya Law)", "https://kenyalaw.org/akn/ke/act/2010/constitution"],
];

export default function WhyAik() {
  return (
    <main>
      <section className="hero">
        <p className="eyebrow">Why AIK exists</p>
        <h1>Because belief should never be a condition for equal citizenship</h1>
        <p>
          AIK is not against religious people — many of our members' families, friends and neighbours are
          people of faith, and we defend <em>their</em> freedom too. AIK is against religious <strong>power</strong>:
          compulsory, privileged and unaccountable. This page sets out, with sources, why that distinction
          matters in Kenya today.
        </p>
      </section>

      <CmsSections pageKey="why" />

      <section className="impact-strip" aria-label="Key figures">
        {STATS.map(([big, label, sub]) => (
          <div key={label} className="impact-stat">
            <span className="impact-big">{big}</span>
            <strong>{label}</strong>
            <small>{sub}</small>
          </div>
        ))}
      </section>

      <section>
        <h2>Kenya: when unaccountable authority turns deadly</h2>
        <p>
          In Shakahola forest, followers of Paul Mackenzie of Good News International Church were taught
          that starving themselves was the route to heaven. Hundreds died. In October 2026 Mackenzie was
          convicted of murdering 190 children and one adult and sentenced to 200 years, with further
          manslaughter convictions following weeks later. The case forced a national reckoning: a
          presidential taskforce, the <strong>Religious Organisations Policy (2024)</strong> proposing
          registration, self-regulation and government oversight — and support even from churches that
          had opposed regulation in 2016.
        </p>
        <p>
          AIK supported church regulation in its own statements — not to police belief, but to insist
          that <em>organisations</em> handling money, children and vulnerable people answer to the same law as
          everyone else. A secular state (Article 8: “There shall be no State religion”) protects faith
          from the state and citizens from unaccountable religious power at the same time.
        </p>
        <p>
          The same constitution that failed Shakahola's victims also protects minorities like us: when a
          petitioner sought to deregister AIK in 2022 — arguing our very existence was unconstitutional —
          the High Court dismissed the petition in December 2024. Separation of church and state is not
          anti-religion. It is the only arrangement under which a Christian majority, a Muslim minority,
          traditional believers <em>and</em> atheists are all equally citizens.
        </p>
      </section>

      <section>
        <h2>The evidence of harm — six patterns</h2>
        <div className="card-grid">
          {HARM_CARDS.map(([title, body, src]) => (
            <article key={title} className="principle-card">
              <h3>{title}</h3>
              <p>{body}</p>
              <p className="muted">Source: {src}</p>
            </article>
          ))}
        </div>
      </section>

      <section>
        <h2>Everything good religion gives, without the doctrines</h2>
        <p>
          People do not only inherit faiths; they inherit needs — belonging, meaning, calm, mutual aid,
          celebration, someone to call at 3 a.m. Research consistently links the wellbeing benefits of
          religion to exactly those ingredients: community, ritual, purpose and support (Pew found the
          actively religious happier in about half of countries studied — because belonging matters).
          None of those ingredients requires believing unprovable claims:
        </p>
        <div className="card-grid">
          <article className="principle-card"><h3>Belonging</h3><p>Weekly and fortnightly meetups, nature walks, discussion groups and a WhatsApp community — AIK is built on this.</p></article>
          <article className="principle-card"><h3>Meaning &amp; purpose</h3><p>Secular meaning-making — family, work, art, activism, awe at the universe — is documented across every happiness study; the most secular nations (Finland, Denmark, Sweden, Netherlands) top the World Happiness Report.</p></article>
          <article className="principle-card"><h3>Calm &amp; ritual</h3><p>Mindfulness, music, ceremony and marking life's milestones work without doctrinal gatekeepers — and without fear-based guilt as the price of admission.</p></article>
          <article className="principle-card"><h3>Morality &amp; generosity</h3><p>Religiosity correlates with some prosocial behaviour inside the in-group, but secular citizens give, volunteer and cooperate too — human rights ethics (Amsterdam Declaration) grounds duty in human welfare itself.</p></article>
        </div>
        <p className="muted">
          The question is never <em>community or nothing</em>. It is whether community must come bundled with
          unquestionable authority. We think Kenya can have the benefits — and drop the leverage.
        </p>
      </section>

      <section>
        <h2>For and against — the strongest arguments, honestly stated</h2>
        <div className="table-wrap">
          <table className="table args-table">
            <thead><tr><th>Question</th><th>The strongest case for religion</th><th>AIK's response</th></tr></thead>
            <tbody>
              {ARGUMENTS.map(([q, a, resp]) => (
                <tr key={q}><td><strong>{q}</strong></td><td>{a}</td><td>{resp}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>A brief, honest history — and today's world</h2>
        <p>
          Organised religion gave humanity calendars, universities, cathedrals and abolitionist preachers —
          and also inquisitions, witch trials, religious wars, the theological defence of slavery, and
          centuries in which “God wills it” ended arguments that evidence should have settled. The pattern
          is not that religious people are worse people; it is that <strong>unchallengeable authority scales harm</strong>:
          whoever claims a divine mandate becomes, by construction, unaccountable. Secular constitutionalism
          — from the bills of rights that followed Europe's wars of religion to Kenya's own 2010 Constitution —
          is humanity's institutional answer: belief is free, power is limited, and no one is above the law
          because of a collar, a pulpit or a prophecy.
        </p>
        <p>
          Demographically, the world is not flattening into one story. Pew's 2025 analysis (2020 data) counts
          2.3 billion Christians (28.8%, share falling), 2.0 billion Muslims (25.6%, the fastest-growing),
          and 1.9 billion religiously unaffiliated (24.2%) — a category still growing through switching
          despite older age and lower fertility. In Kenya the picture is different: 85.7% Christian,
          10.9% Muslim, 1.7% other religions (including traditional faiths surveys often merge), and just
          1.6% unaffiliated — about 840,000 people. Small minorities are exactly who constitutional
          protections exist for; and self-identification surveys understate private doubt, especially where
          admitting unbelief carries social costs. That is the composition AIK works within: a deeply
          religious society learning, in law, to be an equal one.
        </p>
      </section>

      <section className="form-card transparency-box">
        <h2>Transparency: our standpoint, biases and limits</h2>
        <ul>
          <li><strong>We are advocates, not referees.</strong> AIK exists to make the secular case. We present the strongest opposing arguments above, but our conclusions are openly ours.</li>
          <li><strong>People ≠ doctrines.</strong> Critique here targets claims, institutions and power — never the dignity of religious Kenyans, whose equal rights we defend under Article 32.</li>
          <li><strong>Correlation is not causation.</strong> Where research shows association (e.g. religiosity and vaccine uptake), we say so; individual believers differ enormously.</li>
          <li><strong>Identity ≠ practice ≠ belief.</strong> Demographic surveys count self-identification; many affiliates rarely practise, and many “unaffiliated” still hold spiritual views (Pew's own caveat).</li>
          <li><strong>Contested history is flagged as such</strong> — e.g. court dates and death tolls follow the judgments and reporting cited; where sources differ, we prefer official records.</li>
        </ul>
      </section>

      <section>
        <h2>References</h2>
        <ol className="refs-list">
          {REFS.map(([label, url]) => (
            <li key={url}><a href={url} target="_blank" rel="noreferrer">{label} ↗</a></li>
          ))}
        </ol>
        <div className="cta-row">
          <a className="btn primary" href="/join">Join AIK</a>
          <a className="btn" href="/petitions">Sign a petition</a>
          <a className="btn" href="/resources">Legal &amp; FoRB library</a>
          <a className="btn" href="/donate">Support the mission</a>
        </div>
      </section>
    </main>
  );
}
