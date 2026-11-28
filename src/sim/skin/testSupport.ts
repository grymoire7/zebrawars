// Test-only helper. Production code must never import this file.
import { SKIN_SIZE } from "./boards";
import type { SkinSide, SkinState, SkinTile } from "./rules";

/**
 * Builds a state from a drawing: `.` empty, `*` blocked, `1`-`9` that many player dots and
 * `a`-`i` 1-9 germ dots. `moves` is the total dot count (so dots == moves holds) and there is
 * no winner. The drawing may hold tiles over capacity; real play never leaves one, except after a winning move.
 */
export function stateFrom(
  rows: readonly string[],
  toMove: SkinSide = "player",
): SkinState {
  if (rows.length !== SKIN_SIZE || rows.some((r) => r.length !== SKIN_SIZE)) {
    throw new Error("a drawing is five rows of five characters");
  }
  const blocked: number[] = [];
  const tiles: SkinTile[] = [];
  let moves = 0;
  rows.forEach((row, r) => {
    for (let c = 0; c < SKIN_SIZE; c++) {
      const ch = row[c];
      if (ch === "*") {
        blocked.push(r * SKIN_SIZE + c);
        tiles.push({ owner: null, dots: 0 });
      } else if (ch === ".") {
        tiles.push({ owner: null, dots: 0 });
      } else if (ch >= "1" && ch <= "9") {
        const dots = Number(ch);
        moves += dots;
        tiles.push({ owner: "player", dots });
      } else if (ch >= "a" && ch <= "i") {
        const dots = ch.charCodeAt(0) - 96;
        moves += dots;
        tiles.push({ owner: "germ", dots });
      } else {
        throw new Error(`unknown drawing character ${ch}`);
      }
    }
  });
  return { boardId: "test", blocked, tiles, toMove, moves, winner: null };
}
