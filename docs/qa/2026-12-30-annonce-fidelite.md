# Revue QA — 3e annonce du carrousel « Carte de fidélité » (30 décembre 2026)

Changement non commité, revu sur `main` (dernier commit `2707498`). Aucun serveur lancé (les e2e sont lancés par la session principale).

## 🔍 Analyse

Fichiers modifiés (`git status`) : `docs/01_ANALYSE_DU_BESOIN.md`, `docs/16_FIDELITE.md`, `docs/GUIDE_MODIFIER_LE_SITE.md`,
`frontend/e2e/parcours-bannieres-boutique.cjs`, `frontend/src/content/home.ts` (commentaire), `frontend/src/content/shop.ts`,
`frontend/src/content/shop.test.ts`, `CatalogPage.test.tsx`, `HomePage.test.tsx` ; nouveaux : `frontend/public/images/publicites/carte-fidelite-{horizontale,verticale}.webp`.

Commandes lancées (dans `frontend/`) :

| Commande | Résultat |
|---|---|
| `npx tsc -b` | OK, 0 erreur |
| `npx eslint src e2e` | 0 erreur, 21 avertissements (tous `react-refresh/only-export-components`, préexistants) |
| `npx vitest run` (avant mon test) | 44 fichiers, **233 tests réussis**, 0 échec |
| `npx vitest run` (avec mon test ajouté) | 45 fichiers, **236 tests réussis**, 0 échec |
| `file` / PIL sur les images | WebP 1600 × 1200 (26 470 o) et 1200 × 1600 (26 442 o) |

