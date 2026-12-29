# Revue QA : la pastille du menu ouvre la liste à traiter (29 décembre 2026)

Maquette « ErpListesFiltrees » validée le 29 décembre 2026. Changements non commités examinés avec `git status`, `git diff` (13 fichiers modifiés) et les 4 fichiers nouveaux.

## Analyse

**Ce qui a changé**
- API : `OrderAdminController::index` (`to_process`, scope `Order::toProcess()`, la plus ancienne en premier) ; `BookingAdminController::index` (`to_confirm`, scope `Booking::toConfirm()`, `from`/`to` facultatifs avec `exclude_if`, limite de 200) ; `lang/fr/validation.php`.
- Site : `components/ViewTabs.tsx`, `waitingSince.ts`, `OrdersPages.tsx` (`?vue=a-traiter`), `PlanningPage.tsx` (`?vue=a-confirmer`, `BookingRow`), `adminMenu.ts`/`AdminLayout.tsx` (lien `?vue=…` quand la pastille est > 0), `api.ts` (`useBookingsToConfirm`).
- Tests : `AdminCountersTest` (+2), `MarketingConsentTest` (corrigé), `AdminLayout.test.tsx`, `waitingSince.test.ts`, parcours `parcours-listes-a-traiter.cjs` (ajouté à la CI).

**Commandes lancées et résultats exacts**

| Suite | Résultat |
|---|---|
| `php artisan test` (avant mes ajouts) | 319 tests, 319 réussis, 2377 assertions |
| `php artisan test` (avec `AdminListesATraiterTest`, 6 tests) | 325 tests, 324 réussis, **1 échec voulu** (pagination, bug n° 4), lancé deux fois : même échec (21 commandes distinctes sur 25) |
| `vendor/bin/pint --test` | réussi |
| `npx tsc -b` | code de sortie 0 |
| `npx eslint src e2e` | 0 erreur, 21 avertissements (les 21 déjà connus) |
| `npx vitest run` (avant mes ajouts) | 210 réussis sur 210 |
| `npx vitest run` (avec `ListesATraiter.test.tsx`, 8 tests) | 222 tests : 219 réussis, **3 échecs voulus** (bugs n° 1, 2 et 5) |
| 18 parcours e2e de `ci.yml`, base remise à zéro avant chacun | les 18 réussis, 0 FAIL (vitrine 32 OK, compte 41, admin 47, prix-membre 14, promotions 10, livraison 11, gamme 17, twist-express 9, moins-de-choix 12, rh 13, accord 12, accord-qa 6, coiffeuses 24, menu-telephone 22, menu-telephone-limites 7, reservation-avance 27, pastilles-erp 11, **listes-a-traiter 14**) |
| `concurrence.mjs` / `concurrence-accord.mjs` (serveur à 8 processus lancé sur 8001 comme dans la CI) | réussis : 10 OK et 5 OK, 0 FAIL |
| Nouveau parcours `parcours-listes-a-traiter-qa.cjs`, lancé 2 fois sur une base neuve | 2 OK, **3 FAIL voulus** (bugs n° 1, 2 et 3), le même résultat les 2 fois |

**Exploration (Playwright, 1440 × 900 et 390 × 844)** sur une base avec 24 commandes à traiter (2 pages) et 3 rendez-vous en attente (dans 2, 9 et 23 jours) ; comptes de test créés en local pour les rôles caissière, coiffeuse et analyste.

## Éléments validés

