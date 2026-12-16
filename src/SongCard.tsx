import type { CSSProperties } from "react";
import type { Song } from "./data";

/** Chat votes for one song in the current round. */
export type RowVotes = { count: number; share: number; lead: boolean };

type Props = {
  song: Song;
  number: number;
  style: CSSProperties;
  shown: boolean;
  /** Short lists show bigger covers. */
  bigArt?: boolean;
  current: boolean;
  focused: boolean;
  playing: boolean;
  /** Fraction of players who saved this song; null until the player has picked. */
  share: number | null;
  state: "open" | "saved" | "lost";
  /** Working mode: label for the saved tag, and a multi-select button next to the row. */
  savedTag?: string;
  onToggle?: () => void;
  /** Set while playing with chat; hidden songs never get any. */
  votes?: RowVotes;
  onPlay: () => void;
  onReveal: () => void;
};

export function SongRow(props: Props) {
  const { song, number, style, shown, bigArt, current, focused, playing, share, state, savedTag, onToggle, votes, onPlay, onReveal } = props;
  if (!shown) {
    return (
      <li className="row row-hidden" style={style}>
        <button type="button" className="row-btn" onClick={onReveal} aria-label={`Odsłoń piosenkę ${number}`}>
          <span className="row-num num" aria-hidden="true">
            {number}
          </span>
          <span className="row-thumb" aria-hidden="true" />
          {/* Placeholder bars stand in for the title and artist; widths vary so rows don't look stamped. */}
          <span className="row-text row-mock" aria-hidden="true">
            <span className="mock" style={{ "--w": `${45 + ((number * 37) % 40)}%` } as CSSProperties} />
            <span className="mock mock-sub" style={{ "--w": `${25 + ((number * 53) % 25)}%` } as CSSProperties} />
          </span>
          <span className="row-blank" aria-hidden="true">
            Odsłoń
          </span>
        </button>
      </li>
    );
  }

  return (
    <li
      className="row"
      style={style}
      data-state={state}
      data-current={current}
      data-focused={focused}
      data-curate={Boolean(onToggle)}
      data-chat={Boolean(votes)}
      data-lead={votes?.lead}
    >
      <button
        type="button"
        className="row-btn"
        onClick={onPlay}
        aria-pressed={playing}
        aria-label={`${playing ? "Zatrzymaj" : "Posłuchaj"}: ${song.artist}, ${song.title}`}
      >
        <span className="row-num num" aria-hidden="true">
          {playing ? (
            <svg viewBox="0 0 24 24">
              <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
            </svg>
          ) : (
            number
          )}
        </span>
        <span className="row-thumb">
          {song.art && <img src={song.art.replace("600x600", bigArt ? "240x240" : "120x120")} alt="" width={120} height={120} />}
        </span>
        <span className="row-text">
          <span className="row-title">{song.title}</span>
          <span className="row-artist">{song.artist}</span>
        </span>
        {state === "saved" && <span className="tag">{savedTag ?? "uratowana"}</span>}
        {share !== null && (
          <span className="row-share num">
            {Math.round(share * 100)}%<span className="visually-hidden"> osób wybrało tę piosenkę</span>
          </span>
        )}
        {votes && (
          <>
            <span className="row-votes num">
              <span className="row-votes-count">{votes.count}</span>
              <span className="row-votes-share">{Math.round(votes.share * 100)}%</span>
              <span className="visually-hidden">
                {" "}
                głosów czatu{votes.lead ? ", prowadzi" : ""}
              </span>
            </span>
            <span className="row-bar" style={{ "--share": votes.share } as CSSProperties} aria-hidden="true" />
          </>
        )}
      </button>
      {onToggle && (
        <button
          type="button"
          className="row-pick"
          aria-pressed={state === "saved"}
          aria-label={`${state === "saved" ? "Usuń z krótkiej listy" : "Dodaj do krótkiej listy"}: ${song.artist}, ${song.title}`}
          title={state === "saved" ? "Usuń z krótkiej listy" : "Dodaj do krótkiej listy"}
          onClick={onToggle}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4.5" y="4.5" width="15" height="15" />
            {state === "saved" && <path d="M8.5 12.5l2.6 2.6 4.4-5.6" />}
          </svg>
        </button>
      )}
    </li>
  );
}