Bruit dans la sortie de vitest : `Error: connect ECONNREFUSED 127.0.0.1:3000` (XHR de jsdom), sans échec ; non lié à ce changement (pas d'appel réseau ajouté), origine non recherchée.

Non lancé (consigne) : `php artisan test`, les parcours e2e, l'exploration Playwright à 320/390/1440 px.

## ✅ Éléments validés

- **Textes 3 + 1 cohérents** : `grep -rnE "6e|sixième|5 resserrages|5 tampons|cinq|5 sur|sur 5|5 \+ 1"` dans `docs`, `frontend/src`, `frontend/e2e`, `backend/app|resources|database` ne trouve plus que l'historique voulu (`16_FIDELITE.md:9` « d'abord pensé à 5 + 1 ») et `16_FIDELITE.md:19` (« scanné cinq fois », sans rapport avec la règle).
- **Rien d'inventé** : le test `shop.test.ts` vérifie l'absence de « mois / expir / valable / montant en F / cinq / sixième » ; `endsAt` nul (l'annonce reste après le 15 janvier).
- **Accessibilité de la 3e annonce** (nouveau test `AdCarousel.fidelite.test.tsx`, 3/3 réussis) : cachée = `aria-hidden="true"` + `inert`, libellé « 3 sur 3 : Carte de fidélité », point « Publicité 3 : Carte de fidélité » ; affichée = `aria-hidden="false"`, plus d'`inert`, titre h2, image avec un `alt` qui décrit bien l'image (vérifié à l'œil : trois ronds dorés cochés 1-2-3, un rond noir « 4 OFFERT »).
- **Lien « Réserver un resserrage »** → `/reserver?prestation=resserrage-twist` : le slug existe et est actif dans `ReferenceDataSeeder.php:57` ; `BookingPage.tsx:128-136` présélectionne la prestation par son slug et passe à l'étape 2 ; déjà couvert par l'e2e `parcours-compte.cjs:61-64` (même URL, « Étape 2 sur 4 »).
- **Masquage d'urgence** : `currentAds` respecte `visible: false` (`src/features/home/currentAds.ts`) ; mon test prouve que le carrousel revient à « 1 / 2 ».
- **Aucun autre test ne suppose 2 annonces** : grep `sur 2|toHaveLength(2)|count() === 2` dans `frontend/src` et `frontend/e2e` : seuls `GammesPage.test.tsx:39` (sans rapport) et les cas déjà mis à jour.
- **Poids des images** : 26 Ko chacune (contre 95-136 Ko pour les images des gammes). `<picture>` ne télécharge qu'une des deux ; `width/height` réservés (pas de saut de page).
- **Cadrage téléphone** : recadrage simulé (4/5, hauteur max 330 px, `object-position: center 64%`) à 288 px de large (écran 320) : la carte entière et la case « 4 OFFERT » restent visibles.
- Le parcours e2e est déjà dans la CI (`ci.yml:222`).

## ⚠️ Problèmes détectés

1. **Gênant (bloquant pour la mise en ligne si non traité) — promesse d'une fonctionnalité qui n'existe pas.**
   `shop.ts:86-101`, visible dès maintenant sur `/` et `/boutique`. L'annonce dit « un tampon s'ajoute sur votre compte » et « Votre carte dans votre espace », alors que rien n'est codé (`16_FIDELITE.md:4`). Les règles de base sont aussi encore « à valider » (`16_FIDELITE.md` § 3 : ce qui donne un tampon, la valeur de la récompense, la clientèle sans compte).
   Attendu : à l'ouverture, la carte fonctionne ou l'annonce est masquée. Obtenu : rien n'oblige à le faire, ce n'est écrit que dans la doc. Le risque est faible tant que le site n'est pas en ligne.
2. **Mineur — sur téléphone, pas de bouton « Réserver un resserrage ».** `AdCarousel.tsx:209` : le bouton secondaire est `hidden … sm:inline-flex` (même règle pour toutes les annonces). Sous 640 px, seul « Créer mon compte » s'affiche, alors que la clientèle visée réserve surtout depuis un téléphone. C'est un choix de maquette à confirmer, pas une régression.
3. **Mineur — une cliente en micro twist arrive sur « Resserrage twist simple » (5 000 F).** Le lien présélectionne `resserrage-twist` ; une cliente en micro twist (10 000 F) doit revenir en arrière pour changer. Pas de perte de données, mais une erreur de prestation reste possible.
4. **Mineur — commentaires périmés.** Ils parlent encore de « deux bannières » ou ne citent que « Bienvenue / Promotion de lancement » : `e2e/parcours-bannieres-boutique.cjs:2` et `:58`, `src/content/home.ts:59` et `:82-83`, `src/features/home/pages/HomePage.tsx:56-57`.
5. **Mineur — maquette introuvable dans le dépôt.** `shop.ts` et `16_FIDELITE.md` § 7 parlent d'une « maquette validée le 30 décembre 2026 », mais `docs/maquettes/` ne contient rien sur la fidélité (`grep -ril fidélit docs/maquettes` : vide).
6. **Mineur — couverture e2e partielle.** Le parcours vérifie le texte et `aria-hidden` de l'annonce fidélité, mais pas `inert`, ni le nombre d'annonces sur l'accueil, ni le clic sur le lien. Le défilement (étape 3) n'est testé qu'avant le 15 janvier, alors qu'il reste 2 annonces après.

## 🛠 Corrections proposées

1. Avant la mise en ligne : soit livrer la carte (16_FIDELITE.md § 8), soit passer `visible: false` sur l'annonce. Pour une protection automatique, ajouter dans `shop.ts` un interrupteur `loyaltyLive` (ou une date `startsAt`) et un test qui échoue si l'annonce est visible sans que la carte existe. Test de masquage déjà écrit : `frontend/src/features/home/components/AdCarousel.fidelite.test.tsx` (3e cas).
2. Faire trancher par le propriétaire : afficher le bouton secondaire sur téléphone pour cette annonce, ou ajouter « Réserver » dans le texte. Si on l'affiche, ajouter une vérification à 390 px dans le parcours e2e (lien visible, hauteur ≥ 44 px).
3. Pointer vers `/reserver` sans présélection (la cliente choisit twist simple ou micro twist), ou garder le lien actuel et l'assumer. Test existant à adapter : `shop.test.ts` (attente sur `secondary.to`).
4. Mettre à jour les 5 commentaires listés.
5. Exporter la maquette validée dans `docs/maquettes/` (aperçu + ligne dans `LISEZ-MOI.md`).
6. Dans `parcours-bannieres-boutique.cjs` : vérifier `loyalty.evaluate(e => e.inert)`, trois annonces sur l'accueil avant le 15 janvier, et un clic sur « Réserver un resserrage » (ordinateur) qui mène à « Étape 2 sur 4 » ; lancer l'étape 3 (défilement) dans tous les cas, puisqu'il y a toujours au moins 2 annonces.

**Test ajouté par moi** : `frontend/src/features/home/components/AdCarousel.fidelite.test.tsx` (3 tests, tous réussis ; ils protègent l'accessibilité, le lien et le masquage).

**Non testé, et pourquoi** (consigne : ne pas lancer de serveurs) : le rendu réel à 320/360/375/390/1440 px (largeur de page, hauteur du carrousel avec le texte plus long de l'annonce fidélité), les erreurs de console, le navigateur au clavier seul, `php artisan test`. À confirmer avec `node e2e/parcours-bannieres-boutique.cjs`, qui vérifie déjà l'absence de défilement horizontal de 320 à 390 px, et `node e2e/parcours-compte.cjs` pour la présélection. Les captures `01-boutique-ordinateur.png` et `02-boutique-360.png` ne montrent que la 1re annonce : la 3e n'a été examinée que sur les images sources et un recadrage simulé.

## 🚀 Prêt pour production : Non (en l'état actuel du projet)

Le changement lui-même est propre : tsc, ESLint et vitest (236/236) passent, et aucun problème bloquant de code n'a été trouvé. Il peut être commité dès que la session principale a lancé les e2e.
En revanche, pour une **mise en ligne publique**, il reste le problème 1 : l'annonce promet une carte de fidélité qui n'existe pas encore, avec des règles en partie « à valider ».
Risques à connaître avant le déploiement :
- Promesse non tenue si l'annonce part en ligne sans la fonctionnalité (relation client, et le texte « La carte démarre avec l'ouverture du site » crée une attente de comptage dès le premier jour).
- Les e2e n'ont pas été lancés dans cette revue.
- Le 15 janvier 2027, le carrousel passe de 3 à 2 annonces sans intervention (prouvé par les tests unitaires à date figée).

## Suites données (session principale, 30 décembre 2026)

| Problème | Suite |
|---|---|
| 1. L'annonce promet une carte pas encore codée | Le site n'est pas en ligne. Décision à prendre avec le propriétaire avant l'ouverture : livrer la carte, ou masquer l'annonce (`visible: false`). Rappel écrit dans `16_FIDELITE.md` § 7 et le guide § 3 bis |
| 2. « Réserver un resserrage » caché sur téléphone | Même règle que les autres annonces, visible sur la maquette validée : inchangé |
| 3. Lien vers le resserrage twist simple | Le resserrage le plus courant ; la cliente en micro twist change à l'étape 1 : inchangé, à revoir avec la carte |
| 4. Commentaires « deux bannières » | Corrigés (`parcours-bannieres-boutique.cjs`, `home.ts`, `HomePage.tsx`) |
| 5. Maquette absente de `docs/maquettes/` | Elle est dans le canevas (planche « troisième annonce, la carte de fidélité ») |
| 6. Défilement e2e seulement avant le 15 janvier | Corrigé : le test tourne toute l'année (au moins 2 annonces) ; e2e lancés : bannières 25, vitrine 32, prix-membre 15, gamme 17, promotions 10, menu-téléphone 22, limites 7, compte 41, 0 échec |
