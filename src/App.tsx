import { useEffect, useState } from "react";
import { YEARS } from "./data";
import { useStored } from "./storage";
import { usePlayer } from "./audio";
import { useVotes } from "./votes";
import { Menu } from "./Menu";
import { Game } from "./Game";
import { Summary } from "./Summary";
import { InfoPage, type InfoTopic } from "./InfoPage";
import { useTheme } from "./ThemeToggle";
import { decodePicks } from "./share";
import { useChat } from "./useChat";

export type Picks = Record<number, string>;
export type Settings = {
  fast: boolean;
  volume: number;
  /** Missing means "follow the system setting". */
  theme?: "light" | "dark";
  /** Missing means YouTube, with the Apple preview as the fallback. */
  source?: "youtube" | "apple";
};

type Screen = { name: "menu" } | { name: "game"; year: number } | { name: "summary" };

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
  const [settings, setSettings] = useStored<Settings>("uratuj.settings", {
    fast: false,
    volume: 0.7,
  });
  const player = usePlayer(settings.volume, settings.source ?? "youtube");
  const theme = useTheme(settings.theme);
  const { stats, adopt } = useVotes(picks);
  const topic = useHashTopic();
  const chat = useChat();
  // A shared tape lives only in the URL and never touches the visitor's own picks.
  const [shared, setShared] = useState(() => decodePicks(location.pathname.match(/^\/k\/([^/]+)$/)?.[1] ?? ""));

  const goTo = (next: Screen) => {
    player.stop();
    setScreen(next);
  };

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
    const index = YEARS.indexOf(screen.year);
    const nextScreen: Screen =
      index < YEARS.length - 1 ? { name: "game", year: YEARS[index + 1] } : { name: "summary" };
    return (
      <Game
        key={screen.year}
        year={screen.year}
        picks={picks}
        stats={stats?.[screen.year]}
        settings={settings}
        theme={theme}
        setSettings={setSettings}
        player={player}
        chat={chat.session}
        onPick={(id) => setPicks((p) => ({ ...p, [screen.year]: id }))}
        onPrev={index > 0 ? () => goTo({ name: "game", year: YEARS[index - 1] }) : undefined}
        onNext={() => goTo(nextScreen)}
        onJump={(year) => goTo({ name: "game", year })}
        onSummary={() => goTo({ name: "summary" })}
        onExit={() => goTo({ name: "menu" })}
      />
    );
  }

  if (screen.name === "summary") {
    return (
      <Summary
        picks={picks}
        stats={stats}
        player={player}
        volume={settings.volume}
        onVolume={(volume) => setSettings({ ...settings, volume })}
        onRestart={() => {
          setPicks({});
          goTo({ name: "game", year: YEARS[0] });
        }}
        onJump={(year) => goTo({ name: "game", year })}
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
    />
  );
}
