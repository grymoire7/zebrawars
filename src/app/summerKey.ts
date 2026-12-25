/**
 * The localStorage key of the held summer's save. On its own because the menus need only the key, and
 * the browser tests import the menus in Node, which cannot load the package.json that summerStore.ts
 * reaches through savedRun.ts.
 */
export const SUMMER_KEY = "zebrawars.summer";
