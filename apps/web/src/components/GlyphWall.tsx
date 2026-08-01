import { GLYPH_LIBRARY, ICON_VIEWBOX } from "@slate/engine";

/**
 * The icon-library showcase.
 *
 * These are the exact glyphs the renderer draws into videos — imported from the
 * engine, not redrawn for marketing — so the wall cannot drift from what the
 * product actually produces.
 */
export function GlyphWall() {
  // Repeat the library so the row reads as a continuous wall rather than a
  // short list that happens to stop.
  const glyphs = [...GLYPH_LIBRARY, ...GLYPH_LIBRARY].slice(0, 24);

  return (
    <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-8">
      {glyphs.map((glyph, index) => (
        <div
          key={`${glyph.keywords[0]}-${index}`}
          className="flex aspect-square items-center justify-center rounded-card border border-line bg-paper p-3 shadow-card"
          title={glyph.keywords[0]}
        >
          <svg
            viewBox={`0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}`}
            className="h-full w-full"
            aria-hidden="true"
          >
            <path
              d={glyph.path}
              fill="none"
              stroke="currentColor"
              className="text-ink"
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      ))}
    </div>
  );
}
