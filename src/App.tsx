import { useLayoutEffect, useState } from "react";
import { YEARS } from "./data";
import { useStored } from "./storage";
import { usePlayer } from "./audio";
import { Menu } from "./Menu";
import { Game } from "./Game";
import { Summary } from "./Summary";

export type Picks = Record<number, string>;
export const PER_YEAR_OPTIONS = [10, 15] as const;
export type Settings = { perYear: (typeof PER_YEAR_OPTIONS)[number]; fast: boolean; volume: number };

type Screen = { name: "menu" } | { name: "game"; year: number } | { name: "summary" };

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

  // Every screen and issue opens at its masthead; this also runs inside the page-turn transition.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [screen]);

  const goTo = (next: Screen) => {
    player.stop();
    setScreen(next);
  };

  if (screen.name === "game") {
    const index = YEARS.indexOf(screen.year);
    return (
      <Game
        key={screen.year}
        year={screen.year}
        picks={picks}
        settings={settings}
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
        player={player}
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
      setSettings={setSettings}
      onStart={(year) => goTo({ name: "game", year })}
      onSummary={() => goTo({ name: "summary" })}
    />
  );
}
