# Étape 16 — Carte de fidélité des resserrages

> Statut : **version 1, règles validées par Awa le 30 décembre 2026**. Prochaine étape : maquettes des écrans dans le
> [canevas](https://claude.ai/artifact/NpExLjgNGZiUutFi51EtZL), puis développement. L'annonce du carrousel est déjà en place.

## 1. Le principe

Après chaque resserrage, la cliente gagne un **tampon**. Avec **3 tampons**, son **4e resserrage est gratuit**
(d'abord pensé à 5 + 1, ramené à 3 + 1 par le propriétaire le 30 décembre 2026 : plus atteignable).

Pourquoi dès la version 1 : Awa a déjà une clientèle fidèle. Le site doit être la **continuité** du salon, pas un
nouveau départ. Le programme donne une raison concrète de créer son compte et de réserver en ligne dès l'ouverture.

**Le compteur démarre le jour de la mise en ligne du site.** Les visites d'avant ne comptent pas (aucun historique fiable).

## 2. Comment un tampon est validé : par le salon, pas par la cliente

Idée de départ : la cliente scanne un QR code après sa prestation. Problème : un QR affiché au salon est le même
pour toutes. Il peut être photographié, scanné cinq fois depuis la maison ou partagé avec une amie.

Choix retenu : **c'est le personnel qui valide.** Quand la coiffeuse ou la caissière marque le rendez-vous
**« terminé »** dans l'ERP (exigence EF-RES-07, déjà en place), le tampon s'ajoute tout seul.

- Rien à faire pour la cliente, rien à imprimer.
- Pas de triche possible : seul un compte du personnel valide.
- Variante possible si Awa tient au QR : chaque cliente a **son propre** QR dans son compte, et c'est le salon qui le scanne
  pour la retrouver vite. Le QR sert alors à identifier la cliente, jamais à valider seule un tampon.

## 3. Règles (validées par Awa le 30 décembre 2026)

| Question | Règle | Décision d'Awa |
|---|---|---|
| Qu'est-ce qui donne un tampon ? | Un **resserrage** (twist simple ou micro twist) marqué « terminé » | **validé le 30/12** |
| Combien pour la récompense ? | **3 tampons** : le 4e resserrage est gratuit | **décidé le 30/12** |
| Que vaut la récompense ? | Un resserrage du **même type** que celui réservé (twist 5 000 F, micro twist 10 000 F) | **validé le 30/12** |
| Durée de validité | Les tampons expirent **12 mois** après le dernier tampon | **validé le 30/12** |
| Rendez-vous annulé ou « absent » | **Ne compte pas** | **validé le 30/12** |
| Le resserrage offert donne-t-il un tampon ? | **Non**, le compteur repart à 0 | **validé le 30/12** |
| Cumul avec une promotion | **Non** : le resserrage offert est gratuit, sans autre réduction | **validé le 30/12** |
| Cliente sans compte (réservation par téléphone ou au salon) | Les tampons sont rattachés à son **numéro de téléphone**. Si elle crée son compte avec ce numéro, elle les retrouve | **validé le 30/12** |
| Correction d'une erreur | Le propriétaire peut ajouter ou retirer un tampon dans l'ERP, avec un **motif obligatoire** (tracé dans le journal) | **validé le 30/12** |

## 4. Ce que chacun verra

- **La cliente**, dans son espace : sa carte « 2 sur 3 », la date d'expiration, et au moment de réserver un
  resserrage, la mention « offert » quand elle a 3 tampons.
- **Le salon**, sur la fiche cliente de l'ERP : le nombre de tampons, l'historique, et un repère « resserrage offert
  à appliquer » dans le planning.
- **L'analyste** : uniquement des totaux, jamais de nom ni de téléphone (voir § 6).

## 5. Les chiffres qu'on pourra suivre (analyse de données)

| Indicateur | Calcul | Question à laquelle il répond |
|---|---|---|
| Taux de retour | Clientes avec au moins 2 resserrages ÷ clientes avec au moins 1 | Les clientes reviennent-elles ? |
| Délai moyen entre deux resserrages | Moyenne des écarts en jours | Respectent-elles les 60 jours conseillés ? |
| Resserrages offerts | Nombre × prix du resserrage | Combien coûte le programme ? |
| Rentabilité | Chiffre d'affaires des resserrages − coût des offerts, avant / après lancement | Le programme rapporte-t-il plus qu'il ne coûte ? |

À regarder avec Awa **6 mois après l'ouverture** pour décider de garder, ajuster ou étendre le programme.

## 6. Données personnelles (loi sénégalaise 2008-12)

- L'historique des visites est une **donnée personnelle** : il sera mentionné dans la politique de confidentialité.
- Seul le personnel du salon voit le détail par cliente ; l'analyste ne voit que les totaux.
- À la suppression d'un compte, les tampons sont supprimés avec lui (les totaux anonymes restent).

## 7. L'annonce sur le site

Troisième annonce du carrousel de l'accueil et de la Boutique (maquette validée le 30 décembre 2026) :
« 3 resserrages, le 4e offert », dans `frontend/src/content/shop.ts`. Elle n'annonce que la règle décidée.

**À la mise en ligne, l'annonce ne doit être visible que si la carte fonctionne vraiment sur le site.**
Si la carte n'est pas prête, masquer l'annonce (`visible: false` sur elle dans `shop.ts`) : sinon, c'est une promesse non tenue.

## 8. Conception technique (maquettes validées le 31 décembre 2026)

**Décisions d'Awa du 31 décembre 2026, après la relecture du superviseur**
- **L'offert est appliqué par le salon, jamais en ligne.** À l'inscription, le numéro de téléphone n'est pas vérifié
  par SMS : quelqu'un qui connaît le numéro d'une cliente fidèle pourrait créer un compte avec et utiliser son
  resserrage offert. La caisse, elle, voit la cliente. Cela marche aussi pour les clientes qui réservent par
  téléphone (la clientèle actuelle d'Awa). Le site annonce l'offert (« Offert, appliqué au salon »), sans afficher
  un total à 0 F.
- **Commission de la coiffeuse sur le prix normal** : c'est le salon qui offre, pas elle (`price + loyalty_discount`).
- **La caisse applique l'offert** : elle reçoit `bookings.view` et `bookings.manage` (planning : confirmer, terminer,
  appliquer ou retirer l'offert). La correction des tampons reste à la propriétaire.
- **Un offert appliqué est honoré** même si le solde baisse ensuite (correction, expiration) : pas de mauvaise
  surprise au salon.

**Base de données (migration `2026_12_31_100000_create_loyalty_card`)**
- `services.loyalty_eligible` (booléen) : vrai pour `resserrage-twist` et `resserrage-micro-twist`. Rien n'est écrit en dur
  dans le code : Awa pourra rendre une autre prestation éligible plus tard.
- `bookings.loyalty_discount` (entier, F CFA, 0 par défaut) : montant offert par la carte. Un resserrage offert a
  `price = 0` et `loyalty_discount = prix du resserrage`. Le chiffre d'affaires reste juste (argent réellement
  encaissé), et le coût du programme se calcule tout seul (somme des `loyalty_discount` des rendez-vous terminés).
- Table `loyalty_stamps`, un **registre** où l'on ajoute des lignes sans jamais en modifier :
  `customer_id` (suppression en cascade avec la fiche), `booking_id`, `kind`
  (`earned`, `redeemed`, `expired`, `adjust_add`, `adjust_remove`), `delta`, `reason`, `recorded_by`, date.
  Index unique sur (`booking_id`, `kind`) : un seul tampon et un seul retrait par rendez-vous, même en cas de double clic.
  Le solde est la somme des `delta`.
- `customers.loyalty_reward_booking_id` : rendez-vous sur lequel le salon a appliqué l'offert. Noté sur la fiche, que
  chaque écriture verrouille : une ligne verrouillée se lit toujours à jour, deux postes ne peuvent donc pas offrir deux
  resserrages avec la même carte (bug trouvé par la QA du 31 décembre 2026, corrigé et testé avec deux connexions).
- La migration relance la synchronisation des rôles : la permission `loyalty.adjust` arrive en production sans `db:seed`.

**Règles dans le code (un seul service, `App\Services\Loyalty\LoyaltyCard`)**
- Rendez-vous éligible passé à « terminé », sans offert : ligne `earned` (+1). Le changement de statut se fait dans une
  transaction qui verrouille le rendez-vous : un double clic sur « Terminé » reçoit un message clair.
- Expiration : si le dernier tampon gagné a plus de 12 mois, le solde affiché vaut 0 ; au tampon suivant, une ligne
  `expired` remet d'abord le compteur à zéro. Une correction « +1 » compte comme un tampon gagné pour la date.
- **Appliquer l'offert** (ERP, planning, permission `bookings.manage`) : rendez-vous en attente ou confirmé, prestation
  éligible, cliente à 3 tampons, aucun autre offert déjà appliqué. La fiche de la cliente est verrouillée : deux postes
  ne peuvent pas utiliser la même récompense. « Retirer l'offert » remet le prix normal (erreur de la caisse).
- Les tampons ne sont retirés (ligne `redeemed`, −3, jamais sous 0) que lorsque le resserrage offert passe à
  « terminé ». Annulé ou absent : la cliente garde ses tampons. Le resserrage offert ne donne pas de tampon.
- Correction : permission `loyalty.adjust`, propriétaire seulement. +1 ou −1, motif obligatoire (5 caractères au moins),
  jamais sous 0, inscrite au journal d'audit (journal « loyalty »).
- Promotions : elles ne portent que sur les produits. La règle « non cumulable » est donc respectée d'office.

**API**
- `GET /me/loyalty` : solde, objectif (3), récompense disponible ou déjà appliquée, date d'expiration, historique.
- `GET /services` expose `loyalty_eligible` ; `GET /me/bookings` expose `loyalty_discount`.
- ERP : `loyalty` dans `GET /admin/customers` et dans le planning (null pour l'analyste : ni solde, ni motif, ni
  historique), `POST` et `DELETE /admin/bookings/{référence}/loyalty-reward`,
  `POST /admin/customers/{id}/loyalty-adjustments` (permission `loyalty.adjust`).

**Tests** : `backend/tests/Feature/LoyaltyCardTest.php`, `LoyaltyCardEdgeCasesTest.php`, `LoyaltyCardConcurrencyTest.php`
(deux connexions MySQL) et la commission dans `HrContractsTest` ; côté site, `LoyaltyCard.test.tsx`,
`BookingSummary.test.tsx`, `MesReservationsOffert.test.tsx`, `admin/pages/Fidelite.test.tsx` ; parcours navigateur
`frontend/e2e/parcours-fidelite.cjs`. Rapport QA : `docs/qa/2026-12-31-carte-fidelite.md`.

## 9. Prochaines étapes

1. ~~Awa valide les règles du § 3~~ (30 décembre 2026).
2. ~~Maquettes dans le canevas~~ (validées le 31 décembre 2026).
3. ~~Relecture par le superviseur, décisions d'Awa, développement~~ (31 décembre 2026).
4. Tests qa-testing, relecture finale du superviseur, mise en ligne avec le site.
5. Former la caisse : « Carte de fidélité pleine » au planning, bouton « Appliquer l'offert ».
