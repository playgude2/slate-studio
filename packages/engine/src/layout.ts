import { SAFE_AREA } from "./constants";
import {
  SceneBlueprintSchema,
  type ComputedLayoutConnection,
  type ComputedLayoutNode,
  type ComputedSceneLayout,
  type ConnectionData,
  type Coordinates,
  type Dimensions,
  type NodeData,
  type SceneBlueprint,
} from "./schemas";

// =============================================================================
// 2. CORE ENGINE IMPLEMENTATIONS (GEOMETRY & DSA MAPPING)
// =============================================================================

export interface LayoutOptions {
  /**
   * Shrink node boxes so no two overlap, without moving their centre points.
   * Off by default: `compute()` is a pure, spec-exact coordinate function and
   * its output must stay stable. The renderer opts in via `computeAdaptive`.
   */
  readonly fitNodes?: boolean;
  /** Minimum gutter between two adjacent node boxes, in px. */
  readonly minGutter?: number;
  /**
   * Vertical space to keep clear at the top and bottom of the canvas.
   *
   * The layout is solved inside the remaining band and then shifted down, so
   * nothing lands under the scene headline or behind the caption bar. Defaults
   * to zero, which is what keeps `compute()` byte-identical to its original
   * contract.
   */
  readonly insetTop?: number;
  readonly insetBottom?: number;
}

/**
 * Deterministic Layout Engine. Uses pure coordinate geometry to compute
 * structural element distribution dynamically. Given the same blueprint and
 * canvas it always produces byte-identical output — no randomness, no
 * simulation, no layout solver — which is what makes frame-by-frame rendering
 * reproducible across machines.
 */
export class SpatialLayoutEngine {
  private static readonly DEFAULT_NODE_DIMENSIONS: Dimensions = Object.freeze({
    width: 350,
    height: 350,
  });

  private static readonly MIN_NODE_SIZE = 120;
  private static readonly DEFAULT_MIN_GUTTER = 48;

  public static compute(
    blueprint: SceneBlueprint,
    canvas: Dimensions,
    options: LayoutOptions = {},
  ): ComputedSceneLayout {
    SceneBlueprintSchema.parse(blueprint); // Strict runtime safety barrier

    const { nodes, layoutType, connections, sceneId } = blueprint;

    const insetTop = options.insetTop ?? 0;
    const insetBottom = options.insetBottom ?? 0;
    // Everything below is solved in this reduced box, then translated down by
    // `insetTop` once sizing is settled.
    const area: Dimensions = {
      width: canvas.width,
      height: Math.max(1, canvas.height - insetTop - insetBottom),
    };

    let computedNodes: ComputedLayoutNode[] = [];

    switch (layoutType) {
      case "COMPARISON":
        computedNodes = this.layoutComparison(nodes, area);
        break;
      case "HUB_AND_SPOKE":
        computedNodes = this.layoutHubAndSpoke(nodes, area);
        break;
      case "LINEAR_TIMELINE":
        computedNodes = this.layoutLinearTimeline(nodes, area);
        break;
      case "CYCLICAL_PROCESS":
        computedNodes = this.layoutCyclicalProcess(nodes, area);
        break;
      default: {
        const exhaustive: never = layoutType;
        throw new Error(`[LayoutEngine] Unsupported layout paradigm: ${exhaustive}`);
      }
    }

    if (options.fitNodes) {
      computedNodes = this.fitNodeDimensions(
        computedNodes,
        area,
        options.minGutter ?? this.DEFAULT_MIN_GUTTER,
      );
    }

    // Translate into canvas space. Done after fitting so the edge-containment
    // check above measures against the band the nodes actually occupy.
    if (insetTop !== 0) {
      computedNodes = computedNodes.map((node) => ({
        ...node,
        coords: { x: node.coords.x, y: node.coords.y + insetTop },
      }));
    }

    const nodeMap = new Map<string, ComputedLayoutNode>(
      computedNodes.map((n) => [n.id, n]),
    );
    const computedConnections = this.generatePaths(connections, nodeMap);

    return Object.freeze({
      sceneId,
      nodes: Object.freeze(computedNodes),
      connections: Object.freeze(computedConnections),
    });
  }

  /**
   * `compute` with collision-free sizing and the headline/caption bands
   * reserved. This is what the renderer and the dashboard both use.
   */
  public static computeAdaptive(
    blueprint: SceneBlueprint,
    canvas: Dimensions,
  ): ComputedSceneLayout {
    return this.compute(blueprint, canvas, {
      fitNodes: true,
      insetTop: canvas.height * SAFE_AREA.top,
      insetBottom: canvas.height * SAFE_AREA.bottom,
    });
  }

  private static layoutComparison(
    nodes: readonly NodeData[],
    canvas: Dimensions,
  ): ComputedLayoutNode[] {
    const total = nodes.length;
    return nodes.map((node, index) => {
      const distributionRatio = (index + 1) / (total + 1);
      const x = canvas.width * distributionRatio;
      const y = canvas.height * 0.5;
      return { ...node, coords: { x, y }, dimensions: this.DEFAULT_NODE_DIMENSIONS };
    });
  }

