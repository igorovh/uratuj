import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, addPasskey, fetchStats, forgetToken, logout, savedToken, signIn, type AdminStats, type ChatConnect } from "./api";

const fmt = new Intl.NumberFormat("pl-PL");
const pct = (share: number) => `${Math.round(share * 100)}%`;

function explain(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 429) return "Za dużo prób. Spróbuj za 15 minut.";
    if (error.status === 409) return "Ten klucz jest już dodany.";
    if (error.status === 401) return "Odmowa dostępu.";
    return `Błąd serwera (${error.status}).`;
  }
  if (error instanceof DOMException && error.name === "NotAllowedError") return "Anulowano albo nie znaleziono klucza.";
  if (error instanceof DOMException && error.name === "InvalidStateError") return "Ten klucz jest już dodany.";
  return "Nie udało się. Sprawdź, czy przeglądarka obsługuje klucze dostępu.";
}

export function Admin() {
  const [token, setToken] = useState(savedToken);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async (t: string) => {
    setBusy(true);
    try {
      setStats(await fetchStats(t));
      setError("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        forgetToken();
        setToken(null);
        setStats(null);
      }
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (token) load(token);
  }, [token, load]);

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setError("");
    try {
      setToken(await action());
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  };

  if (!token) return <Login busy={busy} error={error} onSignIn={() => run(signIn)} onSetup={(code) => run(() => addPasskey(code))} />;

  return (
    <div className="page admin">
      <header className="topbar">
        <span className="edition">Uratuj jedną piosenkę: statystyki</span>
        <div className="topbar-end admin-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => load(token)}>
            Odśwież
          </button>
          <button
            type="button"
            className="link-btn"
            disabled={busy}
            onClick={async () => {
              setNotice("");
              try {
                await addPasskey(token);
                setNotice("Dodano nowy klucz dostępu.");
              } catch (e) {
                setError(explain(e));
              }
            }}
          >
            Dodaj klucz
          </button>
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              logout(token);
              forgetToken();
              setToken(null);
              setStats(null);
            }}
          >
            Wyloguj
          </button>
        </div>
      </header>
      {(error || notice) && (
        <p className="admin-msg" role="status" data-error={!!error}>
          {error || notice}
        </p>
      )}
      {stats ? <Dashboard stats={stats} /> : <p className="admin-msg">Wczytuję…</p>}
    </div>
  );
}

type LoginProps = { busy: boolean; error: string; onSignIn: () => void; onSetup: (code: string) => void };

function Login({ busy, error, onSignIn, onSetup }: LoginProps) {
  const [code, setCode] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) onSetup(code.trim());
  };
  return (
    <div className="page admin admin-login">
      <header className="topbar">
        <span className="edition">Uratuj jedną piosenkę: statystyki</span>
      </header>
      <section className="admin-login-box">
        <h1>Panel właściciela</h1>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={onSignIn}>
          Zaloguj kluczem dostępu
        </button>
        {error && (
          <p className="admin-msg" role="alert" data-error="true">
            {error}
          </p>
        )}
        <details className="admin-setup">
          <summary>Pierwsze uruchomienie</summary>
          <form onSubmit={submit}>
            <label htmlFor="setup-code">Kod z ADMIN_TOKEN</label>
            <input
              id="setup-code"
              type="password"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <button type="submit" className="btn" disabled={busy || !code.trim()}>
              Dodaj pierwszy klucz
            </button>
            <p className="admin-note">Kod działa tylko, dopóki nie ma żadnego klucza.</p>
          </form>
        </details>
      </section>
    </div>
  );
}

