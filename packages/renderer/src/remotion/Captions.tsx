import {
  BORDERS,
  PALETTE,
  TYPOGRAPHY,
  TemporalSyncEngine,
  type WordTimestamp,
} from "@slate/engine";

export interface CaptionsProps {
  readonly timestamps: readonly WordTimestamp[];
  readonly frame: number;
  readonly canvasWidth: number;
  readonly canvasHeight: number;
}

/** Words shown on either side of the one currently being spoken. */
const WINDOW_RADIUS = 5;

/**
 * The word-synced caption bar.
 *
 * `isolateActiveIndex` is an O(log n) binary search over the word track, run
 * once per frame. A sliding window around the active word keeps the bar from
 * overflowing on long sentences while still giving the viewer the words either
 * side for reading context.
 */
export function Captions({
  timestamps,
  frame,
  canvasWidth,
  canvasHeight,
}: CaptionsProps) {
  if (timestamps.length === 0) return null;

  const activeIndex = TemporalSyncEngine.isolateActiveIndex(timestamps, frame);

  // Between words, hold the previous position so the bar does not jump around
  // during the natural gaps in speech.
  const anchor =
    activeIndex >= 0
      ? activeIndex
      : timestamps.findLastIndex((t) => t.endFrame < frame);

  if (anchor < 0) return null;

  const start = Math.max(0, anchor - WINDOW_RADIUS);
  const end = Math.min(timestamps.length, anchor + WINDOW_RADIUS + 1);
  const window = timestamps.slice(start, end);

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: canvasHeight * 0.055,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          maxWidth: canvasWidth * 0.82,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: "0 12px",
          padding: "20px 36px",
          backgroundColor: PALETTE.canvasAlt,
          border: `${BORDERS.hairline}px solid ${PALETTE.line}`,
          borderRadius: BORDERS.radiusLarge,
          boxShadow: "0 6px 24px rgba(27, 34, 51, 0.08)",
        }}
      >
        {window.map((token, i) => {
          const isActive = start + i === activeIndex;
          return (
            <span
              key={`${token.word}-${token.startFrame}-${i}`}
              style={{
                fontFamily: TYPOGRAPHY.body,
                fontSize: 40,
                fontWeight: isActive ? 700 : 500,
                letterSpacing: "-0.01em",
                color: isActive ? PALETTE.ink : PALETTE.inkMuted,
                // A marker sweep behind the spoken word rather than a hard box.
                backgroundColor: isActive ? PALETTE.highlight : "transparent",
                borderRadius: 6,
                padding: isActive ? "2px 8px" : "2px 0",
                opacity: isActive ? 1 : 0.5,
              }}
            >
              {token.word}
            </span>
          );
        })}
      </div>
    </div>
  );
}
