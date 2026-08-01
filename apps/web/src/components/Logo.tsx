/**
 * The Slate mark: a writing board with a chalk stroke across it.
 *
 * Inline SVG rather than a file so it inherits `currentColor` and needs no
 * network request or `public/` directory.
 */
export function Logo({
  size = 32,
  className = "",
}: {
  readonly size?: number;
  readonly className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="3"
        y="5"
        width="26"
        height="22"
        rx="5"
        className="fill-ink"
      />
      {/* The chalk stroke — a single hand-drawn sweep. */}
      <path
        d="M8.5 20.5C11 15.5 14.5 12 18 12.5c2.5.4 2 3.2.2 4-1.8.8-3.4-.6-2.2-2.3 1.4-2 4.4-2.6 7.5-1.4"
        stroke="currentColor"
        className="stroke-paper"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
