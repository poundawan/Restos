# Restos

Trouver les bons restaurants d'une ville ou d'un quartier : l'appli récupère tous les restaurants **notés 4 ou plus** de la zone (via Google Places) et permet de les filtrer par cuisine, note, nombre d'avis et prix.

Page statique, hébergée sur GitHub Pages : <https://poundawan.github.io/restos/>

## Utilisation

- Tape une ville ou un quartier : la carte s'y cadre et la recherche démarre.
- Ou déplace / zoome la carte puis **Chercher dans cette zone**.
- Les filtres s'appliquent tout de suite, sans nouvelle requête.
- Une recherche renvoie au plus 20 restaurants chez Google : l'appli découpe la zone en carrés jusqu'à tout couvrir, dans la limite de 150 requêtes. Au-delà, elle signale des résultats partiels : zoome pour compléter.

## Mettre en place la clé Google (une fois)

1. Va sur <https://console.cloud.google.com/>, crée un projet et associe un compte de facturation (Google offre un quota gratuit mensuel).
2. **API et services → Bibliothèque** : active **Maps JavaScript API** et **Places API (New)**.
3. **API et services → Identifiants → Créer des identifiants → Clé API**.
4. Restreins la clé :
   - *Restrictions relatives aux applications* : **Sites web**, ajoute `https://poundawan.github.io/*` (et `http://localhost:*/*` pour tester en local).
   - *Restrictions relatives aux API* : uniquement **Maps JavaScript API** et **Places API (New)**.
5. **Quotas** : fixe un plafond de requêtes par jour pour Places API (New), pour qu'un usage anormal ne coûte rien.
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
