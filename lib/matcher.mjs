// Smart Part-Code & Fuzzy Auto-Matcher for PiMissingPiece
// Matches "wanted" (missing piece bounties) against "spare" (available spare parts)
// using normalized part codes, category alignment, and token overlap.

function normTokens(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function scoreMatch(wanted, spare) {
  if (!wanted || !spare) return 0;
  if (wanted.status !== "open" || spare.status !== "open") return 0;

  let score = 0;
  const wCode = String(wanted.partCode || "").trim().toLowerCase();
  const sCode = String(spare.partCode || "").trim().toLowerCase();

  // Exact or substring part-code match is highest signal
  if (wCode && sCode) {
    if (wCode === sCode) score += 70;
    else if (wCode.includes(sCode) || sCode.includes(wCode)) score += 45;
  }

  // Same category
  if (wanted.category && wanted.category === spare.category) {
    score += 20;
  }

  // Title + description token overlap
  const wToks = new Set(normTokens(`${wanted.title} ${wanted.description} ${wanted.partCode}`));
  const sToks = new Set(normTokens(`${spare.title} ${spare.description} ${spare.partCode}`));
  let overlap = 0;
  for (const t of wToks) {
    if (sToks.has(t)) overlap++;
  }
  const denom = Math.max(1, Math.min(wToks.size, sToks.size));
  score += Math.round((overlap / denom) * 35);

  return Math.min(100, score);
}

export function findSmartMatches(items, minScore = 40) {
  const wanted = items.filter((i) => i.type === "wanted" && i.status === "open");
  const spares = items.filter((i) => i.type === "spare" && i.status === "open");
  const matches = [];

  for (const w of wanted) {
    for (const s of spares) {
      const confidence = scoreMatch(w, s);
      if (confidence >= minScore) {
        matches.push({
          id: `${w.id}__${s.id}`,
          confidence,
          wanted: w,
          spare: s,
        });
      }
    }
  }
  matches.sort((a, b) => b.confidence - a.confidence);
  return matches;
}