- **Compteur et liste donnent le même nombre** : 24 commandes à traiter = sous-titre « 24 commande(s) à traiter » = pastille 24 ; page 1 : 20 lignes, page 2 : 4 lignes (`?vue=a-traiter&page=2`, la vue reste) ; tests `AdminCountersTest` et `AdminListesATraiterTest::…combine_avec_paiement_et_recherche…` (combinaison avec le paiement, la recherche, et un `status=delivered` mis à la main qui ne fait pas sortir de la vue).
- **Le cache est bien vidé après « Confirmer »** : `useAdminMutation` vide `['admin','bookings']`, qui couvre aussi `['admin','bookings','to-confirm']` (TanStack compare le début de la clé), plus `['admin','counters']`. Prouvé : après « Confirmer », la ligne disparaît et le menu passe à « Planning, 2 à confirmer », l’onglet à « À confirmer, 2 » (exploration), et le parcours `listes-a-traiter` passe de 1 à 0 avec le lien qui redevient `/admin/planning`.
- **Le lien du menu reste actif avec `?vue`** : `NavLink` ne compare que le chemin, `aria-current="page"` est présent (test `AdminLayout.test.tsx`, capture du menu en or sur `?vue=a-confirmer`).
- **Permissions (API)** : visiteur → 401, cliente → 403 sur les deux vues ; caissière → 403 sur `bookings?to_confirm=1`, 200 sur `orders?to_process=1` ; magasinier → 403 sur les deux ; analyste → liste « Cliente n°… », téléphone et note à `null` (6 tests dans `backend/tests/Feature/AdminListesATraiterTest.php`). Dans le navigateur, la caissière a seulement « Commandes, 24 à traiter → /admin/commandes?vue=a-traiter », sans Planning ; si elle tape l’adresse `/admin/planning?vue=a-confirmer`, l’API répond 403 et la page affiche « Vous n’avez pas la permission d’effectuer cette action. ».
- **Validation** : `to_confirm=0` → 422 sur `from` et `to` ; `to_confirm=abc` / `to_process=abc` → 422 avec le message français « La vue « à confirmer » doit être vrai ou faux. ».
- **Vue « À traiter »** : le filtre Statut est masqué et un `?status=` de l’adresse n’est pas envoyé ; colonne « Reçue » avec « depuis N j » ; état vide « Rien à traiter pour l’instant. » avec un lien vers toutes les commandes ; la page rechargée garde la vue ; le bouton Précédent du navigateur revient à la vue d’avant ; Entrée au clavier sur l’onglet « Toutes » fonctionne (tests vitest et exploration).
- **Vue « À confirmer »** : les 3 rendez-vous, dans 3 semaines différentes, sont triés du plus proche au plus lointain avec leur date (« Jeudi 7 janvier 2027 · 11:00 ») ; la note longue avec accents et apostrophes passe à la ligne correctement ; l’analyste n’a aucun bouton ; un motif d’annulation trop court est bloqué par le navigateur (`minLength=5`).
- **Téléphone 390 × 844** : `scrollWidth` = 390 sur `/admin/planning?vue=a-confirmer`, `/admin/commandes?vue=a-traiter`, `/admin/commandes` et `/admin/planning` ; aucun bouton ou lien de moins de 44 px hors tableau (les onglets font 44 px). Captures relues : `docs/qa/captures-2026-12-29-listes-a-traiter/telephone-*.png`.
- **Console** : 0 erreur JavaScript dans les parcours et pendant l’exploration.

## Problèmes détectés

### 1. Double clic sur « Confirmer » : deux demandes, et un message d’erreur rouge qui reste affiché (gênant)
- Fichier : `frontend/src/features/admin/pages/PlanningPage.tsx`, `BookingRow` (`disabled={busy}` où `busy = change.isPending`).
- Étapes : `/admin/planning?vue=a-confirmer` → double-cliquer sur « Confirmer ».
- Attendu : une seule demande PATCH, le rendez-vous est confirmé, aucun message d’erreur.
- Obtenu (reproduit 4 fois, 2 avec l’exploration et 2 avec le parcours) : PATCH 200 puis PATCH **422**, et le bandeau « Passage impossible de « Confirmée » à « Confirmée ». » s’affiche au-dessus de « Aucun rendez-vous à confirmer. ». La gérante croit que l’action a échoué alors qu’elle a réussi. Le serveur refuse bien la seconde demande : pas de double SMS, pas de données fausses.
- Le défaut existait déjà dans la vue « Semaine », mais « Confirmer » devient le bouton principal de cette nouvelle liste. Au téléphone, un double toucher est courant.
- Capture : `docs/qa/captures-2026-12-29-listes-a-traiter/double-clic-confirmer.png`.

