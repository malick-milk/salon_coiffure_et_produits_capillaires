# Guide : modifier le site soi-même, et savoir s'il y a des erreurs

> Pour qui : la personne qui maintient le site sans l'avoir écrit. Aucune connaissance préalable du code n'est supposée.
> Prérequis : le projet ouvert dans **VS Code** (Fichier → Ouvrir le dossier → `salon_coiffure_et_produits_capillaires`).

---

## 1. La règle qui répond à presque tout : code ou base de données ?

Une information du site vient de **deux endroits possibles** :

| Si l'information… | Elle est dans… | On la modifie… |
|---|---|---|
| change souvent, ou chaque jour (prix, stock, commandes, rendez-vous) | la **base de données** (MySQL) | dans l'**ERP** (`/admin`), sans toucher au code |
| est fixe et fait partie de la page (titres, phrases, photos, couleurs, mise en page) | le **code** (fichiers du dossier `frontend/`) | dans un fichier, avec VS Code |

Exemples : le prix du sérum se change dans l'ERP. Le titre « L'art du soin capillaire » se change dans un fichier.

---

## 2. La carte : « je veux changer… → où ? »

### 2.1 Les textes et photos des pages (code)
| Je veux changer… | Fichier |
|---|---|
| **Les publicités du haut de l'accueil** (titre, texte, prix, boutons, photos), les 4 engagements, la bannière promo | `frontend/src/content/home.ts`, le fichier prévu pour ça (§3) |
| **Les trois bannières du haut de l'accueil et de la Boutique** (bienvenue, promotion de lancement, carte de fidélité) : date de la promotion de lancement et pourcentage | `frontend/src/content/shop.ts` (`promoStartDate`, `promoPercent`, voir § 3 bis) |
| Les photos elles-mêmes | les déposer dans `frontend/public/images/` |
| Le reste de la page d'accueil (sections produits, prestations, horaires) | `frontend/src/features/home/pages/HomePage.tsx` |
| Le menu du haut, le bandeau doré, le pied de page | `frontend/src/app/layouts/PublicLayout.tsx` |
| Le logo | `frontend/src/components/common/Logo.tsx` ; fichiers dans `frontend/public/brand/` (sources : `docs/charte-graphique/`) |
| Les couleurs de la marque | `frontend/src/index.css`, bloc `@theme` |
| Le titre de l'onglet et la description Google d'une page | la balise `<Seo title=… description=…>` en haut de chaque page |
| Une page de la boutique | `frontend/src/features/catalog/pages/` |
| La page de réservation | `frontend/src/features/booking/pages/BookingPage.tsx` |
| Le panier, la commande | `frontend/src/features/cart/` et `frontend/src/features/checkout/` |
| Les écrans de l'ERP | `frontend/src/features/admin/pages/` |
| Les adresses des pages (URL) | `frontend/src/app/router.tsx` |
| Les messages d'erreur des formulaires (côté serveur) | `backend/lang/fr/validation.php` |
| La facture PDF | `backend/resources/views/pdf/invoice.blade.php` |

**Logique des dossiers** : `frontend/src/features/<domaine>/` regroupe tout ce qui concerne un domaine du métier (boutique = `catalog`, réservation = `booking`, compte client = `account`, ERP = `admin`). Dans chaque domaine, `pages/` contient les pages et `components/` leurs morceaux.

### 2.2 Les données (base de données)
| Je veux changer… | Où |
|---|---|
| Prix, activation d'un produit, stock | ERP → **Produits et stock** |
| Promotion en pourcentage sur des produits (dates, membres ou tout le monde) | ERP → **Promotions** → **Nouvelle promotion** (le prix initial ne change pas) |
| Coût de revient (marge) | ERP → **Fabrication** pour un produit Dabo Hair ; ERP → **Réceptions d’achat** pour un produit acheté et revendu |
| Statut d'une commande, d'un rendez-vous | ERP → **Commandes**, **Planning** |
| Comptes du personnel | ERP → **Équipe et rôles** |
| **Nouveau produit** (y compris d'une autre marque) | ERP → **Produits et stock** → **Nouveau produit** |
| Photos d'un produit (ajouter, choisir la principale, supprimer) | ERP → **Produits et stock** → bouton **Photos** |
| Nom, marque, catégorie, contenance, prix, descriptions d'un produit existant | ERP → **Produits et stock** → bouton **Modifier** (la référence et l'adresse web ne changent jamais) |
| **Nouvelle gamme** (plusieurs produits vendus ensemble, prix membre facultatif) | ERP → **Produits et stock** → **Nouvelle gamme** |
| **Zones et frais de livraison**, délai annoncé, livraison offerte à partir d'un montant | ERP → **Livraison** (une zone ne se supprime pas : on la décoche « Sur le site ») |
| Prestations du salon et leurs prix, coiffeuses, horaires | pas encore d'écran : `backend/database/seeders/ReferenceDataSeeder.php` |
| Délai avant le rappel de resserrage, pour chaque twist | `backend/database/seeders/ReferenceDataSeeder.php`, constante `RESSERRAGE` (en jours) |

