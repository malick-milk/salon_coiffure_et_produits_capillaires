# Revue QA : les deux bannières de la Boutique (29 décembre 2026)

Périmètre : les changements non commités des bannières (hero) de `/boutique` uniquement. Les listes « à traiter » de l'ERP ont leur propre revue (`2026-12-29-listes-a-traiter.md`).
Captures : `docs/qa/captures-2026-12-29-bannieres-boutique/`.

## 🔍 Analyse

**Fichiers relus (diff complet)** : `frontend/src/content/shop.ts` (nouveau), `shop.test.ts` (nouveau), `frontend/src/content/home.ts`, `frontend/src/features/home/components/AdCarousel.tsx`, `frontend/src/features/catalog/pages/CatalogPage.tsx`, `CatalogPage.test.tsx` (nouveau), `docs/GUIDE_MODIFIER_LE_SITE.md` § 3 bis.

**Commandes et résultats** (avant mes ajouts de tests) :

| Commande | Résultat |
|---|---|
| `npx tsc -b` | OK, 0 erreur |
| `npx eslint src e2e` | 0 erreur, 21 avertissements (les 21 préexistants attendus) |
| `npx vitest run` | 44 fichiers, **224 / 224 réussis** |
| `node e2e/parcours-vitrine.cjs` (base remise à zéro) | 32 OK, 0 échec, code 0 |
| `node e2e/parcours-promotions.cjs` (base remise à zéro) | 10 OK, 0 échec, code 0 |
| `node e2e/parcours-gamme.cjs` (base remise à zéro) | 17 OK, 0 échec, code 0 |
| `node e2e/parcours-prix-membre.cjs` (base remise à zéro) | 14 OK, 0 échec, code 0 |
| `npx vite build` (dossier de sortie temporaire) | OK ; `index-*.js` 140,94 kB (41,61 kB gzip) : CatalogPage est importée directement, les bannières sont dans le paquet principal ; 2 photos de 25 et 27 ko |

**Après mes ajouts** (tests laissés en échec sur les bugs trouvés) :

