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
    { id: "a", displayName: "Trattoria", rating: 4.6, userRatingCount: 300, priceLevel: "MODERATE", primaryType: "italian_restaurant", lat: 45.75, lng: 4.85, formattedAddress: "1 rue A", googleMapsURI: "https://maps.google.com/?cid=1" },
    { id: "b", displayName: "Sushi Bar", rating: 4.2, userRatingCount: 50, primaryType: "japanese_restaurant", lat: 45.76, lng: 4.86, formattedAddress: "2 rue B", googleMapsURI: "https://maps.google.com/?cid=2" },
    { id: "c", displayName: "Chez Test", rating: 4.8, userRatingCount: 20, priceLevel: "EXPENSIVE", primaryType: "restaurant", lat: 45.77, lng: 4.87, formattedAddress: "3 rue C", googleMapsURI: "https://maps.google.com/?cid=3" },
  ];
  const ll = (a, b) => ({ lat: () => a, lng: () => b });
  class Map { getBounds() { return { toJSON: () => ({ south: 45.7, west: 4.8, north: 45.8, east: 4.9 }) }; } panTo() {} fitBounds() {} setCenter() {} setZoom() {} }
  class AdvancedMarkerElement { constructor(o) { Object.assign(this, o); } addListener() {} }
  class PinElement { constructor() { this.element = document.createElement("div"); } }
  function PlaceAutocompleteElement() { return document.createElement("div"); }
  const Place = { searchByText: async (req) => {
    window.__req = req;
    if (window.__mode === "error") throw new Error("quota dépassé");
    return { places: PLACES.map((p) => ({ ...p, location: ll(p.lat, p.lng) })) };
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
  await page.goto(url);
  await page.waitForSelector("#key-missing", { state: "visible", timeout: 5000 });
  for (const sel of ["#minRating", "#minReviews", "#search-area", "#place-input", "#sort"]) {
    assert.equal(await page.locator(sel).count(), 1, `contrôle manquant : ${sel}`);
  }
  assert.deepEqual(errors, [], "erreurs JS sur la page");
  console.log("smoke: OK");

  // --- Scénario avec un faux Google : recherche, filtres, erreur ---
  for (const mode of ["ok", "error"]) {
    const p = await browser.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.addInitScript((m) => { window.__mode = m; }, mode);
    await p.route("**/config.js", (r) =>
      r.fulfill({ contentType: "text/javascript", body: 'export const GOOGLE_MAPS_API_KEY = "TEST";' }));
    await p.route("https://maps.googleapis.com/**", (r) =>
      r.fulfill({ contentType: "text/javascript", body: FAKE_GOOGLE }));
    await p.route("https://fonts.googleapis.com/**", (r) => r.fulfill({ contentType: "text/css", body: "" }));
    await p.goto(url);
    await p.waitForFunction(() => !document.getElementById("search-area").disabled, null, { timeout: 5000 });
    await p.click("#search-area");
    if (mode === "ok") {
      await p.waitForFunction(() => document.querySelectorAll("#list li").length === 3, null, { timeout: 5000 });
      const req = await p.evaluate(() => window.__req);
      assert.equal(req.minRating, 4);
      assert.deepEqual(req.locationRestriction, { south: 45.7, west: 4.8, north: 45.8, east: 4.9 });
      assert.match(await p.textContent("#status"), /3 restaurants notés 4 ou plus/);
      assert.equal(await p.locator("#cuisines input").count(), 3);
      await p.fill("#minReviews", "100");
      assert.equal(await p.locator("#list li").count(), 1);
      await p.fill("#minReviews", "0");
      await p.uncheck("#includeNoPrice");
      assert.equal(await p.locator("#list li").count(), 2);
      assert.equal(await p.textContent("#list li:first-child .name"), "Chez Test");
    } else {
      await p.waitForSelector("#status.error", { timeout: 5000 });
      assert.match(await p.textContent("#status"), /quota dépassé/);
    }
    assert.deepEqual(errs, [], `erreurs JS (${mode})`);
    await p.close();
    console.log(`smoke (${mode}): OK`);
  }
} finally {
  await browser.close();
  server.close();
}
