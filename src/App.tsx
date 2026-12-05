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

export type Picks = Record<number, string>;
export const PER_YEAR_OPTIONS = [10, 15] as const;
export type Settings = {
  perYear: (typeof PER_YEAR_OPTIONS)[number];
  fast: boolean;
  volume: number;
  /** Missing means "follow the system setting". */
  theme?: "light" | "dark";
};

type Screen = { name: "menu" } | { name: "game"; year: number } | { name: "summary" };

const INFO_ROUTES: Record<string, InfoTopic> = { "#/prywatnosc": "privacy", "#/jak-to-dziala": "about" };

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
  const [stored, setSettings] = useStored<Settings>("uratuj.settings", {
    perYear: 10,
    fast: false,
    volume: 0.7,
  });
  // Older saves may hold the removed 5-song mode.
  const settings: Settings = PER_YEAR_OPTIONS.includes(stored.perYear) ? stored : { ...stored, perYear: 10 };
  const player = usePlayer(settings.volume);
  const theme = useTheme(settings.theme);
  const stats = useVotes(picks);
  const topic = useHashTopic();

  const goTo = (next: Screen) => {
    player.stop();
    setScreen(next);
  };

  if (topic) {
    // Clearing the hash instead of history.back() keeps visitors who opened the page from a link on the site.
    return <InfoPage topic={topic} onBack={() => (location.hash = "")} />;
  }

  if (screen.name === "game") {
    const index = YEARS.indexOf(screen.year);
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
        onPick={(id) => setPicks((p) => ({ ...p, [screen.year]: id }))}
        onPrev={index > 0 ? () => goTo({ name: "game", year: YEARS[index - 1] }) : undefined}
        onNext={() =>
          goTo(index < YEARS.length - 1 ? { name: "game", year: YEARS[index + 1] } : { name: "summary" })
        }
        onJump={(year) => goTo({ name: "game", year })}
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
      onStart={(year) => goTo({ name: "game", year })}
      onSummary={() => goTo({ name: "summary" })}
    />
  );
}
