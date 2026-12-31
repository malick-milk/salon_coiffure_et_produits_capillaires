# QA : carte de fidélité (31 décembre 2026)

## Analyse

J'ai relu tout le diff non commité (27 fichiers modifiés, 8 nouveaux), en le comparant à `docs/16_FIDELITE.md` § 3 et § 8.

| Commande | Résultat |
|---|---|
| `php artisan test` (avant mes tests) | 341 réussis sur 341 |
| `php artisan test` (avec mes tests) | 354 tests : 352 réussis, **2 en échec voulu** (bugs 1 et 2) |
| `vendor/bin/pint --test` | réussi |
| `npx vitest run` (avant mon test) | 48 fichiers, 247 réussis sur 247 |
| `npx tsc -b` | aucune erreur |
| `npx eslint src` | 0 erreur, 21 avertissements (déjà là avant) |
| Mon test `MesReservationsOffert.test.tsx` | **en échec voulu** (bug 3) |
| Exploration Playwright, en lecture seule (390 × 844 et 1440 × 900) : `/compte`, `/reserver`, `/admin/clients`, `/admin/planning` | `scrollWidth` égal à la largeur de l'écran ; aucune erreur JavaScript ; la seule réponse 401 vient de `auth/me` avant la connexion |

J'ai écrit trois fichiers de test :

- `backend/tests/Feature/LoyaltyCardEdgeCasesTest.php` : 10 tests, tous réussis ;
- `backend/tests/Feature/LoyaltyCardConcurrencyTest.php` : 3 tests, dont 2 en échec ;
- `frontend/src/features/account/pages/MesReservationsOffert.test.tsx` : 1 test, en échec.

## Éléments validés

- **Droits** : appliquer ou retirer l'offert est refusé (403) aux rôles caisse, coiffeuse, analyste, magasinier et cliente, et la route renvoie 401 sans connexion. Le manager peut appliquer l'offert. La correction de carte est réservée à la propriétaire.
- **Données personnelles** : l'analyste ne reçoit aucune donnée de fidélité (`loyalty` vaut null). La cliente ne voit ni le motif ni l'auteur d'une correction.
- **Règles** :
  - aucun tampon sur un rendez-vous annulé ou absent ;
  - un resserrage offert passé à « absent » laisse ses 3 tampons à la cliente ;
  - l'offert est refusé sur un rendez-vous terminé, annulé ou absent ;
  - un offert terminé ne peut plus être retiré ;
  - un 4e tampon gagné pendant que l'offert attend est conservé (il en reste 1) ;
  - l'offert est refusé quand les tampons ont expiré ;
  - année bissextile : un tampon du 29/02/2028 expire le 28/02/2029 ;
  - une correction −1 sur des tampons expirés est refusée, et un motif fait seulement d'espaces aussi.
- **Migration** : la permission `loyalty.adjust` existe après `migrate:fresh` sans `db:seed`. Le retour arrière de toutes les migrations (`migrate:rollback`) passe sans erreur.
- **Commission** : calculée sur `price + loyalty_discount`. Le chiffre d'affaires (tableau de bord, analyses) somme `price`, c'est-à-dire l'argent réellement encaissé, ce qui est conforme au § 8.
- **Affichage** : sur les captures `docs/qa/2026-12-31-carte-fidelite/*.png`, la carte de l'espace client et la colonne « Fidélité » de l'ERP s'affichent sans débordement.

## Problèmes détectés

1. **Bloquant : double offert en concurrence.** `LoyaltyCard.php:91` à `102`.
   - Cause : MySQL est en `REPEATABLE-READ`. Dans `applyReward`, le chargement de `customer` et `service` (`with`) fait une lecture simple **avant** le verrou de la fiche cliente. Cette lecture fige l'état de la base que voit la transaction.
   - Étapes : deux postes appliquent l'offert sur deux rendez-vous de la même cliente au même moment. Le poste 2 attend le verrou, puis vérifie le solde avec un état de la base pris avant que le poste 1 n'enregistre son offert.
   - Attendu : un seul rendez-vous offert. Obtenu : **2 rendez-vous à 0 F** pour une seule carte.
   - Reproduit deux fois par `test_deux_postes_ne_peuvent_pas_offrir_deux_resserrages_avec_la_meme_carte`.
2. **Gênant : deux lignes « expired » en concurrence.** `ChangeBookingStatusAction` puis `onCompleted` : même cause (`loadMissing('service')` lit la base avant le verrou).
   - Étapes : la cliente a des tampons expirés, et deux de ses resserrages sont passés à « terminé » au même moment.
   - Attendu : 2 tampons. Obtenu : 2 lignes « expired » et un solde brut négatif, donc **0 tampon affiché**.
   - Reproduit deux fois par `test_deux_resserrages_termines_en_meme_temps_apres_expiration_un_seul_remise_a_zero`.
