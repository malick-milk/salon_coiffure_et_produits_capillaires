# Étape 12 — Publicités de l'accueil, « Nos gammes » et vraies prestations

> Statut : **maquette proposée, en attente de validation**. Rien n'est encore implémenté dans le code.
> Maquette interactive : [canevas « Dabo Hair — Accueil et gammes »](https://claude.ai/artifact/NpExLjgNGZiUutFi51EtZL) (privé : visible seulement par son propriétaire tant qu'il n'est pas partagé).
> Sources des écrans : [docs/maquettes/publicites-gammes/](maquettes/publicites-gammes/) (les images n'y sont que des références : elles ne s'affichent que dans le canevas).

---

## 1. Le besoin

1. La section « hero » (le haut de l'accueil) sert de **panneau publicitaire** : plusieurs publicités qui défilent, changées par la boutique **depuis l'ERP**, sans toucher au code.
2. La boutique vend des **gammes** (des ensembles de produits) : le menu doit proposer **« Nos gammes »**.
3. Les **prestations du salon** affichées doivent être les vraies, avec les vrais prix (les actuelles sont des exemples).

## 2. Les 7 écrans de la maquette

| Écran | Fichier | Ce qu'il montre |
|---|---|---|
| Accueil, ordinateur | `Main.dc.html` | Carrousel de publicités, menu « Nos gammes » ouvert (coffrets, par besoin, par produit), engagements, gammes, aperçu du salon |
| Accueil, téléphone | `Mobile.dc.html` | Même page en 390 px, barre de navigation en bas (Accueil, Gammes, Réserver, Compte) |
| Menu, téléphone | `MobileMenu.dc.html` | « Nos gammes » déplié, besoins en boutons, bouton Réserver |
| Les 3 publicités | `Slides.dc.html` | Rôle de chaque publicité et page vers laquelle mène son bouton |
| Page d'une gamme | `Gamme.dc.html` | « La routine complète » en 4 étapes, bouton « Ajouter les 4 produits » |
| Prestations | `Prestations.dc.html` | Vrais tarifs en 3 onglets : Twists, Soin + twist, Brushing |
| ERP, publicités | `AdminPubs.dc.html` | Liste des publicités (en ligne, programmées) et formulaire d'édition |

## 3. Les choix d'expérience utilisateur

| Choix | Pourquoi |
|---|---|
| Le texte d'une publicité n'est **jamais posé sur la photo** : il reste sur fond noir, à côté | Il reste lisible quelle que soit l'image chargée depuis l'ERP |
| **Une publicité = une image, un message, un prix, un bouton** | Un seul message à la fois : le visiteur comprend en 3 secondes |
| **3 publicités au maximum** | Au-delà, presque personne ne voit les suivantes |
| Le **prix vient du produit ou de la gamme liée** | Changer un prix dans la boutique met la publicité à jour : jamais de prix périmé |
| Dates de début et de fin facultatives | Une promotion (Tabaski, fin d'année) s'affiche et disparaît toute seule |
| Un coffret s'ajoute **en un clic** ; le stock des produits est vérifié avant validation | Moins d'étapes, pas de commande impossible à servir |
| Zones cliquables d'au moins **44 px** | Taille minimale recommandée (WCAG) pour le pouce sur téléphone |

## 4. Le contenu proposé

### Gammes

| Type | Proposition |
|---|---|
| Coffrets | **La routine complète** : shampooing, crème, sérum, spray hydratant, 10 000 F. **Le trio essentiel** : shampooing, crème, sérum, 5 000 F |
| Par besoin | Pousse et fortification, Hydratation, Anti-chute, Soin réparateur à la kératine |
| Par produit | Shampoings, Crèmes et hydratants, Sérums, Soins traitants |

### Prestations (en place dans le site depuis le 9 novembre 2026)

Une seule coiffeuse, **Awa Dabo**, tous les jours de 9 h à 19 h sans pause. Twists **uniquement sur les cheveux de la cliente, sans mèches**. Salon : Cité Almadies 2, ZAC Mbao (Extension Jaxaay), Dakar · 77 602 62 00. Une prestation n'est proposée en ligne que si sa durée est connue : sinon, la réservation proposerait de faux créneaux.

| Prestation | Durée | Prix | En ligne |
|---|---|---|---|
| Twist simple | 2 h | 5 000 F | Oui |
| Mini twist | 4 h | 10 000 F | Oui |
| Micro twist court (cheveux de 8 à 10 cm) | 8 h | 20 000 F | Oui |
| Micro twist mi-long (12 à 15 cm) | 8 h | 25 000 F | Oui |
| Micro twist long (18 à 20 cm) | 8 h | 30 000 F | Oui |
| Resserrage twist simple | 1 h 30 | 5 000 F | Oui |
| Resserrage micro twist | 2 h | 10 000 F | Oui |
| Soin, shampooing et twist | 2 h | 8 000 F | Oui |
| Soin, shampooing, bain d'huile et twist | 2 h 30 | 10 000 F | Oui |
| Brushing | 1 h | 3 000 F | Oui |
| Soin et brushing | 1 h 45 | 5 000 F | Oui |

Ces données sont dans `backend/database/seeders/ReferenceDataSeeder.php`. Pour activer une prestation, on indique sa durée et on passe `false` à `true`. Les tests de calcul des créneaux utilisent un scénario plus riche (deux coiffeuses, une pause, un jour de fermeture) : `SalonTestScenarioSeeder`, qui n'est jamais chargé en production.

## 5. À confirmer par Dabo Hair

- [ ] Les noms des gammes « par besoin » et des deux coffrets
- [x] Le prix du Mini twist : **10 000 F** (confirmé le 9 novembre)
- [x] Durées des twists (2 h, 4 h, 8 h) et horaires (tous les jours, 9 h – 19 h)
- [ ] Durées du resserrage, des soins + twist et des brushings
- [x] La coiffeuse : Awa Dabo ; pas de pause ; adresse et téléphone du salon
- [x] Prix de la gamme complète (6 produits) : **15 000 F** (confirmé le 10 novembre), affiché sur la publicité de l’accueil
- [x] Promotion « 20 gammes à 10 000 F au lieu de 15 000 F » : maquette validée et implémentée le 10 novembre, **masquée** tant que la gamme n'est pas un produit du panier (`visible: false` dans `home.ts`). L'acompte de 5 000 F est remplacé par le paiement à la réception
- [ ] Afficher ou non le prix barré du coffret (14 000 F = somme des 4 produits séparés)
- [x] Le logo : redessiné en vectoriel, validé et intégré au site
- [x] Le Leave In : **5 000 F, 250 ml, 20 en stock** (confirmé le 10 novembre), ajouté au catalogue avec ses 2 photos (coût de fabrication à compléter)
- [ ] Les photos des produits (voir §6) : masque, spray hydratant, shampooing, sérum et Leave In reçus et en ligne ; restent la crème, les sérums, l'hydratant 100 ml et le spray anti-chute

## 6. Refaire les photos des produits

Les images actuelles sont des captures de stories : elles sont floues en grand et ne donnent pas une image professionnelle de la boutique. La méthode retenue : la boutique photographie chaque produit seul, puis les images sont détourées et composées par programme (Python, bibliothèque Pillow). Toutes les images ont alors le même fond, la même lumière et la même taille de produit.

| Règle | Pourquoi |
|---|---|
| **Un seul produit par photo**, face à l'appareil, étiquette droite | Les coffrets peuvent ensuite être composés librement |
| **Fond uni et clair** (drap blanc, mur, carton) | Le détourage est propre |
| **Lumière du jour** près d'une fenêtre, **sans flash** | Pas de reflet blanc sur le plastique |
| Téléphone **à hauteur du produit**, à environ 40 cm, **sans zoom** | Pas de déformation |
| Envoyer le **fichier d'origine** (galerie, ou WhatsApp en mode « document »), jamais une capture d'écran | Garder toute la résolution |

Produits à photographier : shampooing, crème, sérum Activ'Pousse (30 ml et 15 ml), sérum Booster, spray hydratant, hydratant 100 ml, spray anti-chute, masque à la kératine.

Formats produits : **1600 × 1000** pour une publicité sur ordinateur, **1080 × 1350** pour le téléphone, **1200 × 1200** pour une fiche produit. Fond au choix : noir et or (comme le site) ou crème clair.

## 7. Ce que l'implémentation changera dans le code (après validation)

| Partie | Changement prévu |
|---|---|
| Base de données | Tables `promotions` (publicités : image, textes, cible, dates, ordre, statut) et `collections` (gammes) avec leurs produits |
| API | Lecture publique des publicités en cours ; gestion dans l'ERP (droits d'administration, journal d'audit) |
| ERP | Page « Publicités » ; gestion des gammes dans « Produits et gammes » |
| Vitrine | Carrousel accessible (pause, clavier, lecteurs d'écran), menu « Nos gammes », pages de gamme, ajout d'une gamme entière au panier |
| Données | Vraies prestations dans les seeders à la place des exemples |
| Tests | Tests backend et frontend, parcours Playwright mis à jour |

## 8. La gamme complète au prix membre (lancement du 15 décembre 2026)

Maquettes validées le 18 novembre 2026 (canevas, section « Lancement du 15 décembre »). Décisions : promotion sur la gamme seulement (les twists plus tard), **réservée aux membres**, **une gamme par compte**.

| Règle | Où dans le code |
|---|---|
| La gamme est un **article composé** : 6 soins (shampooing, masque, Leave In, crème, sérum Activ'Pousse 30 ml provisoirement, spray hydratant), 15 000 F | `product_bundle_items`, `DaboHairCatalogSeeder` (référence DAB-GAM-001) |
| Pas de stock à elle : on peut en vendre autant que le **soin le plus rare** le permet | `Product::availableQuantity()` |
| Une vente retire les 6 soins du grand livre ; une annulation les rend | `PlaceOrderAction`, `ChangeOrderStatusAction` |
| **Prix membre** 10 000 F : cliente connectée, 20 gammes en tout, une par compte ; une commande annulée rend sa place | `MemberPriceService` |
| Le **serveur** décide du prix, sous verrou : deux commandes en même temps ne prennent pas la même place | `PlaceOrderAction::priceLines()` |
| Sans compte : on peut toujours commander, à 15 000 F | |
| Pas de gamme en point de retrait (le partenaire n'a pas les 6 soins) | `PlaceOrderAction` (refus 422) |
| Inscription rapide : prénom, téléphone, mot de passe **saisi deux fois** (règles renforcées : docs/10_SECURITE.md) ; nom et e-mail complétés à la 1re commande ; connexion par e-mail **ou** téléphone | `RegisterRequest`, `AuthController::login()`, `CustomerResolver` |

**Le prix membre affiché ET le prix facturé.** Le site demande au serveur où en est la visiteuse (`member_offer.status` : `eligible`, `sign_in`, `already_used`, `sold_out`) et affiche en conséquence. Mais à la commande, le serveur recalcule tout : changer un prix dans le navigateur ne sert à rien (RG-COM-04). `order_items.regular_unit_price` garde le prix normal (15 000 F) sur la ligne vendue au prix membre : c'est ce qui permet de compter les 20 places et de vérifier « une par compte ».

**Attention, la crème.** La gamme contient la crème capillaire. Si la crème est en rupture, la gamme l'est aussi (« Rupture » sur le site). Avant le 15 décembre : vérifier dans l'ERP que les 6 soins sont en stock (au moins 20 de chaque pour les 20 gammes).

**À confirmer avec Awa :** le sérum de la gamme (Activ'Pousse ou Booster). Pour changer : la liste des 6 références dans `DaboHairCatalogSeeder`, puis `php artisan db:seed --class=DaboHairCatalogSeeder`.

## 9. Un seul carrousel en haut de l'accueil (maquette validée le 24 novembre 2026)

Avant : l'offre membre, puis le carrousel, l'un sous l'autre : deux fois la même gamme, encombrant. Après : **un seul carrousel**, l'offre membre en première publicité, puis les publicités de `home.ts` (les 3 gammes avocat, palme, coco quand elles seront au catalogue).

| Règle | Où |
|---|---|
| Une publicité toutes les **10 s**, fondu de 0,7 s, la photo zoome lentement (de 100 à 106 %) | `AdCarousel.tsx` (`SLIDE_SECONDS`), `index.css` |
| La barre dorée sous le point actif **est** la minuterie : la fin de son animation passe à la suivante | `onAnimationEnd` |
| **Pause** : bouton toujours visible ; arrêt aussi quand la souris est dessus, au clavier dans le carrousel, onglet caché (WCAG 2.2.2) | `data-paused` |
| « Réduire les animations » sur le téléphone : aucun défilement ni zoom, flèches et points restent | `prefers-reduced-motion` |
| Téléphone : glisser du doigt (au moins 50 px) | `onTouchStart` / `onTouchEnd` |
| Toutes les publicités empilées dans la même case : **hauteur stable**, la page ne saute pas ; les cachées sont inertes et ignorées des lecteurs d'écran | `inert`, `aria-hidden` |
| Un seul titre principal (`h1`) : celui de la 1re publicité ; les suivantes ont un `h2` | `AdSlide`, `MemberOfferSlide` |
| Le numéro « 2 / 4 » n'est annoncé aux lecteurs d'écran que si la visiteuse change elle-même (pas toutes les 10 s) | `aria-live` |

> Concept React : plutôt qu'un `setInterval` qu'il faudrait arrêter et relancer à chaque pause, on laisse **le navigateur** compter (une animation CSS de 10 s) et on écoute sa fin. Mettre en pause = `animation-play-state: paused` : la barre et le temps restant se figent ensemble, il n'y a qu'une seule « vérité ».

**Limite connue :** un compte créé sans e-mail ne peut pas utiliser « mot de passe oublié » (le lien part par e-mail). La cliente passe par le salon ; une réinitialisation par SMS est à prévoir avec le chiffrage des SMS.

## 10. Le vrai catalogue des gammes (réunion du 24 novembre 2026)

| Gamme | Pour qui | Contenu | Prix |
|---|---|---|---|
| Avocat · Débutants | premières routines | crème, shampoing sans sulfate, spray hydratant | 10 000 F |
| Avocat · Tout type | longueur, volume, réparatrice | crème, shampoing sans sulfate, sérum Activ'Pousse, spray hydratant | 15 000 F · **prix membre 10 000 F** (lancement) |
| Coco | longueur et volume | crème **au coco**, Leave In, spray hydratant, sérum Booster, masque | 15 000 F |
| Palme | — | crème, Virgin Hair, sérum Activ'Pousse, spray, shampoing | 15 000 F |
| Salma Hair | enfants | crème, huile, spray, sérum à l'avocat | 8 000 F |
| Locs | locks | 2 huiles 30 ml (olive, menthe), spray, shampoing | 13 000 F |
| Petit format 1 | — | crème, huile, shampoing | 5 000 F |
| Petit format 2 | — | crème, spray, shampoing | 5 000 F |

Produit à part : **shampoing savon**, 5 000 F (photo à confirmer).

**Règles décidées :** les produits **diffèrent selon la base** (la crème de la gamme coco est au coco) ; crème au format **300 ml**.

**Coûts connus (prix de revient ou d'achat) :** crème à l'avocat 300 ml 579 F (150 ml : 500 F) ; shampoing à l'avocat 500 ml 558 F (250 ml : 416 F) ; masque à la kératine 300 ml 491 F ; Leave In 250 ml 500 F ; Virgin Hair 1 500 F ; huile à l'olive 500 F ; huiles Locs (olive, menthe) 500 F.

**Attendu à la 2e réunion :** les coûts restants (spray, sérums, crèmes coco et palme…), les prix de vente des nouveaux produits (huiles, Virgin Hair, shampoing savon), les photos de chaque gamme.

**Point signalé :** « Avocat · Tout type » à 15 000 F coûte plus cher que ses 4 produits achetés séparément (14 000 F aux prix actuels). Le prix membre de 10 000 F règle la question pendant le lancement ; à revoir après.

## 11. La page « Nos gammes » (maquette validée le 27 novembre 2026)

Le 24 novembre, « Gammes » ouvrait un **panneau déroulant** sous l'en-tête. Jugé **encombrant** (il recouvrait la page et obligeait à faire défiler avec des flèches), il est remplacé le 27 novembre par une **page** : `/gammes`.

| Règle | Où |
|---|---|
| « Gammes » en premier dans l'en-tête est un simple **lien** ; sur téléphone, bouton « Gammes » à côté du panier | `PublicLayout.tsx` |
| Toutes les gammes publiées d'un coup d'œil : 4 par ligne sur ordinateur (3 sur tablette), liste façon panier sur téléphone | `features/catalog/pages/GammesPage.tsx` |
| Les gammes viennent du catalogue (catégorie « Gammes ») : une gamme créée dans l'ERP apparaît toute seule | API `products?category=gammes`, champ `bundle_contents` |
| « Ajouter au panier » directement sur la carte (bouton « + » sur téléphone), sans quitter la page ; le bouton devient « Ajoutée · Voir le panier » | `GammeCard` |
| Filtres Avocat · Coco · Palme · Enfants · Locs · Petits prix, affichés seulement s'ils servent | `gammeFilters.ts` (testé) |
| Prix membre (cadre et badge dorés, prix barré) ; promotion en cours ; en rupture : grisée, « Bientôt de retour », pas de bouton d'ajout | `GammeCard` |
| « Pas sûre ? Quelle gamme pour moi » ouvre le questionnaire sur la page | `GammeQuiz` |
| Les liens « Voir les gammes » (panier vide, page 404) mènent à cette page | `CartPage.tsx`, `NotFoundPage.tsx` |

Tests : `GammesPage.test.tsx` (liste, filtre, ajout au panier, rupture) et `e2e/parcours-gamme.cjs` (la gamme créée dans l'ERP apparaît sur la page, ordinateur et téléphone).

**Concept : un lien plutôt qu'un panneau.** Un panneau déroulant garde l'utilisatrice sur la page où elle est, mais il cache le contenu, demande de le refermer et ne s'adapte pas quand les gammes deviennent nombreuses. Une page a sa propre adresse (`/gammes`), qu'on peut partager sur WhatsApp ou mettre dans une publicité, et que Google peut indexer.

À la saisie d'une gamme dans l'ERP, la **description courte** devient le titre de la carte (« Pour les débutants », « Longueur, volume, réparatrice ») : la remplir pour chaque gamme.


## 12. Moins de choix, plus de ventes (maquettes validées le 25 novembre 2026)

Principe : **trop de choix ne fait pas vendre**. Le site propose UNE réponse au lieu d'une liste.

| Fonction | Règle | Où |
|---|---|---|
| « Quelle gamme pour moi ? » (accueil) | 2 questions, UNE gamme, « Ajouter au panier ». Une réponse dont la gamme n'est pas en vente est masquée ; sans aucune, le bloc est caché | `GammeQuiz.tsx` ; questions dans `content/quiz.ts` ; la gamme de chaque réponse se choisit dans l'ERP (voir plus bas) |
| « Mieux en routine » (fiche d'un produit seul) | LA gamme en vente et en stock la moins chère qui contient ce produit, avec l'économie ; le produit seul passe au second plan | API `in_bundle` (`ProductDetailResource::bundleOffer`), `ProductPage.tsx` |
| « Racheter la même chose » (Mes commandes, commandes livrées) | Remplit le panier, **prix et stock du jour** ; ce qui n'est plus en vente est signalé | `account/rebuy.ts` (`planRebuy`, testé) |
| Carrousel | Une seule gamme mise en avant à la fois (contenu `home.ts`) | — |
| Volontairement absent | Nouveaux filtres, tris, comparateur | — |

## 13. Pages légales (25 novembre 2026)

`/mentions-legales`, `/conditions-de-vente`, `/confidentialite` : texte dans `frontend/src/content/legal.ts`, liens dans le pied de page et dans les cases « J'accepte » (commande, inscription, réservation, ouverts dans un nouvel onglet). Les **[À COMPLÉTER : …]** restent surlignés en jaune tant qu'Awa ne les a pas remplis : NINEA, RCCM, forme juridique, nom de la gérante (aussi directrice de la publication), délais (retrait, échange, retard), fournisseur SMS, conservation des factures, récépissé CDP. À faire relire par un juriste si possible.


## 14. Relier une gamme au questionnaire depuis l'ERP (maquette validée le 2 décembre 2026)

Avant, chaque réponse du questionnaire pointait vers l'**adresse** d'une gamme écrite dans le code (`content/quiz.ts`) : une gamme créée avec un autre nom n'était jamais proposée, et le questionnaire restait caché sans qu'on sache pourquoi.

| Règle | Où |
|---|---|
| Section **5. Dans le questionnaire** de « Nouvelle gamme », et la même carte dans « Modifier » d'une gamme : Aucune, Mon enfant, Mes locs, Débuter, Longueur et volume, Réparer, Faire pousser | `QuizAnswerPicker.tsx` |
| Une réponse = **une seule** gamme (colonne unique `products.quiz_answer`) | migration `2026_12_02_100000_add_quiz_answer_to_products.php` |
| Réponse déjà prise : étiquette « déjà : … » ; la reprendre demande de cocher « Oui, proposer cette gamme à la place de … », sinon le serveur refuse (422) | `App\Support\Quiz::assign()` |
| Carte **« Le questionnaire aujourd'hui »** : chaque réponse, sa gamme, en vert si les clientes la voient (gamme publiée et en stock), en gris sinon | `GET /api/v1/admin/quiz`, `QuizOverview` |
| Le site lit `quiz_answer` de chaque gamme ; une gamme en rupture ou en brouillon n'est jamais proposée | `quizOptions.ts` |
| Les gammes déjà reliées par leur adresse (`gamme-au-coco`…) sont reprises par la migration | `Quiz::LEGACY_SLUGS` |

Les libellés des questions et des réponses restent dans le code (`content/quiz.ts` et `Quiz::ANSWERS`, mêmes codes : `child`, `locs`, `beginner`, `length`, `repair`, `growth`).

Tests : `QuizLinkTest.php`, `QuizAnswerPicker.test.tsx`, parcours `e2e/parcours-gamme.cjs` (section 5 cochée dans l'ERP, puis le questionnaire propose la gamme sur la page « Nos gammes »).
