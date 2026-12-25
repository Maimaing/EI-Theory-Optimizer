// Evolutionary optimization helpers (mutation, crossover, elite deduplication).

export function snapToStep(val, min, max, step) {
  const clamped = Math.min(max, Math.max(min, val));
  if (!step || step <= 0) return clamped;
  const snapped = min + Math.round((clamped - min) / step) * step;
  return Number(Math.min(max, Math.max(min, snapped)).toFixed(6));
}

export function mutateParams(baseParams, paramSpace, intensity = 1.0) {
  const next = { ...baseParams };
  const numChanges = 1 + Math.floor(Math.random() * Math.min(3, paramSpace.length));
  for (let c = 0; c < numChanges; c++) {
    const spec = paramSpace[Math.floor(Math.random() * paramSpace.length)];
    if (spec.type === "choice") {
      if (Math.random() < 0.4 * intensity) next[spec.key] = spec.choices[Math.floor(Math.random() * spec.choices.length)];
    } else {
      const span = spec.max - spec.min;
      const delta = (Math.random() * 2 - 1) * span * 0.25 * intensity;
      const raw = (next[spec.key] ?? spec.min) + delta;
      next[spec.key] = spec.type === "int" ? Math.round(snapToStep(raw, spec.min, spec.max, spec.step)) : snapToStep(raw, spec.min, spec.max, spec.step);
    }
  }
  return next;
}

export function crossoverParams(p1, p2, paramSpace) {
  const child = { ...p1 };
  for (const spec of paramSpace) if (Math.random() < 0.5) child[spec.key] = p2[spec.key];
  return child;
}

export function insertEliteDistinct(elites, candidate, mod, maxElites = 8, isSingle = false) {
  const key = mod.getEffectiveParamsKey(candidate.params);
  const isBetter = (a, b) => isSingle ? ((a.tauH || 0) > (b.tauH || 0)) : (a.totalTimeSec < b.totalTimeSec);
  const byKey = elites.findIndex((e) => mod.getEffectiveParamsKey(e.params) === key);
  if (byKey !== -1) {
    if (isBetter(candidate, elites[byKey])) elites[byKey] = candidate;
  } else {
    const byScore = elites.findIndex((e) => isSingle
      ? Math.abs((e.tauH || 0) - (candidate.tauH || 0)) < 1e-6
      : Math.abs(e.totalTimeSec - candidate.totalTimeSec) < 0.5
    );
    if (byScore !== -1) {
      if (isBetter(candidate, elites[byScore])) elites[byScore] = candidate;
    } else {
      elites.push(candidate);
    }
  }
  elites.sort((a, b) => isSingle ? ((b.tauH || 0) - (a.tauH || 0)) : (a.totalTimeSec - b.totalTimeSec));
  if (elites.length > maxElites) elites.length = maxElites;
}
