import { version } from "../../package.json";

/** Whether a version is a beta (GLOSSARY.md): any release before 1.0.0, its own pre-releases included. */
export function isBeta(v: string): boolean {
  return /^(0\.|1\.0\.0-)/.test(v);
}

/** This build is a beta: the title screen's logo wears the Beta sticker. Releasing 1.0.0 ends it. */
export const IS_BETA = isBeta(version);
