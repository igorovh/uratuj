import type { Picks } from "./App";
import { YEARS } from "./data";

type Props = { picks: Picks; current?: number; onPick: (year: number) => void };

export function YearGrid({ picks, current, onPick }: Props) {
  return (
    <ol className="year-grid" aria-label="Lata">
      {YEARS.map((year) => (
        <li key={year}>
          <button
            type="button"
            className="year-cell"
            data-saved={Boolean(picks[year])}
            aria-current={year === current ? "true" : undefined}
            aria-label={`${year}${picks[year] ? ", uratowane" : ""}`}
            onClick={() => onPick(year)}
          >
            {year}
          </button>
        </li>
      ))}
    </ol>
  );
}
