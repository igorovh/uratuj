import { PER_YEAR_OPTIONS, type Picks, type Settings } from "./App";
import { Kiosk } from "./Archive";
import { FIRST_YEAR, LAST_YEAR, YEARS } from "./data";
import { PAPER_NAME, datelineFor } from "./paper";

const EDITIONS = [
  { label: "Piosenki", ready: true },
  { label: "Filmy", ready: false },
  { label: "Seriale", ready: false },
  { label: "Gry", ready: false },
];

type Props = {
  picks: Picks;
  settings: Settings;
  setSettings: (s: Settings) => void;
  onStart: (year: number) => void;
  onSummary: () => void;
};

export function Menu({ picks, settings, setSettings, onStart, onSummary }: Props) {
  const saved = Object.keys(picks).length;
  const nextYear = YEARS.find((y) => !picks[y]);
  const today = datelineFor(new Date().getFullYear());

  return (
    <div className="page menu">
      <p className="dateline">
        <span>{today.date}</span>
        <span>Wydanie specjalne</span>
        <span>Cena: jedna piosenka</span>
      </p>

      <header className="masthead">
        <p className="ear">
          Polskie przeboje
          <strong>
            {FIRST_YEAR}–{LAST_YEAR}
          </strong>
        </p>
        <p className="masthead-title">{PAPER_NAME}</p>
        <p className="ear">
          Uratowane
          <strong>
            {saved} z {YEARS.length}
          </strong>
        </p>
      </header>

      <nav className="rubrics" aria-label="Co ratujesz">
        {EDITIONS.map((e) => (
          <button
            key={e.label}
            className="rubric-tab"
            aria-pressed={e.ready}
            disabled={!e.ready}
            title={e.ready ? undefined : "Wkrótce"}
          >
            {e.label}
            {!e.ready && <span className="rubric-soon">wkrótce</span>}
          </button>
        ))}
      </nav>

      <section className="front">
        <p className="kicker">Z ostatniej chwili</p>
        <h1 className="headline">Uratuj jedną piosenkę</h1>
        <div className="front-cols">
          <p className="lede">
            Z każdego roku ocalisz tylko jedną. Posłuchaj, wybierz, a reszta przepada. Redakcja odsłania
            piosenki po kolei, co sześć sekund. Spacja zatrzymuje, strzałki zmieniają rok.
          </p>
          <div className="front-actions">
            <button className="btn btn-primary" onClick={() => onStart(nextYear ?? FIRST_YEAR)}>
              {saved === 0 ? "Zaczynamy" : nextYear ? `Graj dalej od ${nextYear}` : "Zagraj jeszcze raz"}
            </button>
            <button className="btn" onClick={onSummary} disabled={saved === 0}>
              Moja kaseta <span className="btn-count">{saved}/{YEARS.length}</span>
            </button>
          </div>
          <fieldset className="classified">
            <legend>Piosenek na rok</legend>
            <span className="classified-label" aria-hidden="true">
              Ogłoszenie drobne
            </span>
            <div className="classified-options">
              {PER_YEAR_OPTIONS.map((n) => (
                <label key={n} className="per-year-option">
                  <input
                    type="radio"
                    name="per-year"
                    checked={settings.perYear === n}
                    onChange={() => setSettings({ ...settings, perYear: n })}
                  />
                  {n} piosenek
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <Kiosk picks={picks} focusYear={nextYear ?? LAST_YEAR} onPick={onStart} />

      <footer className="colophon">
        <strong>Stopka redakcyjna.</strong> Próbki i okładki: Apple Music. Pomysł: saveonegame.com.
      </footer>
    </div>
  );
}
