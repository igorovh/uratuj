import { useState } from "react";
import type { Picks, Settings } from "./App";
import { FIRST_YEAR, LAST_YEAR, YEARS } from "./data";
import { YearGrid } from "./YearGrid";
import { ThemeToggle } from "./ThemeToggle";
import { Record } from "./Record";

const EDITIONS = [
  { label: "Piosenki", ready: true },
  { label: "Filmy", ready: false },
  { label: "Seriale", ready: false },
  { label: "Gry", ready: false },
];

type Props = {
  picks: Picks;
  settings: Settings;
  theme: "light" | "dark";
  setSettings: (s: Settings) => void;
  onStart: (year: number) => void;
  onSummary: () => void;
};

export function Menu({ picks, settings, theme, setSettings, onStart, onSummary }: Props) {
  const [choosingYear, setChoosingYear] = useState(false);
  const saved = Object.keys(picks).length;
  const nextYear = YEARS.find((y) => !picks[y]);

  return (
    <div className="page menu">
      <header className="topbar">
        <nav className="editions" aria-label="Co ratujesz">
          {EDITIONS.map((e) => (
            <button
              key={e.label}
              type="button"
              className="edition"
              aria-pressed={e.ready}
              disabled={!e.ready}
              title={e.ready ? undefined : "Wkrótce"}
            >
              {e.label}
              {!e.ready && <span className="edition-soon">wkrótce</span>}
            </button>
          ))}
        </nav>
        <ThemeToggle theme={theme} onChange={(t) => setSettings({ ...settings, theme: t })} />
      </header>

      <main className="cover">
        <div className="cover-text">
          <h1 className="cover-title">Uratuj jedną piosenkę</h1>
          <p className="standfirst">
            Polskie przeboje z lat {FIRST_YEAR} do {LAST_YEAR}. Z każdego roku ocalisz tylko jedną. Posłuchaj,
            wybierz, a reszta przepada.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={() => onStart(nextYear ?? FIRST_YEAR)}>
              {saved === 0 ? "Zaczynamy" : nextYear ? `Graj dalej od ${nextYear}` : "Zagraj jeszcze raz"}
            </button>
            <button
              type="button"
              className="btn"
              aria-expanded={choosingYear}
              onClick={() => setChoosingYear((v) => !v)}
            >
              Wybierz rok
            </button>
            <button type="button" className="btn btn-text" onClick={onSummary} disabled={saved === 0}>
              Moja kaseta <span className="btn-count">{saved} z {YEARS.length}</span>
            </button>
          </div>
        </div>
        <Record year={nextYear ?? FIRST_YEAR} />
      </main>

      {choosingYear && (
        <section className="year-picker" aria-label="Wybierz rok">
          <YearGrid picks={picks} onPick={onStart} />
        </section>
      )}

      <footer className="colophon">
        <p className="colophon-original">
          To polska wersja <a href="https://saveonegame.com">Save One Game</a>. W oryginale ratujesz gry, filmy, seriale i
          muzykę z całego świata. Zagraj też tam.
        </p>
        <div className="colophon-meta">
          <nav className="colophon-links" aria-label="Informacje">
            <a href="#/jak-to-dziala">Jak to działa</a>
            <a href="#/prywatnosc">Prywatność</a>
            <a href="#/regulamin">Regulamin</a>
          </nav>
          <p>Okładki i próbki: Apple Music.</p>
        </div>
      </footer>
    </div>
  );
}
