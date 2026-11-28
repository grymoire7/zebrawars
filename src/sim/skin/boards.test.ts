import { describe, expect, it } from "vitest";
import {
  SKIN_BOARDS,
  SKIN_SIZE,
  blockedOf,
  boardById,
  isConnected,
  pickBoard,
  type SkinBoard,
} from "./boards";

const grid = (rows: string[]): SkinBoard => ({ id: "t", name: "t", rows });

const LEGAL = {
  plus: [".....", "..*..", ".***.", "..*..", "....."],
  corners: ["*...*", ".....", "..*..", ".....", "*...*"],
  columns: ["..*..", "..*..", "*...*", "..*..", "..*.."],
  scatter: [".**..", "....*", "*...*", "*....", "..**."],
};
const ILLEGAL = {
  wall: [".*..*", ".****", ".*..*", "**..*", ".****"],
  ring: [".....", ".***.", ".*.*.", ".***.", "....."],
};

describe("skin boards", () => {
  it("parses blocked tile indexes", () => {
    expect(blockedOf(grid(LEGAL.plus))).toEqual([7, 11, 12, 13, 17]);
  });

  it("accepts connected grids and rejects walled-off pockets", () => {
    for (const rows of Object.values(LEGAL)) {
      expect(isConnected(grid(rows))).toBe(true);
    }
    for (const rows of Object.values(ILLEGAL)) {
      expect(isConnected(grid(rows))).toBe(false);
    }
    expect(isConnected(grid(Array(5).fill("*****")))).toBe(false);
  });

  it("every board is well formed, connected and distinct", () => {
    const ids = new Set<string>();
    const blocked = new Set<string>();
    for (const b of SKIN_BOARDS) {
      expect(b.rows).toHaveLength(SKIN_SIZE);
      for (const r of b.rows) expect(r).toMatch(/^[.*]{5}$/);
      expect(isConnected(b)).toBe(true);
      ids.add(b.id);
      blocked.add(blockedOf(b).join(","));
    }
    expect(ids.size).toBe(SKIN_BOARDS.length);
    expect(blocked.size).toBe(SKIN_BOARDS.length);
  });

  it("looks boards up by id", () => {
    expect(boardById("plus").id).toBe("plus");
    expect(() => boardById("x")).toThrow("unknown skin board x");
  });

  it("picks deterministically and honours avoid", () => {
    expect(pickBoard(7)).toBe(pickBoard(7));
    const x = pickBoard(1).id;
    for (let seed = 1; seed <= 50; seed++) {
      expect(pickBoard(seed, [x]).id).not.toBe(x);
    }
    const all = SKIN_BOARDS.map((b) => b.id);
    for (let seed = 1; seed <= 50; seed++) {
      expect(SKIN_BOARDS).toContain(pickBoard(seed, all));
    }
  });

  it("with all but one board avoided, picks the remaining board", () => {
    for (const keep of SKIN_BOARDS) {
      const avoid = SKIN_BOARDS.filter((b) => b !== keep).map((b) => b.id);
      for (let seed = 1; seed <= 50; seed++) {
        expect(pickBoard(seed, avoid).id).toBe(keep.id);
      }
    }
  });
});
