interface TeamMember {
  name: string;
  role: string;
  focus: string;
  photo: string;
}

const LEADERSHIP: TeamMember[] = [
  {
    name: "Harrison Mumia",
    role: "Founder and President",
    focus: "Founded AIK in 2016 and leads the society's advocacy, litigation and public voice for freedom of belief in Kenya.",
    photo: "/team-photos/harrison-mumia.jpg",
  },
  {
    name: "Suzanne Vanessa",
    role: "Vice President",
    focus: "Supports the presidency and programmes that grow AIK's community and national presence.",
    photo: "/team-photos/suzanne-vanessa.jpg",
  },
  {
    name: "Michelle Nekesa",
    role: "Secretary",
    focus: "Keeps the society's records, membership administration and official correspondence in order.",
    photo: "/team-photos/michelle-nekesa.jpg",
  },
];

const TEAM: TeamMember[] = [
  {
    name: "Samson Mbavu",
    role: "Treasurer",
    focus: "Safeguards AIK's funds, keeps the donation and expense ledgers transparent, and reports on every shilling.",
    photo: "/team-photos/samson-mbavu.jpg",
  },
  {
    name: "Richard Ngari",
    role: "Legal",
    focus: "Advises on AIK's strategic litigation — from the 2016 registration case to defending freedom of belief in court.",
    photo: "/team-photos/richard-ngari.jpg",
  },
  {
    name: "Lisa Munga",
    role: "Youth Leader",
    focus: "Builds AIK's youth community: meetups, campus conversations and the next generation of Kenyan freethinkers.",
    photo: "/team-photos/lisa-munga.jpg",
  },
];

function MemberCard({ member }: { member: TeamMember }) {
  return (
    <article className="team-card">
      <img src={member.photo} alt={`Portrait of ${member.name}`} loading="lazy" />
      <h3>{member.name}</h3>
      <p className="team-role">{member.role}</p>
      <p>{member.focus}</p>
    </article>
  );
}

export default function Team() {
  return (
    <main>
      <section className="hero">
        <p className="eyebrow">Our Team</p>
        <h1>The people behind Atheists In Kenya Society</h1>
        <p>
          Registered on 17 February 2016, AIK is the first and only atheist organisation in Kenya.
          Our volunteer leadership team works — through advocacy, litigation, education and
          community — for a Kenya where no one is discriminated against for their beliefs, or
          lack of them.
        </p>
      </section>

      <h2>Leadership</h2>
      <div className="card-grid team-grid">
        {LEADERSHIP.map((m) => (
          <MemberCard key={m.name} member={m} />
        ))}
      </div>

      <h2>Our dedicated team</h2>
      <div className="card-grid team-grid">
        {TEAM.map((m) => (
          <MemberCard key={m.name} member={m} />
        ))}
      </div>

      <section className="notice">
        <strong>Volunteer with us.</strong> Events, legal, media, IT and admin volunteers power
        everything we do — plus our WhatsApp community on{" "}
        <a href="https://wa.me/254799919666" target="_blank" rel="noreferrer">
          +254 799 919 666
        </a>
        . <a href="/contact">Apply to volunteer →</a>
      </section>
    </main>
  );
}
