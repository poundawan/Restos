// Branchement Google Maps + interface. La logique testable vit dans filters.js et sweep.js.
import * as config from "../config.js";
import { cuisineLabel, priceFromLevel, cuisinesOf, applyFilters, sortRestos } from "./filters.js";
import { sweep } from "./sweep.js";

const $ = (id) => document.getElementById(id);
const LYON = { lat: 45.764, lng: 4.8357 };
const FIELDS = ["id", "displayName", "rating", "userRatingCount", "priceLevel", "primaryType",
  "location", "formattedAddress", "googleMapsURI", "hasTakeout"];

const MIN_RATING = config.MIN_RATING ?? 4;
// Google n'accepte minRating que par pas de 0,5 et arrondit au-dessus : on lui envoie
// le pas inférieur (4,4 → 4) et on applique le seuil exact nous-mêmes.
const GOOGLE_MIN_RATING = Math.floor(MIN_RATING * 2) / 2;
const MIN_LABEL = String(MIN_RATING).replace(".", ",");

const state = {
  restos: [],
  cuisines: new Set(),
  selected: null,
  generation: 0,
  stopRequested: false,
};
let map, Place, AdvancedMarkerElement, PinElement;
let markers = new Map();

// ---------- Statut ----------
function setStatus(text, isError = false) {
  const el = $("status");
  el.textContent = text;
  el.classList.toggle("error", isError);
}
const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

// ---------- Filtres ----------
function readFilters() {
  const prices = new Set(
    [...document.querySelectorAll('input[name="price"]:checked')].map((c) => Number(c.value)),
  );
  return {
    cuisines: state.cuisines,
    minRating: Number($("minRating").value),
    minReviews: Math.max(0, Number($("minReviews").value) || 0),
    prices,
    includeNoPrice: $("includeNoPrice").checked,
    takeoutOnly: $("takeoutOnly").checked,
  };
}

function renderCuisines() {
  const box = $("cuisines");
  box.replaceChildren();
  const list = cuisinesOf(state.restos);
  if (!list.length) {
    const p = document.createElement("p");
    p.className = "hint";
    p.textContent = "Les cuisines apparaissent après une recherche.";
    box.append(p);
    return;
  }
  // On oublie les cuisines cochées qui n'existent plus dans les résultats.
  const labels = new Set(list.map((c) => c.label));
  for (const c of [...state.cuisines]) if (!labels.has(c)) state.cuisines.delete(c);
  for (const { label, count } of list) {
    const l = document.createElement("label");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = state.cuisines.has(label);
    cb.addEventListener("change", () => {
      cb.checked ? state.cuisines.add(label) : state.cuisines.delete(label);
      render();
    });
    const name = document.createElement("span");
    name.textContent = label;
    const n = document.createElement("span");
    n.className = "n";
    n.textContent = count;
    l.append(cb, name, n);
    box.append(l);
  }
}

// ---------- Liste + carte ----------
const euros = (p) => (p ? "€".repeat(p) : "prix ?");
const fmtRating = (r) => r.toFixed(1).replace(".", ",");

function render() {
  const shown = sortRestos(applyFilters(state.restos, readFilters()), $("sort").value);
  $("count").textContent = `${plural(shown.length, "restaurant")}${state.restos.length ? ` sur ${state.restos.length}` : ""}`;

  const list = $("list");
  list.replaceChildren();
  if (state.restos.length && !shown.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "Aucun restaurant ne correspond à ces filtres.";
    list.append(li);
  }
  for (const r of shown) {
    const li = document.createElement("li");
    li.dataset.id = r.id;
    li.classList.toggle("on", r.id === state.selected);
    const a = document.createElement("a");
    a.className = "name";
    a.textContent = r.name;
    if (r.url.startsWith("https://")) { a.href = r.url; a.target = "_blank"; a.rel = "noopener"; }
    a.addEventListener("click", (e) => e.stopPropagation());
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = [r.cuisine, euros(r.price), r.takeout ? "à emporter" : null, r.address]
      .filter(Boolean).join(" · ");
    const score = document.createElement("span");
    score.className = "score";
    score.textContent = `★ ${fmtRating(r.rating)}`;
    const small = document.createElement("small");
    small.textContent = `${r.reviews} avis`;
    score.append(small);
    li.append(a, score, meta);
    li.addEventListener("click", () => select(r.id, true));
    list.append(li);
  }
  renderMarkers(shown);
}

