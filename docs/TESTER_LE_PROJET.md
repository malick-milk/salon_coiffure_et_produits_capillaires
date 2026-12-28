# Tester le projet sur votre ordinateur

> **Ce qui est testable aujourd'hui (étapes 1 à 4)** : les maquettes, et la base de données avec ses règles et ses KPI.
> **Nouveau (étape 5)** : le site React se teste aussi, voir le Test 3 en fin de document.
> **Nouveau (étape 7)** : l'ERP d'administration, voir le Test 4.
> **Nouveau (étape 8)** : le tableau de bord d'analyses, voir le Test 5.
> **Nouveau (novembre)** : publicités de l'accueil, bannière, Leave In, vraies prestations, voir le Test 6.

Durée : environ 30 minutes la première fois (installations comprises), puis 2 minutes.

---

## Test 1 — Les maquettes (aucune installation)

1. Ouvrez https://claude.ai/artifact/KUfhiWo6RP8ziNSapB9CEa (connecté à votre compte Claude).
2. Déplacez-vous sur le canevas (glisser) et zoomez (molette ou pincement).
3. Sur l'artboard **« 04 — Tunnel de réservation »**, cliquez sur **Play** et réservez :

| À vérifier | Résultat attendu |
|---|---|
| Cliquer sur « Continuer » sans choisir de prestation | Impossible : le bouton est désactivé |
| Choisir « Nattes collées », puis l'étape Coiffeur | Seuls « Peu importe » et Fatou sont proposés (Bineta ne fait pas cette prestation) |
| Regarder les dimanches dans le calendrier | Barrés, impossibles à cliquer (salon fermé) |
| Choisir « Tresses africaines » (3 h), puis un lundi | Pas de créneau entre 10 h 30 et 13 h 30 : la prestation déborderait sur la pause de midi |
| Choisir un samedi | Les créneaux vont plus tard (fermeture à 20 h, sans pause) |
| Observer le panneau de droite | Le récapitulatif se met à jour à chaque choix |

4. Vous pouvez laisser des **commentaires** directement sur le canevas ; je les recevrai.

---

## Test 2 — La base de données

### 2.1 Installer les outils (une seule fois)

| Outil | Rôle | Où le trouver |
|---|---|---|
| **Git** | Récupérer le code | https://git-scm.com — sous Windows, il installe aussi **Git Bash** (terminal où les commandes ci-dessous fonctionnent) |
| **Docker Desktop** | Faire tourner MySQL sans l'installer | https://www.docker.com/products/docker-desktop — lancez-le et attendez « Engine running » |
| **DBeaver** ou **MySQL Workbench** (facultatif) | Explorer la base avec une interface graphique | https://dbeaver.io (Community, gratuite) ou https://dev.mysql.com/downloads/workbench/ |

> **Vous avez XAMPP ?** Son MySQL (en réalité MariaDB) utilise le port **3306**. Le MySQL du projet, dans Docker, utilise le port **3307** : les deux peuvent tourner en même temps. Attention à bien choisir le **port 3307** dans DBeaver ou Workbench, sinon vous serez connecté à la base de XAMPP, qui ne contient pas les tables du projet.
>
> **Pourquoi ne pas utiliser le MySQL de XAMPP ?** XAMPP fournit MariaDB, un « cousin » de MySQL. Certaines fonctionnalités du schéma (colonnes générées, contraintes `CHECK`, type `JSON`) s'y comportent un peu différemment. Le projet cible MySQL 8.4, celui de la production : on développe sur la même version que la production pour éviter les mauvaises surprises.

> **Windows** : utilisez **Git Bash** (clic droit dans un dossier, « Open Git Bash here ») pour toutes les commandes. Si Docker demande d'activer WSL 2, acceptez et redémarrez.

### 2.2 Récupérer le projet

```bash
git clone https://github.com/malick-milk/salon_coiffure_et_produits_capillaires.git
```

```bash
cd salon_coiffure_et_produits_capillaires
```

### 2.3 Démarrer MySQL, Redis et Mailpit

```bash
docker compose up -d
```

La première fois, Docker télécharge les images (quelques minutes). Vérifiez ensuite que tout tourne :

