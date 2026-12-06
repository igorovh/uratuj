import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type ChatMessage, type ChatState, type Platform, connectChat } from "./chat";
import { useStored } from "./storage";

/** When each year's vote opens on its own; the streamer can always start it by hand. */
export type VoteStart = "now" | "revealed";
export type ChatPrefs = { platform: Platform; channel: string; voteStart?: VoteStart };

export type ChatSession = {
  platform: Platform;
  channel: string;
  name: string;
  state: ChatState;
  error?: string;
  /** The first message after connecting, which proves the chat reaches the game. */
  firstMessage: ChatMessage | null;
  voteStart: VoteStart;
  setVoteStart: (when: VoteStart) => void;
  subscribe: (listener: (message: ChatMessage) => void) => () => void;
  /** Votes counted in each round so far; their sum is the session total. */
  total: number;
  reportRound: (round: number, votes: number) => void;
  disconnect: () => void;
};

export type ChatControl = ReturnType<typeof useChat>;

/** Tells the server which channel played, so the owner sees who streams the game. */
function logConnect(platform: Platform, channel: string) {
  fetch(`${import.meta.env.BASE_URL}api/chat/connect`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ platform, channel }),
  }).catch(() => {});
}

export function useChat() {
  const [prefs, setPrefs] = useStored<ChatPrefs>("uratuj.chat", { platform: "twitch", channel: "", voteStart: "revealed" });
  const [target, setTarget] = useState<{ platform: Platform; channel: string } | null>(null);
  const [state, setState] = useState<{ state: ChatState; error?: string }>({ state: "connecting" });
  const [name, setName] = useState("");
  const [firstMessage, setFirstMessage] = useState<ChatMessage | null>(null);
  const [rounds, setRounds] = useState<Record<number, number>>({});
  const listeners = useRef(new Set<(message: ChatMessage) => void>());

  useEffect(() => {
    if (!target) return;
    setState({ state: "connecting" });
    setName(target.channel);
    setFirstMessage(null);
    setRounds({});
    let logged = false;
    return connectChat(target.platform, target.channel, {
      onState: (next, error) => {
        setState({ state: next, error });
        if (next === "connected" && !logged) {
          logged = true;
          logConnect(target.platform, target.channel);
        }
      },
      onName: setName,
      onMessage: (message) => {
        setFirstMessage((first) => first ?? message);
        for (const listener of listeners.current) listener(message);
      },
    });
  }, [target]);

  const connect = useCallback(
    (platform: Platform, channel: string) => {
      setPrefs((p) => ({ ...p, platform, channel }));
      setTarget({ platform, channel });
    },
    [setPrefs],
  );

  const subscribe = useCallback((listener: (message: ChatMessage) => void) => {
    listeners.current.add(listener);
    return () => void listeners.current.delete(listener);
  }, []);

  const reportRound = useCallback(
    (round: number, votes: number) => setRounds((r) => (r[round] === votes ? r : { ...r, [round]: votes })),
    [],
  );

  const session = useMemo<ChatSession | null>(
    () =>
      target && {
        ...target,
        name,
        ...state,
        firstMessage,
        voteStart: prefs.voteStart ?? "revealed",
        setVoteStart: (voteStart) => setPrefs((p) => ({ ...p, voteStart })),
        subscribe,
        total: Object.values(rounds).reduce((a, b) => a + b, 0),
        reportRound,
        disconnect: () => setTarget(null),
      },
    [target, name, state, firstMessage, prefs.voteStart, setPrefs, subscribe, rounds, reportRound],
  );

  return { session, prefs, setPrefs, connect };
}
