import { version } from "../../package.json";
import { aboutCard } from "./aboutModel";
import { IS_BETA } from "./beta";

/** This build's About card, shown from the title and the game menu. */
export const ABOUT = aboutCard(version, IS_BETA);
