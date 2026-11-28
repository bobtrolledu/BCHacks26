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