| Commande | Résultat |
|---|---|
| `npx vitest run` | 44 fichiers, **227 réussis, 4 échoués** (tous dans `shop.test.ts`, voir problèmes 3, 4 et 5) |
| `npx eslint src e2e` | 0 erreur, 21 avertissements (mes fichiers n'en ajoutent aucun) |
| `node e2e/parcours-bannieres-boutique.cjs` (nouveau, base remise à zéro) | **20 OK, 4 FAIL**, code 1 (problèmes 1 et 2) |

**Exploration Playwright** (scripts jetables, téléphone 390 × 844 `isMobile/hasTouch`, ordinateur 1440 × 900, plus 320, 360, 375 px) : titres, inertie, ordre de tabulation, ancre et focus, minuterie 10 s, survol, bouton Pause, « réduire les animations », glisser au doigt, 12 URL de filtres, tri, pagination simulée (réponse d'API interceptée avec `last_page: 2`), « Tout effacer », retour arrière, rechargement de `/boutique#produits`, accueil. Chaque capture a été regardée.

## ✅ Éléments validés

- **Deux bannières, textes sans rien d'inventé** : accueil « Bienvenue chez Dabo Hair » (aucune gamme citée, photo d'un seul produit, le Leave In), puis « Promotion de lancement : dans 2 semaines », sans pourcentage (`highlights` vide). Les trois points forts (retrait gratuit, livraison Dakar et environs, paiement à la réception) correspondent à ce que disent déjà le bandeau doré, la fiche produit et la page de commande.
- **Défilement 10 s** : la bannière change au bout de 9,9 s, revient à la 1re à 20,0 s ; reste arrêtée 12 s avec la souris dessus, puis 12 s après « Mettre en pause » ; avec « réduire les animations », ni défilement, ni barre, ni bouton Pause ; au doigt, glisser vers la gauche passe à la 2e.
- **Accessibilité** : un seul h1 sur `/boutique` (« Boutique ») au téléphone comme à l'ordinateur ; carrousel nommé « Bienvenue sur la boutique » ; bannière cachée `aria-hidden="true"` et `inert` ; l'ordre Tab passe par « Découvrir les produits », Pause, points, flèches, sans jamais entrer dans la bannière cachée ; boutons de 44 × 44 au moins (sauf le point inactif, voir problème 8) ; contrastes : texte `#c9c4b8`, puces `#e6e1d6`, surtitre or `#d4af37` sur fond `#0f0f0f`, tous au-dessus de 4,5:1.
- **Ancre « Découvrir les produits »** (`<a href="#produits">`) : à la souris comme avec Entrée, l'URL devient `/boutique#produits`, le haut de la liste arrive à 96 px (en-tête collant à 73 px, le titre « Boutique » n'est pas caché) ; le focus revient au document et **le Tab suivant arrive sur « Rechercher »** (capture 06). Le rechargement de `/boutique#produits` retombe au même endroit.
- **Pas de bannière quand on cherche ou filtre** : `?search=leave`, `?category=serums`, `?in_stock=1`, `?min_price=1000`, `?page=2`, `?category=inexistante` : aucune bannière, h1 inchangé. `?sort=name` et `?page=abc` : bannières (normal). Retour arrière depuis une catégorie et lien « Boutique » de la barre du bas : les bannières reviennent.
- **Accueil, non-régression** : carrousel « Offres du moment », un seul h1 porté par la 1re publicité (l'offre membre), au téléphone et à l'ordinateur ; les 4 parcours e2e de l'accueil et de la boutique passent.
- **Dates** : ouverture + 14 j et veille calculées en UTC (Dakar = UTC) ; passages de mois (25 janv. → lundi 8 février), d'année (20 déc. 2027 → lundi 3 janvier ; 31 déc. 2027 → vendredi 14 janvier), veille 28 février (2027) et 29 février (2028) : justes (vérifié par `date -u` et par mes tests). Le jour J la bannière promo disparaît, la veille elle est encore là.
- **390 px et 1440 px** : aucune largeur de page en trop (`scrollWidth` = 390 et 1440) ; 0 erreur JavaScript ; seules réponses ≥ 400 : `401 /auth/me` (visiteuse non connectée, normal) et `422` sur `?page=0` (préexistant, voir problème 9).

## ⚠️ Problèmes détectés

### 1. Gênant (proche du bloquant pour le mobile) : la Boutique déborde à droite sur les téléphones de 360 et 375 px

- **Écran** : `/boutique`, téléphone de moins de 390 px. Fichier : `AdCarousel.tsx`, bouton principal (`Button` a `whitespace-nowrap`) + publicités empilées dans une même case de grille (`[grid-area:1/1]`, `min-width: auto`).
- **Reproduire** : ouvrir `/boutique` en 360 × 844 (Android le plus courant au Sénégal), 375 (iPhone SE / mini) ou 320 (zoom 200 %).
- **Attendu** : page à la largeur de l'écran.
- **Obtenu** : largeur de page **376 px** à 320, 360 et 375 px : défilement horizontal, titre « Bienvenue chez Dabo Hai… » et texte coupés à droite, photo rognée (captures 02 et 05). Reproduit 2 fois (exploration, puis parcours). Cause mesurée : le bouton « Créer mon compte pour être prévenue → » de la 2e bannière ne se coupe pas (360 px de large) ; comme les deux bannières partagent la même case de grille, il élargit aussi la 1re. À 390 px, il tient tout juste (358 px de place).
- **Test** : `frontend/e2e/parcours-bannieres-boutique.cjs`, lignes « Téléphone 320/360/375 px » (en échec).

### 2. Gênant : après un tri (et « Page précédente », « Tout effacer », « Voir tous les produits »), la cliente ne voit plus aucun produit

- **Écran** : `/boutique`, surtout au téléphone. Fichier : `CatalogPage.tsx` (`update()` / `setParams` sans `preventScrollReset`) avec `<ScrollRestoration />` de `PublicLayout.tsx`.
- **Reproduire** : au téléphone 390 px, descendre jusqu'à « Trier par », choisir « Prix croissant ».
- **Attendu** : la liste triée à l'écran.
- **Obtenu** : la page remonte tout en haut et la bannière revient ; le haut des résultats est à **1 393 px** pour un écran de 844 px (ordinateur : 983 px pour 900 px) : il n'y a plus un seul produit visible (capture 03). Même chose en revenant de la page 2 à la page 1 (pagination simulée, résultats à 1 393 px), avec « Tout effacer » et « Voir tous les produits ». Avant les bannières, remonter en haut montrait le titre et la liste. Reproduit 2 fois.
- **Test** : `parcours-bannieres-boutique.cjs`, ligne « après Prix croissant, les produits sont à l'écran » (en échec).

### 3. Gênant : une date d'ouverture mal tapée fait tomber toute la Boutique

- **Fichier** : `frontend/src/content/shop.ts`, `addDays()` et `longDate()` (`toISOString()` / `Intl.format` sur une date invalide).
- **Reproduire** : `launchDate: '15/01/2027'` (ou `'2027-1-15'`, ou une espace devant), comme pourrait l'écrire la personne qui suit le guide § 3 bis.
- **Attendu** : la bannière retombe sur « dans 2 semaines » (ou le build échoue avec un message clair).
- **Obtenu** : `RangeError: Invalid time value` au rendu, donc la page d'erreur de route à la place de la Boutique (le jour même de l'ouverture). TypeScript ne le voit pas (`string`). `'2027-02-30'` passe sans erreur et devient le 2 mars (« à partir du mardi 16 mars »).
- **Test** : `shop.test.ts`, « une date d'ouverture mal tapée dans shop.ts ne fait pas planter la Boutique » (en échec).