  private static layoutHubAndSpoke(
    nodes: readonly NodeData[],
    canvas: Dimensions,
  ): ComputedLayoutNode[] {
    if (nodes.length === 0) return [];
    const [hub, ...spokes] = nodes as [NodeData, ...NodeData[]];

    const center: Coordinates = { x: canvas.width * 0.5, y: canvas.height * 0.5 };
    // Elliptical rather than the circular `min(w, h) * 0.32`. Once the headline
    // and caption bands are reserved the usable area is far wider than it is
    // tall, and a circle inscribed in the short side bunches every spoke into
    // the middle third while the sides sit empty.
    const radiusX = canvas.width * 0.3;
    const radiusY = canvas.height * 0.34;

    const result: ComputedLayoutNode[] = [
      { ...hub, coords: center, dimensions: this.DEFAULT_NODE_DIMENSIONS },
    ];

    spokes.forEach((spoke, index) => {
      // Start at 12 o'clock so the first spoke reads as "primary" rather than
      // sitting due-east, which looks accidental on a 16:9 canvas.
      const angle = (index * 2 * Math.PI) / spokes.length - Math.PI / 2;
      const x = center.x + radiusX * Math.cos(angle);
      const y = center.y + radiusY * Math.sin(angle);
      result.push({ ...spoke, coords: { x, y }, dimensions: this.DEFAULT_NODE_DIMENSIONS });
    });

    return result;
  }

  private static layoutLinearTimeline(
    nodes: readonly NodeData[],
    canvas: Dimensions,
  ): ComputedLayoutNode[] {
    const total = nodes.length;
    const padding = 150;
    const availableWidth = canvas.width - padding * 2;
    const yPosition = canvas.height * 0.5;

    return nodes.map((node, index) => {
      const x =
        total > 1
          ? padding + (index * availableWidth) / (total - 1)
          : canvas.width * 0.5;
      return {
        ...node,
        coords: { x, y: yPosition },
        dimensions: this.DEFAULT_NODE_DIMENSIONS,
      };
    });
  }

  private static layoutCyclicalProcess(
    nodes: readonly NodeData[],
    canvas: Dimensions,
  ): ComputedLayoutNode[] {
    const center: Coordinates = { x: canvas.width * 0.5, y: canvas.height * 0.5 };
    // Elliptical for the same reason as hub-and-spoke — see above.
    const radiusX = canvas.width * 0.32;
    const radiusY = canvas.height * 0.36;

    return nodes.map((node, index) => {
      const angle = (index * 2 * Math.PI) / nodes.length - Math.PI / 2;
      const x = center.x + radiusX * Math.cos(angle);
      const y = center.y + radiusY * Math.sin(angle);
      return { ...node, coords: { x, y }, dimensions: this.DEFAULT_NODE_DIMENSIONS };
    });
  }

  /**
   * Uniformly scales every node box down until no two boxes overlap and none
   * bleeds off-canvas. Centres are never moved, so the layout keeps the exact
   * geometric rhythm `compute` established — only the boxes get smaller.
   */
  private static fitNodeDimensions(
    nodes: readonly ComputedLayoutNode[],
    canvas: Dimensions,
    minGutter: number,
  ): ComputedLayoutNode[] {
    if (nodes.length === 0) return [];

    const base = this.DEFAULT_NODE_DIMENSIONS.width;
    let size = base;

    // Closest pair bounds the box size: two boxes of side `s` centred `d` apart
    // clear each other when s + gutter <= d along the dominant axis.
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]!.coords;
        const b = nodes[j]!.coords;
        const separation = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
        size = Math.min(size, separation - minGutter);
      }
    }

    // Keep every box fully inside the canvas.
    for (const node of nodes) {
      const { x, y } = node.coords;
      const horizontal = Math.min(x, canvas.width - x) * 2;
      const vertical = Math.min(y, canvas.height - y) * 2;
      size = Math.min(size, horizontal - minGutter, vertical - minGutter);
    }

    const finalSize = Math.max(this.MIN_NODE_SIZE, Math.min(base, Math.floor(size)));
    if (finalSize === base) return [...nodes];

    const dimensions: Dimensions = Object.freeze({
      width: finalSize,
      height: finalSize,
    });
    return nodes.map((node) => ({ ...node, dimensions }));
  }

  /**
   * Builds edge-to-edge quadratic curves between node centres. The control
   * point is pushed along the perpendicular of the connection vector so
   * parallel edges bow apart instead of stacking into one line.
   */
  private static generatePaths(
    connections: readonly ConnectionData[],
    nodeMap: Map<string, ComputedLayoutNode>,
  ): ComputedLayoutConnection[] {
    return connections
      .filter((conn) => nodeMap.has(conn.fromId) && nodeMap.has(conn.toId))
      .map((conn) => {
        const fromNode = nodeMap.get(conn.fromId)!;
        const toNode = nodeMap.get(conn.toId)!;

        const dx = toNode.coords.x - fromNode.coords.x;
        const dy = toNode.coords.y - fromNode.coords.y;
        const length = Math.hypot(dx, dy) || 1;

        // Pull each endpoint back to the boundary of its node box so the line
        // meets the card edge instead of vanishing under it.
        const startOffsetRatio = (fromNode.dimensions.width * 0.5) / length;
        const endOffsetRatio = (toNode.dimensions.width * 0.5) / length;

        const startX = fromNode.coords.x + dx * startOffsetRatio;
        const startY = fromNode.coords.y + dy * startOffsetRatio;
        const endX = toNode.coords.x - dx * endOffsetRatio;
        const endY = toNode.coords.y - dy * endOffsetRatio;

        const midX = (startX + endX) * 0.5 + dy * 0.08;
        const midY = (startY + endY) * 0.5 - dx * 0.08;

        const pathD = `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`;

        return conn.label !== undefined
          ? { fromId: conn.fromId, toId: conn.toId, pathD, label: conn.label }
          : { fromId: conn.fromId, toId: conn.toId, pathD };
      });
  }
}
