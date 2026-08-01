/**
 * The colour doodle icon set.
 *
 * These are full-colour illustrations shipped as static SVG files, not path
 * data — so unlike `GLYPH_LIBRARY` they cannot be stroke-animated. The renderer
 * reveals them with a wipe mask instead, which reads the same on screen.
 *
 * Only the *metadata* lives here. The artwork is served from each package's
 * `public/icons/` directory, which keeps ~330 KB of SVG out of every bundle
 * that imports the engine.
 */

export interface Doodle {
  /** Matches the filename: `public/icons/<name>.svg`. */
  readonly name: string;
  readonly keywords: readonly string[];
}

/** Authored in a 512x512 box. */
export const DOODLE_VIEWBOX = 512;

export const DOODLE_LIBRARY: readonly Doodle[] = [
  {
    name: "rocket",
    keywords: ["rocket", "launch", "startup", "speed", "fast", "boost", "ship", "deploy"],
  },
  {
    name: "brain",
    keywords: ["brain", "think", "learn", "intelligence", "idea", "memory", "mind", "smart", "model", "ai"],
  },
  {
    name: "chart",
    keywords: ["bandwidth", "scale", "load", "chart", "graph", "growth", "metric", "analytics", "trend", "report", "statistics", "increase"],
  },
  {
    name: "globe",
    keywords: ["dns", "domain", "address", "website", "remote", "globe", "world", "global", "internet", "web", "earth", "international", "abroad", "country", "everywhere"],
  },
  {
    name: "lock",
    keywords: ["lock", "padlock", "secure", "security", "encrypt", "privacy", "key", "https", "protected"],
  },
  {
    name: "server",
    keywords: ["server", "computer", "machine", "host", "backend", "datacenter", "rack", "node", "cloud", "origin"],
  },
  {
    name: "shield",
    keywords: ["shield", "protect", "defend", "safe", "guard", "trust", "firewall", "safety"],
  },
  {
    name: "clock",
    keywords: ["instant", "quick", "slow", "realtime", "clock", "time", "latency", "delay", "wait", "speed", "timer", "duration", "seconds", "minutes", "days"],
  },
  {
    name: "wallet",
    keywords: ["wallet", "money", "payment", "pay", "bank", "account", "balance", "fund", "cash"],
  },
  {
    name: "network",
    keywords: ["router", "hop", "wifi", "signal", "carrier", "isp", "internet", "traffic", "network", "connection", "connect", "graph", "mesh", "peer", "link", "route", "topology", "distributed"],
  },
  {
    name: "coin",
    keywords: ["coin", "cost", "price", "fee", "currency", "token", "bitcoin", "dollar", "value", "cheap", "expensive"],
  },
  {
    name: "document",
    keywords: ["packet", "page", "html", "content", "payload", "parcel", "document", "file", "page", "paper", "record", "form", "text", "letter", "request", "data", "packet", "message"],
  },
  {
    name: "learning",
    keywords: ["learning", "book", "study", "teach", "school", "education", "read", "course", "knowledge"],
  },
  {
    name: "warning",
    keywords: ["warning", "error", "problem", "risk", "danger", "alert", "fail", "issue", "caution", "attack", "bug"],
  },
  {
    name: "database",
    keywords: ["memory", "cdn", "edge", "database", "storage", "store", "disk", "table", "sql", "index", "persist", "archive", "save", "cache"],
  },
  {
    name: "timeline",
    keywords: ["timeline", "step", "process", "sequence", "order", "stage", "flow", "history", "progress", "journey"],
  },
];

const BY_NAME = new Map(DOODLE_LIBRARY.map((d) => [d.name, d]));

export function doodleByName(name: string): Doodle | undefined {
  return BY_NAME.get(name);
}

/**
 * Chooses the doodle that best fits a node.
 *
 * Scores every keyword hit across the icon prompt and the label rather than
 * returning the first match, because a prompt like "secure payment server"
 * should land on the strongest signal instead of whichever library entry
 * happens to be listed first. Returns null when nothing matches, so the caller
 * can fall back to the line-drawn glyph set.
 */
export function pickDoodle(iconPrompt: string, label = ""): string | null {
  const scores = scoreDoodles(iconPrompt, label);
  const best = scores[0];
  return best && best.score > 0 ? best.name : null;
}

/** Every doodle scored against one node, best first. */
function scoreDoodles(
  iconPrompt: string,
  label: string,
): Array<{ name: string; score: number }> {
  const haystack = ` ${iconPrompt} ${label} `.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  const prompt = ` ${iconPrompt.toLowerCase()} `;

  return DOODLE_LIBRARY.map((doodle) => {
    let score = 0;
    for (const keyword of doodle.keywords) {
      if (!haystack.includes(` ${keyword} `)) continue;
      // Longer keywords are more specific, so they outweigh short generic ones.
      score += keyword.length;
      // The icon prompt describes the object; the label is only context.
      if (prompt.includes(keyword)) score += 4;
    }
    return { name: doodle.name, score };
  }).sort((a, b) => b.score - a.score);
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/**
 * Assigns one doodle per node for a whole scene.
 *
 * Doing this per-node independently produces two visible defects: five nodes
 * about "data" all resolve to the same document icon, and nodes that match
 * nothing fall back to the line-glyph card — so a single scene ends up mixing
 * two different illustration styles.
 *
 * This resolves the scene as a set instead. Nodes are assigned in order of how
 * confident their best match is, each doodle is used at most once, and anything
 * still unmatched takes an unused doodle chosen by a stable hash of its id — so
 * every node gets distinct artwork and the result is deterministic.
 */
export interface DoodleAssignmentOptions {
  /**
   * Give every remaining node a library icon chosen by hash.
   *
   * On for the offline path, where nothing else can draw and a hash-picked icon
   * beats no icon. **Off** whenever the Asset Designer is available: filling the
   * gaps here would discard art the agent drew specifically for the concept,
   * which is how a node labelled "Your Phone" ends up showing a book.
   */
  readonly fillGaps?: boolean;
}

export function assignSceneDoodles(
  nodes: ReadonlyArray<{ id: string; iconPrompt: string; label: string }>,
  options: DoodleAssignmentOptions = {},
): Map<string, string> {
  const ranked = nodes
    .map((node) => ({ node, scores: scoreDoodles(node.iconPrompt, node.label) }))
    .sort((a, b) => (b.scores[0]?.score ?? 0) - (a.scores[0]?.score ?? 0));

  const assigned = new Map<string, string>();
  const taken = new Set<string>();

  // Pass 1 — confident, unique matches.
  for (const { node, scores } of ranked) {
    const choice = scores.find((s) => s.score > 0 && !taken.has(s.name));
    if (choice) {
      assigned.set(node.id, choice.name);
      taken.add(choice.name);
    }
  }

  // Pass 2 — only when nothing else can draw. See `fillGaps`.
  if (options.fillGaps) {
    for (const { node } of ranked) {
      if (assigned.has(node.id)) continue;
      const pool = DOODLE_LIBRARY.filter((d) => !taken.has(d.name));
      // If a scene somehow has more nodes than the library, reuse is unavoidable.
      const candidates = pool.length > 0 ? pool : DOODLE_LIBRARY;
      const chosen =
        candidates[stableHash(node.id + node.iconPrompt) % candidates.length]!;
      assigned.set(node.id, chosen.name);
      taken.add(chosen.name);
    }
  }

  return assigned;
}