function pin(selected) {
  return new PinElement({
    background: selected ? "#7c2d12" : "#c2410c",
    borderColor: "#ffffff",
    glyphColor: "#ffffff",
    scale: selected ? 1.3 : 0.9,
  }).element;
}

function renderMarkers(shown) {
  if (!map) return;
  const keep = new Set(shown.map((r) => r.id));
  for (const [id, m] of markers) if (!keep.has(id)) { m.map = null; markers.delete(id); }
  for (const r of shown) {
    let m = markers.get(r.id);
    if (!m) {
      m = new AdvancedMarkerElement({ map, position: { lat: r.lat, lng: r.lng }, title: r.name });
      m.addListener("click", () => select(r.id, false));
      markers.set(r.id, m);
    }
    m.content = pin(r.id === state.selected);
    m.zIndex = r.id === state.selected ? 1000 : null;
  }
}

function select(id, fromList) {
  state.selected = id;
  render();
  const r = state.restos.find((x) => x.id === id);
  if (fromList && r && map) map.panTo({ lat: r.lat, lng: r.lng });
  if (!fromList) {
    const li = document.querySelector(`#list li[data-id="${CSS.escape(id)}"]`);
    li?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

// ---------- Recherche Google ----------
function toResto(p) {
  return {
    id: p.id,
    name: p.displayName ?? "Sans nom",
    rating: p.rating ?? 0,
    reviews: p.userRatingCount ?? 0,
    price: priceFromLevel(p.priceLevel ?? null),
    cuisine: cuisineLabel(p.primaryType ?? null),
    lat: p.location?.lat() ?? null,
    lng: p.location?.lng() ?? null,
    address: p.formattedAddress ?? "",
    url: p.googleMapsURI ?? "",
    takeout: p.hasTakeout ?? null,
  };
}

async function searchBox(b) {
  const { places } = await Place.searchByText({
    textQuery: "restaurant",
    includedType: "restaurant",
    useStrictTypeFiltering: true,
    minRating: GOOGLE_MIN_RATING,
    maxResultCount: 20,
    language: "fr",
    region: "fr",
    locationRestriction: b,
    fields: FIELDS,
  });
  // Pas de filtrage ici : sweep compare le nombre brut de résultats à 20 pour détecter une zone saturée.
  // Les notes < 4 (rares, Google applique déjà minRating) sont écartées par le filtre de note.
  return (places ?? []).map(toResto);
}

async function runSearch(bounds) {
  const gen = ++state.generation;
  state.stopRequested = false;
  state.restos = [];
  state.selected = null;
  renderCuisines();
  render();
  $("stop").hidden = false;
  setStatus("Recherche en cours…");

  const finish = (items, text, isError = false) => {
    if (gen !== state.generation) return; // une recherche plus récente a pris la main
    state.restos = items.filter((r) => r.rating >= MIN_RATING && r.lat != null);
    $("stop").hidden = true;
    renderCuisines();
    render();
    setStatus(text, isError);
  };

  try {
    const res = await sweep(bounds, searchBox, {
      maxRequests: config.MAX_REQUESTS ?? 60,
      isCancelled: () => gen !== state.generation || state.stopRequested,
      onProgress: ({ requests, found }) => {
        if (gen === state.generation) setStatus(`${plural(found, "restaurant")} trouvé${found > 1 ? "s" : ""} · ${plural(requests, "requête")}…`);
      },
    });
    const n = res.items.filter((r) => r.rating >= MIN_RATING && r.lat != null).length;
    let text = `${plural(n, "restaurant")} noté${n > 1 ? "s" : ""} ${MIN_LABEL} ou plus · ${plural(res.requests, "requête")}.`;
    if (!n) text = `Aucun restaurant noté ${MIN_LABEL} ou plus dans cette zone.`;
    else if (res.cancelled) text = `Recherche arrêtée : ${text}`;
    else if (res.partial) text = `Zone trop grande : résultats partiels (${text}) Zoomez pour compléter.`;
    finish(res.items, text);
  } catch (err) {
    console.error(err);
    finish(err.partial ?? [], `Erreur Google : ${err.message || err}. Les résultats déjà obtenus sont affichés.`, true);
  }
}

// ---------- Chargement ----------
function loadGoogle(key) {
  return new Promise((resolve, reject) => {
    window.__restosReady = resolve;
    window.gm_authFailure = () =>
      setStatus("Google refuse la clé : vérifie config.js et les restrictions de la clé.", true);
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&language=fr&region=FR&callback=__restosReady`;
    s.async = true;
    s.onerror = () => reject(new Error("chargement de Google Maps impossible"));
    document.head.append(s);
  });
}

async function setupAutocomplete() {
  const { PlaceAutocompleteElement } = await google.maps.importLibrary("places");
  const ac = new PlaceAutocompleteElement({ includedRegionCodes: ["fr"] });
  ac.setAttribute("placeholder", "Ville ou quartier");
  $("place-input").append(ac);
  const onPlace = async (place) => {
    await place.fetchFields({ fields: ["viewport", "location", "displayName"] });
    if (place.viewport) {
      map.fitBounds(place.viewport);
      runSearch(place.viewport.toJSON());
    } else if (place.location) {
      map.setCenter(place.location);
      map.setZoom(15);
    }
  };
  ac.addEventListener("gmp-select", (e) => onPlace(e.placePrediction.toPlace()));
  ac.addEventListener("gmp-placeselect", (e) => onPlace(e.place)); // anciennes versions
}

function bindControls() {
  $("minRating").addEventListener("input", () => {
    $("minRatingOut").textContent = fmtRating(Number($("minRating").value));
    render();
  });
  for (const id of ["minReviews", "includeNoPrice", "takeoutOnly", "sort"]) $(id).addEventListener("input", render);
  for (const c of document.querySelectorAll('input[name="price"]')) c.addEventListener("change", render);
  $("clearCuisines").addEventListener("click", () => { state.cuisines.clear(); renderCuisines(); render(); });
  $("stop").addEventListener("click", () => { state.stopRequested = true; });
  $("search-area").addEventListener("click", () => {
    const b = map?.getBounds();
    if (b) runSearch(b.toJSON());
  });
}

async function main() {
  const slider = $("minRating");
  slider.min = slider.value = MIN_RATING;
  $("minRatingOut").textContent = fmtRating(MIN_RATING);
  bindControls();
  render();
  if (!config.GOOGLE_MAPS_API_KEY) {
    $("key-missing").hidden = false;
    setStatus("En attente de la clé Google.");
    return;
  }
  try {
    await loadGoogle(config.GOOGLE_MAPS_API_KEY);
    const { Map } = await google.maps.importLibrary("maps");
    ({ Place } = await google.maps.importLibrary("places"));
    ({ AdvancedMarkerElement, PinElement } = await google.maps.importLibrary("marker"));
    map = new Map($("map"), {
      center: LYON, zoom: 14, mapId: "DEMO_MAP_ID",
      clickableIcons: false, streetViewControl: false, mapTypeControl: false,
    });
    $("search-area").disabled = false;
    await setupAutocomplete();
  } catch (err) {
    console.error(err);
    setStatus(`Erreur : ${err.message || err}`, true);
  }
}

main();
