import type { ReactNode } from "react";

function Essay({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: ReactNode }) {
  return (
    <article id={id} className="discourse-essay form-card">
      <p className="eyebrow">{kicker}</p>
      <h2>{title}</h2>
      {children}
    </article>
  );
}

export default function Discourse() {
  return (
    <main className="list-page discourse-page">
      <h1>Discourse: questioning as a duty</h1>
      <p className="discourse-lede">
        AIK exists because evidence, not dogma, should govern public life. These essays gather the
        research, history and argument behind that position — why power so often borrows religion’s
        authority, why the belief system itself behaves narcissistically, and what questioning has
        contributed to human freedom. Sources are listed at the end; disagree with us rigorously,
        but on evidence.
      </p>

      <Essay id="narcissism" kicker="Essay I · The structure of belief" title="The narcissistic mirror: why we call religion narcissistic">
        <p>
          “Narcissistic” is not a playground insult; used carefully, it names a <em>structure</em>.
          A narcissistic system is organised around flattering self-reference and immunity from
          correction. Institutional religion exhibits both traits in textbook form.
        </p>
        <ul>
          <li>
            <strong>Grandiosity without accountability.</strong> The believer is told the universe was
            created for them, that they are chosen, that their book is infallible and their deity is
            personally invested in their football results and lost keys — yet no evidence could ever
            count against the claim. Grandeur is claimed; audit is refused.
          </li>
          <li>
            <strong>Unfalsifiability as a shield.</strong> Prayers answered: God is faithful. Prayers
            unanswered: God is testing you. Good fortune proves favour; disaster proves discipline.
            Every outcome confirms the system — the definition of a self-sealing belief, and the
            opposite of science, which survives by being correctable.
          </li>
          <li>
            <strong>Offence converted into persecution.</strong> Criticism of ideas is rebranded as
            hatred of people. This is the DARVO pattern — Deny, Attack, Reverse Victim and Offender —
            where challenging the doctrine becomes “persecution of the faithful”, and the powerful
            institution plays victim. Kenya saw this when a court-ordered registration of atheists was
            treated as an attack on religion itself.
          </li>
          <li>
            <strong>An empathy deficit toward outsiders.</strong> Women, children, unbelievers and
            other faiths are frequently cast as temptations, enemies or the damned — categories that
            license cruelty while preserving the believer’s self-image as loving.
          </li>
          <li>
            <strong>Continuous narcissistic supply.</strong> Weekly services, songs and sermons reaffirm
            the believer’s specialness, and leaders are flattered as anointed and untouchable. The
            supply is communal, which makes it far more durable than any individual ego.
          </li>
        </ul>
        <p>
          None of this diagnoses individual believers, many of whom are generous and kind. The claim
          is structural: a belief system that is grandiose, self-sealing, offence-armoured and
          supply-dependent behaves narcissistically — and, like narcissism in a person, it cannot
          tolerate the one thing that would heal it: honest, external feedback.
        </p>
      </Essay>

      <Essay id="power" kicker="Essay II · Politics, patriarchy & money" title="Power loves a pulpit">
        <p>
          Religion’s political utility is not accidental. It offers rulers three gifts no manifesto
          can: sacred legitimacy, a disciplined voting bloc, and absolution on demand.
        </p>
        <h3>Politics: borrowed sanctity</h3>
        <p>
          Politicians campaign through crusades, funerals and church anniversaries because pulpits
          confer a halo no policy paper can buy — and “man of God” status shields its holder from
          scrutiny. When leaders are declared anointed, corruption becomes a spiritual matter:
          questioning the thief becomes questioning God’s choice. Article 8 of Kenya’s Constitution —
          “There shall be no State religion” — exists precisely because the founders saw this danger.
        </p>
        <h3>Patriarchy: heaven as hierarchy</h3>
        <p>
          Scriptural “headship” doctrines naturalise male authority at home, in church leadership and
          in law. Practices such as female genital mutilation are defended as culture and faith,
          though the World Health Organization is explicit that FGM has no religious requirement —
          it is a control practice in search of a blessing. Questioning the text is how the control
          loosens; that is why the text is guarded so fiercely.
        </p>
        <h3>Money: the economics of blessing</h3>
        <p>
          Prosperity preaching inverts charity: the poorest “sow seeds” of tithes and offerings in
          expectation of multiplied returns, while institutional wealth accumulates at the top. Every
          shilling extracted by promised miracle is a shilling not spent on school fees, medicine or
          a business — a regressive tax on hope. After the 2023 Shakahola deaths, Kenya finally
          debated regulating religious societies; the resistance came from precisely those who profit
          from unquestioned obedience.
        </p>
        <h3>Absolution: responsibility outsourced</h3>
        <p>
          A forgiveness economy — confess, pay, be cleansed, repeat — can dissolve exactly the
          accountability ethics requires. “God will judge” replaces courts; “put it in prayer”
          replaces building the clinic. Meanwhile believers and non-believers alike do the actual
          work of development with evidence and labour. AIK’s claim is not that faith people do no
          good; it is that the good is done <em>despite</em>, not because of, the absolution mechanism
          — and the mechanism’s failures are billed to the vulnerable.
        </p>
      </Essay>

      <Essay id="milestones" kicker="Essay III · A short history of doubt" title="Milestones in questioning">
        <div className="timeline">
          <div><strong>c. 300 BCE</strong><span><b>Epicurus</b> poses the trilemma still used today: if God is willing to prevent evil but unable, he is not omnipotent; if able but unwilling, he is not benevolent — so whence evil?</span></div>
          <div><strong>1779</strong><span><b>David Hume</b>, <em>Dialogues Concerning Natural Religion</em>, dismantles the design argument from within polite society — proof by analogy cannot carry the weight placed on it.</span></div>
          <div><strong>1859</strong><span><b>Darwin</b>, <em>On the Origin of Species</em> gives biology a mechanism that needs no designer; creation myths retire from science to story.</span></div>
          <div><strong>1927</strong><span><b>Bertrand Russell</b> delivers “Why I Am Not a Christian” — religion stands on fear: fear of the unknown, fear of defeat, fear of death. (“Religion is based, I believe, mainly on fear.”)</span></div>
          <div><strong>2010</strong><span><b>Kenya’s Constitution</b> guarantees freedom of conscience, thought, belief and opinion to <em>every</em> person (Art. 32) and declares Kenya a secular state (Art. 8) — rights that include not believing.</span></div>
          <div><strong>2016–2022</strong><span><b>AIK’s courtroom milestones:</b> registered 17 February 2016; suspension quashed by the High Court in 2019; a petition to deregister the society dismissed in 2022. Questioning, defended in law, endured.</span></div>
          <div><strong>Today</strong><span>Researchers from Pew to the WHO document religion’s intersection with education, health and rights; freethought organisations worldwide — AIK among them — turn those findings into community, advocacy and legal defence.</span></div>
        </div>
        <p>
          The thread through 2,300 years is one habit: <strong>ask how we know</strong>. Every milestone
          above is simply that habit applied where authority preferred it not be.
        </p>
      </Essay>

      <Essay id="liability" kicker="Essay IV · Wellbeing & development" title="The liability ledger">
        <p>
          Our verdict is not rhetorical. Against religion’s restriction on questioning, we set the
          documented costs — and the ancient cultures that questioning must retire:
        </p>
        <ul>
          <li><strong>Children & education.</strong> Fear-based indoctrination teaches children to treat doubt as sin before they can distinguish evidence from authority — a direct tax on the critical thinking a developing economy runs on.</li>
          <li><strong>Health.</strong> Faith-healing delays care, stigma has historically hindered HIV response, and FGM — with no religious basis, per the WHO — continues under cultural-religious cover, maiming girls each year.</li>
          <li><strong>Witchcraft accusations.</strong> UN human-rights reporting documents violence, expulsion and killings triggered by witchcraft accusations, disproportionately against elderly women and children — ancient harmful culture wearing religious dress, in Kenya and beyond.</li>
          <li><strong>Opportunity cost.</strong> Tithes “sown” by poor households, hours lost to compulsory ritual obligation, and public budgets captured by sacred projects are resources not spent on schools, clinics and enterprise — the actual machinery of wellbeing.</li>
          <li><strong>Normalised hierarchy.</strong> When obedience is the supreme virtue, citizens tolerate corrupt leaders, husbands’ impunity and elders’ unaccountable rule — the same habit, in church and state.</li>
        </ul>
        <p>
          Community, charity and comfort are real goods many believers find in faith — our quarrel is
          with dogma’s costs and privileges, never with a believer’s dignity. A society confident
          enough to doubt out loud, as Kenya’s Constitution promises, keeps the goods and drops the
          harms. That is the development case for atheism as a public, organised voice.
        </p>
      </Essay>

      <section className="form-card">
        <h2>Go deeper</h2>
        <div className="card-grid">
          <article>
            <h3>Why AIK exists — with sources</h3>
            <p>Our constitutional case, demographics and the research behind the society.</p>
            <p><a href="/why">Read Why AIK →</a></p>
          </article>
          <article>
            <h3>FoRB & legal library</h3>
            <p>Court decisions, commission findings and rights guides from our resources shelf.</p>
            <p><a href="/resources">Explore resources →</a></p>
          </article>
          <article>
            <h3>Stories in the newsroom</h3>
            <p>Weekly essays, statements and investigations arguing these themes as events unfold.</p>
            <p><a href="/news">Read the blog →</a></p>
          </article>
          <article>
            <h3>Question it together</h3>
            <p>Atheist Wednesday (online) and the Godless Corner (in person) put every claim here to the test.</p>
            <p><a href="/events">See events →</a></p>
          </article>
        </div>
      </section>

      <section className="form-card">
        <h2>References & further reading</h2>
        <ol className="refs">
          <li>Russell, Bertrand. “Why I Am Not a Christian” — public lecture, 1927.</li>
          <li>Hume, David. <em>Dialogues Concerning Natural Religion</em> (1779).</li>
          <li>Darwin, Charles. <em>On the Origin of Species</em> (1859).</li>
          <li>Freyd, Jennifer J. — on DARVO (Deny, Attack, Reverse Victim and Offender), 1997.</li>
          <li>Dawkins, Richard. <em>The God Delusion</em> (2006); Hitchens, Christopher. <em>god is not Great</em> (2007) — modern statements of the classic arguments.</li>
          <li>Constitution of Kenya (2010), Articles 8, 27, 32, 33 — secular state; equality; freedom of conscience, religion, thought, belief and opinion; expression.</li>
          <li>World Health Organization — Female genital mutilation fact sheet: FGM is not required by any religion and is a violation of human rights.</li>
          <li>UN Human Rights Office — reporting on violence linked to witchcraft accusations against women and children.</li>
          <li>Pew Research Center — country profiles and reports on religion, education and religious restriction (Kenya demographics).</li>
          <li>Kenya Demographic and Health Survey (KDHS) — population, education and health indicators.</li>
          <li>Humanists International — freedom of religion or belief (FoRB) advocacy and country reporting, of which AIK is an associate member.</li>
          <li>Public inquiries and court reporting following the 2023 Shakahola deaths in Kilifi County — the catalyst for Kenya’s religious-societies regulation debate.</li>
        </ol>
        <p className="muted">
          AIK publication — argue back in the comments of any article, or join the next Atheist
          Wednesday and do it face to face (camera on, questions welcome).
        </p>
      </section>
    </main>
  );
}
