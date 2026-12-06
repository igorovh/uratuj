import { useEffect, useState } from "react";
import { siKick, siTwitch } from "simple-icons";
import { PLATFORM_NAMES, type ChatState, type Platform } from "./chat";
import type { ChatSession } from "./useChat";
import type { ChatRound, LastVote } from "./useChatRound";

const ICONS: Record<Platform, { path: string }> = { twitch: siTwitch, kick: siKick };

export const STATE_LABELS: Record<ChatState, string> = {
  connecting: "Łączę z czatem…",
  connected: "Połączono",
  reconnecting: "Brak połączenia, łączę ponownie…",
  error: "Nie udało się połączyć",
};

// Polish plural: 1 głos, 2–4 głosy, 5+ głosów (but 12–14 głosów).
export function votesLabel(n: number) {
  const tens = n % 100;
  const ones = n % 10;
  if (n === 1) return "1 głos";
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return `${n} głosy`;
  return `${n} głosów`;
}

export function ChatChannel({ chat }: { chat: ChatSession }) {
  return (
    <span className="chat-channel">
      <svg className="chat-logo" viewBox="0 0 24 24" aria-hidden="true">
        <path d={ICONS[chat.platform].path} />
      </svg>
      <span className="visually-hidden">{PLATFORM_NAMES[chat.platform]}:</span>
      <span className="chat-name">{chat.name}</span>
    </span>
  );
}

export function ChatStatus({ chat }: { chat: ChatSession }) {
  return (
    <span className="chat-state" data-state={chat.state} role="status">
      {chat.state === "error" && chat.error ? chat.error : STATE_LABELS[chat.state]}
    </span>
  );
}

const LAST_MS = 5000;
const RESULTS: Record<LastVote["result"], string> = {
  counted: "głos policzony",
  hidden: "ta piosenka jest jeszcze zakryta",
  range: "nie ma takiej piosenki",
  idle: "najpierw kliknij „Start głosowania”",
  closed: "głosowanie jest zakończone",
};

// Shows the latest number from chat for a few seconds, so the streamer sees whether it counted.
function useFreshVote(last: LastVote | null) {
  const [fresh, setFresh] = useState<LastVote | null>(null);
  useEffect(() => {
    if (!last) return;
    setFresh(last);
    const timer = setTimeout(() => setFresh(null), LAST_MS);
    return () => clearTimeout(timer);
  }, [last]);
  return fresh;
}

type Props = { chat: ChatSession; round: ChatRound; saved: boolean };

export function ChatBar({ chat, round, saved }: Props) {
  const fresh = useFreshVote(round.last);
  const status =
    round.status === "open"
      ? "Głosuj: wpisz na czacie numer piosenki"
      : round.status === "closed"
        ? "Głosowanie zakończone"
        : saved
          ? "Piosenka uratowana"
          : "Głosowanie nie trwa";
  const voting = fresh ? `${fresh.user}: ${fresh.number}, ${RESULTS[fresh.result]}` : status;

  return (
    <section className="chat-bar" aria-label="Czat">
      <div className="chat-bar-line">
        <ChatChannel chat={chat} />
        <ChatStatus chat={chat} />
        <button type="button" className="btn btn-text chat-leave" onClick={chat.disconnect}>
          Rozłącz
        </button>
      </div>
      <p
        className="chat-voting"
        data-open={round.status === "open"}
        data-result={fresh?.result}
        title={voting}
        aria-live="polite"
      >
        {voting}
      </p>
      <div className="chat-bar-line">
        {round.status === "open" ? (
          <button type="button" className="btn" onClick={round.stop}>
            Zakończ głosowanie
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={round.start}>
            {round.status === "closed" ? "Wznów głosowanie" : "Start głosowania"}
          </button>
        )}
        <p className="chat-count" title="Głosy w tym roku i łącznie w tej grze">
          <span className="num">{votesLabel(round.votes)}</span>, łącznie <span className="num">{chat.total}</span>
        </p>
      </div>
      <label className="switch" title="Włączone: czat może głosować od razu po wejściu w każdy rok">
        <input
          type="checkbox"
          role="switch"
          checked={chat.autoStart}
          onChange={(e) => chat.setAutoStart(e.target.checked)}
        />
        <span className="switch-track" aria-hidden="true" />
        Głosowanie rusza samo w każdym roku
      </label>
    </section>
  );
}
