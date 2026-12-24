# ARENA BRAWL

Prototype de jeu mobile 3D hors ligne de combat en arène, avec graphismes procéduraux originaux, IA, contrôles tactiles et sauvegarde locale.

## Technologies

- Three.js pour le rendu 3D temps réel
- Vite pour le build web autonome
- Capacitor pour l’empaquetage Android
- Web Audio pour les sons et musiques générés-originalement
- localStorage pour la progression

## Commandes

```bash
npm install
npm run dev
npm test
npm run build
```

Le dossier `dist` produit par `npm run build` est autonome et peut être embarqué dans une application Android avec Capacitor. La compilation APK nécessite un environnement Android SDK et Java non disponibles dans le sandbox de développement.
