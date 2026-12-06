export type Platform = "twitch" | "kick";
export type ChatState = "connecting" | "connected" | "reconnecting" | "error";
export type ChatMessage = { userId: string; user: string; text: string };

type Handlers = {
  onState: (state: ChatState, error?: string) => void;
  onMessage: (message: ChatMessage) => void;
  /** Kick reports the channel's display name once it is found. */
  onName?: (name: string) => void;
};

export const PLATFORM_NAMES: Record<Platform, string> = { twitch: "Twitch", kick: "Kick" };

const CHANNEL_PATTERNS: Record<Platform, RegExp> = {
  twitch: /^[a-z0-9_]{3,25}$/,
  kick: /^[a-z0-9_-]{2,25}$/,
};

/** Accepts a bare name, "@name" or a pasted channel link; null when it can't be a channel. */
export function parseChannel(platform: Platform, input: string): string | null {
  const name = input
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^(www\.)?(twitch\.tv|kick\.com)\//, "")
    .replace(/^[@#]/, "")
    .split(/[/?#]/)[0]
    .toLowerCase();
  return CHANNEL_PATTERNS[platform].test(name) ? name : null;
}

/** The song number a chat message votes for, or null when the message is not just a number. */
export function parseVote(text: string): number | null {
  // Chat tools such as 7TV append invisible characters, so only visible ones are kept.
  const visible = text.replace(/[^\p{L}\p{N}\p{P}\p{S}\s]|[\u115F\u1160\u2800\u3164\uFFA0]/gu, "").trim();
  const match = visible.match(/^#?(\d{1,3})[.!)]*$/);
  return match ? Number(match[1]) : null;
}

const RETRY_MS = [1000, 2000, 5000, 10000, 20000];
const PING_MS = 60_000;
const PUSHER_PING = JSON.stringify({ event: "pusher:ping", data: {} });

/** Keeps a chat connection alive until the returned function is called. */
export function connectChat(platform: Platform, channel: string, handlers: Handlers): () => void {
  let socket: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const scheduleRetry = () => {
    if (closed) return;
    handlers.onState("reconnecting");
    retry = setTimeout(open, RETRY_MS[Math.min(attempt++, RETRY_MS.length - 1)]);
  };

  const open = async () => {
    if (closed) return;
    handlers.onState(attempt === 0 ? "connecting" : "reconnecting");
    try {
      const onJoined = () => (attempt = 0);
      socket = platform === "twitch" ? openTwitch(channel, handlers, onJoined) : await openKick(channel, handlers, onJoined);
    } catch (error) {
      if (error instanceof ChannelError) {
        closed = true;
        handlers.onState("error", error.message);
      } else {
        scheduleRetry();
      }
      return;
    }
    if (closed) return socket.close();
    const ws = socket;
    let lastSeen = Date.now();
    ws.addEventListener("message", () => (lastSeen = Date.now()));
    // A dropped network often never fires "close", so ping and give up on a silent socket.
    const keepAlive = setInterval(() => {
      if (Date.now() - lastSeen > 2.5 * PING_MS) ws.close();
      else if (ws.readyState === WebSocket.OPEN) ws.send(platform === "twitch" ? "PING :uratuj" : PUSHER_PING);
    }, PING_MS);
    ws.addEventListener("close", () => {
      clearInterval(keepAlive);
      socket = null;
      scheduleRetry();
    });
  };

  open();
  return () => {
    closed = true;
    clearTimeout(retry);
    socket?.close();
  };
}

class ChannelError extends Error {}

// Anonymous read-only IRC: Twitch lets any "justinfan" nick join a channel without a token.
function openTwitch(channel: string, handlers: Handlers, onJoined: () => void) {
  const ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443");
  ws.addEventListener("open", () => {
    ws.send("CAP REQ :twitch.tv/tags");
    ws.send("PASS SCHMOOPIIE");
    ws.send(`NICK justinfan${Math.floor(10000 + Math.random() * 80000)}`);
    ws.send(`JOIN #${channel}`);
  });
  ws.addEventListener("message", (event) => {
    for (const line of String(event.data).split("\r\n")) {
      if (!line) continue;
      if (line.startsWith("PING")) {
        ws.send(line.replace("PING", "PONG"));
        continue;
      }
      const message = parseIrc(line);
      if (!message) continue;
      if (message.command === "JOIN" || message.command === "366") {
        onJoined();
        handlers.onState("connected");
      } else if (message.command === "PRIVMSG") {
        const user = message.tags["display-name"] || message.nick;
        handlers.onMessage({ userId: message.tags["user-id"] || message.nick, user, text: message.text });
      } else if (message.command === "RECONNECT") {
        ws.close();
      } else if (message.command === "NOTICE" && /suspended|does not exist|banned/i.test(message.text)) {
        handlers.onState("error", "Ten kanał jest niedostępny.");
      }
    }
  });
  return ws;
}

function parseIrc(line: string) {
  const match = line.match(/^(?:@(\S+) )?(?::(\S+) )?(\S+)(?: [^:]\S*)*(?: :(.*))?$/);
  if (!match) return null;
  const tags: Record<string, string> = {};
  for (const pair of match[1]?.split(";") ?? []) {
    const eq = pair.indexOf("=");
    tags[pair.slice(0, eq)] = pair.slice(eq + 1);
  }
  return { tags, nick: match[2]?.split("!")[0] ?? "", command: match[3], text: match[4] ?? "" };
}

type KickChannel = { name: string; chatroomId: number; key: string; cluster: string };

async function openKick(channel: string, handlers: Handlers, onJoined: () => void) {
  const res = await fetch(`${import.meta.env.BASE_URL}api/kick/channel/${channel}`);
  if (res.status === 404) throw new ChannelError("Nie ma takiego kanału na Kicku.");
  if (!res.ok) throw new Error(`kick ${res.status}`);
  const info = (await res.json()) as KickChannel;
  handlers.onName?.(info.name);

  const ws = new WebSocket(
    `wss://ws-${info.cluster}.pusher.com/app/${info.key}?protocol=7&client=js&version=8.4.0&flash=false`,
  );
  ws.addEventListener("message", (event) => {
    const frame = JSON.parse(String(event.data)) as { event: string; data?: unknown };
    // Pusher wraps each payload as a JSON string inside the JSON frame.
    const data = typeof frame.data === "string" ? JSON.parse(frame.data) : frame.data;
    if (frame.event === "pusher:connection_established") {
      ws.send(JSON.stringify({ event: "pusher:subscribe", data: { auth: "", channel: `chatrooms.${info.chatroomId}.v2` } }));
    } else if (frame.event === "pusher_internal:subscription_succeeded") {
      onJoined();
      handlers.onState("connected");
    } else if (frame.event === "pusher:ping") {
      ws.send(JSON.stringify({ event: "pusher:pong", data: {} }));
    } else if (frame.event === "pusher:error") {
      ws.close();
    } else if (frame.event === "App\\Events\\ChatMessageEvent") {
      const { content, sender } = data as { content: string; sender: { id: number; username: string } };
      handlers.onMessage({ userId: String(sender.id), user: sender.username, text: content });
    }
  });
  return ws;
}
