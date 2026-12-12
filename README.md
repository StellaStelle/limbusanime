# Coin Clash — crossover PvP façon Limbus Company

Jeu de combat au tour par tour (2 joueurs sur le même écran, ou contre une IA) avec clash de pièces.
Aucun build : HTML/CSS/JS pur, tout est dans le dossier.

## Mettre en ligne sur GitHub Pages
1. Crée un dépôt GitHub et envoie-y **le contenu** de ce dossier (`index.html` à la racine).
2. Settings → Pages → *Deploy from a branch* → branche `main`, dossier `/ (root)`.
3. Le site est disponible sur `https://<ton-pseudo>.github.io/<depot>/`.

Pour tester en local : `python3 -m http.server` puis ouvrir http://localhost:8000

## Règles
- Chaque tour, chaque joueur choisit un skill (touches 1/2/3). Les skills 2 et 3 coûtent de l'énergie (+1/tour, max 6).
- Les skills s'affrontent : à chaque manche on lance les pièces restantes, chaque face ajoute de la puissance, le plus fort fait perdre une pièce à l'autre.
- Un skill sans pièce est annulé. Les pièces restantes du vainqueur frappent.
- Brûlure : dégâts en fin de tour, cumulable. Faiblesse : -25 % de dégâts infligés.

## Ajouter un personnage
1. `js/engine.js` → ajoute un bloc dans `CHARACTERS` (hp jusqu'à 300 pour les futurs tanks, 3 skills).
2. `js/game.js` → déclare ses sprites dans `SPR` (hauteur, point d'ancrage des pieds) et ses animations dans `ANIMS` sous la clé `idPerso:idSkill`
   (sans animation dédiée, une animation générique est utilisée).
3. Ajoute les PNG transparents dans `assets/`.
Astuce dev : dans la console, `__game.demo(0, 2)` rejoue l'animation du skill 3 du joueur 1.

## Équilibrage
Simulé sur des milliers de combats (`resolveTurn` est pur, utilisable sous Node) : ~50/50 Megumin vs Lapis, ~10 tours par combat.
HP actuels : Megumin 185, Lapis 220 (la barre de vie est dessinée sur une échelle de 300).

## Crédits
Projet de fan non officiel et non commercial. Megumin : KONOSUBA © Natsume Akatsuki, Kurone Mishima / KADOKAWA, Fantastic Days © Sumzap, Inc.
Lapis Lazuli & Grenat : Steven Universe © Cartoon Network, animation par puppetsquid. Gameplay inspiré de Limbus Company (Project Moon).