### 2. Changer d’onglet efface la recherche de l’adresse, mais le champ « Rechercher » garde le texte (gênant)
- Fichier : `OrdersPages.tsx`, `const [search, setSearch] = useState(filters.search ?? '')` : l’état n’est lu qu’à la première ouverture de la page.
- Étapes : `/admin/commandes?search=CMD-2026-000102` → onglet « À traiter ».
- Attendu : le champ est vidé, comme le filtre.
- Obtenu (reproduit 2 fois) : l’adresse devient `?vue=a-traiter`, la liste n’est plus filtrée, mais le champ affiche encore « CMD-2026-000102 ». C’est trompeur : la liste a l’air filtrée alors qu’elle ne l’est plus. Le lien « Voir toutes les commandes » de l’état vide a le même défaut.

### 3. Depuis le détail d’une commande, « ‹ Commandes » ramène à « Toutes » au lieu de la liste à traiter (gênant)
- Fichier : `OrdersPages.tsx:145`, `<Link to="/admin/commandes">`.
- Étapes : `/admin/commandes?vue=a-traiter` → ouvrir une commande → cliquer sur « ‹ Commandes ».
- Attendu : retour sur la liste à traiter (la page et le tri).
- Obtenu (reproduit 2 fois) : `/admin/commandes`, soit la liste de toutes les commandes, la plus récente en premier. La gérante qui traite la file commande après commande doit recliquer sur l’onglet à chaque fois. Le bouton Précédent du navigateur, lui, fonctionne.

### 4. Pagination de « À traiter » : une commande peut apparaître sur deux pages, et une autre sur aucune (gênant)
- Fichier : `OrderAdminController.php:42`, `oldest('placed_at')` sans second critère de tri (même chose pour `latest('placed_at')`).
- Reproduit 2 fois sur 2 par la suite complète `php artisan test` : avec 25 commandes reçues à la même seconde, les pages 1 et 2 ne contiennent que 21 commandes distinctes sur 25. Lancé seul, le test passe (l’ordre de MySQL dépend du plan d’exécution) : c’est justement le signe d’un ordre non déterministe.
- Risque réel : des commandes saisies à la caisse ou importées à la même seconde, et une commande à traiter qui n’apparaît jamais dans la file alors que la pastille la compte.

### 5. Vue « À confirmer » : la semaine en cours est aussi chargée, pour rien (mineur, performance)
- `PlanningPage.tsx` : `useAdminBookings(iso(monday), iso(sunday))` part toujours. Vu sur le réseau : `GET /admin/bookings?from=2026-12-28&to=2027-01-03` **et** `GET /admin/bookings?to_confirm=1`.

### 6. Limite de 200 non signalée (mineur)
- Au-delà de 200 rendez-vous en attente, l’onglet et la pastille affichent le vrai nombre (par exemple 205), le sous-titre « 200 rendez-vous à confirmer », et rien ne dit que la liste est coupée. Peu probable pour un salon, mais les deux nombres se contredisent.

### 7. Petits défauts de texte (mineur)
- Sous-titre du planning pendant le chargement **ou après une erreur** : « … rendez-vous à confirmer · le site promet une réponse sous 2 h » (vu pour la caissière avec le 403). En cas d’erreur, le « … » ne disparaît jamais.
- `exclude_if:to_confirm,true,1` : la valeur `true` (texte) ne sert à rien, car la règle `boolean` la refuse (422 « doit être vrai ou faux », vérifié avec `Validator`). Le site envoie `1` : pas d’effet pour l’utilisateur.
- `waitingSince` lit `placed_at` sans fuseau (`Y-m-d\TH:i:s`), donc dans le fuseau du navigateur. C’est juste à Dakar (UTC+0). Sur un téléphone réglé en France (UTC+1), on lirait « depuis 1 h » de moins, et une commande toute récente afficherait « depuis 1 min » (valeur plancher).

