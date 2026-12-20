import { type FormEvent, type ReactNode, useState } from "react";
import { siKick, siTwitch } from "simple-icons";
import { PLATFORM_NAMES, type Platform, parseChannel } from "./chat";
import type { ChatControl } from "./useChat";
import { ChatChannel, ChatStatus, VoteStartChoice } from "./ChatBar";

const PLATFORMS: { id: Platform; icon: { path: string } }[] = [
  { id: "twitch", icon: siTwitch },
  { id: "kick", icon: siKick },
];
const ON_PLATFORM: Record<Platform, string> = { twitch: "na Twitchu", kick: "na Kicku" };

type Props = {
  chat: ChatControl;
  startLabel: string;
  sizeChoice: ReactNode;
  onStart: () => void;
  /** Offered next to the start once the tape is full. */
  onDuel?: () => void;
  onClose: () => void;
};

/** Picks the channel, connects, and waits for one chat message before the game starts. */
export function ChatConnect({ chat, startLabel, sizeChoice, onStart, onDuel, onClose }: Props) {
  const { session, prefs, setPrefs, connect } = chat;
  const [input, setInput] = useState(prefs.channel);
  const [invalid, setInvalid] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const channel = parseChannel(prefs.platform, input);
    setInvalid(!channel);
    if (channel) connect(prefs.platform, channel);
  };

  const autoStart = (
    <div className="chat-option">
      <VoteStartChoice value={prefs.voteStart ?? "revealed"} onChange={(voteStart) => setPrefs({ ...prefs, voteStart })} />
      <p className="chat-hint">
        Tak głosowanie ruszy samo w każdym roku. Przyciskiem „Start głosowania” możesz je też włączyć wcześniej.
      </p>
    </div>
  );

  const header = (
    <div className="chat-connect-head">
      <h2 className="chat-connect-title" id="chat-connect-title">
        Graj z czatem
      </h2>
      <button type="button" className="btn btn-text" onClick={onClose}>
        Zamknij
      </button>
    </div>
  );

  if (!session) {
    return (
      <form className="chat-connect" onSubmit={submit} noValidate>
        {header}
        <p className="chat-connect-lead">
          Widzowie głosują, pisząc na czacie numer piosenki z listy. Ty widzisz wyniki i decydujesz, którą uratować.
        </p>
        <div className="chat-platforms" role="group" aria-label="Platforma">
          {PLATFORMS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="chat-platform"
              aria-pressed={prefs.platform === p.id}
              onClick={() => setPrefs({ ...prefs, platform: p.id })}
            >
              <svg className="chat-logo" viewBox="0 0 24 24" aria-hidden="true">
                <path d={p.icon.path} />
              </svg>
              {PLATFORM_NAMES[p.id]}
            </button>
          ))}
        </div>
        <div className="chat-field">
          <label htmlFor="chat-channel">Nazwa kanału {ON_PLATFORM[prefs.platform]}</label>
          <div className="chat-field-row">
            <input
              id="chat-channel"
              className="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="np. igorovh"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={invalid}
              aria-describedby={invalid ? "chat-channel-error" : undefined}
            />
            <button type="submit" className="btn btn-primary">
              Połącz
            </button>
          </div>
          {invalid && (
            <p className="chat-error" id="chat-channel-error">
              Wpisz samą nazwę kanału albo wklej link do niego.
            </p>
          )}
        </div>
        {sizeChoice}
        {autoStart}
      </form>
    );
  }

  const tested = Boolean(session.firstMessage);
  return (
    <div className="chat-connect">
      {header}
      <p className="chat-connect-status">
        <ChatChannel chat={session} />
        <ChatStatus chat={session} />
      </p>
      {session.state === "error" ? (
        <p className="chat-connect-lead">Sprawdź nazwę kanału i spróbuj jeszcze raz.</p>
      ) : tested ? (
        <p className="chat-test" data-ok="true" role="status">
          Połączono, czat działa. Pierwsza wiadomość przyszła od <strong>{session.firstMessage!.user}</strong>. Kliknij „
          {startLabel}”{onDuel ? " albo „Pojedynek piosenek”" : ""}.
        </p>
      ) : (
        <p className="chat-test" role="status">
          Test połączenia: poproś czat, żeby ktoś napisał „1”. Gdy wiadomość dotrze, zobaczysz to tutaj.
        </p>
      )}
      {sizeChoice}
      {autoStart}
      <div className="actions">
        {session.state === "error" ? (
          <button type="button" className="btn btn-primary" onClick={session.disconnect}>
            Zmień kanał
          </button>
        ) : tested ? (
          <>
            <button type="button" className={onDuel ? "btn" : "btn btn-primary"} onClick={onStart}>
              {startLabel}
            </button>
            {onDuel && (
              <button type="button" className="btn btn-primary" onClick={onDuel}>
                Pojedynek piosenek
              </button>
            )}
          </>
        ) : (
          // Skipping the test only closes the dialog; the game starts from the menu.
          <button type="button" className="btn" onClick={onClose}>
            Pomiń test
          </button>
        )}
        {session.state !== "error" && (
          <button type="button" className="btn btn-text" onClick={session.disconnect}>
            Rozłącz
          </button>
        )}
      </div>
    </div>
  );
}
