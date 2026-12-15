// Filtrage, tri et libellés des restaurants. Module pur, sans dépendance au DOM ni à Google.

const CUISINES = {
  italian: "Italien", pizza: "Pizzeria", french: "Français", bistro: "Bistrot",
  brasserie: "Brasserie", japanese: "Japonais", sushi: "Sushi", ramen: "Ramen",
  chinese: "Chinois", korean: "Coréen", thai: "Thaïlandais", vietnamese: "Vietnamien",
  indonesian: "Indonésien", asian: "Asiatique", indian: "Indien", lebanese: "Libanais",
  middle_eastern: "Moyen-Orient", turkish: "Turc", greek: "Grec",
  mediterranean: "Méditerranéen", spanish: "Espagnol", mexican: "Mexicain",
  brazilian: "Brésilien", american: "Américain", hamburger: "Burger",
  african: "Africain", seafood: "Fruits de mer", steak_house: "Grillades",
  barbecue: "Barbecue", vegetarian: "Végétarien", vegan: "Vegan",
  brunch: "Brunch", breakfast: "Petit-déjeuner", fast_food: "Restauration rapide",
  sandwich_shop: "Sandwicherie",
};

export function cuisineLabel(primaryType) {
  if (!primaryType) return "Autre";
  const key = primaryType.replace(/_restaurant$/, "");
  return CUISINES[key] ?? "Autre";
}

const PRICES = { INEXPENSIVE: 1, MODERATE: 2, EXPENSIVE: 3, VERY_EXPENSIVE: 4 };

export function priceFromLevel(level) {
  return PRICES[level] ?? null;
}

export function cuisinesOf(restos) {
  const counts = new Map();
  for (const r of restos) counts.set(r.cuisine, (counts.get(r.cuisine) ?? 0) + 1);
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
}

export function applyFilters(restos, f) {
  return restos.filter((r) => {
    if (f.cuisines.size && !f.cuisines.has(r.cuisine)) return false;
    if (r.rating < f.minRating) return false;
    if (r.reviews < f.minReviews) return false;
    if (f.takeoutOnly && r.takeout !== true) return false;
    if (r.price == null) return f.includeNoPrice;
    return f.prices.size === 0 || f.prices.has(r.price);
  });
}

const SORTS = {
  rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
  reviews: (a, b) => b.reviews - a.reviews,
  name: (a, b) => a.name.localeCompare(b.name, "fr"),
};

export function sortRestos(restos, key) {
  return restos.slice().sort(SORTS[key] ?? SORTS.rating);
}
