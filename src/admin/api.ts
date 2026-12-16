export type SongRef = { id: string; year: number; title: string; artist: string };
export type RankedSong = SongRef & { n: number; share: number };

export type AdminStats = {
  generatedAt: number;
  finishedYears: number;
  players: { total: number; active24h: number; active7d: number; new24h: number; new7d: number; finished: number };
  votes: { total: number; last24h: number; bySize: { size: number; n: number }[] };
  daily: { day: string; newPlayers: number; votes: number }[];
  yearsPerPlayer: number[];
  perYear: { year: number; votes: number; voted: number; songs: number; top: RankedSong[]; leaderShare: number }[];
  topSongs: RankedSong[];
  unvoted: SongRef[];
  orphans: { song: string; year: number; n: number; reason: "missing" | "moved" | "hidden"; title?: string; artist?: string }[];
  chat: {
    latest: ChatConnect[];
    channels: (ChatConnect & { n: number; first: number })[];
  };
};

export type ChatConnect = { platform: "twitch" | "kick"; channel: string; at: number };

const KEY = "uratuj.admin";
export const savedToken = () => sessionStorage.getItem(KEY);
export const forgetToken = () => sessionStorage.removeItem(KEY);

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

async function call<T>(path: string, token?: string | null, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new ApiError(res.status);
  return res.json() as Promise<T>;
}

export const fetchStats = (token: string) => call<AdminStats>("/api/admin/stats", token);
export const logout = (token: string) => call("/api/admin/logout", token, {}).catch(() => {});

const b64 = (bytes: ArrayBuffer) => {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64 = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

function keep(token: string) {
  sessionStorage.setItem(KEY, token);
  return token;
}

/** Signs in with a passkey already on this device or a phone nearby. */
export async function signIn() {
  const options = await call<{ challenge: string; rpId: string }>("/api/admin/login/options", null, {});
  const cred = (await navigator.credentials.get({
    publicKey: { challenge: unb64(options.challenge), rpId: options.rpId, userVerification: "required", timeout: 120_000 },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("cancelled");
  const res = cred.response as AuthenticatorAssertionResponse;
  const { token } = await call<{ token: string }>("/api/admin/login", null, {
    id: b64(cred.rawId),
    clientDataJSON: b64(res.clientDataJSON),
    authenticatorData: b64(res.authenticatorData),
    signature: b64(res.signature),
  });
  return keep(token);
}

/** Adds a passkey; `auth` is the setup token for the first one, or the current session for more. */
export async function addPasskey(auth: string) {
  const options = await call<{ challenge: string; rpId: string; userId: string; exclude: string[] }>(
    "/api/admin/register/options",
    auth,
    {},
  );
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: unb64(options.challenge),
      rp: { id: options.rpId, name: "Uratuj jedną piosenkę: panel" },
      user: { id: unb64(options.userId), name: "admin", displayName: "Admin uratuj" },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      excludeCredentials: options.exclude.map((id) => ({ type: "public-key", id: unb64(id) })),
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
      attestation: "none",
      timeout: 120_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("cancelled");
  const res = cred.response as AuthenticatorAttestationResponse;
  const publicKey = res.getPublicKey();
  if (!publicKey) throw new Error("unsupported");
  const { token } = await call<{ token: string }>("/api/admin/register", auth, {
    id: b64(cred.rawId),
    publicKey: b64(publicKey),
    alg: res.getPublicKeyAlgorithm(),
    clientDataJSON: b64(res.clientDataJSON),
    authenticatorData: b64(res.getAuthenticatorData()),
  });
  return keep(token);
}
