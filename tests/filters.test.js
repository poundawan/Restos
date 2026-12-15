import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cuisineLabel,
  priceFromLevel,
  cuisinesOf,
  applyFilters,
  sortRestos,
} from "../js/filters.js";

const r = (id, cuisine, rating, reviews, price, takeout = null) => ({
  id, name: id, cuisine, rating, reviews, price, takeout,
  lat: 0, lng: 0, address: "", url: "",
});

const restos = [
  r("a", "Italien", 4.6, 300, 2, true),
  r("b", "Japonais", 4.2, 50, null),
  r("c", "Italien", 4.8, 20, 3, false),
  r("d", "Autre", 4.0, 1000, 1),
];

const base = () => ({
  cuisines: new Set(),
  minRating: 4,
  minReviews: 0,
  prices: new Set(),
  includeNoPrice: true,
  takeoutOnly: false,
});

test("cuisineLabel traduit les types Google connus", () => {
  assert.equal(cuisineLabel("italian_restaurant"), "Italien");
  assert.equal(cuisineLabel("japanese_restaurant"), "Japonais");
});

test("cuisineLabel renvoie Autre pour un type générique, inconnu ou absent", () => {
  assert.equal(cuisineLabel("restaurant"), "Autre");
  assert.equal(cuisineLabel(null), "Autre");
  assert.equal(cuisineLabel("unknown_x"), "Autre");
});

test("priceFromLevel convertit les niveaux de prix Google", () => {
  assert.equal(priceFromLevel("INEXPENSIVE"), 1);
  assert.equal(priceFromLevel("MODERATE"), 2);
  assert.equal(priceFromLevel("EXPENSIVE"), 3);
  assert.equal(priceFromLevel("VERY_EXPENSIVE"), 4);
  assert.equal(priceFromLevel(null), null);
  assert.equal(priceFromLevel("FREE"), null);
});

test("applyFilters sans filtre garde tout", () => {
  assert.equal(applyFilters(restos, base()).length, 4);
});

test("applyFilters filtre par cuisine", () => {
  const f = { ...base(), cuisines: new Set(["Italien"]) };
  assert.deepEqual(applyFilters(restos, f).map((x) => x.id), ["a", "c"]);
});

test("applyFilters filtre par note minimale", () => {
  const f = { ...base(), minRating: 4.5 };
  assert.deepEqual(applyFilters(restos, f).map((x) => x.id), ["a", "c"]);
});

test("applyFilters filtre par nombre d'avis minimum", () => {
  const f = { ...base(), minReviews: 100 };
  assert.deepEqual(applyFilters(restos, f).map((x) => x.id), ["a", "d"]);
});

test("applyFilters filtre par prix, avec ou sans les prix non renseignés", () => {
  const without = { ...base(), prices: new Set([2]), includeNoPrice: false };
  assert.deepEqual(applyFilters(restos, without).map((x) => x.id), ["a"]);
  const withNo = { ...without, includeNoPrice: true };
  assert.deepEqual(applyFilters(restos, withNo).map((x) => x.id), ["a", "b"]);
});

test("applyFilters : prix vide = tous les prix, includeNoPrice décide des inconnus", () => {
  assert.equal(applyFilters(restos, { ...base(), includeNoPrice: false }).length, 3);
});

test("cuisinesOf compte les cuisines, les plus fréquentes d'abord", () => {
  assert.deepEqual(cuisinesOf(restos), [
    { label: "Italien", count: 2 },
    { label: "Autre", count: 1 },
    { label: "Japonais", count: 1 },
  ]);
});

test("sortRestos trie par note puis avis sans modifier l'entrée", () => {
  const copy = restos.slice();
  const sorted = sortRestos(restos, "rating");
  assert.deepEqual(sorted.map((x) => x.id), ["c", "a", "b", "d"]);
  assert.deepEqual(restos, copy);
});

test("sortRestos trie par avis et par nom", () => {
  assert.deepEqual(sortRestos(restos, "reviews").map((x) => x.id), ["d", "a", "b", "c"]);
  assert.deepEqual(sortRestos(restos, "name").map((x) => x.id), ["a", "b", "c", "d"]);
});

test("applyFilters : « à emporter » ne garde que les restaurants qui le proposent", () => {
  const f = { ...base(), takeoutOnly: true };
  assert.deepEqual(applyFilters(restos, f).map((x) => x.id), ["a"]);
});

test("applyFilters : sans l'option, l'info à emporter (connue ou non) ne filtre rien", () => {
  assert.equal(applyFilters(restos, { ...base(), takeoutOnly: false }).length, 4);
});