```bash
docker compose ps
```

La colonne `STATUS` doit afficher `Up` pour `salon-mysql`, `salon-redis` et `salon-mailpit` (MySQL met environ 30 secondes à être prêt).

### 2.4 Lancer la vérification automatique

```bash
bash database/verify.sh
```

**Résultat attendu** (extrait) :

```
1. Base neuve 'salon_verify'
2. Schéma
3. Données de démo
   45 tables
4. Cohérence du stock (cache products.stock_quantity = somme du grand livre)
   OK
4b. Cohérence des achats (total du bon = somme des lignes ; reçu = mouvements 'purchase')
   OK
4c. Cohérence de la production (coût du lot = somme de ses postes de coût)
   OK
5. Tests d'intégrité
   OK    T01 RG-STK-01 : stock négatif interdit (colonne UNSIGNED)
   ...
   => 27 refusés comme attendu, 0 acceptés à tort
6. Requêtes analytiques
   (18 tableaux de KPI)
Vérification terminée avec succès.
```

| Message | Cause | Solution |
|---|---|---|
| `Conteneur 'salon-mysql' introuvable ou arrêté` | Docker n'est pas lancé, ou `docker compose up -d` pas exécuté | Lancer Docker Desktop, puis `docker compose up -d` |
| `Can't connect to local MySQL server` | MySQL démarre encore | Attendre 30 secondes et relancer |
| `port is already allocated` (au `docker compose up`) | Un autre programme utilise déjà le port 3307 | Choisir un autre port : `DB_PORT=3308 docker compose up -d` (et utiliser 3308 dans DBeaver ou Workbench) |
| Accents mal affichés dans Git Bash | Réglage du terminal | Sans gravité : les données sont correctes en base |

### 2.5 Explorer la base avec DBeaver ou MySQL Workbench

**DBeaver** (recommandé pour un analyste)

1. DBeaver → **Nouvelle connexion** → **MySQL**.
2. Paramètres :
   - Hôte : `127.0.0.1` — Port : **`3307`**
   - Base : `salon_verify` (la base remplie par `verify.sh`)
   - Utilisateur : `root` — Mot de passe : `root_dev_password`
   - Onglet « Propriétés du pilote » : si une erreur parle de *Public Key Retrieval*, passez `allowPublicKeyRetrieval` à `true`.
3. Ouvrez `database/analytics_queries.sql` dans DBeaver et exécutez les requêtes une par une (Ctrl + Entrée).
4. Clic droit sur la base → **Diagramme ER** : DBeaver dessine toutes les tables et leurs relations.

**MySQL Workbench**

