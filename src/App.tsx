import { useEffect, useState } from "react";
import { FULL_SIZE, type Size, YEARS } from "./data";
import { useStored } from "./storage";
import { usePlayer } from "./audio";
import { type PickSizes, useVotes } from "./votes";
import { Menu } from "./Menu";
import { Game } from "./Game";
import { Summary } from "./Summary";
import { InfoPage, type InfoTopic } from "./InfoPage";
import { useTheme } from "./ThemeToggle";
import { decodePicks } from "./share";
import { useChat } from "./useChat";
import { Curate } from "./Curate";
import { Duel, DuelIntro } from "./Duel";
import { type DuelSave, newDuel, sameEntrants } from "./knockout";

export type Picks = Record<number, string>;
export type Settings = {
  fast: boolean;
  volume: number;
  /** Missing means "follow the system setting". */
  theme?: "light" | "dark";
  /** Missing means YouTube, with the Apple preview as the fallback. */
  source?: "youtube" | "apple";
  /** Songs per year; missing means all of them. */
  size?: Size;
};

type Screen =
  | { name: "menu" }
  | { name: "game"; year: number; previousYear?: number }
  | { name: "summary" }
  | { name: "duel-intro" }
  | { name: "duel" };

const INFO_ROUTES: Record<string, InfoTopic> = {
  "#/prywatnosc": "privacy",
  "#/jak-to-dziala": "about",
  "#/regulamin": "terms",
};

