// Clé Google Maps Platform (Maps JavaScript API + Places API (New)).
// Elle est visible par tous : restreins-la au référent https://poundawan.github.io/*
// et à ces deux API dans la console Google Cloud, et fixe un quota quotidien.
export const GOOGLE_MAPS_API_KEY = "AIzaSyCMmuIlp2KBfOSiItJxUKFSf7IGbYjrhiI";

// Nombre maximum de requêtes Google par recherche. Chaque requête est facturée
// au tarif « Text Search Enterprise » au-delà du quota gratuit mensuel (voir README).
export const MAX_REQUESTS = 60;

// Note minimale des restaurants récupérés et du curseur « Note minimale ».
export const MIN_RATING = 4.5;
