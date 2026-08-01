import { DOODLE_LIBRARY } from "@slate/engine";

/**
 * The icon-library showcase.
 *
 * These are the exact files the renderer draws into videos, served from
 * `public/icons/` — so the wall cannot drift from what the product actually
 * produces. Plain `<img>` rather than inlined markup keeps ~330 KB of SVG out
 * of the page bundle and lets the browser cache each file.
 */
export function GlyphWall() {
  return (
    <div className="grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-8">
      {DOODLE_LIBRARY.map((doodle) => (
        <div
          key={doodle.name}
          className="lift flex aspect-square items-center justify-center rounded-card border border-line bg-paper p-3 shadow-card"
          title={doodle.name}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/icons/${doodle.name}.svg`}
            alt=""
            aria-hidden="true"
            width={64}
            height={64}
            loading="lazy"
            className="h-full w-full object-contain"
          />
        </div>
      ))}
    </div>
  );
}
