/**
 * The built-in glyph library.
 *
 * Hand-authored monochrome line icons in a 0-100 viewBox, keyword-matched to a
 * concept. Used as the fallback whenever the Asset Designer agent is absent or
 * skips a node, and rendered directly on the marketing site.
 *
 * It lives in the engine rather than in `@slate/agents` because it is pure data
 * and the site needs it in a client component — importing it from the agents
 * package would drag `config.ts` (and `process.env`) into the browser bundle.
 */
export interface Glyph {
  readonly keywords: readonly string[];
  /** SVG path `d`, drawn inside a 0-100 box. */
  readonly path: string;
}

/** Glyph art is authored against this box; scale it to fit any node. */
export const ICON_VIEWBOX = 100;

export const GLYPH_LIBRARY: readonly Glyph[] = [
  {
    keywords: ["lock", "padlock", "secure", "security", "key", "privacy", "encrypt"],
    path: "M 30 45 H 70 V 85 H 30 Z M 40 45 Q 40 20 50 20 Q 60 20 60 45 M 50 60 V 72",
  },
  {
    keywords: ["clock", "time", "stopwatch", "timer", "speed", "latency", "delay"],
    path: "M 15 50 a 35 35 0 1 0 70 0 a 35 35 0 1 0 -70 0 M 50 30 V 52 L 66 62",
  },
  {
    keywords: ["database", "storage", "store", "disk", "data", "record", "table"],
    path: "M 25 25 a 25 10 0 1 0 50 0 a 25 10 0 1 0 -50 0 M 25 25 V 75 a 25 10 0 0 0 50 0 V 25 M 25 50 a 25 10 0 0 0 50 0",
  },
  {
    keywords: ["cloud", "server", "hosting", "remote", "network", "internet"],
    path: "M 30 65 a 14 14 0 0 1 2 -28 a 20 20 0 0 1 37 6 a 12 12 0 0 1 -3 22 Z",
  },
  {
    keywords: ["document", "file", "paper", "report", "doc", "page", "form"],
    path: "M 30 15 H 60 L 72 30 V 88 H 30 Z M 60 15 V 30 H 72 M 40 48 H 62 M 40 62 H 62 M 40 76 H 54",
  },
  {
    keywords: ["user", "person", "people", "customer", "team", "human", "client"],
    path: "M 50 22 a 14 14 0 1 0 0.1 0 M 22 88 a 28 24 0 0 1 56 0",
  },
  {
    keywords: ["money", "coin", "cost", "price", "revenue", "budget", "payment"],
    path: "M 20 40 a 30 12 0 1 0 60 0 a 30 12 0 1 0 -60 0 M 20 40 V 62 a 30 12 0 0 0 60 0 V 40 M 50 44 V 58",
  },
  {
    keywords: ["bolt", "power", "energy", "fast", "instant", "electric", "lightning"],
    path: "M 56 12 L 32 54 H 48 L 42 88 L 68 44 H 52 Z",
  },
  {
    keywords: ["funnel", "filter", "pipeline", "narrow", "sort", "refine"],
    path: "M 18 20 H 82 L 56 52 V 84 L 44 76 V 52 Z",
  },
  {
    keywords: ["gear", "engine", "process", "system", "machine", "settings", "config"],
    path: "M 50 28 a 22 22 0 1 0 0.1 0 M 50 40 a 10 10 0 1 0 0.1 0 M 50 6 V 20 M 50 80 V 94 M 12 50 H 26 M 74 50 H 88",
  },
  {
    keywords: ["layers", "stack", "tier", "level", "queue", "batch"],
    path: "M 50 18 L 84 34 L 50 50 L 16 34 Z M 16 50 L 50 66 L 84 50 M 16 66 L 50 82 L 84 66",
  },
  {
    keywords: ["chart", "graph", "growth", "metric", "analytics", "trend", "measure"],
    path: "M 20 84 V 20 M 20 84 H 84 M 32 72 V 50 H 46 V 72 Z M 54 72 V 34 H 68 V 72 Z",
  },
  {
    keywords: ["search", "find", "magnify", "discover", "look", "query", "scan"],
    path: "M 20 44 a 24 24 0 1 0 48 0 a 24 24 0 1 0 -48 0 M 62 62 L 84 84",
  },
  {
    keywords: ["message", "chat", "talk", "communicate", "notify", "email", "inbox"],
    path: "M 18 24 H 82 V 68 H 46 L 30 84 V 68 H 18 Z",
  },
  {
    keywords: ["shield", "protect", "defend", "safe", "guard", "trust"],
    path: "M 50 12 L 82 26 V 54 Q 82 78 50 90 Q 18 78 18 54 V 26 Z",
  },
  {
    keywords: ["box", "package", "product", "container", "cube", "unit", "block"],
    path: "M 50 14 L 84 32 V 68 L 50 86 L 16 68 V 32 Z M 16 32 L 50 50 L 84 32 M 50 50 V 86",
  },
];
