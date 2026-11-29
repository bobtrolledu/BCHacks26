import { describe, expect, it } from "vitest";
import { projectTo2d } from "./projection";

/** Unit vectors in 8 dimensions, built from a direction and a little offset. */
const vector = (values: number[]) => values;

describe("projectTo2d", () => {
  it("keeps similar vectors together and dissimilar ones apart", () => {
    const sedans = [vector([1, 0.9, 0, 0, 0, 0, 0.1, 0]), vector([0.95, 1, 0, 0, 0, 0, 0, 0.1]), vector([1, 1, 0.05, 0, 0, 0, 0, 0])];
    const trucks = [vector([0, 0, 1, 0.9, 0, 0.1, 0, 0]), vector([0, 0, 0.9, 1, 0.1, 0, 0, 0]), vector([0.05, 0, 1, 1, 0, 0, 0, 0])];
    const points = projectTo2d([...sedans, ...trucks]);
    const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
    const within = Math.max(distance(points[0], points[1]), distance(points[3], points[4]));
    const across = Math.min(distance(points[0], points[3]), distance(points[2], points[5]));
    expect(across).toBeGreaterThan(within);
  });

  it("is deterministic and stays inside the unit square", () => {
    const input = [[1, 2, 3], [3, 2, 1], [2, 2, 2], [0, 5, 1]];
    const first = projectTo2d(input);
    expect(projectTo2d(input)).toEqual(first);
    for (const point of first) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(1);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(1);
    }
  });

  it("handles no vectors and a single vector", () => {
    expect(projectTo2d([])).toEqual([]);
    expect(projectTo2d([[1, 2]])).toEqual([{ x: 0.5, y: 0.5 }]);
  });
});
