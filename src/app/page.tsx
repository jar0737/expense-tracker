import type { CSSProperties } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/server/auth/auth";
import "./landing.css";

/**
 * Public start page after .claude/docs/mockup/landing-3d.html, without motion (decision of
 * 27.11.2026). The 3D October scene is a still image of the template's final state, made by
 * `pnpm landing:scene`. Signed-in visitors go straight to the overview.
 */

function Wordmark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect className="wm-col wm-col--dim" x="2" y="12" width="4" height="10" rx="1" />
      <rect className="wm-col" x="10" y="7" width="4" height="15" rx="1" />
      <rect className="wm-col" x="18" y="2" width="4" height="20" rx="1" />
    </svg>
  );
}

const DOES = [
  {
    title: "Budget je Kategorie",
    text: "Ab deiner Warnschwelle siehst du, wo es knapp wird.",
    icon: (
      <>
        <path d="M4 20V10" />
        <path d="M10 20V6" />
        <path d="M16 20v-8" />
        <path d="M2 4h20" strokeDasharray="2 3" />
      </>
    ),
  },
  {
    title: "Prognose für 3, 6 oder 12 Monate",
    text: "Aus deinen Buchungen hochgerechnet, nicht geraten.",
    icon: (
      <>
        <path d="M3 17l6-6 4 3 8-8" />
        <path d="M14 6h7v7" strokeDasharray="2 2.5" />
      </>
    ),
  },
  {
    title: "Der Rest wird gespart",
    text: "Ungenutztes Budget fließt am Monatsende in deine Sparziele.",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v10" />
        <path d="M8 13l4 4 4-4" />
      </>
    ),
  },
  {
    title: "Hinweis bei Ausreißern",
    text: "Viele größere Ausgaben in kurzer Zeit fallen dir sofort auf.",
    icon: (
      <>
        <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" />
        <path d="M12 8v5" />
        <path d="M12 16.5v.5" />
      </>
    ),
  },
];

const ROWS = [
  { name: "Wohnen", width: 0.769, pct: "100 %" },
  { name: "Lebensmittel", width: 0.525, pct: "68 %" },
  { name: "Mobilität", width: 0.611, pct: "79 %" },
  { name: "Freizeit", width: 0.89, pct: "116 %", over: true },
  { name: "Abos und Verträge", width: 0.664, pct: "86 %" },
];

