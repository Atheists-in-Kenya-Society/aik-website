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
