/**
 * The browser's localStorage, or null when there is none. Looked up on use because even reading
 * the property can throw. Its calls can throw too, so each store still guards its own.
 */
export function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