const FACTS = [
  { value: "3, 6, 12", label: "Monate Prognose" },
  { value: "24", label: "Monate Auswertung" },
  { value: "PDF, CSV", label: "Export für Kredit und Steuerberater" },
  { value: "0", label: "Bankanbindungen, du behältst die Kontrolle" },
];

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/uebersicht");

  return (
    <div className="landing">
      <a className="skip" href="#main">
        Zum Inhalt springen
      </a>
      <picture className="month3d">
        <source media="(max-aspect-ratio: 1/1)" srcSet="/landing/scene-tall.webp" />
        <source media="(max-aspect-ratio: 7/5)" srcSet="/landing/scene-medium.webp" />
        {/* Pre-encoded stills in three framings, decorative (alt=""). */}
        <img src="/landing/scene-wide.webp" alt="" fetchPriority="high" />
      </picture>

      <div className="page">
        <section className="hero" aria-labelledby="hero-title">
          <header className="container nav">
            <a className="wordmark" href="#main" aria-label="Expenses Tracker, Startseite">
              <Wordmark />
              Expenses Tracker
            </a>
            <nav className="nav__links" aria-label="Seite">
              <a href="#funktionen">Funktionen</a>
              <a href="#prognose">Prognose</a>
              <a href="#start">Konto</a>
            </nav>
            <Link className="btn btn--ghost" href="/anmelden">
              Anmelden
            </Link>
          </header>

          <div className="container" id="main">
            <div className="hero__inner">
              <h1 id="hero-title">Sieh heute, wo dein Monat endet.</h1>
              <p className="hero__lede">
                Erfasse Ausgaben, setz Budgets und sieh die Prognose bis zum 31.
              </p>
              <div className="hero__actions">
                <a className="btn btn--primary" href="#start">
                  Konto erstellen
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 12h14" />
                    <path d="m13 6 6 6-6 6" />
                  </svg>
                </a>
                <Link className="btn btn--ghost" href="/anmelden">
                  Anmelden
                </Link>
              </div>
            </div>
          </div>

          <div className="container hero__caption">
            <span>Im Hintergrund: ein Beispielmonat. Jede Säule ist ein Tag im Oktober.</span>
            <span className="key">
              <span className="swatch" aria-hidden="true" />
              ausgegeben <span className="swatch swatch--over" aria-hidden="true" />
              Budget <span className="fig">2.100 €</span>
            </span>
          </div>
        </section>

        <main>
          <section className="container section does" id="funktionen" aria-labelledby="does-title">
            <div>
              <h2 id="does-title">Vier Dinge, die die App für dich rechnet.</h2>
              <p className="section__lead">Du trägst ein, der Tracker rechnet.</p>
            </div>
            <ul className="panel does__list">
              {DOES.map((item) => (
                <li key={item.title} className="does__item">
                  <span className="does__icon">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {item.icon}
                    </svg>
                  </span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="container section--l" id="prognose" aria-labelledby="show-title">
            <div className="show">
              <div className="panel show__copy">
                <h2 id="show-title">Die Linie zeigt, wann das Budget reißt.</h2>
                <p className="section__lead">
                  Am 12. Oktober sind <span className="fig">1.768 €</span> ausgegeben. Bei deinem
                  üblichen Tempo landest du am 31. bei <span className="fig">2.236 €</span>.
                </p>
                <a className="btn btn--primary" href="#start">
                  Konto erstellen
                </a>
              </div>
              <div className="panel dash" role="figure" aria-labelledby="dash-title">
                <div className="dash__top">
                  <h3 id="dash-title">Budgets im Oktober</h3>
                  <span>Beispiel, Stand 12.</span>
                </div>
                <ul className="rows">
                  {ROWS.map((row) => (
                    <li key={row.name} className={row.over ? "row row--over" : "row"}>
                      <span>{row.name}</span>
                      <span className="track" aria-hidden="true">
                        <i style={{ "--w": row.width } as CSSProperties} />
                        <b />
                      </span>
                      <span className="fig">{row.pct}</span>
                    </li>
                  ))}
                </ul>
                <div className="dash__foot">
                  <span>Prognose zum 31.</span>
                  <strong className="fig">136 € über Budget</strong>
                </div>
              </div>
            </div>
            <ul className="facts">
              {FACTS.map((fact) => (
                <li key={fact.label} className="panel fact">
                  <strong>{fact.value}</strong>
                  <span>{fact.label}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="container section--l" id="start" aria-labelledby="cta-title">
            <div className="panel cta">
              <div>
                <h2 id="cta-title">Fang mit diesem Monat an.</h2>
                <p className="section__lead">
                  Konto anlegen, Bestätigungsmail öffnen, erste Ausgabe eintragen.
                </p>
              </div>
              {/* Hands the address to the full registration, which asks for name, password
                  and consent; works without JavaScript. */}
              <form action="/registrieren" method="get" aria-labelledby="cta-title">
                <div className="field">
                  <label htmlFor="su-email">E-Mail</label>
                  <input
                    className="input"
                    id="su-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@beispiel.de"
                    aria-describedby="su-hint"
                  />
                </div>
                <button className="btn btn--primary" type="submit">
                  Konto erstellen
                </button>
                <p className="help" id="su-hint">
                  Im nächsten Schritt wählst du dein Passwort.
                </p>
              </form>
            </div>
          </section>
        </main>

        <footer className="container footer">
          <a className="wordmark" href="#main" aria-label="Expenses Tracker, nach oben">
            <Wordmark />
            Expenses Tracker
          </a>
          <p>Ein Projekt von Jaro. Alle Werte auf dieser Seite sind Beispiele.</p>
          <nav aria-label="Fußzeile">
            <Link className="link" href="/anmelden">
              Anmelden
            </Link>
            <Link className="link" href="/registrieren">
              Konto erstellen
            </Link>
          </nav>
        </footer>
      </div>
    </div>
  );
}
