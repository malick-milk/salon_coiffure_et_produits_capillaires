# Revue QA du 28 décembre 2026 : avance automatique de la réservation et pastilles de l'ERP

## Analyse
Modifications non commitées : BookingPage.tsx, BookingSteps.tsx, booking.test.ts ; AdminLayout.tsx (+test), adminMenu.ts, api.ts, types/admin.ts ; CountersController.php (nouveau), Order/Booking (scopes toProcess/toConfirm), DashboardController, routes/api.php, AdminCountersTest.php (nouveau) ; 6 parcours e2e.
- `php artisan test` : 317 réussis / 317. `pint --test` : passé. phpstan : pas installé ici, non lancé.
- `tsc -b` : 0 erreur. `eslint src e2e` : 0 erreur, 21 avertissements (déjà là). `vitest run` : 207 / 207.
- e2e (base remise à zéro avant chacun) : vitrine, compte, twist-express, menu-telephone, menu-telephone-limites, coiffeuses : exit 0. **admin : exit 1** (bug du test, voir P1) ; copie corrigée : 47 OK, exit 0.
- Nouveaux parcours : `parcours-reservation-avance.cjs` 26 OK / 1 FAIL (P2) ; `parcours-pastilles-erp.cjs` 10 OK / 1 FAIL (P3).

## Éléments validés
- Réservation (390 px et 1440 px) : plus de « Continuer » ; deux prestations touchées vite → étape 2 ; Retour pendant le délai → reste à l'étape 1 ; heure puis autre jour → reste à l'étape 3 ; double-clic sur une coiffeuse ou une heure → une seule étape ; ?prestation= → étape 2 ; étape 4 garde « Envoyer la demande » ; focus sur le titre, lu « Étape N sur 4 : … » ; Retour visible sous l'en-tête ; aucun défilement horizontal ; 0 erreur JS.
- Compteurs : coiffeuse → `{"bookings_to_confirm":3}` seulement, menu « Planning, 3 à confirmer » ; caissière → `{"orders_to_process":2}` seulement ; pas d'appel avant le changement du mot de passe provisoire, puis 200 ; rendez-vous confirmé dans le Planning → pastille 3 → 2 et titre (5) → (4) sans recharger ; pastille « 99+ » dans l'écran à 390 px (x 350 + 35 ≤ 390) ; titre sans nombre après déconnexion (coiffeuse et gérante) ; pas de nouvelle requête quand l'onglet est caché (horloge simulée : +0 en 185 s), +1 dans les 61 s après le retour.

## Problèmes détectés
1. **Bloquant (CI)** `frontend/e2e/parcours-admin.cjs:48` : `page.request.get(.../admin/counters)` part sans Origin ni Referer, donc Sanctum répond 401 et `counters` est `undefined` → TypeError, parcours arrêté. Reproduit 2 fois. Le `fetch` lancé depuis la page renvoie 200.
2. **Gênant** BookingPage.tsx `useAutoAdvance` (délai 0 avec prefers-reduced-motion) : un double toucher (80 ou 150 ms) sur une prestation choisit aussi « Peu importe » à l'étape 2 et ouvre l'étape 3. Reproduit 4 fois sur 4. Avec le délai de 300 ms, un écart de 350 ms donne le même saut (2 sur 2).
3. **Gênant** AdminLayout.tsx `useTabTitleCount` : le « (N) » disparaît quand la page pose son `<title>` après le minuteur : détail d'une commande à la 1re ouverture (« ERP — CMD-2026-000102 — Dabo Hair »), Tableau de bord ouvert depuis le menu (1 fois sur 2), rechargement avec compteurs déjà en cache.
4. **Mineur** Order.php:74-88 : le bloc de commentaire de `pickupPoint()` (`@return BelongsTo<PickupPoint, $this>`) se trouve maintenant au-dessus de `scopeToProcess` → phpstan en CI risque de le signaler.
5. **Mineur** Le lecteur d'écran annonce « Étape N sur 4 » alors que la barre d'étapes en affiche 5 (Confirmation).
6. **Mineur** À la déconnexion, `resetQueries` relance encore `/admin/counters` → 401 dans la console (même chose qu'avant pour `/admin/bookings`). Au retour sur l'onglet, pas de relecture immédiate observée (en émulation), malgré le commentaire de api.ts.

## Corrections proposées
1. Remplacer la ligne par `await page.evaluate(async () => (await (await fetch('/api/v1/admin/counters', { headers: { Accept: 'application/json' } })).json()).data)` (comme dans parcours-pastilles-erp.cjs).
2. Ignorer les touchers pendant environ 300 ms après chaque changement d'étape (par exemple garder `stepEnteredAt` et ne rien faire dans `onSelect` avant ce délai), ou garder un délai minimal même en « moins de mouvements ». Test : `parcours-reservation-avance.cjs` (dernière ligne, en échec).
3. Mettre le préfixe dans `<Seo>` (petit store `titlePrefix` lu par Seo), ou réappliquer le préfixe quand `<title>` change (MutationObserver sur `head`). Test : `parcours-pastilles-erp.cjs` (« détail d'une commande », en échec).
4. Replacer le bloc de commentaire au-dessus de `pickupPoint()`.
5. Écrire « Étape N sur 5 », ou retirer Confirmation de la barre d'étapes.
6. Désactiver la requête avant `resetQueries` (rien ne casse aujourd'hui).
À ajouter dans ci.yml : les 2 nouveaux parcours (après `migrate:fresh --seed --force`).
Non testé : vrai lecteur d'écran (NVDA/VoiceOver), vrai téléphone, phpstan (pas installé ici).

## Prêt pour production : Non
P1 fait échouer la CI. P2 et P3 restent ouverts. Risque : en production, `/admin/counters` est appelé chaque minute par chaque écran ERP ouvert (2 COUNT, coût faible).

## Suites données (session principale, 28 décembre 2026)

| Point | Suite |
|---|---|
| P1 requête sans Origin dans parcours-admin | Corrigé : la requête part de la page (`page.evaluate(fetch)`) |
| P2 toucher fantôme | Corrigé : `isGhostTap()` (350 ms après l'arrivée sur l'étape suivante) + test Vitest ; parcours-reservation-avance vert |
| P3 « (N) » perdu quand la page pose son titre plus tard | Corrigé : `MutationObserver` sur `<head>` + test Vitest ; parcours-pastilles-erp vert |
| P4 commentaire `@return` déplacé | Corrigé (Order.php) |
| P5 « sur 4 » contre 5 pastilles | Conservé volontairement : il y a 4 questions ; « Confirmation » est le résultat, pas une étape à remplir |
| P6 401 en console à la déconnexion | Corrigé : les compteurs sont retirés du cache avant `resetQueries` |
| Nouveaux parcours | Ajoutés à la CI |

