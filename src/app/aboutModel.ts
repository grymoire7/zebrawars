// The About card's words, apart from the build's version (about.ts), so the browser tests can import
// them in Node, which cannot load package.json.

export const ABOUT_COPY = {
  title: "About Zebra Wars",
  version: (version: string): string => `Version ${version}`,
  beta: "This is a beta: the game is still being tested, and your feedback helps make it better.",
  report: "If you report a problem, please include the version number.",
} as const;

export interface AboutCard {
  readonly title: string;
  readonly lines: readonly string[];
}

/** What About says of a release; the beta line only while `beta` lasts. */
export function aboutCard(version: string, beta: boolean): AboutCard {
  return {
    title: ABOUT_COPY.title,
    lines: [
      ABOUT_COPY.version(version),
      ...(beta ? [ABOUT_COPY.beta] : []),
      ABOUT_COPY.report,
    ],
  };
}