1. Écran d'accueil → bouton **+** à côté de « MySQL Connections ».
2. Connection Name : `Salon (Docker)` — Hostname : `127.0.0.1` — Port : **`3307`** — Username : `root`.
3. **Store in Vault** → mot de passe `root_dev_password` → **Test Connection** → **OK**.
4. Ouvrez la connexion, double-cliquez sur `salon_verify` dans le panneau **Schemas** (elle passe en gras = base active).
5. **File → Open SQL Script** → `database/analytics_queries.sql` → exécutez une requête avec l'éclair à curseur (Ctrl + Entrée).
6. **Database → Reverse Engineer** sur `salon_verify` : Workbench génère le diagramme de toutes les tables (l'équivalent du MLD de Looping).

> Ces identifiants sont ceux de **développement** (fichier `docker-compose.yml`). En production, ils seront différents et secrets (étape 11).

### 2.6 Exercices pour vous entraîner

Écrivez ces requêtes vous-même, puis comparez avec la solution (cliquez pour l'afficher).

**Exercice 1** — Combien de réservations par statut ?
<details><summary>Solution</summary>

```sql
SELECT status, COUNT(*) AS nb FROM bookings GROUP BY status ORDER BY nb DESC;
```
</details>

**Exercice 2** — Chiffre d'affaires produits par canal (en ligne / boutique), commandes payées uniquement.
<details><summary>Solution</summary>

```sql
SELECT channel, COUNT(*) AS commandes, SUM(total) AS ca
FROM orders WHERE payment_status = 'paid'
GROUP BY channel;
```
Résultat attendu : `online` 4 commandes / 65 500 · `store` 2 commandes / 20 000.
</details>

**Exercice 3** — Historique complet du stock de l'huile de ricin (produit 1), dans l'ordre.
<details><summary>Solution</summary>

```sql
SELECT created_at, type, quantity, stock_after, reason
FROM stock_movements WHERE product_id = 1 ORDER BY created_at;
```
La dernière ligne doit indiquer `stock_after = 31`, égal à `products.stock_quantity`.
</details>

**Exercice 4** — Essayez de casser une règle : insérer une 2ᵉ réservation active pour Fatou le 21 mars 2026 à 10 h.
<details><summary>Solution</summary>

```sql
INSERT INTO bookings (reference, customer_id, service_id, stylist_id, status, starts_at, ends_at, service_name, duration_minutes, price)
VALUES ('RDV-TEST', 4, 2, 1, 'pending', '2026-03-21 10:00:00', '2026-03-21 11:45:00', 'Nattes collées', 90, 12000);
```
MySQL refuse : `Duplicate entry ... for key 'bookings_stylist_active_slot_unique'`. Changez `'pending'` en `'cancelled'` : l'insertion passe, car une réservation annulée ne bloque pas le créneau.
</details>

**Exercice 5** — Retrouvez le total de la commande Dabo Hair (commande n° 9) à partir de ses lignes, et le nombre de douzaines.
<details><summary>Solution</summary>

```sql
SELECT SUM(quantity) AS unites, SUM(quantity) / 12 AS douzaines, SUM(line_total) AS total
FROM order_items WHERE order_id = 9;
```
Résultat attendu : 432 unités, 36 douzaines, 1 374 000.
</details>

### 2.7 Arrêter les services

```bash
docker compose down
```

Les données de la base `salon` sont conservées (volume Docker). Pour tout effacer et repartir de zéro :

```bash
docker compose down -v
```

---

## Ce que vous me renvoyez

Pour valider l'étape, indiquez-moi simplement :
1. Le résultat de `bash database/verify.sh` (la dernière ligne suffit, ou le message d'erreur complet).
2. Vos remarques sur les maquettes (design, textes, parcours, éléments manquants).
3. Vos réponses aux questions métier encore ouvertes (voir [ARCHITECTURE.md, ADR-011](../ARCHITECTURE.md)), si vous souhaitez changer une hypothèse.

---

## Test 3 — Le site React (étape 5)

```bash
cd frontend
```

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Ouvrez http://localhost:5173. Par défaut (`VITE_ENABLE_MOCKS=false` dans `.env.example`), le site interroge la **vraie API Laravel** : lancez aussi `php artisan serve` dans `backend/` (voir le Test 4). Sans PHP, mettez `VITE_ENABLE_MOCKS=true` dans `.env.local` : le faux serveur répond alors à la place de Laravel.

| À essayer | Résultat attendu |
|---|---|
| Boutique → filtre « Sérums » | 3 produits ; l'URL contient `?category=serums` |
| Crème capillaire | En rupture (96 fabriquées, 96 vendues au revendeur) : bouton désactivé |
| Fiche du sérum 30 ml → « 15 ml » | Le prix passe à 1 500 F CFA |
| Panier → Valider la commande → Livraison | Zone et adresse deviennent obligatoires ; les frais s'ajoutent au total |
| Réserver → Micro twist long | Seule Awa Dabo est proposée ; premiers créneaux à 9 h 00, derniers à 11 h 00 (8 h de travail avant la fermeture de 19 h) |
| Connexion `mariama@client.test` / `demo-dabo-2026` | Accès à l'espace client : commandes, réservations, profil |
| 6 connexions ratées de suite | La 6e est bloquée pendant 1 minute |

**Remettre la démo à zéro** : outils de développement du navigateur (F12) → Application → Local Storage → supprimer `msw-db-v1` et `msw-session-user-id`.

---

## Test 4 — L'ERP d'administration (étape 7)

Il faut la vraie API Laravel (voir [docs/06_BACKEND.md](06_BACKEND.md) pour la première installation). Dans trois fenêtres Git Bash :

```bash
docker compose up -d
```

```bash
cd backend && php artisan migrate:fresh --seed && php artisan serve
```

```bash
cd frontend && npm run dev
```

Vérifiez que `frontend/.env.local` contient `VITE_ENABLE_MOCKS=false` (valeur par défaut ; avec `true`, le faux serveur, qui ne connaît pas l'ERP, répond à la place de Laravel).

Connectez-vous sur http://localhost:5173/connexion avec `admin@dabohair.test` / `admin-dabo-2026` : vous arrivez sur `/admin`.

| À essayer | Résultat attendu |
|---|---|
| Tableau de bord | Alerte « Crème capillaire · rupture de stock » |
| Commandes → CMD-2026-000102 → Mettre en préparation → Prête à retirer | Les boutons changent à chaque étape (seules les transitions permises sont proposées) |
| Encaisser avec Wave | « Paiement enregistré, facture émise » et lien Facture FAC-2026-000001 (PDF) |
| Produits et stock → Stock (shampooing) → Perte de 2 avec un motif | Stock 48 → 46, ligne ajoutée au grand livre |
| Fabrication → Spray anti-chute, 96 unités, postes 15 000 + 10 000 | Coût de revient 260,42 F par unité ; la marge apparaît dans Produits |
| Équipe → créer un caissier, puis se reconnecter avec ce compte | Pas de chiffre d'affaires, pas de menu Équipe ni Audit |
| Journal d'audit | Toutes vos actions, avec l'auteur et les valeurs avant / après |
| Se connecter avec `mariama@client.test` puis ouvrir `/admin` | « Accès réservé au personnel » |

**Le mot de passe administrateur est refusé ?**

| Symptôme | Cause | Solution |
|---|---|---|
| Pastille brune « Faux serveur (MSW) actif » en bas à gauche | `frontend/.env.local` contient `VITE_ENABLE_MOCKS=true` (copié à l'étape 5) : le faux serveur ne connaît que Mariama | Dans `frontend/` : `grep -H VITE_ENABLE_MOCKS .env*` (les fichiers commençant par un point sont cachés : `ls -a`) et `echo $VITE_ENABLE_MOCKS` (variable d'environnement, prioritaire sur les fichiers). Mettre `false` partout, arrêter `npm run dev` (Ctrl + C) et le relancer : Vite ne relit ces réglages qu'au démarrage |
| « Ces identifiants ne correspondent à aucun compte » sans pastille | Base remplie avant la création du compte, ou mot de passe mal saisi | Dans `backend/` : `php artisan migrate:fresh --seed`, puis réessayer |
| « Trop de tentatives » | 5 essais ratés en une minute (protection anti force brute) | Attendre une minute |
| Aucune ligne `/api/v1/auth/login` n'apparaît dans la fenêtre de `php artisan serve` ; Vite affiche `http proxy error … ECONNREFUSED ::1:8000` | Le proxy de Vite visait « localhost », que Windows traduit en IPv6 (`::1`), alors que Laravel écoute en IPv4 (`127.0.0.1`) | Corrigé dans `vite.config.ts` : `git pull`, puis relancer `npm run dev` |
| « Erreur réseau » | `php artisan serve` n'est pas lancé | Le lancer dans une autre fenêtre |
| Connexion acceptée mais on redevient déconnecté | Site ouvert via `http://127.0.0.1:5173` : le cookie de session est réglé pour `localhost` | Toujours ouvrir `http://localhost:5173` |

**Parcours automatique** (après `php artisan migrate:fresh --seed`) :

```bash
cd frontend && node e2e/parcours-admin.cjs ./captures
```

Résultat attendu : 25 lignes `OK`, et les captures d'écran dans `frontend/captures/`.

---

## Test 5 — Les analyses (étape 8)

Dans `backend/`, générez 180 jours d'historique **fictif** (environ 45 secondes). Il faut une base propre :

```bash
php artisan migrate:fresh --seed
```

```bash
php artisan app:demo-history
```

Connectez-vous en administrateur, puis menu **Analyses**.

| À essayer | Résultat attendu |
|---|---|
| Boutons 7 jours / 30 jours / 90 jours / 12 mois | Les tuiles se comparent à la période précédente ; le graphique passe par jour, par semaine, puis par mois |
| Survoler une colonne du graphique | Infobulle : produits, prestations et total |
| « Voir les données » sous un graphique | Les chiffres exacts, en tableau |
| Bandeau jaune | Les produits sans coût de revient : leur marge n'est pas comptée |
| Tableau du stock | Les sérums les plus vendus ont la rupture la plus proche |
| Heatmap « Affluence » | Le samedi est le jour le plus chargé |
| Bouton « Lignes de commande » | Un fichier CSV s'ouvre dans Excel, sans nom ni téléphone |
| Se connecter avec un compte caissier | Pas de menu Analyses |

**Bonus Python** (si Python est installé) : exportez « Ventes par jour » et « Produits par jour », puis :

```bash
cd analytics
```

```bash
pip install -r requirements.txt
```

```bash
python prevision_ventes.py ventes_par_jour.csv produits_par_jour.csv
```

Le script compare 4 modèles de prévision et écrit `forecasts.csv`. Explication : [docs/08_ANALYTICS.md](08_ANALYTICS.md) §6.

---

## Test 6 — Accueil, bannière et catalogue (novembre 2026)

Mêmes fenêtres que le Test 4 : Docker allumé, `php artisan serve` et `npm run dev` lancés.

**Avant de tester, récupérez tout :** à la racine du projet, `git status` puis `git pull origin main`, puis dans `backend/` : `php artisan db:seed --class=DaboHairCatalogSeeder` (ajoute le Leave In et les photos sans toucher au reste ; peut être relancée sans risque). Rechargez ensuite le navigateur avec Ctrl + Maj + R.

| À essayer | Résultat attendu |
|---|---|
| Accueil sur ordinateur | Publicité de la gamme : texte à gauche, photo horizontale à droite, prix **15 000 F CFA**, boutons « Commander la gamme » et « Voir les 6 produits » |
| Accueil en largeur téléphone (F12, icône téléphone) | Photo **verticale** au-dessus du texte ; le bouton « Commander la gamme » reste visible au-dessus de la barre du bas |
| Flèches ou points sous la publicité | Absents : il n'y a qu'une publicité affichée (la promotion à 10 000 F est préparée mais masquée, `visible: false`) |
| Bannière dorée « Twists sur vos cheveux » (plus bas sur l'accueil) | Cliquer dessus mène à `/reserver` |
| Prestations de l'accueil | 11 prestations, regroupées par famille ; les boutons « Réserver » sont alignés |
| Réserver → Micro twist long | Seule Awa Dabo ; créneaux de 9 h 00 à 11 h 00 |
| Boutique | **10 produits**, dont le Leave In 250 ml à 5 000 F, avec sa photo |
| Fiche du Leave In (`/produits/leave-in-250-ml`) | 2 photos, « En stock » |
| Ouvrir directement http://localhost:5173/images/publicites/gamme-horizontale.webp | La photo s'affiche (sinon le fichier manque : voir le tableau ci-dessous) |

**Nouveau produit et réception d'achat** (une seule fois avant : dans `backend/`, `php artisan migrate` puis `php artisan storage:link`) :

| À essayer | Résultat attendu |
|---|---|
| ERP → Produits et stock → **Nouveau produit** | Formulaire en 3 parties : origine, fiche, photos ; aperçu de la carte de la boutique à droite |
| Origine « Acheté et revendu », Marque → « + Nouvelle marque… » → Virgin Hair Fertilizer → Ajouter | La marque est créée et choisie |
| Nom, catégorie Soins traitants, 120 ml, prix d'achat 2500, prix de vente 6000 | Bandeau vert « 3 500 F CFA · 58,3 % du prix de vente » ; « Publier » reste grisé |
| Prix de vente 2000 | Bandeau rouge « Attention : vendu à perte », 500 F de perte par unité ; l'enregistrement reste possible |
| Ajouter une photo prise au téléphone | Elle apparaît avec l'étiquette « Principale » ; « Publier » devient actif |
| Publier | Retour à la liste : « … est créé et en vente », badge **Revendu**, référence **VHF-HUI-001** |
| Décocher « En vente », puis supprimer toutes les photos et recocher | Refusé : « Ajoutez au moins une photo avant de publier ce produit. » |
| ERP → **Réceptions d’achat** → 24 × 2 500 F + 6 000 F de frais | Calcul en direct : **2 750 F** l'unité, stock 0 → 24, marge 3 250 F |
| Enregistrer, puis Boutique | Le produit est en stock, avec sa photo carrée |
| Fabrication → liste des produits | Le produit revendu n'y figure pas (son stock entre par les réceptions) |
| Se connecter en caissier | Pas de bouton « Nouveau produit », pas de formulaire de réception (lecture seule) |

**Promotions en pourcentage** (ERP, connecté en propriétaire ; base fraîche) :

| À essayer | Résultat attendu |
|---|---|
| ERP → **Promotions** → **Nouvelle promotion** | Formulaire : nom, réduction (10 à 30 % ou autre), dates, pour qui, produits ; à droite « Avant de lancer : la marge » |
| 20 %, fin dans un mois, cocher Spray hydratant et Shampooing | Spray : 5 000 → 4 000 F, marge 3 650 F (91,3 %) ; la gamme ne peut pas être cochée |
| « Autre… » → 60 | Case « Je confirme une réduction de 60 % » ; sans elle, « Programmer » reste grisé |
| Programmer (20 %) | Liste : « Fêtes… » En cours |
| Site → fiche du spray | 4 000 F, 5 000 F barré, badge −20 %, « Promotion jusqu’au … » |
| Ajouter au panier, commander | Panier : « Promotion −20 % », total 4 000 F ; commande à 4 000 F |
| ERP → Produits et stock | Le prix du spray est toujours **5 000** |
| Promotions → Voir | Résultats : ventes, chiffre d’affaires, marge par jour avant / pendant ; « trop tôt pour conclure » avant 3 jours |
| « Arrêter maintenant » | Le site affiche de nouveau 5 000 F, sans badge |
| Une 2e promotion avec le spray sur les mêmes dates | Refusée : « Déjà en promotion sur ces dates : Spray hydratant 250 ml (« … ») » |

Le même parcours tourne tout seul : `node frontend/e2e/parcours-promotions.cjs ./captures`.

**Tarifs de livraison** (ERP, connecté en propriétaire ; base fraîche) :

| À essayer | Résultat attendu |
|---|---|
| ERP → **Livraison** | Les 3 zones, leurs frais, le nombre de commandes des 30 derniers jours ; à droite, l'aperçu « Sur le site » |
| Dakar Plateau : 500, délai « Le jour même » ; décocher Rufisque ; Livraison offerte : Oui, à partir de 10 000 ; Enregistrer | « Tarifs enregistrés… » ; « Dernières modifications » : Dakar Plateau 1 000 → 500 F, Rufisque cachée, livraison offerte 10 000 F |
| Site : un spray (5 000 F) au panier | « Plus que 5 000 F pour la livraison offerte » |
| Valider la commande → Livraison | Rufisque n'est plus proposée ; Dakar Plateau — 500 F ; « Délai annoncé : Le jour même » |
| Deux sprays (10 000 F) | Livraison « Offerte », total 10 000 F, et la commande est enregistrée à 10 000 F |

Le même parcours tourne tout seul : `node frontend/e2e/parcours-livraison.cjs ./captures`.

**La gamme au prix membre** (lancement du 15 décembre ; après `php artisan migrate:fresh --seed`). Dans la démo, la crème est en rupture, donc la gamme aussi : d'abord ERP → **Fabrication** → un lot de 24 « Crème capillaire ». Ensuite, sur le téléphone ou en mode téléphone du navigateur (F12, icône téléphone) :

| À essayer | Résultat attendu |
|---|---|
| Accueil, sans être connectée | En haut : « La gamme complète, six soins », « Prix membre 10 000 F » et « Sans compte 15 000 F », « Plus que 20 gammes sur 20 » |
| Ouvrir la gamme, « Ajouter au panier », puis le panier | Encart « Payez 10 000 F au lieu de 15 000 F » ; bouton « Commander sans compte · 15 000 F » |
| « Créer mon compte gratuit » | Prénom, téléphone, mot de passe et sa confirmation (10 caractères, majuscule, minuscule, chiffre ; ni prénom ni numéro dedans) ; « Votre gamme à 10 000 F vous attend dans le panier » |
| Créer le compte | Retour au panier : « Bienvenue … : votre prix membre est appliqué », prix membre −5 000 F, total 10 000 F |
| Valider la commande (le nom est demandé ici) | « Commande enregistrée », 10 000 F |
| Revenir sur la gamme | « Vous avez déjà profité du prix membre : une gamme par compte », compteur à 19 sur 20 |
| Se déconnecter, se reconnecter avec le **numéro de téléphone** | Connexion réussie (le compte n'a pas d'e-mail) |
| ERP → Produits et stock | La gamme a le badge **Gamme**, pas de bouton Stock ; son stock = gammes complètes possibles |
| ERP → annuler la commande | Les 6 soins reviennent en stock, le compteur repasse à 20 |

Le même parcours tourne tout seul : `node frontend/e2e/parcours-prix-membre.cjs ./captures` (API et site lancés, base fraîche).

**Modifier un produit** (connecté en propriétaire, après la réception ci-dessus) :

| À essayer | Résultat attendu |
|---|---|
| Produits et stock → **Modifier** sur « Huile de croissance 120 ml » | Origine « verrouillé », coût de revient **2 750 F** en lecture seule, référence et adresse « ne change pas » |
| « Enregistrer les modifications » sans rien toucher | Bouton grisé (rien à enregistrer) |
| Prix de vente 6500 | « Marge par unité (nouveau prix) : 3 750 F CFA · 57,7 % · avant : 3 250 F CFA · 54,2 % » |
| Prix de vente 2000 | Bandeau rouge « Attention : vendu à perte » |
| Remettre 6500, écrire une description courte, enregistrer | Retour à la liste : « Modifications de … enregistrées » ; prix 6 500 F |
| Rouvrir **Modifier** | « Dernières modifications » : « prix 6 000 → 6 500 F, description courte modifiée » |
| Créer un 2e produit sans réception, puis **Modifier** | L'origine (2 choix) et le coût de revient sont encore modifiables |
| Renommer ce 2e produit « Huile de croissance » en 120 ml | Refusé : « Un autre produit porte déjà ce nom… » |
| Lien « gérer le stock » | Retour à la liste avec le panneau Stock du produit ouvert |
| Se connecter en caissier | Pas de bouton **Modifier** |

**Rappels de resserrage** (après `php artisan migrate:fresh --seed` ; Mailpit lancé par `docker compose up -d`) :

| À essayer | Résultat attendu |
|---|---|
| Se connecter avec `mariama@client.test` / `demo-dabo-2026` | Cloche avec **1** dans l'en-tête ; « Notifications 1 » dans le menu du compte |
| Vue d'ensemble | Carte « Votre resserrage approche » en tête : twist simple fait il y a 30 jours |
| « Réserver mon resserrage » | La réservation s'ouvre directement sur « Avec qui ? », le « Resserrage twist simple » déjà choisi |
| Rubrique Notifications | La pastille disparaît ; « Me le rappeler dans 1 semaine » retire le rappel |
| http://localhost:8025 (Mailpit) | E-mail « Mariama, votre resserrage approche » : en-tête noir avec le logo, bouton doré, lien de désinscription |
| Cliquer « Ne plus recevoir les rappels » dans l'e-mail, puis confirmer | « C’est noté » |
| Se déconnecter, réserver un twist sans compte | Après l'envoi : encadré « Ne ratez pas votre resserrage » ; « Créer mon compte » ouvre l'inscription déjà remplie |
| Réserver un brushing sans compte | Pas d'encadré (pas de rappel pour un brushing) |

**Exercice : afficher la promotion.** Dans `frontend/src/content/home.ts`, passez la première publicité à `visible: true` et enregistrez. Attendu : elle passe en premier avec **10 000 F CFA**, ~~15 000 F~~ barré et « −5 000 F » ; les flèches et les points apparaissent (2 publicités). Écrivez `remaining: 12` : « Plus que 12 gammes sur 20 » s'affiche ; avec `remaining: 0`, la publicité disparaît. **Remettez ensuite `visible: false` et `remaining: null`**, puis vérifiez avec `git status` que `home.ts` n'est plus modifié (sinon `git restore frontend/src/content/home.ts`).

**Tests automatiques de ces écrans** (dans `frontend/`) : `npx vitest run src/features/home src/features/admin` → 29 tests verts (publicités, bannière, nouveau produit, modifier un produit, calcul des réceptions).

**Une image ou un produit ne s'affiche pas ?**

| Symptôme | Cause | Solution |
|---|---|---|
| Boutique vide, ou « Erreur réseau » ; dans la fenêtre de `php artisan serve` ou dans `backend/storage/logs/laravel.log` : `SQLSTATE[HY000] [2002] Connection refused` | Docker n'est pas allumé : MySQL ne répond pas | Lancer Docker Desktop, puis `docker compose up -d` à la racine |
| Photo de la publicité absente ; `ls frontend/public/images/publicites` répond « No such file or directory » | Le code n'est pas à jour | `git status` : si un fichier est modifié (souvent `home.ts`), `git pull` refuse de l'écraser. Regarder la modification (`git diff`), la mettre de côté ou l'annuler (`git restore <fichier>`), puis `git pull origin main` |
| `git log --oneline -1` ne montre pas le dernier commit de GitHub | Même cause : mise à jour bloquée ou pas faite | Même solution |
| Photos des produits absentes, mais fichiers bien présents | La base a été remplie avant l'ajout des photos | Dans `backend/` : `php artisan db:seed --class=DaboHairCatalogSeeder` |
| Image cassée alors que le chemin semble juste | Le champ `image` contient autre chose qu'un chemin (par exemple un prix) | Un champ `image` commence toujours par `/images/` ; un prix va dans `price` |
| `git push` : `rejected … non-fast-forward` | GitHub a des commits que vous n'avez pas | `git pull --rebase --autostash origin main`, puis `git push origin main` |
| Photo envoyée depuis l'ERP invisible (image cassée), adresse en `/storage/produits/…` | Le raccourci `public/storage` n'existe pas sur votre ordinateur | Dans `backend/` : `php artisan storage:link`, puis recharger |
| « La photo dépasse 2 Mo » | Le navigateur n'a pas pu réduire la photo (format HEIC de l'iPhone, par exemple) | Réglages de l'iPhone → Appareil photo → Formats → « Le plus compatible » (JPEG), ou envoyer une capture |
| `git add` : `pathspec … did not match any files` | Le fichier n'est pas à cet endroit, ou porte un autre nom | Vérifier avec `ls` le dossier et le nom exact |

## Réservation sans bouton « Continuer » et pastilles de l'ERP (28 décembre 2026)

| À vérifier (sur http://localhost:5173) | Résultat attendu |
|---|---|
| `/reserver` : toucher « Twist simple » | La carte s'allume en or avec une coche, puis « 2. Avec qui ? » arrive seule (0,3 s) |
| Toucher une coiffeuse | « 3. Date et heure » arrive seule |
| Toucher une date | Les créneaux s'affichent, on reste sur l'étape 3 |
| Toucher une heure | « 4. Vos coordonnées » arrive ; il faut toujours cliquer « Envoyer la demande » |
| Toucher deux fois très vite une prestation | On arrive à l'étape 2, jamais directement à l'étape 3 |
| « Retour » (en haut de l'étape) | Revient à l'étape précédente, le choix déjà fait reste coché |
| ERP connecté en `admin@dabohair.test` | Pastille or à côté de « Commandes » (même nombre que « À traiter » du tableau de bord) et de « Planning » (rendez-vous à confirmer) |
| Confirmer une commande en attente | La pastille « Commandes » baisse de 1 tout de suite |
| Onglet du navigateur | « (N) … — Dabo Hair » ; le nombre disparaît en quittant l'ERP |
| Téléphone (390 px) | Le bouton « Menu » porte le total ; le menu ouvert montre le détail |
