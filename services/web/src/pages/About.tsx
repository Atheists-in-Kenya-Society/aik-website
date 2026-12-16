import CmsSections from "../components/CmsSections";

export default function About() {
  return (
    <main>
      <section className="hero">
        <p className="eyebrow">About AIK</p>
        <h1>A secular voice for equal citizenship</h1>
        <p>
          The Atheists In Kenya Society is a legally registered, member-led organisation championing
          the rights and dignity of atheists and other non-religious Kenyans — and defending a
          neutral state where freedom of belief belongs to everyone.
        </p>
      </section>

      <CmsSections pageKey="about" />
      <p><a className="btn primary" href="/why">Why AIK exists — the evidence, honestly stated →</a></p>

      <section>
        <h2>The seven fundamentals of modern humanism</h2>
        <p className="muted">From the Amsterdam Declaration (2002), Humanists International — paraphrased; full text at the link below.</p>
        <div className="card-grid principle-grid">
          {[
            ["Ethical", "Worth, dignity and autonomy of every person; morality rooted in understanding and concern for others, needing no external sanction."],
            ["Rational", "Science and free inquiry applied creatively to human welfare — science gives the means, human values propose the ends."],
            ["Democratic", "Democracy and human rights as matters of right, in government and in all human relationships."],
            ["Liberty with responsibility", "Personal liberty combined with social responsibility; education free from indoctrination."],
            ["An alternative to dogma", "Reliable knowledge through continuing observation, evaluation and revision — not fixed revelation."],
            ["Creative", "Literature, music and the arts as essential to personal development and fulfilment."],
            ["A way of life", "Ethical, creative living as a lifestance for everyone, everywhere."],
          ].map(([title, text]) => (
            <article key={title} className="principle-card">
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <p><a href="https://humanists.international/policy/amsterdam-declaration-2002" target="_blank" rel="noreferrer">Read the Amsterdam Declaration 2002 ↗</a></p>
      </section>

      <section>
        <h2>Our milestones</h2>
        <ol className="timeline">
          <li><strong>2013</strong><span>Founding campaign for a Kenyan atheist organisation gathers momentum.</span></li>
          <li><strong>17 Feb 2016</strong><span>Registered under the Societies Act (Cap 108) — the first non-religious society in Kenya.</span></li>
          <li><strong>2016–2019</strong><span>Suspension challenged in the High Court (Petition 307 of 2016) — quashed; registration stands.</span></li>
          <li><strong>2017</strong><span>Becomes an Associate Member of Humanists International.</span></li>
          <li><strong>Sep 2022</strong><span>A petition (E447 of 2022) seeks deregistration, calling atheism “dangerous” — AIK defends through 2023–24.</span></li>
          <li><strong>Dec 2024</strong><span>High Court dismisses the deregistration petition ([2024] KEHC 15298).</span></li>
          <li><strong>Oct 2025</strong><span>President Harrison Mumia addresses the UN Human Rights Council on FoRB in Kenya for AIK &amp; Humanists International.</span></li>
          <li><strong>Every week / fortnight</strong><span>Atheist Wednesday online; Godless Corner in Nairobi — plus statements, litigation and media throughout.</span></li>
        </ol>
      </section>

      <section>
        <h2>The constitutional promise we defend</h2>
        <div className="card-grid">
          {[
            ["Article 8", "There shall be no State religion. Kenya is a secular state — no faith is established above others."],
            ["Article 27", "Equality before the law and freedom from discrimination, including on grounds of conscience and religion."],
            ["Article 32", "Every person has the right to freedom of conscience, religion, thought, belief and opinion — alone or in community, in public or in private."],
            ["Article 33", "Freedom of expression, including seeking, receiving and imparting ideas — the right to say “I do not believe” out loud."],
            ["Article 36", "Freedom of association — the right to form, join and participate in associations of any kind."],
          ].map(([art, text]) => (
            <article key={art} className="principle-card">
              <h3>{art}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <p><a href="https://kenyalaw.org/akn/ke/act/2010/constitution" target="_blank" rel="noreferrer">Read the Constitution of Kenya ↗</a> · <a href="/resources">Our legal library →</a></p>
      </section>

      <section className="hi-card">
        <h2>Part of a global movement</h2>
        <p>
          Humanists International — founded at the first World Humanist Congress in Amsterdam in 1952 —
          is the global representative body of humanism. It advocates at the United Nations, publishes the
          flagship <em>Freedom of Thought Report</em> on discrimination against the non-religious, supports
          humanists at risk, and documents cases like AIK&apos;s own court battles. AIK has been an Associate
          Member since 2017.
        </p>
        <p>
          <a href="https://humanists.international/case-of-concern/atheists-in-kenya-society" target="_blank" rel="noreferrer">AIK's case at Humanists International ↗</a>
          {" · "}
          <a href="https://humanists.international/what-we-do/freedom-of-thought-report/" target="_blank" rel="noreferrer">Freedom of Thought Report ↗</a>
          {" · "}
          <a href="https://humanists.international/podcast-freedom-of-thought/" target="_blank" rel="noreferrer">Freedom of Thought podcast ↗</a>
        </p>
      </section>

      <section className="form-card">
        <h2>Why philosophy matters here</h2>
        <p>
          Questions like <em>“How should we decide what is true?”</em>, <em>“Where does morality come
          from?”</em> and <em>“What does a good society owe its minorities?”</em> are not academic luxuries
          in Kenya — they decide court cases, school curricula and public budgets. AIK’s answer is
          consistent: reason and evidence in public policy, compassion in private life, and equal
          citizenship regardless of belief.
        </p>
        <p>
          <a href="/team">Meet the team →</a> · <a href="/resources">FoRB &amp; legal library →</a> ·{" "}
          <a href="/petitions">Current petitions →</a>
        </p>
      </section>
    </main>
  );
}