Après une modification d'un fichier **seeder**, appliquez-la sans effacer les commandes, depuis `backend/` :

```bash
php artisan db:seed --class=ReferenceDataSeeder
```

(`updateOrCreate` met à jour ce qui existe au lieu de créer des doublons.)

> Les écrans ERP manquants (prestations, horaires) sont une bonne idée d'amélioration : dites-le-moi si vous les voulez.

---

## 3. Exemple complet : changer ou ajouter une publicité de l'accueil

Les publicités du haut de l'accueil sont dans `frontend/src/content/home.ts`, dans la liste `ads`. Chaque publicité est un bloc `{ … }`.

**Le carrousel (depuis le 24 novembre 2026).** Une seule publicité à la fois, qui change toute seule **toutes les 10 secondes**, en fondu. Quand l'offre de lancement (prix membre) est active, elle passe **en premier**, et la publicité marquée `hiddenDuringMemberOffer: true` se retire pour ne pas montrer deux fois la même gamme. Pour ajouter les gammes avocat, palme et coco : un bloc par gamme, dans l'ordre voulu ; **5 publicités au maximum**. La durée (10 s) se change dans `frontend/src/features/home/components/AdCarousel.tsx`, constante `SLIDE_SECONDS`.

**Changer le prix** : modifiez la ligne `price: '15 000 F CFA',`. Avec `price: null,`, aucun prix n'est affiché.

**Lancer ou arrêter la promotion « 20 gammes à 10 000 F »** : elle est déjà prête, c'est le premier bloc de la liste. Pour l'afficher, changez `visible: false,` en `visible: true,`. Elle passe alors en premier ; la publicité normale à 15 000 F reste en 2e position.
- **Dates** : `startsAt: '2026-11-15',` et `endsAt: '2026-11-30',` (format année-mois-jour) la font apparaître et disparaître toute seule. Avec `null`, aucune date.
- **Le compteur « Plus que 12 gammes sur 20 »** : `remaining: 12`. Écrivez toujours le **vrai** nombre de gammes restantes, jamais un chiffre pour pousser à l'achat. Avec `null`, le compteur est masqué. À `0`, la publicité disparaît.
- L'ancien prix barré et l'économie se règlent dans `promo: { oldPrice: '15 000 F', saving: '−5 000 F', … }`.

**Attention, avant d'afficher un prix promotionnel** : le prix de la publicité est un texte. Il ne change PAS le prix facturé dans le panier. Tant que la gamme n'existe pas comme produit dans la boutique, la cliente qui clique paie les produits un par un, au prix de chaque produit. Vérifiez que le panier facture bien le prix annoncé avant de mettre `visible: true`.

**Changer les photos** :
1. Préparez **deux photos** au format `.webp` ou `.jpg`, de moins de 300 Ko chacune : une **horizontale** pour ordinateur (environ 1600 × 1200 px) et une **verticale** pour téléphone (environ 1200 × 1600 px). Pour réduire une photo, l'outil gratuit https://squoosh.app fonctionne dans le navigateur.
2. Nommez-les simplement, sans espace ni accent : `tabaski-horizontale.webp`, `tabaski-verticale.webp`.
3. Déposez-les dans `frontend/public/images/publicites/`.
4. Dans `home.ts`, indiquez leurs chemins :
   ```ts
   imageWide: '/images/publicites/tabaski-horizontale.webp',
   imageTall: '/images/publicites/tabaski-verticale.webp',
   ```
   Le chemin commence par `/images/` : tout ce qui est dans `public/` est servi à la racine du site.
