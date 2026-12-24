# ARENA BRAWL

Jeu mobile 3D hors ligne de combat en arène, avec graphismes procéduraux originaux, IA, contrôles tactiles, cinq modes de jeu, vingt combattants, skins et progression locale.

## Contenu

- Survie, Équipe, Collecte, Football futuriste et Boss
- 20 combattants avec statistiques et compétences spéciales
- Arène agrandie pour 10 combattants avec buissons de dissimulation
- Skins Classic, Néon et Or céleste achetables avec la monnaie virtuelle
- Récompense quotidienne simulée localement
- Sauvegarde de la progression dans `localStorage`
- Sons et musiques générés avec Web Audio
- Rendu 3D Three.js et structure Android Capacitor
- Orientation paysage obligatoire sur mobile et Android

## Contrôles

- Joystick gauche : déplacement à 360°
- Joystick droit : visée à 360°, maintenir pour un tir continu
- Boutons ATK et SPÉ : actions rapides

## Commandes

```bash
npm install
npm run dev
npm test
npm run build
npm run cap:sync
python3 scripts/generate_assets.py
```

Le dossier `dist` produit par `npm run build` est autonome et peut être embarqué dans une application Android avec Capacitor. La compilation APK nécessite un environnement Android SDK et Java non disponibles dans le sandbox de développement.

Tous les noms, personnages, graphismes, sons et logos du jeu sont générés-originalement pour ce projet. Aucune ressource de Brawl Stars ou de Supercell n’est utilisée.