### 4. Mineur : « lundi 1 mars » au lieu de « lundi 1er mars »

- **Fichier** : `shop.ts`, `longDate()` (`Intl.DateTimeFormat('fr-FR')` écrit « 1 mars »).
- **Reproduire** : `launchDate: '2027-02-15'` → titre « à partir du lundi 1 mars ».
- **Test** : `shop.test.ts`, cas 2027-02-15 et 2028-02-16 (en échec sur le titre seulement ; la veille 28/29 février y est vérifiée juste).

### 5. Mineur : pourcentage décimal écrit à l'anglaise

- `promoPercent: 12.5` → « 12.5 % de réduction » au lieu de « 12,5 % ». L'espace avant `%` est une espace normale (retour à la ligne possible entre le nombre et `%`). Test : `shop.test.ts`, « pourcentage décimal écrit à la française » (en échec).

### 6. Mineur : la promesse « nous vous prévenons » ne vaut que pour les clientes qui ont coché l'accord pour les offres

- **Écran** : bannière 2, texte « Créez votre compte : nous vous prévenons dès qu'elle commence » et bouton « Créer mon compte pour être prévenue ». La case `MarketingConsentBox` de l'inscription est décochée par défaut (c'est la règle, loi n° 2008-12) et aucun envoi automatique n'existe (le guide le dit). Une cliente qui crée son compte sans cocher la case ne sera pas prévenue alors que la bannière le lui a promis.

### 7. Mineur : ordre des titres et commentaires inexacts

- Sur `/boutique`, l'ordre lu est h2 « Bienvenue chez Dabo Hair », h2 « Promotion… », puis h1 « Boutique » : les titres de bannière précèdent le titre principal (pas une faute WCAG, mais la navigation par titres commence par la publicité).
- `shop.ts` ligne 7 : « à partir du lundi 12 janvier » : le 12 janvier 2027 est un **mardi** (le test le confirme).
- `shop.ts` et guide § 3 bis : « disparaît seule la veille » : en réalité elle est encore affichée la veille et disparaît **le jour** de la promotion (`endsAt` = veille inclus, vérifié par test). Le guide doit dire « s'affiche jusqu'à la veille ».
- Ordinateur : les trois points forts de la bannière 1 répètent mot pour mot le bandeau doré juste au-dessus (capture 01).

### 8. Mineur (préexistant, carrousel partagé) : point inactif de 16 × 44 px

- Le bouton du point inactif fait 16 px de large (cible conseillée 24 px, 44 px dans les règles du projet).

### 9. Mineur (préexistant, rendu plus visible) : `?min_price=0`, `?max_price=0`, `?page=0`

- `hasFilters` teste `filters.min_price || filters.max_price` : la valeur 0 compte comme « pas de filtre ». `?max_price=0` affiche les bannières, « 0 produit » et aucune pastille « Filtres actifs » ; `?page=0` reste sur « Chargement… » (l'API répond 422). Seulement par URL tapée à la main.

### Au téléphone 390 px : à savoir (pas un bug, décision de maquette)

Le premier écran est la photo, le surtitre, le titre et le texte : le bouton « Découvrir les produits » et le premier produit sont sous la ligne de flottaison (liste à 995 px), la barre du bas recouvre le 3e point fort jusqu'à ce qu'on fasse défiler (capture 04). À confirmer avec la maquette validée, qui n'est pas dans le dépôt (aucun fichier de maquette des bannières dans `docs/maquettes/`).

## 🛠 Corrections proposées

| # | Correction (session principale) | Test qui la vérifie |
|---|---|---|
| 1 | Laisser le texte des boutons de bannière revenir à la ligne au téléphone (`whitespace-normal text-center` sur les deux boutons d'`AdSlide`, ou `min-w-0` sur chaque publicité empilée) ; à défaut, un libellé plus court (« Être prévenue ») | `parcours-bannieres-boutique.cjs` (320 / 360 / 375 px) |
| 2 | Quand les bannières sont affichées, ne pas remonter en haut pour un tri ou une page : `setParams(next, { preventScrollReset: true })` puis `document.getElementById('produits')?.scrollIntoView()` (ou ne remettre en haut que si `#produits` est au-dessus de l'écran) ; idem pour « Tout effacer » et « Voir tous les produits » | `parcours-bannieres-boutique.cjs` (ligne « après Prix croissant ») ; à ajouter : même vérification après « Page précédente » |
| 3 | Valider `launchDate` (`/^\d{4}-\d{2}-\d{2}$/` et date réelle) : sinon se comporter comme `null` (et `console.error` en développement), ou casser le build avec un message clair | `shop.test.ts` (date mal tapée) |
| 4 | `longDate` : remplacer le jour 1 par « 1er » | `shop.test.ts` (2027-02-15, 2028-02-16) |
| 5 | `promoPercent.toLocaleString('fr-FR')` + espace insécable fine avant `%` (`\u202F`) | `shop.test.ts` (12,5 %) ; adapter l'attente si l'espace change |
| 6 | Texte conseillé : « Créez votre compte et acceptez de recevoir nos offres : nous vous prévenons dès qu'elle commence. » (à faire valider par la propriétaire) | relecture |
| 7 | Corriger « lundi 12 janvier » → « mardi 12 janvier » et « disparaît la veille » → « s'affiche jusqu'à la veille » (shop.ts, guide § 3 bis) | relecture |
| 8, 9 | Hors périmètre de ce changement : à traiter à part (`min-w-6` sur les points ; `!== undefined` dans `hasFilters`, `page >= 1` dans `readFilters`) | à écrire avec la correction |

**À ajouter à la CI** (je ne modifie pas `.github/workflows/ci.yml`) : `node e2e/parcours-bannieres-boutique.cjs <captures>`, base remise à zéro avant.

**Fichiers ajoutés ou modifiés par la QA** :
- `frontend/e2e/parcours-bannieres-boutique.cjs` (nouveau, 24 vérifications, 4 en échec)
- `frontend/src/content/shop.test.ts` (7 cas ajoutés : 3 bornes de calendrier réussies, 4 en échec)
- `docs/qa/captures-2026-12-29-bannieres-boutique/` (7 captures)

**Non testé, et pourquoi** :
- Vrai téléphone et vrai lecteur d'écran (TalkBack, VoiceOver) : rôles et noms vérifiés seulement par l'arbre d'accessibilité de Chromium.
- Pagination réelle : la base de démonstration a 11 produits pour 12 par page ; testée avec une réponse d'API interceptée.
- Contraste mesuré à la main sur les couleurs calculées (pas d'audit Lighthouse lancé).
- Le jour J réel (promotion ERP qui prend le relais) : seulement la logique de date (`currentAds`), pas l'enchaînement avec une promotion créée dans l'ERP.

## 🚀 Prêt pour production : Non

Pas de problème bloquant pour la sécurité ou les données, mais la Boutique déborde à droite sur les téléphones de 360 et 375 px (la règle « aucune page plus large que l'écran » n'est pas tenue sur les écrans les plus courants), un tri fait disparaître les produits de l'écran, et la suite vitest et le nouveau parcours sont en échec tant que les problèmes 1 à 5 ne sont pas corrigés.

**Risques à connaître avant le déploiement** :
- Le jour de l'ouverture, `launchDate` se remplit à la main : une faute de format fait tomber la Boutique (problème 3) ; relancer `npx vitest run src/content/shop.test.ts` et ouvrir `/boutique` après la modification.
- À J + 14, la bannière « Bientôt » disparaît seule ; si la promotion n'a pas été créée dans l'ERP ce jour-là, rien ne l'annonce plus.
- Aucun envoi automatique : il faut prévenir à la main les clientes qui ont donné leur accord pour les offres (guide § 3 bis), et seulement elles.

## Suites données (29 décembre 2026)

| # | Problème | Correction |
|---|---|---|
| 1 | Débordement à 320/360/375 px | Boutons des bannières : `h-auto whitespace-normal` ; diapositives `min-w-0` (n'élargissent plus la case commune) |
| 2 | Produits hors de l'écran après un tri, « Tout effacer », pagination | `preventScrollReset` + défilement vers `#produits` après chaque changement de filtre |
| 3 | Date d'ouverture mal tapée : plantage | `parseLaunchDate` : format strict, date existante, sinon ignorée (« dans 2 semaines ») |
| 4 | « 1 mars » | « 1er mars » |
| 5 | « 12.5 % » | `toLocaleString('fr-FR')` + espace insécable : « 12,5 % » |
| 6 | Promesse « nous vous prévenons » | Texte : « Créez votre compte et acceptez de recevoir nos offres : … » (seules ces clientes peuvent être prévenues) |
| 7 | Commentaires : mardi 12 janvier, « jusqu'à la veille » | Corrigés dans `shop.ts` et le guide § 3 bis |
| 8, 9 | Point inactif de 16 px, `min_price=0`, `page=0` (préexistants) | Non traités dans ce lot |

Parcours `parcours-bannieres-boutique.cjs` ajouté à la CI.
