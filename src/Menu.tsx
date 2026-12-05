import { useState } from "react";
import { PER_YEAR_OPTIONS, type Picks, type Settings } from "./App";
import { FIRST_YEAR, LAST_YEAR, YEARS } from "./data";
import { YearGrid } from "./YearGrid";
import { ThemeToggle } from "./ThemeToggle";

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
      <div className="menu-top">
      <nav className="editions" aria-label="Co ratujesz">
        {EDITIONS.map((e) => (
          <button
            key={e.label}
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
      </div>

      <header className="poster">
        <p className="poster-kicker">
          Polskie przeboje {FIRST_YEAR}–{LAST_YEAR}
        </p>
        <h1 className="poster-title">
          Uratuj <span className="poster-red">jedną</span> piosenkę
        </h1>
        <p className="poster-lede">
          Z każdego roku ocalisz tylko jedną. Posłuchaj, wybierz, a reszta przepada.
        </p>
      </header>

      <div className="menu-actions">
        <button className="btn btn-primary" onClick={() => onStart(nextYear ?? FIRST_YEAR)}>
          {saved === 0 ? "Zaczynamy" : nextYear ? `Graj dalej od ${nextYear}` : "Zagraj jeszcze raz"}
        </button>
        <button className="btn" aria-expanded={choosingYear} onClick={() => setChoosingYear((v) => !v)}>
          Wybierz rok
        </button>
        <button className="btn" onClick={onSummary} disabled={saved === 0}>
          Moja kaseta <span className="btn-count">{saved}/{YEARS.length}</span>
        </button>
      </div>

      {choosingYear && <YearGrid picks={picks} onPick={onStart} />}

      <fieldset className="per-year">
        <legend>Piosenek na rok</legend>
        {PER_YEAR_OPTIONS.map((n) => (
          <label key={n} className="per-year-option">
            <input
              type="radio"
              name="per-year"
              checked={settings.perYear === n}
              onChange={() => setSettings({ ...settings, perYear: n })}
            />
            {n}
          </label>
        ))}
      </fieldset>

      <footer className="credits">
        <nav className="credits-links" aria-label="Informacje">
          <a href="#/jak-to-dziala">Jak to działa</a>
          <a href="#/prywatnosc">Prywatność</a>
        </nav>
        <p>Próbki i okładki: Apple Music. Pomysł: saveonegame.com.</p>
      </footer>
    </div>
  );
}