5. Adaptez la description `imageAlt`. Elle est lue aux personnes malvoyantes et sert au référencement Google.

**Ajouter une 2e ou une 3e publicité** : copiez tout le bloc `{ … }` d'une publicité, collez-le juste après (en gardant la virgule entre les deux), puis changez les textes et les images. Les flèches et les points pour passer d'une publicité à l'autre apparaissent tout seuls. 3 publicités au maximum : au-delà, presque personne ne voit les suivantes.

Enregistrez avec Ctrl + S. Si `npm run dev` tourne, la page se met à jour toute seule.

**Le piège n° 1 : l'apostrophe.** Ce texte casse la page :
```ts
title: 'L'art du soin',        // l'apostrophe ferme le texte après « L »
```
Ces deux versions fonctionnent :
```ts
title: 'L’art du soin',        // apostrophe typographique ’ (la plus jolie)
title: "L'art du soin",        // ou des guillemets doubles autour du texte
```

## 3 bis. La promotion de lancement : les bannières de l'accueil et de la Boutique

En haut de l'accueil et de `/boutique`, trois bannières défilent (une toutes les 10 s) : « Bienvenue chez Dabo Hair »,
« Promotion de lancement » et « Carte de fidélité ». Les deux valeurs de la promotion se règlent dans `frontend/src/content/shop.ts` :

```ts
export const shopLaunch = {
  promoStartDate: '2027-01-15', // premier jour de la promotion (décidé par Awa le 30 décembre 2026)
  promoPercent: null,           // pourcentage décidé par Awa (null = aucun chiffre affiché)
}
```

- La bannière dit « à partir du vendredi 15 janvier », reste affichée jusqu'au 14 janvier inclus et **disparaît seule
  le 15** : ce jour-là, la vraie promotion doit être créée dans l'ERP (page Promotions), avec ses produits et sa
  réduction, sinon plus rien ne l'annonce. Seule la bannière « Bienvenue » reste alors.
- Format obligatoire `'AAAA-MM-JJ'`. Une date vide ou mal tapée (`'15/01/2027'`) ne casse pas la page : la bannière dit
  « Promotion de lancement : bientôt », sans date. Toujours vérifier `/boutique` après la modification.
- Troisième bannière : la carte de fidélité (« 3 resserrages, le 4e offert », voir `docs/16_FIDELITE.md`). Elle reste
  après le 15 janvier. Si la carte n'est pas encore en place sur le site à l'ouverture, la masquer (`visible: false`).
- Le pourcentage s'affiche en point fort (« 15 % de réduction ») dès qu'il est rempli, par exemple `promoPercent: 15`.
- Sur l'accueil, elles remplacent les publicités des gammes (choix du 29 décembre 2026) : celles-ci restent dans
  `content/home.ts` avec `visible: false` ; remettre `true` pour les réafficher après les bannières.
  L'offre membre de la gamme n'est plus en tête de l'accueil : elle reste sur la fiche de la gamme et la page « Nos gammes ».
- Sur la Boutique, les bannières ne s'affichent que sans filtre : une cliente qui cherche « leave in » voit ses produits tout de suite.
- Le bouton « Créer mon compte pour être prévenue » promet un message. **Il n'y a pas encore d'envoi automatique** :
  au début de la promotion, prévenir à la main les clientes qui ont accepté les offres (ERP, page Clients,
  filtre « accord pour les offres »). Un envoi automatique est une fonctionnalité à prévoir.

---

## 4. Trouver n'importe quel fichier en 10 secondes

La carte ne peut pas tout lister. La méthode suivante, elle, marche pour **tout ce qui est visible à l'écran**.

1. **Repérez un texte unique** à l'endroit à modifier, par exemple « Produits phares ».
2. Dans VS Code : **Ctrl + Maj + F** (recherche dans tous les fichiers), tapez ce texte.
3. Le résultat indique le fichier **et** la ligne : cliquez dessus.

D'autres raccourcis utiles :

| Raccourci VS Code | Effet |
|---|---|
| Ctrl + P | Ouvrir un fichier en tapant une partie de son nom (`HomePage`) |
| Ctrl + clic sur un nom | Aller à l'endroit où ce composant ou cette fonction est défini |
| Ctrl + Z | Annuler la dernière modification |