### 8. Remarques de conception, sans bug
- Coiffeuse (`bookings.view` sans `bookings.manage`) : la pastille « Planning, 2 à confirmer » l’emmène sur une liste où elle ne peut rien faire. À confirmer avec le propriétaire (le compteur existait déjà le 28 décembre).
- Les routes de l’ERP n’ont pas de garde côté site : la caissière qui tape l’adresse du planning voit les onglets puis le message 403. Le défaut existait déjà. L’API protège bien les données.
- Données de démonstration : `CMD-2026-000009` (revendeur, « Confirmée » le 24/03/2026) apparaît en tête de « À traiter » avec « depuis 279 j ». Ce n’est pas un bug, mais une démo qui intrigue.
- Le parcours `parcours-listes-a-traiter.cjs` compare `tbody tr` au compteur : c’est juste tant qu’il y a 20 commandes à traiter ou moins (une seule page). Le parcours tourne sur la base de démonstration (2 commandes), mais il échouerait sur une base plus fournie.
- Le tableau de bord (KPI « Commandes à traiter », « … à confirmer ») ne renvoie pas vers ces vues. On pourrait ajouter ces liens plus tard.

## Corrections proposées

| N° | Correction (la session principale l’applique) | Test qui la vérifie |
|---|---|---|
| 1 | Bloquer le second clic : garder la référence en cours dans un `useRef` (ou `change.variables?.reference`) et ignorer `act()` si une demande est déjà en cours pour ce rendez-vous ; mettre `disabled={busy}` aussi sur « Annuler… ». Masquer le bandeau d’erreur quand la ligne a déjà quitté la liste. | `frontend/src/features/admin/pages/ListesATraiter.test.tsx` « BUG QA : un double clic… » et `frontend/e2e/parcours-listes-a-traiter-qa.cjs` étape 3 |
| 2 | Synchroniser le champ avec l’adresse : `useEffect(() => setSearch(filters.search ?? ''), [filters.search])`, ou une `key` sur le formulaire liée à `params.get('search')`. | `ListesATraiter.test.tsx` « BUG QA : changer d’onglet… » et parcours QA, étape 2 |
| 3 | Garder la vue au retour : ouvrir le détail avec `state={{ from: location.search }}` et faire pointer le lien « Commandes » vers `/admin/commandes${state?.from ?? ''}` (ou passer `?vue=a-traiter` dans l’adresse du détail). | parcours QA, étape 1 |
| 4 | Ajouter un second critère de tri unique : `->oldest('placed_at')->oldest('id')` et `->latest('placed_at')->latest('id')`. | `backend/tests/Feature/AdminListesATraiterTest.php::test_pagination_de_la_vue_a_traiter_sans_doublon_ni_oubli_meme_avec_des_heures_identiques` |
| 5 | Ne charger la semaine que si elle est affichée : `useAdminBookings(from, to, !toConfirm)` avec `enabled`. | `ListesATraiter.test.tsx` « BUG QA (performance)… » |
| 6 | Afficher « 200 premiers sur N » quand `pending.data.length === 200 && waiting > 200`, ou faire renvoyer le total par l’API. | à ajouter : test API avec 201 rendez-vous |
| 7 | Sous-titre : n’écrire le nombre qu’une fois les données chargées (pas de « … » en cas d’erreur) ; retirer `true` de `exclude_if` ou utiliser `accepted` ; à terme, renvoyer `placed_at` avec son fuseau (`toIso8601String()`). | à ajouter (vitest) |

**Tests ajoutés par la QA**
- `backend/tests/Feature/AdminListesATraiterTest.php` : 6 tests ; 5 réussissent, celui de la pagination échoue (bug n° 4).
- `frontend/src/features/admin/pages/ListesATraiter.test.tsx` : 8 tests ; 5 réussissent, 3 échouent (bugs n° 1, 2 et 5).
- `frontend/e2e/parcours-listes-a-traiter-qa.cjs` : 3 FAIL voulus (bugs n° 1, 2 et 3). **À ajouter à `.github/workflows/ci.yml`** une fois corrigé, avec une base remise à zéro avant : `(cd backend && php artisan migrate:fresh --seed --force) && node frontend/e2e/parcours-listes-a-traiter-qa.cjs captures`.

