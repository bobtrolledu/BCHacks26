import { describe, expect, it } from "vitest";
import { closeToBest, excerptAround, reciprocalRankFusion } from "./fusion";

describe("reciprocalRankFusion", () => {
  it("ranks items found by several lists above items found by one", () => {
    const scores = reciprocalRankFusion([["a", "b", "c"], ["b", "d"], ["b", "a"]]);
    const ranked = [...scores].sort((x, y) => y[1] - x[1]).map(([id]) => id);
    expect(ranked[0]).toBe("b");
    expect(ranked[1]).toBe("a");
    expect(scores.get("d")).toBeLessThan(scores.get("a")!);
  });

  it("counts a repeated id once per list", () => {
    const scores = reciprocalRankFusion([["a", "a", "b"]]);
    expect(scores.get("a")).toBeCloseTo(1 / 61);
    expect(scores.get("b")).toBeCloseTo(1 / 62);
  });
});

describe("excerptAround", () => {
  it("returns short text unchanged and centres long text on the keyword", () => {
    expect(excerptAround("Short  message.", ["x"])).toBe("Short message.");
    const long = `${"filler ".repeat(60)}we want a Porsche 911 Carrera ${"padding ".repeat(60)}`;
    const excerpt = excerptAround(long, ["porsche"], 120);
    expect(excerpt).toContain("Porsche 911");
    expect(excerpt.startsWith("…")).toBe(true);
    expect(excerpt.endsWith("…")).toBe(true);
    expect(excerpt.length).toBeLessThanOrEqual(125);
  });
});

describe("closeToBest", () => {
  const rows = [0.42, 0.41, 0.36, 0.33, 0.31, 0.2].map((similarity, index) => ({ id: `c${index}`, similarity }));

  it("keeps only results near the best one", () => {
    expect(closeToBest(rows, 0.3, 0.04).map((row) => row.id)).toEqual(["c0", "c1"]);
  });

  it("never keeps anything below the floor", () => {
    expect(closeToBest(rows.slice(4), 0.3, 0.5).map((row) => row.id)).toEqual(["c4"]);
    expect(closeToBest([], 0.3, 0.04)).toEqual([]);
  });
});
