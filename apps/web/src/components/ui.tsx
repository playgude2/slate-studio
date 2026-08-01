import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Shared primitives.
 *
 * Every surface in the app composes one of these, so the rules of the design
 * system — 1px hairline border, soft elevation, generous radius, never a hard
 * offset shadow — live here rather than being retyped as ad-hoc utility strings.
 */

const TONES = {
  paper: "bg-paper text-ink",
  canvas: "bg-canvas text-ink",
  blue: "bg-accent-blue/12 text-ink",
  yellow: "bg-accent-yellow/20 text-ink",
  green: "bg-accent-green/18 text-ink",
  red: "bg-accent-red/12 text-ink",
  ink: "bg-ink text-paper",
} as const;

export type Tone = keyof typeof TONES;

export function Panel({
  children,
  className = "",
  tone = "paper",
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly tone?: Tone;
}) {
  return (
    <section
      className={`rounded-card border border-line shadow-card ${TONES[tone]} ${className}`}
    >
      {children}
    </section>
  );
}

const BADGE_TONES = {
  paper: "bg-paper text-ink-muted border-line",
  canvas: "bg-canvas text-ink-muted border-line",
  blue: "bg-accent-blue/12 text-accent-blue border-accent-blue/25",
  yellow: "bg-accent-yellow/20 text-ink border-accent-yellow/40",
  green: "bg-accent-green/18 text-ink border-accent-green/35",
  red: "bg-accent-red/12 text-accent-red border-accent-red/25",
  ink: "bg-ink text-paper border-ink",
} as const;

export function Badge({
  children,
  tone = "canvas",
  className = "",
}: {
  readonly children: ReactNode;
  readonly tone?: Tone;
  readonly className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

const BUTTON_TONES = {
  ink: "bg-ink text-paper border-ink hover:bg-ink/90",
  paper: "bg-paper text-ink border-line",
  canvas: "bg-canvas text-ink border-line",
  blue: "bg-accent-blue text-paper border-accent-blue",
  yellow: "bg-accent-yellow text-ink border-accent-yellow",
  green: "bg-accent-green text-paper border-accent-green",
  red: "bg-accent-red text-paper border-accent-red",
} as const;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly tone?: Tone;
  /** Pill buttons for primary calls to action; rounded-rect elsewhere. */
  readonly pill?: boolean;
};

export function Button({
  children,
  tone = "ink",
  pill = false,
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      className={`lift inline-flex items-center justify-center gap-2 border px-5 py-2.5 text-sm font-semibold shadow-card disabled:pointer-events-none disabled:opacity-40 ${
        pill ? "rounded-full" : "rounded-control"
      } ${BUTTON_TONES[tone]} ${className}`}
    >
      {children}
    </button>
  );
}

// Written out in full rather than interpolated: Tailwind resolves classes by
// scanning source text, so `bg-${tone}` would never be generated.
const FILL: Record<"blue" | "yellow" | "green", string> = {
  blue: "bg-accent-blue",
  yellow: "bg-accent-yellow",
  green: "bg-accent-green",
};

/** Continuous progress bar with a soft track. */
export function ProgressBar({
  value,
  tone = "blue",
}: {
  readonly value: number;
  readonly tone?: keyof typeof FILL;
}) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);

  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-ink/8"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ease-out ${FILL[tone]}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
