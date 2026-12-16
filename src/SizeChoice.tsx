import { FULL_SIZE, SIZES, type Size } from "./data";

type Props = { value?: Size; onChange: (size: Size) => void };

/** How many songs each year has; shared by the menu and the chat dialog. */
export function SizeChoice({ value = FULL_SIZE, onChange }: Props) {
  return (
    <div className="chat-option">
      <div className="chat-choice" role="group" aria-label="Ile piosenek w roku">
        <span className="chat-choice-label">Ile piosenek w roku</span>
        <div className="chat-choice-options">
          {SIZES.map((size) => (
            <button
              key={size}
              type="button"
              className="chat-platform num"
              aria-pressed={value === size}
              onClick={() => onChange(size)}
            >
              {size}
            </button>
          ))}
        </div>
      </div>
      <p className="chat-hint" aria-live="polite">
        {value === FULL_SIZE ? "Wszystkie piosenki z każdego roku." : `Top ${value} według głosów graczy.`}
      </p>
    </div>
  );
}
