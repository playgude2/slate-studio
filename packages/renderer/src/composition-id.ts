/**
 * The composition id, isolated in a module with no React or Remotion imports.
 *
 * `render.ts` runs inside a Next.js server bundle, where importing anything that
 * pulls in `remotion` fails: the React Server Component build of React has no
 * `createContext`. Keeping the id here lets the render path reference it without
 * dragging the component tree along.
 */
export const COMPOSITION_ID = "WhiteboardVideo";
