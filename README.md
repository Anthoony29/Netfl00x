# Netfl00x - Watch Trending Movies

Une application web de streaming (clone de Netflix) permettant de découvrir les films tendance d'IMDb, de consulter leurs détails, de rechercher des titres et de gérer sa liste de films vus.

## 🚀 Fonctionnalités

- **Authentification Firebase** : Connexion via Google SSO.
- **Catalogue Dynamique** : Récupération en temps réel des films les plus populaires sur IMDb.
- **Images Haute Résolution** : Optimisation des affiches de films pour un affichage plein écran de qualité.
- **Détails Approfondis** : Synopsis, distribution des acteurs, notes IMDb et durée pour chaque titre via scraping dynamique.
- **Moteur de Recherche** : Recherche globale sur toute la base de données IMDb intégrée à l'application.
- **Ma Liste (Films vus)** : Marquez vos films comme visionnés pour les retrouver dans une section dédiée (persistante via localStorage).
- **Système de Cache** : Cache intelligent de 12 heures sur le backend pour les détails et les recherches afin de garantir des performances optimales et d'éviter les limitations d'IMDb.

## 🛠️ Stack Technique

- **Frontend** : HTML5, Vanilla CSS3 (Custom Design), JavaScript (ES6+), Firebase Auth SDK.
- **Backend** : Node.js, Express, Axios (Requêtes HTTP), Cheerio (Web Scraping).
- **Infrastructure** : Docker, Docker Compose, Nginx.

## 📦 Installation et Lancement

### Prérequis
- Docker et Docker Compose installés sur votre machine.

### Lancement direct avec Docker
1. Clonez ce dépôt.
2. Lancez l'orchestration :
   ```bash
   docker-compose up -d --build
   ```
3. Accédez à l'application via votre navigateur : [http://localhost:8081](http://localhost:8081)
   - Le backend tourne sur le port `3000`.
   - Le frontend est servi par Nginx sur le port `8081`.

## 📂 Structure du Projet

```
.
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── server.js      # Serveur Express & Scraping logic + Cache
├── frontend/
│   ├── Dockerfile
│   ├── app.js         # Logique frontend & Auth
│   ├── index.html     # Structure HTML
│   └── style.css      # Design Netflix-like
└── docker-compose.yml
```

## 📝 Notes de développement

- Le backend utilise un **système de cache en mémoire** pour limiter les accès à IMDb.
- Les images sont traitées via une regex pour transformer les vignettes IMDb en posters haute résolution.
- L'application est conçue pour être responsive.

---
