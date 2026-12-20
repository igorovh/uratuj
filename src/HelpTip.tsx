import { useEffect, useRef, useState } from "react";

/** A "?" next to the status: hover or tap shows how the songs were picked, in short. */
export function HelpTip() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <span className="help" ref={ref} data-open={open}>
      <button
        type="button"
        className="help-btn"
        aria-label="Skąd te piosenki?"
        aria-expanded={open}
        aria-controls="help-tip"
        onClick={() => setOpen((v) => !v)}
      >
        ?
      </button>
      <span className="help-tip" id="help-tip" role="tooltip">
        <strong>Skąd te piosenki?</strong>
        <ul className="help-list">
          <li>Przeboje z list przebojów (Trójka, od 2000 też AirPlay i OLiS), z Opola i z radia.</li>
          <li>Rok to pierwsze wydanie singla albo płyty, sprawdzone w Wikipedii.</li>
          <li>Różne gatunki, najwyżej 2 piosenki jednego wykonawcy w roku.</li>
          <li>Piosenki grają z YouTube, zwykle od refrenu. Gdy filmu nie ma, gra próbka z Apple Music.</li>
        </ul>
        <span>To nasz wybór, nie oficjalne notowanie.</span>
        <a href="#/jak-to-dziala">Więcej w „Jak to działa”</a>
      </span>
    </span>
  );
}
