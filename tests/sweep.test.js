import { test } from "node:test";
import assert from "node:assert/strict";
import { splitBounds, sweep } from "../js/sweep.js";

// Fausse recherche Google : renvoie les points contenus dans la zone, tronqués à 20.
const fakeSearch = (points, log = []) => async (b) => {
  log.push(b);
  return points
    .filter((p) => p.lat >= b.south && p.lat <= b.north && p.lng >= b.west && p.lng <= b.east)
    .slice(0, 20);
};

// n points en grille régulière dans [0,1]x[0,1], hors des lignes de découpe.
const grid = (n) => {
  const side = Math.ceil(Math.sqrt(n));
  const pts = [];
  for (let i = 0; i < n; i++) {
    pts.push({ id: `p${i}`, lat: ((i % side) + 0.37) / side, lng: (Math.floor(i / side) + 0.41) / side });
  }
  return pts;
};

const ZONE = { south: 0, west: 0, north: 1, east: 1 };

test("splitBounds découpe une zone en 4 quarts qui la recouvrent", () => {
  const q = splitBounds({ south: 0, west: 0, north: 2, east: 2 });
  assert.equal(q.length, 4);
  for (const b of q) {
    assert.equal(b.north - b.south, 1);
    assert.equal(b.east - b.west, 1);
  }
  assert.equal(Math.min(...q.map((b) => b.south)), 0);
  assert.equal(Math.max(...q.map((b) => b.north)), 2);
  assert.equal(Math.min(...q.map((b) => b.west)), 0);
  assert.equal(Math.max(...q.map((b) => b.east)), 2);
});

test("une zone non saturée ne fait qu'une requête", async () => {
  const res = await sweep(ZONE, fakeSearch(grid(5)));
  assert.equal(res.requests, 1);
  assert.equal(res.items.length, 5);
  assert.equal(res.partial, false);
  assert.equal(res.cancelled, false);
});

test("une zone saturée est découpée jusqu'à trouver tous les restaurants", async () => {
  const res = await sweep(ZONE, fakeSearch(grid(50)));
  assert.equal(res.items.length, 50);
  assert.ok(res.requests > 1);
  assert.equal(res.partial, false);
});

test("un même restaurant renvoyé par deux quarts n'est compté qu'une fois", async () => {
  const pts = grid(25);
  pts.push({ id: "frontiere", lat: 0.5, lng: 0.5 });
  const res = await sweep(ZONE, fakeSearch(pts));
  assert.equal(res.items.filter((p) => p.id === "frontiere").length, 1);
  assert.equal(res.items.length, 26);
});

test("le plafond de requêtes arrête le balayage et signale un résultat partiel", async () => {
  const dense = grid(500);
  const res = await sweep(ZONE, fakeSearch(dense), { maxRequests: 3 });
  assert.equal(res.requests, 3);
  assert.equal(res.partial, true);
});

test("au plafond, le balayage a couvert toute la zone de façon homogène (largeur d'abord)", async () => {
  const res = await sweep(ZONE, fakeSearch(grid(500)), { maxRequests: 5 });
  const ne = res.items.filter((p) => p.lat > 0.5 && p.lng > 0.5);
  const se = res.items.filter((p) => p.lat < 0.5 && p.lng > 0.5);
  assert.ok(ne.length > 0, "quart nord-est jamais exploré");
  assert.ok(se.length > 0, "quart sud-est jamais exploré");
});

test("une zone saturée à la profondeur maximale est signalée partielle", async () => {
  const res = await sweep(ZONE, fakeSearch(grid(50)), { maxDepth: 0 });
  assert.equal(res.requests, 1);
  assert.equal(res.items.length, 20);
  assert.equal(res.partial, true);
});

test("une erreur Google rejette en gardant les résultats déjà trouvés", async () => {
  let n = 0;
  const inner = fakeSearch(grid(50));
  const failing = async (b) => {
    n++;
    if (n === 2) throw new Error("quota");
    return inner(b);
  };
  await assert.rejects(sweep(ZONE, failing), (err) => {
    assert.equal(err.message, "quota");
    assert.equal(err.partial.length, 20);
    assert.equal(err.requests, 2);
    return true;
  });
});

test("une annulation arrête le balayage avant la requête suivante", async () => {
  let calls = 0;
  const inner = fakeSearch(grid(50));
  const res = await sweep(ZONE, async (b) => { calls++; return inner(b); }, {
    isCancelled: () => calls >= 1,
  });
  assert.equal(res.cancelled, true);
  assert.equal(res.requests, 1);
});

test("onProgress est appelé après chaque requête", async () => {
  const seen = [];
  const res = await sweep(ZONE, fakeSearch(grid(50)), { onProgress: (p) => seen.push(p) });
  assert.equal(seen.length, res.requests);
  assert.deepEqual(seen.map((p) => p.requests), seen.map((_, i) => i + 1));
  assert.equal(seen.at(-1).found, 50);
});
