import { GLYPH_LIBRARY, ICON_VIEWBOX, PALETTE, type IconShape } from "@slate/engine";

import type { IconFill, IconPrimitive, IconSpec } from "./schemas";

/**
 * Compiles the agent's geometric DSL into a single SVG path, and provides a
 * deterministic fallback glyph library for when there is no LLM available or
 * the model skipped a node.
 *
 * Everything is emitted in a 0-100 viewBox so the renderer can scale a glyph
 * into any node box without re-deriving geometry.
 */

export { ICON_VIEWBOX };

const MIN = 0;
const MAX = 100;

function clamp(value: number): number {
  if (!Number.isFinite(value)) return MIN;
  return Math.min(MAX, Math.max(MIN, value));
}

function round(value: number): string {
  return (Math.round(value * 10) / 10).toString();
}

/** Point-count contract per primitive kind; anything else is dropped. */
function isWellFormed(primitive: IconPrimitive): boolean {
  const n = primitive.points.length;
  if (!primitive.points.every((p) => Number.isFinite(p))) return false;

  switch (primitive.kind) {
    case "circle":
      return n === 3 && primitive.points[2]! > 0;
    case "rect":
      return n === 4 && primitive.points[2]! > 0 && primitive.points[3]! > 0;
    case "line":
      return n === 4;
    case "arc":
      return n === 5;
    case "polyline":
      return n >= 6 && n % 2 === 0;
    default:
      return false;
  }
}

function compilePrimitive(primitive: IconPrimitive): string | null {
  if (!isWellFormed(primitive)) return null;
  const p = primitive.points;

  switch (primitive.kind) {
    case "circle": {
      const cx = clamp(p[0]!);
      const cy = clamp(p[1]!);
      // Keep the whole circle inside the viewBox rather than clipping the arc.
      const r = Math.max(1, Math.min(p[2]!, cx, cy, MAX - cx, MAX - cy));
      return `M ${round(cx - r)} ${round(cy)} a ${round(r)} ${round(r)} 0 1 0 ${round(r * 2)} 0 a ${round(r)} ${round(r)} 0 1 0 ${round(-r * 2)} 0`;
    }
    case "rect": {
      const x = clamp(p[0]!);
      const y = clamp(p[1]!);
      const w = Math.max(1, Math.min(p[2]!, MAX - x));
      const h = Math.max(1, Math.min(p[3]!, MAX - y));
      return `M ${round(x)} ${round(y)} H ${round(x + w)} V ${round(y + h)} H ${round(x)} Z`;
    }
    case "line":
      return `M ${round(clamp(p[0]!))} ${round(clamp(p[1]!))} L ${round(clamp(p[2]!))} ${round(clamp(p[3]!))}`;
    case "arc": {
      const x1 = clamp(p[0]!);
      const y1 = clamp(p[1]!);
      const x2 = clamp(p[2]!);
      const y2 = clamp(p[3]!);
      const bow = p[4]!;
      // Control point pushed along the perpendicular of the chord.
      const dx = x2 - x1;
      const dy = y2 - y1;
      const length = Math.hypot(dx, dy) || 1;
      const cx = (x1 + x2) / 2 + (dy / length) * bow;
      const cy = (y1 + y2) / 2 - (dx / length) * bow;
      return `M ${round(x1)} ${round(y1)} Q ${round(clamp(cx))} ${round(clamp(cy))} ${round(x2)} ${round(y2)}`;
    }
    case "polyline": {
      const coords: string[] = [];
      for (let i = 0; i < p.length; i += 2) {
        coords.push(`${round(clamp(p[i]!))} ${round(clamp(p[i + 1]!))}`);
      }
      return `M ${coords[0]} ${coords.slice(1).map((c) => `L ${c}`).join(" ")}`;
    }
    default:
      return null;
  }
}

/** Joins an icon spec into one `d` attribute. Returns null if nothing survived. */
export function compileIconPath(spec: IconSpec): string | null {
  const segments = spec.primitives
    .slice(0, 12)
    .map(compilePrimitive)
    .filter((s): s is string => s !== null);

  return segments.length > 0 ? segments.join(" ") : null;
}

/**
 * Fill keyword to hex, so the model never has to emit a colour value.
 *
 * Restricting it to the product palette is what keeps generated art looking
 * like it belongs beside the hand-drawn library instead of arriving in whatever
 * colours the model felt like.
 */
const FILL_COLOURS: Record<IconFill, string> = {
  none: "none",
  blue: PALETTE.accentBlue,
  yellow: PALETTE.accentYellow,
  green: PALETTE.accentGreen,
  violet: PALETTE.accentViolet,
  red: PALETTE.accentRed,
  paper: PALETTE.canvasAlt,
  ink: PALETTE.ink,
};

/**
 * Compiles a spec into filled, individually-coloured shapes.
 *
 * Unlike `compileIconPath`, which flattens everything into one stroke, this
 * keeps each primitive separate so it can carry its own fill — the difference
 * between a thin wireframe and something that sits next to the colour doodles
 * without looking out of place.
 *
 * Shapes are returned in author order; the renderer paints them back to front.
 */
export function compileIconArt(spec: IconSpec): IconShape[] | null {
  const shapes: IconShape[] = [];

  for (const primitive of spec.primitives.slice(0, 12)) {
    const d = compilePrimitive(primitive);
    if (!d) continue;

    // An open stroke cannot be filled sensibly — a filled line reads as a
    // wedge — so those are forced back to an outline whatever the model asked.
    const openShape = primitive.kind === "line" || primitive.kind === "arc";
    const requested = FILL_COLOURS[primitive.fill] ?? "none";

    shapes.push({ d, fill: openShape ? "none" : requested });
  }

  return shapes.length > 0 ? shapes : null;
}

/** Resolves art for every node the agent drew, keyed by node id. */
export function resolveIconArt(specs: readonly IconSpec[]): Map<string, IconShape[]> {
  const art = new Map<string, IconShape[]>();
  for (const spec of specs) {
    const shapes = compileIconArt(spec);
    if (shapes) art.set(spec.nodeId, shapes);
  }
  return art;
}

// -----------------------------------------------------------------------------
// Fallback glyph library
// -----------------------------------------------------------------------------

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function fallbackIconPath(iconPrompt: string, label = ""): string {
  const haystack = `${iconPrompt} ${label}`.toLowerCase();

  for (const glyph of GLYPH_LIBRARY) {
    if (glyph.keywords.some((keyword) => haystack.includes(keyword))) {
      return glyph.path;
    }
  }

  return GLYPH_LIBRARY[stableHash(haystack) % GLYPH_LIBRARY.length]!.path;
}

/**
 * Resolves a final path per node: the agent's compiled glyph when it produced a
 * usable one, otherwise the deterministic fallback. A node is never left
 * without art.
 */
export function resolveIconPaths(
  nodes: ReadonlyArray<{ id: string; iconPrompt: string; label: string }>,
  specs: readonly IconSpec[],
): Map<string, string> {
  const compiled = new Map<string, string>();
  for (const spec of specs) {
    const path = compileIconPath(spec);
    if (path) compiled.set(spec.nodeId, path);
  }

  const resolved = new Map<string, string>();
  for (const node of nodes) {
    resolved.set(
      node.id,
      compiled.get(node.id) ?? fallbackIconPath(node.iconPrompt, node.label),
    );
  }
  return resolved;
}
