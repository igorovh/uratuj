import { useState } from "react";
import { YEARS } from "./data";
import { useStored } from "./storage";
import { usePlayer } from "./audio";
import { Menu } from "./Menu";
import { Game } from "./Game";
import { Summary } from "./Summary";

export type Picks = Record<number, string>;
export type Settings = { perYear: 5 | 10; fast: boolean; volume: number };

type Screen = { name: "menu" } | { name: "game"; year: number } | { name: "summary" };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "menu" });
  const [picks, setPicks] = useStored<Picks>("uratuj.picks", {});
  const [settings, setSettings] = useStored<Settings>("uratuj.settings", {
    perYear: 10,
    fast: false,
    volume: 0.7,
  });
  const player = usePlayer(settings.volume);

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