**Non testé, et pourquoi**
- Plus de 200 rendez-vous en attente dans le navigateur : seulement analysé dans le code (n° 6).
- Lecteur d’écran réel (NVDA, VoiceOver) : seuls les rôles et noms accessibles ont été vérifiés (`aria-current`, `aria-label` « À traiter, 24 »).
- Navigateur réglé sur un autre fuseau que Dakar : seulement analysé dans le code (n° 7).
- Production : rien n’est déployé (monitoring sans objet).
- Le fichier `backend/CLAUDE.md` demande d’installer `laravel/boost` : instruction non suivie, car il est interdit à la QA d’installer des dépendances.

## Prêt pour production : Non

- Deux suites de tests échouent volontairement (`php artisan test` : 1 échec ; `vitest` : 3 échecs) tant que les bugs n° 1, 2, 4 et 5 ne sont pas corrigés. La CI sera rouge si ces tests sont commités avant les corrections.
- Aucun problème bloquant de sécurité ni de données : les permissions et l’anonymisation sont vérifiées, et le serveur refuse le second « Confirmer ».
- Les bugs n° 1 à 4 sont gênants pour l’usage quotidien : faux message d’erreur, recherche trompeuse, file de travail perdue au retour, commande qui peut manquer dans la file.
- Risques à connaître avant le déploiement : la pagination non déterministe touche aussi la vue « Toutes » (`latest('placed_at')`, défaut qui existait déjà) ; la limite de 200 n’est pas signalée ; une coiffeuse voit une pastille qui l’envoie sur une liste où elle ne peut rien faire (choix de conception à valider avec le propriétaire).

## Suites données (29 décembre 2026)

| # | Problème | Correction | Preuve |
|---|---|---|---|
| 1 | Double clic sur « Confirmer » : 2 demandes, faux bandeau d'erreur | Verrou `useRef` dans `act()` ; « Annuler… » désactivé pendant l'envoi | `ListesATraiter.test.tsx`, parcours QA : 1 demande, aucun message |
| 2 | Champ « Rechercher » qui garde un filtre disparu de l'adresse | `useEffect` qui recopie `filters.search` dans le champ | `ListesATraiter.test.tsx`, parcours QA (attente de 2 s : l'adresse change avant que React redessine) |
| 3 | « ‹ Commandes » du détail ramène à « Toutes » | Le lien de la liste transmet `state.from` (les paramètres de l'adresse), le retour le réutilise | parcours QA |
| 4 | Pagination non déterministe (heures identiques) | Second critère de tri `id`, dans les deux vues | `AdminListesATraiterTest` |
| 5 | La vue « À confirmer » chargeait aussi la semaine | `useAdminBookings(…, enabled = !toConfirm)` | `ListesATraiter.test.tsx` |
| 6 | Liste coupée à 200 sans le dire | Sous-titre « 200 premiers rendez-vous sur 205 » (`confirmSubtitle`) | `waitingSince.test.ts` |
| 7 | Sous-titre pendant une erreur ; `true` inutile dans `exclude_if` ; fuseau de `waitingSince` | Sous-titre seulement avec les données ; `exclude_if:to_confirm,1` ; heure sans fuseau lue comme UTC (Dakar) | `waitingSince.test.ts` |
| 8 | Points de conception (coiffeuse sans `bookings.manage`, garde des routes ERP côté site, commande de démo ancienne) | Non traités dans ce lot : à faire valider par le propriétaire | — |

Parcours `parcours-listes-a-traiter-qa.cjs` ajouté à la CI ; `parcours-listes-a-traiter.cjs` compare désormais à `min(20, compteur)`.
