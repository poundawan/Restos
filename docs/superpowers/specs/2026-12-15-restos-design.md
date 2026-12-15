# Restos — design

Date : 2026-12-15 · Statut : en attente de validation

## Intention

Trouver rapidement les bons restaurants d'une ville ou d'un quartier (Lyon en premier lieu), en filtrant par type de cuisine, note, nombre d'avis et prix. Usage personnel, partagé avec très peu de personnes.

## Objectifs

- Choisir une zone (ville, quartier, ou la vue courante de la carte) et récupérer **tous les restaurants notés ≥ 4 étoiles** de cette zone.
- Filtrer les résultats : cuisines (cases à cocher générées depuis les résultats), note minimale (≥ 4), nombre d'avis minimum, niveau de prix (€ à €€€€, avec option « prix non renseigné »).
- Voir les résultats en liste triable et sur une carte, synchronisées ; lien vers la fiche Google Maps de chaque restaurant.

## Non-objectifs

- Restaurants notés moins de 4 : jamais récupérés.
- Export de fichier (CSV, Excel), base de données, comptes utilisateurs.
- Usage public ou gestion des coûts pour d'autres personnes.

## Anti-objectifs

- Données inventées ou approximatives (pas de génération par IA).
- Une clé Google utilisable depuis n'importe quel site.

## Contraintes

- Les artefacts Claude ne peuvent pas appeler de site extérieur : l'appli est une page statique hébergée sur **GitHub Pages** (dépôt `poundawan/restos`).
- GitHub Pages gratuit exige un **dépôt public** (ou un compte GitHub Pro pour un dépôt privé).
- La clé Google est forcément visible dans la page : elle est **restreinte au domaine** `poundawan.github.io` et à l'API Maps JavaScript / Places, avec un **plafond de requêtes quotidien** dans Google Cloud.
- Conditions Google Maps : affichage sur une carte Google avec attribution, pas de stockage longue durée des données.
- Une recherche Google renvoie au plus 20 résultats.

## Approches envisagées

1. **Page statique + API Google Maps JavaScript (Places)** — *retenue.* Meilleures données en France (note, nombre d'avis, prix, type). Nécessite une clé Google et un hébergement hors de Claude.
2. **Artefact Claude + connecteur Yelp** — fonctionne sans clé, entièrement dans Claude, mais Yelp est peu fourni en France : les filtres note et nombre d'avis perdent leur intérêt.
3. **OpenStreetMap** — gratuit et presque exhaustif, mais ni notes, ni avis, ni prix : écarté.

## Ce qui est décidé

- Un seul fichier `index.html` (HTML, CSS, JS sans framework), interface en français.
- Recherche via `Place.searchByText` (requête « restaurant », `includedType: restaurant`, `minRating: 4`, `locationRestriction` = rectangle).
- **Balayage adaptatif** : la zone est un rectangle ; si une recherche renvoie 20 résultats (saturée), le rectangle est découpé en 4 et chaque quart est recherché, récursivement, avec une profondeur maximale et un compteur de requêtes affiché. Les doublons sont fusionnés par identifiant de lieu.
- Choix de la zone : saisie d'une ville / d'un quartier (autocomplétion Google, on prend son emprise) ou bouton « Chercher dans cette zone » sur la vue de la carte.
- Cuisine : déduite du type principal Google (`italian_restaurant` → « Italien », etc.), « Autre » sinon.
- Les résultats restent en mémoire pendant la session (pas de cache persistant).
- La clé est saisie dans une constante en haut de `index.html`.

## Laissé au développeur

- Profondeur maximale et taille minimale des carrés du balayage.
- Libellés français des types de cuisine.
- Mise en page exacte, tri par défaut (note puis nombre d'avis).
