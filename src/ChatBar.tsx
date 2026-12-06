import { siKick, siTwitch } from "simple-icons";
import { PLATFORM_NAMES, type ChatState, type Platform } from "./chat";
import type { ChatSession, VoteStart } from "./useChat";
import type { ChatRound } from "./useChatRound";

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

/** `compact` shows a working connection as just the dot, and spells out only problems. */
export function ChatStatus({ chat, compact }: { chat: ChatSession; compact?: boolean }) {
  const label = chat.state === "error" && chat.error ? chat.error : STATE_LABELS[chat.state];
  const quiet = compact && chat.state === "connected";
  return (
    <span className="chat-state" data-state={chat.state} role="status" title={quiet ? label : undefined}>
      <span className={quiet ? "visually-hidden" : undefined}>{label}</span>
    </span>
  );
}

const VOTE_STARTS: { id: VoteStart; label: string; short: string }[] = [
  { id: "now", label: "Od razu", short: "od razu" },
  { id: "revealed", label: "Po odkryciu wszystkich piosenek", short: "po odkryciu" },
];

/** When each year's vote opens on its own; `short` fits the in-game strip. */
export function VoteStartChoice(props: { value: VoteStart; onChange: (v: VoteStart) => void; short?: boolean }) {
  return (
    <div className="chat-choice" role="group" aria-label="Start głosowania">
      <span className="chat-choice-label">{props.short ? "Start:" : "Start głosowania"}</span>
      <div className="chat-choice-options">
        {VOTE_STARTS.map((o) => (
          <button
            key={o.id}
            type="button"
            className="chat-platform"
            aria-pressed={props.value === o.id}
            title={props.short ? `Start głosowania: ${o.label.toLowerCase()}` : undefined}
            onClick={() => props.onChange(o.id)}
          >
            {props.short ? o.short : o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

type Props = { chat: ChatSession; round: ChatRound; saved: boolean };

export function ChatBar({ chat, round, saved }: Props) {
  const voting =
    round.status === "open"
      ? "Wpisz na czacie numer piosenki"
      : round.status === "closed"
        ? "Głosowanie zakończone"
        : saved
          ? "Piosenka uratowana"
          : chat.voteStart === "revealed"
            ? "Głosowanie ruszy po odkryciu wszystkich piosenek"
            : "Głosowanie nie trwa";

  return (
    <section className="chat-bar" aria-label="Czat">
      <span className="chat-who">
        <ChatChannel chat={chat} />
        <ChatStatus chat={chat} compact />
      </span>
      <p className="chat-voting" data-open={round.status === "open"} title={voting}>
        {voting}
      </p>
      <p className="chat-count" title="Głosy w tym roku i łącznie w tej grze">
        <span className="num">{votesLabel(round.votes)}</span>, łącznie <span className="num">{chat.total}</span>
      </p>
      <div className="chat-actions">
        <VoteStartChoice value={chat.voteStart} onChange={chat.setVoteStart} short />
        {round.status === "open" ? (
          <button type="button" className="btn" onClick={round.stop}>
            Zakończ głosowanie
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={round.start}>
            {round.status === "closed" ? "Wznów głosowanie" : "Start głosowania"}
          </button>
        )}
        <button type="button" className="btn" onClick={chat.disconnect}>
          Rozłącz
        </button>
      </div>
    </section>
  );
}
