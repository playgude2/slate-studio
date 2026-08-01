"use client";

import { useEffect, useState } from "react";

/**
 * Renders a timestamp without a hydration mismatch.
 *
 * `toLocaleString()` cannot be called during render: the server formats with
 * Node's locale and timezone while the browser uses the viewer's, so the two
 * HTML strings differ ("7/31/2026, 10:34:36 PM" vs "31/07/2026, 22:34:36") and
 * React discards the tree.
 *
 * So the first paint is a fixed UTC format that is byte-identical on both sides,
 * and the viewer's local formatting is applied in an effect — after hydration has
 * already matched. The `<time dateTime>` attribute keeps the exact instant
 * machine-readable either way.
 */
export function LocalTime({ iso }: { readonly iso: string }) {
  const [display, setDisplay] = useState(() => formatUtc(iso));

  useEffect(() => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return;
    setDisplay(
      date.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    );
  }, [iso]);

  return <time dateTime={iso}>{display}</time>;
}

/** Locale- and timezone-independent, so server and client always agree. */
function formatUtc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}` +
    ` ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`
  );
}
