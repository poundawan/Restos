# Restos

Trouver les bons restaurants d'une ville ou d'un quartier : l'appli récupère tous les restaurants **notés 4,5 ou plus** (réglable avec `MIN_RATING` dans `config.js`) de la zone (via Google Places) et permet de les filtrer par cuisine, note, nombre d'avis, prix et vente à emporter.

Page statique, hébergée sur GitHub Pages : <https://poundawan.github.io/Restos/>

## Utilisation

- Tape une ville ou un quartier : la carte s'y cadre et la recherche démarre.
- Ou déplace / zoome la carte puis **Chercher dans cette zone**.
- Les filtres s'appliquent tout de suite, sans nouvelle requête.
- Une recherche renvoie au plus 20 restaurants chez Google : l'appli découpe la zone en carrés jusqu'à tout couvrir, dans la limite de 60 requêtes (réglable dans `config.js`). Au-delà, elle signale des résultats partiels : zoome pour compléter.

## Mettre en place la clé Google (une fois)

1. Va sur <https://console.cloud.google.com/>, crée un projet et associe un compte de facturation (Google offre un quota gratuit mensuel).
2. **API et services → Bibliothèque** : active **Maps JavaScript API** et **Places API (New)**.
3. **API et services → Identifiants → Créer des identifiants → Clé API**.
4. Restreins la clé :
   - *Restrictions relatives aux applications* : **Sites web**, ajoute `https://poundawan.github.io/*` (et `http://localhost:*/*` pour tester en local).
   - *Restrictions relatives aux API* : uniquement **Maps JavaScript API** et **Places API (New)**.
5. **Quotas** : dans *API et services → Places API (New) → Quotas*, fixe un plafond d'environ **30 requêtes par jour** (« Text Search requests per day »). 30 × 30 jours ≈ 900, sous le quota gratuit mensuel.

### Ce que coûte une recherche

Comme l'appli demande la note, le nombre d'avis, le prix et l'option « à emporter », chaque requête est facturée au tarif **Text Search Enterprise + Atmosphere** : **1 000 requêtes gratuites par mois**, puis 40 $ les 1 000 (grille Google de décembre 2026, voir <https://developers.google.com/maps/billing-and-pricing/pricing>).

- Un quartier demande en général quelques requêtes à une vingtaine.
- Une ville entière comme Lyon peut en demander plusieurs centaines : l'appli s'arrête à **60 requêtes par recherche** (`MAX_REQUESTS` dans `config.js`) et indique alors des résultats partiels. Mieux vaut chercher quartier par quartier.
- La barre d'état affiche le nombre de requêtes utilisées à chaque recherche.
6. Colle la clé dans `config.js` :

   ```js
   export const GOOGLE_MAPS_API_KEY = "ta-clé";
   ```

La clé est visible dans le code de la page : c'est normal pour une clé Maps, ce sont les restrictions ci-dessus qui la protègent.

## Publier sur GitHub Pages

Le dépôt doit être **public** (ou compte GitHub Pro). Dans le dépôt : **Settings → Pages → Build and deployment → Source : Deploy from a branch**, branche `main`, dossier `/ (root)`. Le site est en ligne une minute plus tard.

## Développement

- Tester en local : `npx serve .` (ou tout serveur statique), puis ouvrir l'adresse affichée. Les modules ES ne se chargent pas en ouvrant le fichier directement.
- Tests unitaires (filtres, balayage) : `npm test`
- Test de la page dans un navigateur (Playwright, Google simulé) : `npm run test:smoke`

Structure : `js/filters.js` (filtres, tri, libellés), `js/sweep.js` (balayage adaptatif), `js/app.js` (Google Maps + interface), `docs/superpowers/` (design et plan).
