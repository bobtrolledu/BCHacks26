/**
 * Reciprocal rank fusion: combines several ranked lists into one score per
 * item. An item ranked highly in any list scores well; appearing in several
 * lists scores better. `k` damps the influence of any single list.
 */
export function reciprocalRankFusion(lists: string[][], k = 60): Map<string, number> {
  const scores = new Map<string, number>();
  for (const list of lists) {
    const seen = new Set<string>();
    let rank = 0;
    for (const id of list) {
      if (seen.has(id)) continue;
      seen.add(id);
      rank += 1;
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + rank));
    }
  }
  return scores;
}

/**
 * Keeps only the results close to the best one. Every conversation in a car
 * dealership is somewhat similar to every car question, so a fixed floor alone
 * lets in nearly everything; what separates a real hit is how near it is to
 * the top result. Assumes `rows` is sorted best first.
 */
export function closeToBest<T extends { similarity: number }>(rows: T[], floor: number, margin: number): T[] {
  if (rows.length === 0) return rows;
  const cutoff = Math.max(floor, rows[0].similarity - margin);
  return rows.filter((row) => row.similarity >= cutoff);
}

/** A short excerpt of `content` centred on the first matching keyword, cut at word boundaries. */
export function excerptAround(content: string, keywords: string[], maxLength = 220): string {
  const flat = content.replace(/\s+/g, " ").trim();
  if (flat.length <= maxLength) return flat;

  const lower = flat.toLowerCase();
  const hit = keywords.map((keyword) => lower.indexOf(keyword.toLowerCase())).filter((index) => index >= 0).sort((a, b) => a - b)[0];
  const start = hit === undefined ? 0 : Math.max(0, hit - Math.floor(maxLength / 3));
  let slice = flat.slice(start, start + maxLength);
  if (start > 0) slice = `…${slice.slice(slice.indexOf(" ") + 1)}`;
  if (start + maxLength < flat.length) slice = `${slice.slice(0, slice.lastIndexOf(" "))}…`;
  return slice;
}