function useHashTopic() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return INFO_ROUTES[hash];
}

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "menu" });
  const [picks, setPicks] = useStored<Picks>("uratuj.picks", {});
  const [sizes, setSizes] = useStored<PickSizes>("uratuj.sizes", {});
  const [savedDuel, setDuel] = useStored<DuelSave | null>("uratuj.duel", null);
  // The duel is offered once after the last year; later it is a button on the tape and in the menu.
  const [duelOffered, setDuelOffered] = useStored("uratuj.duelOffered", false);
  const tape = YEARS.flatMap((y) => (picks[y] ? [picks[y]] : []));
  // A duel belongs to the tape it started from; changing a pick starts a new one.
  const duel = sameEntrants(savedDuel, tape) ? savedDuel : null;
  const startDuel = () => {
    setDuel(newDuel(tape));
    goTo({ name: "duel" });
  };
  const openDuel = () => (duel ? goTo({ name: "duel" }) : startDuel());
  const [settings, setSettings] = useStored<Settings>("uratuj.settings", {
    fast: false,
    volume: 0.7,
  });
  const player = usePlayer(settings.volume, settings.source ?? "youtube");
  const theme = useTheme(settings.theme);
  const { stats, ranking, loading, adopt, restart } = useVotes(picks, sizes);
  const topic = useHashTopic();
  const chat = useChat();
  // A shared tape lives only in the URL and never touches the visitor's own picks.
  const [shared, setShared] = useState(() => decodePicks(location.pathname.match(/^\/k\/([^/]+)$/)?.[1] ?? ""));

  const goTo = (next: Screen) => {
    player.stop();
    setScreen(next);
  };

  if (import.meta.env.DEV && new URLSearchParams(location.search).has("roboczy")) {
    return (
      <Curate
        settings={settings}
        theme={theme}
        setSettings={setSettings}
        player={player}
        onExit={() => {
          player.stop();
          location.href = location.pathname;
        }}
      />
    );
  }

  if (topic) {
    // Clearing the hash instead of history.back() keeps visitors who opened the page from a link on the site.
    return <InfoPage topic={topic} onBack={() => (location.hash = "")} />;
  }

  if (shared) {
    const leave = () => {
      player.stop();
      history.replaceState(null, "", "/");
      setShared(null);
    };
    const importShared = () => {
      const own = Object.keys(picks).length;
      const fromTape = Object.keys(shared).length;
      const question =
        own > 0
          ? `Masz już ${own} wyborów na tym urządzeniu. Zastąpić je wyborami z kasety (${fromTape})?`
          : `Na tym urządzeniu nie masz jeszcze wyborów. Zapisać wybory z kasety (${fromTape}) jako swoje?`;
      if (!confirm(question)) return;
      adopt(shared);
      setPicks(shared);
      setSizes({});
      setDuel(null);
      player.stop();
      history.replaceState(null, "", "/");
      setShared(null);
      setScreen({ name: "summary" });
    };
    return (
      <Summary
        shared
        picks={shared}
        stats={stats}
        player={player}
        volume={settings.volume}
        onVolume={(volume) => setSettings({ ...settings, volume })}
        onOwn={leave}
        onImport={importShared}
        onExit={leave}
      />
    );
  }

  if (screen.name === "game") {
    // Chat votes and reveals refer to row numbers. Mount a short round only once its list is fixed.
    const short = (settings.size ?? FULL_SIZE) < FULL_SIZE;
    if (short && loading) {
      return (
        <div className="page">
          <header className="topbar">
            <button type="button" className="btn btn-text" onClick={() => goTo({ name: "menu" })}>
              Menu
            </button>
          </header>
          <p className="status" role="status">
            Wczytuję ranking piosenek…
          </p>
        </div>
      );
    }
    return (
      <Game
        key={screen.year}
        year={screen.year}
        previousYear={screen.previousYear}
        picks={picks}
        ranking={short ? ranking : undefined}
        stats={stats}
        settings={settings}
        theme={theme}
        setSettings={setSettings}
        player={player}
        chat={chat.session}
        onPick={(id) => {
          // Saving the same song again in a shorter version doesn't weaken the vote it already has.
          if (picks[screen.year] === id) return;
          setPicks((p) => ({ ...p, [screen.year]: id }));
          setSizes((s) => ({ ...s, [screen.year]: settings.size ?? FULL_SIZE }));
        }}
        onJump={(year) => goTo({ name: "game", year, previousYear: screen.year })}
        // Finishing the last year offers the duel before the tape.
        onSummary={() => {
          const offer = tape.length >= 2 && !duelOffered;
          if (offer) setDuelOffered(true);
          goTo({ name: offer ? "duel-intro" : "summary" });
        }}
        onExit={() => goTo({ name: "menu" })}
      />
    );
  }

  const duelCommon = {
    player,
    settings,
    theme,
    setSettings,
    onTape: () => goTo({ name: "summary" }),
    onExit: () => goTo({ name: "menu" }),
  };

  if (screen.name === "duel-intro") {
    return <DuelIntro {...duelCommon} songs={tape} save={duel} onStart={startDuel} onResume={openDuel} />;
  }

  if (screen.name === "duel" && duel) {
    return <Duel {...duelCommon} chat={chat.session} save={duel} onChange={setDuel} onRestart={startDuel} />;
  }

  if (screen.name === "summary") {
    return (
      <Summary
        picks={picks}
        sizes={sizes}
        ranking={ranking}
        stats={stats}
        player={player}
        volume={settings.volume}
        onVolume={(volume) => setSettings({ ...settings, volume })}
        onRestart={() => {
          restart();
          setPicks({});
          setSizes({});
          setDuel(null);
          setDuelOffered(false);
          goTo({ name: "game", year: YEARS[0] });
        }}
        onJump={(year) => goTo({ name: "game", year })}
        onDuel={tape.length >= 2 ? () => goTo({ name: "duel-intro" }) : undefined}
        onExit={() => goTo({ name: "menu" })}
      />
    );
  }

  return (
    <Menu
      picks={picks}
      settings={settings}
      theme={theme}
      setSettings={setSettings}
      chat={chat}
      onStart={(year) => goTo({ name: "game", year })}
      onSummary={() => goTo({ name: "summary" })}
      onDuel={tape.length === YEARS.length || duel ? () => goTo({ name: "duel-intro" }) : undefined}
    />
  );
}