3. **Gênant : « Mes réservations » affiche « 0 F CFA » pour l'offert.** `AccountPages.tsx:297` affiche « 10:00 · 1 h · Fatou N. · 0 F CFA · RDV-… », sans le mot « offert » (vérifié par le test).
4. **Gênant, décision à prendre : la caisse ne peut pas appliquer l'offert.** Le rôle `cashier` n'a ni `bookings.view` ni `bookings.manage` : seuls la propriétaire et le manager voient le bouton. Pourtant, la doc (§ 8 et étape 5 du § 9) dit « la caisse applique ».
5. **Mineur : politique de confidentialité.** `content/legal.ts` ne mentionne pas la carte de fidélité, alors que le § 6 l'exige (loi 2008-12).
6. **Mineur : accessibilité de la correction de carte.**
   - Le lien « Corriger » de la liste Clients fait environ 18 px de haut (44 px demandés).
   - À la fermeture du panneau de correction, le focus ne revient pas sur ce lien, et la touche Échap ne le ferme pas.
7. **Mineur : la permission reste après un retour arrière.** `down()` ne retire pas `loyalty.adjust`.

## Corrections proposées

1 et 2. Prendre le verrou de la fiche cliente **avant toute lecture simple** dans la transaction :

- dans `applyReward` : verrouiller le rendez-vous sans `with`, puis la cliente, et seulement ensuite charger `customer` et `service` ;
- dans `ChangeBookingStatusAction` : verrouiller la cliente juste après le rendez-vous, avant `apply()` et `loadMissing`.

Autre solution : lire le solde et l'offert en attente avec `lockForUpdate()`. Les deux tests de `LoyaltyCardConcurrencyTest` le vérifieront.

3. Dans `BookingRow`, quand `loyalty_discount > 0`, afficher « Offert (prix normal 5 000 F) ». Le test `MesReservationsOffert.test.tsx` le vérifiera.

4. Faire décider Awa : donner `bookings.view` et `bookings.manage` à la caisse, ou corriger la doc (« la gérante applique »).

5. Ajouter dans `legal.ts` une ligne « Carte de fidélité : historique des resserrages, gardé 12 mois après le dernier tampon ».

6. Agrandir la zone cliquable du lien « Corriger » (`min-h-11`), rendre le focus au lien à la fermeture du panneau, et fermer le panneau avec Échap.

7. Ajouter dans `down()` la suppression de la permission `loyalty.adjust`.

**Non testé :**

- l'application et le retrait de l'offert dans le navigateur, au planning, et le panneau de correction ouvert : la remise à zéro de la base locale a été refusée par le mode automatique, et je n'ai pas voulu créer de données sans pouvoir remettre la base à zéro ;
- aucun parcours e2e de fidélité n'existe. À écrire (`parcours-fidelite.cjs`) puis à ajouter à `ci.yml`.

## Prêt pour production : Non

Le bug 1, bloquant, est ouvert et deux tests backend échouent. Avant le déploiement :

- corriger le double offert (il fait perdre de l'argent au salon) ;
- trancher la question du rôle de la caisse avant de la former ;
- mettre à jour la politique de confidentialité ;
- ne rendre visible l'annonce du carrousel que lorsque tout ceci est fait (§ 7).

## Corrections apportées le 31 décembre 2026 (session principale)

1. **Double offert, corrigé.** Le resserrage offert appliqué est noté sur la fiche de la cliente
   (`customers.loyalty_reward_booking_id`), que chaque écriture verrouille. Une ligne verrouillée se lit toujours à jour,
   même quand MySQL a déjà pris sa « photo » de la base (REPEATABLE READ). Les lectures du solde dans une écriture se font
   avec `FOR UPDATE`, et le rendez-vous puis la fiche sont verrouillés avant toute lecture simple. Le second poste reçoit
   un refus propre (« offert déjà appliqué »). `LoyaltyCardConcurrencyTest` : le refus propre est accepté (comme dans le
   second test), un double offert ne l'est pas.
2. **Double remise à zéro, corrigé** par les mêmes lectures à jour (`FOR UPDATE` sur le registre) et le verrou de la fiche
   dans `ChangeBookingStatusAction`.
3. **« Mes réservations »** : « Offert par la carte de fidélité (prix normal 5 000 F CFA) ».
4. **Qui applique l'offert** : question posée à Awa (donner `bookings.view` et `bookings.manage` à la caisse, ou non).
5. **Politique de confidentialité** : carte de fidélité ajoutée (données, usage, conservation), mise à jour du 31/12.
6. **Lien « Corriger »** : 44 px de haut, Échap ferme le panneau, le focus revient sur le lien (test ajouté).
7. **`down()`** : retire la permission `loyalty.adjust` et la colonne ajoutée.
8. **Parcours navigateur** : `frontend/e2e/parcours-fidelite.cjs` (19 vérifications), ajouté à la CI.

Résultats : backend 354/354, Pint OK ; frontend 249/249, tsc OK, ESLint 0 erreur ; parcours fidélité, compte, admin,
réservation, pastilles, listes, coiffeuses, RH : 0 échec.
