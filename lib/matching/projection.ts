/**
 * Principal component analysis to two dimensions, for drawing the embeddings
 * on a flat map. Pure and deterministic: the same vectors always give the same
 * picture. Uses power iteration with deflation, so no library is needed; with
 * about a hundred 1536-dimension vectors it takes a few milliseconds.
 *
 * A flat map can only approximate closeness in 1536 dimensions. Matches are
 * decided by the scorer, never by these positions.
 */

const ITERATIONS = 100;

function dot(a: number[], b: number[]): number {
  let sum = 0;
  for (let index = 0; index < a.length; index += 1) sum += a[index] * b[index];
  return sum;
}

function normalize(vector: number[]): number[] {
  const length = Math.sqrt(dot(vector, vector)) || 1;
  return vector.map((value) => value / length);
}

/** The top principal component of centred rows, found by repeatedly applying Xᵀ·X to a fixed starting vector. */
function topComponent(rows: number[][], dimensions: number): number[] {
  // Fixed, non-symmetric start so the result is the same on every run.
  let component = normalize(Array.from({ length: dimensions }, (_, index) => 1 + (index % 7) / 10));
  for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
    const next = new Array<number>(dimensions).fill(0);
    for (const row of rows) {
      const projection = dot(row, component);
      for (let index = 0; index < dimensions; index += 1) next[index] += projection * row[index];
    }
    component = normalize(next);
  }
  return component;
}

/** Each vector placed at (x, y) in [0, 1] × [0, 1] by its first two principal components. */
export function projectTo2d(vectors: number[][]): { x: number; y: number }[] {
  if (vectors.length === 0) return [];
  if (vectors.length === 1) return [{ x: 0.5, y: 0.5 }];
  const dimensions = vectors[0].length;
  const mean = new Array<number>(dimensions).fill(0);
  for (const vector of vectors) for (let index = 0; index < dimensions; index += 1) mean[index] += vector[index] / vectors.length;
  const centred = vectors.map((vector) => vector.map((value, index) => value - mean[index]));

  const first = topComponent(centred, dimensions);
  // Remove the first component, then find the next one.
  const deflated = centred.map((row) => {
    const projection = dot(row, first);
    return row.map((value, index) => value - projection * first[index]);
  });
  const second = topComponent(deflated, dimensions);

  const raw = centred.map((row) => ({ x: dot(row, first), y: dot(row, second) }));
  const scale = (values: number[]) => {
    const min = Math.min(...values);
    const span = Math.max(...values) - min || 1;
    return values.map((value) => (value - min) / span);
  };
  const xs = scale(raw.map((point) => point.x));
  const ys = scale(raw.map((point) => point.y));
  return raw.map((_, index) => ({ x: xs[index], y: ys[index] }));
}