function Dashboard({ stats }: { stats: AdminStats }) {
  const { players, votes } = stats;
  const counted = stats.perYear.filter((y) => y.votes >= 10);
  const ranked = [...(counted.length ? counted : stats.perYear.filter((y) => y.votes))].sort(
    (a, b) => b.leaderShare - a.leaderShare,
  );
  const histogram = stats.yearsPerPlayer.slice(1).map((n, i) => ({ label: String(i + 1), value: n }));

  return (
    <main className="admin-body">
      <p className="admin-note">
        Stan na {new Date(stats.generatedAt).toLocaleString("pl-PL")}. Serwer przelicza dane najwyżej co 30 s.
      </p>

      <dl className="admin-kpis">
        <Kpi label="Gracze" value={players.total} />
        <Kpi label="Aktywni 24 h" value={players.active24h} />
        <Kpi label="Aktywni 7 dni" value={players.active7d} />
        <Kpi label="Nowi 24 h" value={players.new24h} />
        <Kpi label="Nowi 7 dni" value={players.new7d} />
        <Kpi label={`Doszli do końca (≥${stats.finishedYears} lat)`} value={players.finished} />
        <Kpi label="Głosy" value={votes.total} />
        <Kpi label="Głosy 24 h" value={votes.last24h} />
        {votes.bySize.map((v) => (
          <Kpi key={v.size} label={`Głosy w wersji ${v.size}`} value={v.n} />
        ))}
      </dl>
      <p className="admin-note">
        Tabele piosenek i lat niżej liczą tylko głosy z wersji 20, bo tam każda piosenka ma równe szanse.
      </p>

      <Section title={`Streamerzy (${stats.chat.channels.length})`}>
        {stats.chat.latest.length ? (
          <div className="admin-two">
            <div>
              <h3>Ostatnie połączenia</h3>
              <ChatTable rows={stats.chat.latest} />
            </div>
            <div>
              <h3>Kanały</h3>
              <ChatTable rows={stats.chat.channels} />
            </div>
          </div>
        ) : (
          <p className="admin-note">Nikt jeszcze nie połączył gry z czatem.</p>
        )}
        <p className="admin-note">Powtórne połączenie tego samego kanału w ciągu 10 minut liczy się raz.</p>
      </Section>

      <Section title="Ostatnie 30 dni">
        <div className="admin-two">
          <Bars title="Nowi gracze na dzień" data={stats.daily.map((d) => ({ label: d.day.slice(5), value: d.newPlayers }))} />
          <Bars title="Głosy na dzień" data={stats.daily.map((d) => ({ label: d.day.slice(5), value: d.votes }))} />
        </div>
        <p className="admin-note">
          Baza trzyma tylko czas ostatniej zmiany głosu, więc gracz, który zmienił wszystkie głosy, liczy się jako nowy
          w dniu zmiany.
        </p>
      </Section>

      <Section title="Ile lat uratował gracz">
        <Bars title="Liczba graczy według liczby lat z głosem" data={histogram} />
      </Section>

      <Section title="Najczęściej ratowane piosenki">
        <div className="admin-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Rok</th>
                <th>Piosenka</th>
                <th className="num">Głosy</th>
                <th className="num">W roku</th>
              </tr>
            </thead>
            <tbody>
              {stats.topSongs.map((s, i) => (
                <tr key={s.id}>
                  <td className="num">{i + 1}</td>
                  <td className="num">{s.year}</td>
                  <td>
                    <Song title={s.title} artist={s.artist} />
                  </td>
                  <td className="num">{fmt.format(s.n)}</td>
                  <td className="num">{pct(s.share)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Najbardziej jednogłośne i podzielone lata">
        <div className="admin-two">
          <YearList title="Jednogłośne" years={ranked.slice(0, 5)} />
          <YearList title="Podzielone" years={ranked.slice(-5).reverse()} />
        </div>
        <p className="admin-note">Według udziału lidera. Lata z co najmniej 10 głosami, jeśli takie są.</p>
      </Section>

      <Section title="Każdy rok">
        <div className="admin-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Rok</th>
                <th className="num">Głosy</th>
                <th>Lider</th>
                <th className="num">Udział</th>
                <th>Drugie miejsce</th>
                <th className="num">Z głosem</th>
              </tr>
            </thead>
            <tbody>
              {stats.perYear.map((y) => (
                <tr key={y.year}>
                  <td className="num">{y.year}</td>
                  <td className="num">{fmt.format(y.votes)}</td>
                  <td>{y.top[0] ? <Song title={y.top[0].title} artist={y.top[0].artist} /> : "–"}</td>
                  <td className="num">{y.top[0] ? pct(y.top[0].share) : "–"}</td>
                  <td>{y.top[1] ? <Song title={y.top[1].title} artist={y.top[1].artist} share={y.top[1].share} /> : "–"}</td>
                  <td className="num">
                    {y.voted}/{y.songs}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={`Piosenki bez głosu (${stats.unvoted.length})`}>
        {stats.unvoted.length ? (
          <ul className="admin-list">
            {stats.unvoted.map((s) => (
              <li key={s.id}>
                <span className="num">{s.year}</span> <Song title={s.title} artist={s.artist} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="admin-note">Każda piosenka ma co najmniej jeden głos.</p>
        )}
      </Section>

      <Section title={`Głosy na piosenki spoza listy (${stats.orphans.length})`}>
        {stats.orphans.length ? (
          <div className="admin-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Rok</th>
                  <th>Piosenka</th>
                  <th>Powód</th>
                  <th className="num">Głosy</th>
                </tr>
              </thead>
              <tbody>
                {stats.orphans.map((o) => (
                  <tr key={`${o.year}-${o.song}`}>
                    <td className="num">{o.year}</td>
                    <td>{o.title ? <Song title={o.title} artist={o.artist ?? ""} /> : <code>{o.song}</code>}</td>
                    <td>{REASONS[o.reason]}</td>
                    <td className="num">{fmt.format(o.n)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="admin-note">Brak. Wszystkie głosy pasują do obecnej listy.</p>
        )}
      </Section>
    </main>
  );
}

const REASONS = {
  missing: "nie ma w songs.json",
  moved: "inny rok w songs.json",
  hidden: "poza 20 piosenkami roku",
};

const CHANNEL_URLS = { twitch: "https://www.twitch.tv/", kick: "https://kick.com/" };
const when = (at: number) =>
  new Date(at).toLocaleString("pl-PL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

function ChatTable({ rows }: { rows: (ChatConnect & { n?: number; first?: number })[] }) {
  const grouped = rows[0]?.n !== undefined;
  return (
    <div className="admin-scroll admin-chat">
      <table className="admin-table">
        <thead>
          <tr>
            <th>Kanał</th>
            <th>{grouped ? "Ostatnio" : "Kiedy"}</th>
            {grouped && <th className="num">Razy</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.platform}-${r.channel}-${grouped ? "" : r.at}`}>
              <td>
                <a href={CHANNEL_URLS[r.platform] + r.channel} target="_blank" rel="noreferrer">
                  {r.channel}
                </a>{" "}
                <span className="admin-platform">{r.platform === "twitch" ? "Twitch" : "Kick"}</span>
              </td>
              <td className="num-left" title={r.first ? `Pierwszy raz: ${when(r.first)}` : undefined}>
                {when(r.at)}
              </td>
              {grouped && <td className="num">{r.n}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <div className="admin-kpi">
      <dt>{label}</dt>
      <dd className="num">{fmt.format(value)}</dd>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="admin-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Song({ title, artist, share }: { title: string; artist: string; share?: number }) {
  return (
    <span className="admin-song">
      <strong>{title}</strong> <span>{artist}</span>
      {share !== undefined && <span className="num"> ({pct(share)})</span>}
    </span>
  );
}

function YearList({ title, years }: { title: string; years: AdminStats["perYear"] }) {
  return (
    <div>
      <h3>{title}</h3>
      {years.length ? (
        <ol className="admin-list">
          {years.map((y) => (
            <li key={y.year}>
              <span className="num">{y.year}</span>{" "}
              <span className="num">{pct(y.leaderShare)}</span> {y.top[0] && <Song title={y.top[0].title} artist={y.top[0].artist} />}
            </li>
          ))}
        </ol>
      ) : (
        <p className="admin-note">Brak głosów.</p>
      )}
    </div>
  );
}

function Bars({ title, data }: { title: string; data: { label: string; value: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = Math.ceil(data.length / 8);
  return (
    <figure className="admin-chart">
      <figcaption>
        {title} <span className="num">(maks. {fmt.format(max)})</span>
      </figcaption>
      <div className="admin-bars" role="img" aria-label={title}>
        {data.map((d, i) => (
          <div key={d.label} className="admin-bar" title={`${d.label}: ${fmt.format(d.value)}`}>
            <span style={{ height: `${(d.value / max) * 100}%` }} />
            <small aria-hidden={i % step !== 0}>{i % step === 0 ? d.label : ""}</small>
          </div>
        ))}
      </div>
    </figure>
  );
}
