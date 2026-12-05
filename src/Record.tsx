import { useState } from "react";
import { SONGS_PER_YEAR } from "./data";

type Props = { year: number };

// The record on the cover: the year the player opens next, set as an LP label.
export function Record({ year }: Props) {
  const [spinning, setSpinning] = useState(true);

  return (
    <figure className="deck" data-spinning={spinning}>
      <div className="record" aria-hidden="true">
        <div className="record-edge" />
        <div className="record-disc">
          <div className="record-label">
            <span className="record-side">Strona A</span>
            <span className="record-year">{year}</span>
            <span className="record-count">{SONGS_PER_YEAR} piosenek</span>
            <span className="record-hole" />
          </div>
        </div>
        <div className="record-sheen" />
      </div>
      <figcaption className="deck-caption">
        <span>Na talerzu: rok {year}.</span>
        <button type="button" className="link-btn" onClick={() => setSpinning((s) => !s)}>
          {spinning ? "Zatrzymaj płytę" : "Puść płytę"}
        </button>
      </figcaption>
    </figure>
  );
}
