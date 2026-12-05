import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import type { Picks } from "./App";
import { YEARS, findSong, songsFor } from "./data";
import { PAPER_NAME, artAt, priceFor } from "./paper";

function centerChild(scroller: HTMLElement | null, selector: string) {
  const item = scroller?.querySelector<HTMLElement>(selector);
  if (!scroller || !item) return;
  // Rects, not offsetLeft: the scroll-driven scale makes each item its own offsetParent.
  const box = item.getBoundingClientRect();
  const frame = scroller.getBoundingClientRect();
  scroller.scrollLeft += box.left + box.width / 2 - (frame.left + scroller.clientWidth / 2);
}

// A mouse wheel only scrolls vertically, so over the strip it moves the strip until an edge.
function useWheelToSide(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      el.scrollBy({ left: e.deltaY, behavior: "instant" });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [ref]);
}

type KioskProps = { picks: Picks; focusYear: number; onPick: (year: number) => void };

export function Kiosk({ picks, focusYear, onPick }: KioskProps) {
  const rail = useRef<HTMLOListElement>(null);
  useWheelToSide(rail);
  useLayoutEffect(() => {
    centerChild(rail.current, `[data-year="${focusYear}"]`);
  }, [focusYear]);

  const page = (dir: 1 | -1) => {
    const el = rail.current!;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: smooth ? "smooth" : "instant" });
  };

  return (
    <section className="kiosk" aria-labelledby="kiosk-title">
      <div className="kiosk-head">
        <h2 id="kiosk-title" className="section-title">
          Archiwum roczników
        </h2>
        <p className="kiosk-hint">Przewiń wydania i wybierz rok.</p>
        <div className="kiosk-arrows">
          <button className="icon-btn" onClick={() => page(-1)} aria-label="Wcześniejsze roczniki">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button className="icon-btn" onClick={() => page(1)} aria-label="Późniejsze roczniki">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
      <ol className="kiosk-rail" ref={rail}>
        {YEARS.map((year, i) => {
          const saved = picks[year] ? findSong(picks[year]) : undefined;
          const cover = saved ?? songsFor(year, 1)[0];
          return (
            <li key={year} className="kiosk-item" data-year={year}>
              <button
                className="mini"
                data-saved={Boolean(saved)}
                onClick={() => onPick(year)}
                aria-label={`${year}${saved ? `, uratowane: ${saved.artist}, ${saved.title}` : ", jeszcze bez wyboru"}`}
              >
                <span className="mini-mast">{PAPER_NAME}</span>
                <span className="mini-line">
                  <span>Nr {i + 1}</span>
                  <span>{priceFor(year)}</span>
                </span>
                <span className="mini-year">{year}</span>
                {cover?.art && (
                  <span className="mini-photo halftone">
                    <img src={artAt(cover.art, 200)} alt="" loading="lazy" />
                  </span>
                )}
                <span className="mini-head">{saved ? saved.title : "Czeka na wybór"}</span>
                <span className="greek" />
                <span className="greek greek-short" />
                {saved && <span className="mini-stamp">Uratowano</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

type StripProps = { picks: Picks; current: number; onPick: (year: number) => void };

export function YearStrip({ picks, current, onPick }: StripProps) {
  const rail = useRef<HTMLOListElement>(null);
  useWheelToSide(rail);
  useLayoutEffect(() => {
    centerChild(rail.current, `[aria-current="true"]`);
  }, [current]);

  return (
    <ol className="strip" ref={rail} aria-label="Przejdź do roku">
      {YEARS.map((y) => (
        <li key={y}>
          <button
            className="strip-year"
            data-saved={Boolean(picks[y])}
            aria-current={y === current ? "true" : undefined}
            aria-label={`${y}${picks[y] ? ", uratowane" : ""}`}
            onClick={() => onPick(y)}
          >
            {y}
          </button>
        </li>
      ))}
    </ol>
  );
}
