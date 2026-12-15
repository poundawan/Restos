// Test de fumée : la page se charge sans erreur JS quand la clé Google est vide.
// Lancer : node tests/smoke.mjs  (Playwright doit être installé, localement ou globalement)
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import assert from "node:assert/strict";

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  const root = execSync("npm root -g").toString().trim();
  ({ chromium } = createRequire(root + "/")("playwright"));
}

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

const server = http.createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  try {
    const body = await readFile(join(ROOT, path.endsWith("/") ? path + "index.html" : path));
    res.writeHead(200, { "content-type": TYPES[extname(path) || ".html"] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, ok));
const url = `http://localhost:${server.address().port}/`;

// Faux Google Maps : juste ce que app.js utilise.
const FAKE_GOOGLE = `(() => {
  const PLACES = [
    { id: "a", displayName: "Trattoria", rating: 4.6, userRatingCount: 300, priceLevel: "MODERATE", hasTakeout: true, primaryType: "italian_restaurant", lat: 45.75, lng: 4.85, formattedAddress: "1 rue A", googleMapsURI: "https://maps.google.com/?cid=1" },
    { id: "b", displayName: "Sushi Bar", rating: 4.2, userRatingCount: 50, primaryType: "japanese_restaurant", lat: 45.76, lng: 4.86, formattedAddress: "2 rue B", googleMapsURI: "https://maps.google.com/?cid=2" },
    { id: "c", displayName: "Chez Test", rating: 4.8, userRatingCount: 20, priceLevel: "EXPENSIVE", hasTakeout: false, primaryType: "restaurant", lat: 45.77, lng: 4.87, formattedAddress: "3 rue C", googleMapsURI: "https://maps.google.com/?cid=3" },
  ];
  const ll = (a, b) => ({ lat: () => a, lng: () => b });
  class Map { getBounds() { return { toJSON: () => ({ south: 45.7, west: 4.8, north: 45.8, east: 4.9 }) }; } panTo() {} fitBounds() {} setCenter() {} setZoom() {} }
  class AdvancedMarkerElement { constructor(o) { Object.assign(this, o); } addListener() {} }
  class PinElement { constructor() { this.element = document.createElement("div"); } }
  function PlaceAutocompleteElement() { return document.createElement("div"); }
  const twenty = (n) => Array.from({ length: 20 }, (_, i) => ({
    id: "s" + n + "-" + i, displayName: "Saturé " + n + "-" + i, rating: i === 0 ? 3.9 : 4.6,
    userRatingCount: 10, primaryType: "restaurant", lat: 45.75, lng: 4.85, formattedAddress: "", googleMapsURI: "",
  }));
  const one = (id, name) => [{ id, displayName: name, rating: 4.5, userRatingCount: 10, primaryType: "restaurant", lat: 45.75, lng: 4.85, formattedAddress: "", googleMapsURI: "" }];
  window.__calls = 0;
  const Place = { searchByText: async (req) => {
    window.__req = req;
    const n = ++window.__calls;
    const m = window.__mode;
    let out = PLACES;
    if (m === "error") { if (n === 1) out = twenty(n); else throw new Error("quota dépassé"); }
    if (m === "empty") out = [];
    if (m === "capped") out = twenty(n);
    if (m === "race") { if (n === 1) { await new Promise((r) => setTimeout(r, 400)); out = one("lent", "Lente"); } else out = one("rapide", "Rapide"); }
    return { places: out.map((p) => ({ ...p, location: ll(p.lat, p.lng) })) };
  } };
  const libs = { maps: { Map }, places: { Place, PlaceAutocompleteElement }, marker: { AdvancedMarkerElement, PinElement } };
  window.google = { maps: { importLibrary: async (n) => libs[n] } };
  window.__restosReady();
})();`;

const browser = await chromium.launch();
const errors = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/config.js", (r) =>
    r.fulfill({ contentType: "text/javascript", body: 'export const GOOGLE_MAPS_API_KEY = "";' }));
  await page.goto(url);
  await page.waitForSelector("#key-missing", { state: "visible", timeout: 5000 });
  for (const sel of ["#minRating", "#minReviews", "#search-area", "#place-input", "#sort"]) {
    assert.equal(await page.locator(sel).count(), 1, `contrôle manquant : ${sel}`);
  }
  assert.deepEqual(errors, [], "erreurs JS sur la page");
  console.log("smoke: OK");

  // --- Scénario avec un faux Google : recherche, filtres, erreur ---
  for (const mode of ["ok", "error", "empty", "capped", "race"]) {
    const p = await browser.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.addInitScript((m) => { window.__mode = m; }, mode);
    await p.route("**/config.js", (r) =>
      r.fulfill({ contentType: "text/javascript", body: 'export const GOOGLE_MAPS_API_KEY = "TEST"; export const MAX_REQUESTS = 3; export const MIN_RATING = 4.5;' }));
    await p.route("https://maps.googleapis.com/**", (r) =>
      r.fulfill({ contentType: "text/javascript", body: FAKE_GOOGLE }));
    await p.route("https://fonts.googleapis.com/**", (r) => r.fulfill({ contentType: "text/css", body: "" }));
    await p.goto(url);
    await p.waitForFunction(() => !document.getElementById("search-area").disabled, null, { timeout: 5000 });
    await p.click("#search-area");
    if (mode === "ok") {
      await p.waitForFunction(() => /notés/.test(document.getElementById("status").textContent), null, { timeout: 5000 });
      assert.equal(await p.locator("#list li").count(), 2, "le resto noté 4,2 doit être écarté");
      const req = await p.evaluate(() => window.__req);
      assert.deepEqual(req.locationRestriction, { south: 45.7, west: 4.8, north: 45.8, east: 4.9 });
      assert.match(await p.textContent("#status"), /2 restaurants notés 4,5 ou plus/);
      assert.equal(await p.inputValue("#minRating"), "4.5");
      assert.equal(req.minRating, 4.5);
      assert.equal(await p.locator("#cuisines input").count(), 2);
      await p.fill("#minReviews", "100");
      assert.equal(await p.locator("#list li").count(), 1);
      await p.fill("#minReviews", "0");
      await p.uncheck("#includeNoPrice");
      assert.equal(await p.locator("#list li").count(), 2);
      await p.check("#includeNoPrice");
      assert.ok(req.fields.includes("hasTakeout"), "champ hasTakeout non demandé à Google");
      await p.check("#takeoutOnly");
      assert.deepEqual(await p.locator("#list li .name").allTextContents(), ["Trattoria"]);
      assert.match(await p.textContent("#list li .meta"), /à emporter/);
      await p.uncheck("#takeoutOnly");
      assert.equal(await p.textContent("#list li:first-child .name"), "Chez Test");
    } else if (mode === "error") {
      await p.waitForSelector("#status.error", { timeout: 5000 });
      assert.match(await p.textContent("#status"), /quota dépassé/);
      assert.ok(await p.locator("#list li").count() > 0, "résultats déjà obtenus perdus après l'erreur");
    } else if (mode === "empty") {
      await p.waitForFunction(() => /Aucun restaurant noté 4,5 ou plus/.test(document.getElementById("status").textContent), null, { timeout: 5000 });
    } else if (mode === "capped") {
      await p.waitForFunction(() => /Zone trop grande/.test(document.getElementById("status").textContent), null, { timeout: 5000 });
      assert.equal(await p.evaluate(() => window.__calls), 3, "plafond MAX_REQUESTS de config.js non respecté, ou saturation mal détectée");
    } else if (mode === "race") {
      await p.click("#search-area"); // relance pendant que la 1re recherche attend Google
      await p.waitForTimeout(800);
      const names = await p.locator("#list li .name").allTextContents();
      assert.deepEqual(names, ["Rapide"], "l'ancienne recherche a réécrit les résultats");
    }
    assert.deepEqual(errs, [], `erreurs JS (${mode})`);
    await p.close();
    console.log(`smoke (${mode}): OK`);
  }
} finally {
  await browser.close();
  server.close();
}
