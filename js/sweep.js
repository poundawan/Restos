// Balayage adaptatif : une recherche Google renvoie au plus 20 résultats,
// donc une zone saturée est découpée en 4 quarts, récursivement.

export function splitBounds({ south, west, north, east }) {
  const midLat = (south + north) / 2;
  const midLng = (west + east) / 2;
  return [
    { south, west, north: midLat, east: midLng },
    { south, west: midLng, north: midLat, east },
    { south: midLat, west, north, east: midLng },
    { south: midLat, west: midLng, north, east },
  ];
}

export async function sweep(bounds, search, opts = {}) {
  const {
    maxDepth = 6,
    maxRequests = 150,
    saturation = 20,
    onProgress = () => {},
    isCancelled = () => false,
  } = opts;

  const found = new Map();
  const queue = [{ bounds, depth: 0 }]; // largeur d'abord : un balayage plafonné reste homogène
  let requests = 0;
  let partial = false;
  let cancelled = false;

  while (queue.length) {
    if (isCancelled()) { cancelled = true; break; }
    if (requests >= maxRequests) { partial = true; break; }

    const { bounds: b, depth } = queue.shift();
    requests++;
    let results;
    try {
      results = await search(b);
    } catch (err) {
      err.partial = [...found.values()];
      err.requests = requests;
      throw err;
    }
    for (const r of results) if (!found.has(r.id)) found.set(r.id, r);
    onProgress({ requests, found: found.size });

    if (results.length >= saturation) {
      if (depth < maxDepth) {
        for (const q of splitBounds(b)) queue.push({ bounds: q, depth: depth + 1 });
      } else {
        partial = true;
      }
    }
  }

  return { items: [...found.values()], requests, partial, cancelled };
}