**Pour un élément sans texte** (une image, une couleur) : dans le navigateur, faites un clic droit sur l'élément, puis **Inspecter**. Les classes affichées (`aspect-[6/7] rounded-3xl`…) se recherchent ensuite avec Ctrl + Maj + F.

---

## 5. Savoir s'il y a des erreurs

### 5.1 Pendant que vous modifiez (en direct)
| Où regarder | Ce qu'on y voit |
|---|---|
| **La page elle-même** | Vite affiche un cadre rouge avec le fichier et la ligne fautive, pour une erreur de syntaxe |
| **Le terminal de `npm run dev`** | Les mêmes erreurs, en texte |
| **VS Code** | Le mot fautif est souligné en rouge. Survolez-le pour lire l'explication. Onglet **Problèmes** : Ctrl + Maj + M |
| **La console du navigateur** (F12 → Console) | Les erreurs JavaScript (en rouge) et les appels à l'API qui échouent |
| **Le terminal de `php artisan serve`** | Chaque requête reçue par Laravel |
| **`backend/storage/logs/laravel.log`** | Le détail d'une erreur serveur (le dernier bloc est le plus récent) |

Pour lire les dernières lignes du journal Laravel, depuis `backend/` :

```bash
tail -n 40 storage/logs/laravel.log
```

### 5.2 Avant d'enregistrer dans Git (les vérifications automatiques)

**Le plus simple** : une seule commande lance tout, depuis le dossier du projet, et affiche un résumé :

```bash
bash scripts/verifier-tout.sh
```

Et après le `git push`, GitHub revérifie tout de son côté (onglet **Actions**, [docs/09_TESTS.md](09_TESTS.md) §7). Le détail, commande par commande :
Ce sont les « filets de sécurité » écrits pendant les étapes précédentes. Lancez-les après une modification.

Vérifier les types et construire le site, depuis `frontend/` (c'est la commande la plus importante) :

```bash
npm run build
```

Lancer les 56 tests du frontend :

```bash
npm run test:run
```

Lancer les 106 tests du backend, depuis `backend/` (Docker doit être lancé) :

```bash
php artisan test
```

Un résultat **vert / passed** signifie que rien de ce qui est testé n'est cassé. Un **rouge** donne le nom du test, ce qui était attendu et ce qui a été obtenu.

**Lire une erreur TypeScript** :
```
src/features/home/pages/HomePage.tsx(72,18): error TS2786: 'Icon' cannot be used as a JSX component.
```
- `HomePage.tsx(72,18)` : le fichier, ligne 72, colonne 18 ;
- `TS2786` : le code de l'erreur (à copier dans un moteur de recherche si besoin) ;
- la phrase : ce qui ne va pas.

C'est une vraie erreur rencontrée en écrivant ce guide : TypeScript a signalé qu'une icône pouvait être absente si l'on ajoutait un 5ᵉ engagement. Elle a été corrigée avant même que la page ne s'ouvre.

---

## 6. Git : le bouton « annuler » de tout le projet

Avant une modification risquée, sachez où vous en êtes. Voir les fichiers modifiés :

```bash
git status
```

Voir ligne par ligne ce qui a changé (`-` en rouge : supprimé ; `+` en vert : ajouté ; touche `q` pour quitter) :

```bash
git diff
```

**Tout annuler** dans un fichier, pour revenir à la dernière version enregistrée dans Git :

```bash
git restore frontend/src/content/home.ts
```

Enregistrer une modification qui fonctionne :

```bash
git add -A
```

```bash
git commit -m "Accueil : nouvelle publicité"
```

```bash
git push
```

**Bonne habitude** : une modification = un commit. En cas de problème, on sait exactement quelle modification l'a causé, et on peut revenir en arrière.

---

## 7. Demander de l'aide efficacement

Pour que je puisse corriger vite, envoyez :

1. **ce que vous avez fait** (« j'ai changé le titre dans `home.ts` ») ;
2. **ce que vous attendiez** et **ce qui se passe** ;
3. **le message d'erreur complet**, copié depuis le terminal, la console F12 ou le cadre rouge de la page ;
4. si possible, le résultat de `git diff`.
