import { useId, useRef } from "react";
import { motion } from "motion/react";

type Props = {
  label: string;
  value: number | undefined;
  onChange: (n: number) => void;
};

const SCORES = [0, 1, 2, 3, 4, 5];

// a segmented 0 to 5 control, a nicer replacement for six radio buttons
export default function ScoreSelector({ label, value, onChange }: Props) {
  const id = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function choose(n: number) {
    onChange(n);
    buttons.current[n]?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    const current = value ?? -1;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      choose(Math.min(5, current + 1));
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      choose(Math.max(0, current - 1));
    }
  }

  return (
    <div className="score">
      <div className="score-head">
        <span id={id}>{label}</span>
        <span className="score-value">
          {value === undefined ? "not scored yet" : value + " / 5"}
        </span>
      </div>

      <div
        className="score-bar"
        role="radiogroup"
        aria-labelledby={id}
        onKeyDown={handleKeyDown}
      >
        {SCORES.map((n) => (
          <button
            key={n}
            ref={(el) => {
              buttons.current[n] = el;
            }}
            type="button"
            role="radio"
            aria-checked={value === n}
            tabIndex={value === n || (value === undefined && n === 0) ? 0 : -1}
            className={"score-btn" + (value === n ? " on" : "")}
            onClick={() => choose(n)}
          >
            {value === n && (
              <motion.span
                layoutId={"pill-" + id}
                className="score-pill"
                transition={{ type: "spring", stiffness: 500, damping: 34 }}
              />
            )}
            <span className="score-num">{n}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
