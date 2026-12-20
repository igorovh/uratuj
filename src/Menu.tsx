import { useEffect, useRef, useState } from "react";
import { siKick, siTwitch } from "simple-icons";
import type { Picks, Settings } from "./App";
import { FIRST_YEAR, FULL_SIZE, LAST_YEAR, YEARS, findSong } from "./data";
import { SizeChoice } from "./SizeChoice";
import { YearGrid } from "./YearGrid";
import { ThemeToggle } from "./ThemeToggle";
import { Record } from "./Record";
import { ChatConnect } from "./ChatConnect";
import type { ChatControl } from "./useChat";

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
  chat: ChatControl;
  onStart: (year: number) => void;
  onSummary: () => void;
  /** Shown once the tape is full, or while a duel is under way. */
  onDuel?: () => void;
};

export function Menu({ picks, settings, theme, setSettings, chat, onStart, onSummary, onDuel }: Props) {
  const [choosingYear, setChoosingYear] = useState(false);
  const [withChat, setWithChat] = useState(false);
  const chatDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = chatDialog.current;
    if (withChat && !dialog?.open) dialog?.showModal();
    if (!withChat && dialog?.open) dialog.close();
  }, [withChat]);
  const saved = Object.keys(picks).length;
  const nextYear = YEARS.find((y) => !picks[y]);
  const startLabel = saved === 0 ? "Zaczynamy" : nextYear ? `Graj dalej od ${nextYear}` : "Zagraj jeszcze raz";
  // The tape card shows the latest saved covers, newest on top.
  const covers = YEARS.filter((y) => picks[y])
    .slice(-4)
    .map((y) => findSong(picks[y])?.art)
    .filter((art): art is string => Boolean(art));
  const sizeChoice = <SizeChoice value={settings.size} onChange={(size) => setSettings({ ...settings, size })} />;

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
            <button
              type="button"
              className={onDuel ? "btn" : "btn btn-primary"}
              onClick={() => onStart(nextYear ?? FIRST_YEAR)}
            >
              {startLabel}
            </button>
            <button
              type="button"
              className="btn"
              aria-expanded={choosingYear}
              onClick={() => setChoosingYear((v) => !v)}
            >
              Wybierz rok
            </button>
          </div>
          {sizeChoice}
          <button
            type="button"
            className="btn chat-toggle"
            aria-haspopup="dialog"
            onClick={() => setWithChat(true)}
          >
            {[siTwitch, siKick].map((icon) => (
              <svg key={icon.slug} className="chat-logo" viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon.path} />
              </svg>
            ))}
            {chat.session ? `Grasz z czatem: ${chat.session.name}` : "Graj z czatem Twitch lub Kick"}
          </button>
          {saved > 0 && (
            <section className="tape-card" aria-labelledby="tape-card-title">
              <ol className="tape-card-covers" aria-hidden="true">
                {covers.map((art, i) => (
                  <li key={i}>
                    <img src={art.replace("600x600", "120x120")} alt="" width={120} height={120} />
                  </li>
                ))}
              </ol>
              <div className="tape-card-text">
                <h2 className="tape-card-title" id="tape-card-title">
                  Moja kaseta
                </h2>
                <p className="tape-card-count">
                  {saved === YEARS.length ? `Komplet: ${saved} z ${YEARS.length} lat` : `${saved} z ${YEARS.length} lat`}
                </p>
              </div>
              <div className="tape-card-actions">
                {onDuel && (
                  <button type="button" className="btn btn-primary" onClick={onDuel}>
                    Pojedynek piosenek
                  </button>
                )}
                <button type="button" className={onDuel ? "btn btn-text" : "btn"} onClick={onSummary}>
                  Otwórz kasetę
                </button>
              </div>
            </section>
          )}
        </div>
        <Record year={nextYear ?? FIRST_YEAR} songs={settings.size ?? FULL_SIZE} />
      </main>

      <dialog
        ref={chatDialog}
        className="confirm chat-dialog"
        onClose={() => setWithChat(false)}
        aria-labelledby="chat-connect-title"
      >
        {withChat && (
          <ChatConnect
            chat={chat}
            startLabel={startLabel}
            sizeChoice={sizeChoice}
            onStart={() => onStart(nextYear ?? FIRST_YEAR)}
            onDuel={onDuel}
            onClose={() => setWithChat(false)}
          />
        )}
      </dialog>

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
