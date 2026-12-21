# Cours : gérer les erreurs et toujours refermer ce qu'on ouvre

> Pour qui : un étudiant en informatique qui connaît le `try / catch / finally` de Java et veut savoir comment la même idée protège Dabo Hair, en PHP (Laravel) et en TypeScript (React).
> Objectif : savoir **où** une erreur peut laisser l'application dans un état sale, **comment** l'éviter, et **comment le prouver** par un test.
> Durée : 2 heures de lecture et 1 heure d'exercices (corrigés en fin de document).
> Écrit le 21 décembre 2026, en même temps que la passe « fermer le flux après chaque opération » (fichiers corrigés au §6).

---

## 1. Le problème : une erreur au milieu d'une opération

Une opération utile a presque toujours la même forme :

1. **ouvrir** ou **emprunter** quelque chose : un fichier, un flux, une connexion, un verrou, de la mémoire, une minuterie ;
2. **travailler** avec ;
3. **rendre** ce qu'on a emprunté.

Si une erreur survient à l'étape 2, l'étape 3 est sautée. C'est le cœur du sujet. Ce qui n'a pas été rendu s'appelle une **fuite** :

| Ressource oubliée | Conséquence réelle sur Dabo Hair |
|---|---|
| Un flux de fichier (`fopen`) | Le serveur a un nombre limité de fichiers ouverts (souvent 1 024 par processus). Une fuite à chaque export CSV finit par bloquer PHP-FPM |
| Un tampon de sortie (`ob_start`) | Les octets de l'image partent dans la **réponse suivante** : l'ERP reçoit du « charabia » au lieu du JSON |
| Un fichier écrit sur le disque sans fiche en base | Le fichier est **orphelin** : personne ne le voit, personne ne peut le supprimer. Si c'est une pièce d'identité, c'est une donnée personnelle gardée sans raison (loi sénégalaise 2008-12) |
| Une transaction ouverte | Les lignes verrouillées (`lockForUpdate`) restent bloquées : plus personne ne peut commander ce produit |
| De la mémoire dans le navigateur (`URL.createObjectURL`, `ImageBitmap`, `canvas`) | Sur un téléphone, l'onglet plante après quelques photos |
| Une minuterie (`setTimeout`) | Elle s'exécute après que la cliente a quitté la page : travail inutile, et parfois une erreur « composant démonté » |

Une deuxième famille de problèmes concerne l'**erreur elle-même** :

- **l'erreur avalée** : un `catch` vide fait croire que tout va bien, alors que rien n'a marché ;
- **l'erreur trop bavarde** : une trace technique (requête SQL, chemin `/var/www/...`) affichée à une visiteuse aide surtout un attaquant (OWASP A05).

---

## 2. Rappel : la solution en Java

### 2.1 `try / catch / finally`

```java
FileWriter out = null;
try {
    out = new FileWriter("ventes.csv");
    out.write("date;total\n");
    ecrireLesLignes(out);           // peut lever IOException au milieu
} catch (IOException e) {
    journal.error("Export impossible", e);
    throw new ExportException("L'export a échoué", e); // on enveloppe, on ne cache pas
} finally {
    if (out != null) {
        out.close();                 // exécuté dans TOUS les cas : succès, erreur, return
    }
}
```

Les règles à connaître par cœur :

| Situation dans le `try` | Le `catch` s'exécute ? | Le `finally` s'exécute ? |
|---|---|---|
| Tout se passe bien | Non | **Oui** |
| Une exception attrapée par le `catch` | Oui | **Oui**, après le `catch` |
| Une exception que le `catch` n'attrape pas | Non | **Oui**, puis l'exception continue sa remontée |
| Un `return` dans le `try` | Non | **Oui**, avant que la méthode rende la main |
| `System.exit()` ou le processus est tué | Non | **Non** |

### 2.2 `try-with-resources` (Java 7 et plus)

Java a ajouté une écriture plus sûre. Tout objet `AutoCloseable` déclaré entre parenthèses est fermé automatiquement, comme par un `finally` que le compilateur écrit pour vous :

```java
try (FileWriter out = new FileWriter("ventes.csv")) {
    out.write("date;total\n");
    ecrireLesLignes(out);
} // out.close() est appelé ici, quoi qu'il arrive
```

**Retenez l'idée, pas la syntaxe :** _celui qui ouvre est responsable de fermer, et la fermeture ne doit dépendre d'aucune condition._

---

## 3. La même idée en PHP (backend Laravel)

### 3.1 La syntaxe est presque identique

```php
try {
    // travail
} catch (SlotUnavailableException $e) {   // un type précis d'abord
    // traitement
} catch (Throwable $e) {                  // puis le plus général
    report($e);
    throw $e;
} finally {
    // toujours exécuté
}
```

Deux différences avec Java :

1. **`Throwable`, pas seulement `Exception`.** Depuis PHP 7, les erreurs graves du langage (`TypeError`, `DivisionByZeroError`, appel d'une méthode sur `null`) sont des `Error`. Elles ne sont **pas** des `Exception`. Un `catch (Exception $e)` ne les attrape donc pas. Pour un filet de sécurité, on écrit `catch (Throwable $e)`.

   ```
   Throwable
   ├── Error            (TypeError, ValueError, ArithmeticError…)
   └── Exception
       ├── RuntimeException
       │   ├── App\Exceptions\SlotUnavailableException     (créneau déjà pris)
       │   └── App\Exceptions\InsufficientStockException   (stock insuffisant)
       ├── Illuminate\Validation\ValidationException       (formulaire invalide)
       └── Illuminate\Database\QueryException              (erreur SQL)
   ```

2. **Il n'y a pas de `try-with-resources`.** On écrit donc le `finally` soi-même, ou on utilise une fonction de Laravel qui l'écrit pour nous (§3.3).

### 3.2 Exemple du projet : l'export CSV

`backend/app/Services/Analytics/CsvExporter.php` écrit un CSV ligne par ligne dans le flux de sortie. Les lignes viennent d'un curseur de base de données : elles ne sont jamais toutes en mémoire en même temps.

**Avant** (le flux n'était pas refermé si une ligne plantait) :

```php
$out = fopen('php://output', 'w');
fputcsv($out, $header, ';', escape: '');
foreach ($rows as $row) {          // ← si la base coupe ici…
    fputcsv($out, $row, ';', escape: '');
}
fclose($out);                       // ← …cette ligne n'est jamais exécutée
```

**Après** :

```php
$out = fopen('php://output', 'w');
if ($out === false) {               // 1. vérifier que l'ouverture a réussi
    throw new \RuntimeException('Impossible d’ouvrir le flux de sortie de l’export CSV.');
}
try {
    fputcsv($out, $header, ';', escape: '');
    foreach ($rows as $row) {
        fputcsv($out, array_map(self::sanitize(...), (array) $row), ';', escape: '');
    }
} finally {
    fclose($out);                   // 2. fermé dans tous les cas
}
```

**Remarquez** que `fopen` est placé **avant** le `try`. Si l'ouverture échoue, il n'y a rien à fermer. Mettre `fopen` dans le `try` obligerait le `finally` à tester si `$out` existe. C'est la même chose que le `if (out != null)` de Java.

### 3.3 La transaction : un `try-with-resources` déguisé

`DB::transaction(function () { ... })` est utilisé partout dans le projet (commandes, réservations, stock, paie). Voici, simplifié, ce que Laravel fait pour vous :

```php
DB::beginTransaction();
try {
    $resultat = $callback();
    DB::commit();            // tout a marché : on valide
    return $resultat;
} catch (Throwable $e) {
    DB::rollBack();          // une erreur : on annule TOUT
    throw $e;                // et l'erreur continue sa remontée (jamais avalée)
}
```

Le verrou `lockForUpdate()` (deux clientes qui achètent le dernier pot en même temps) est libéré par le `commit` ou par le `rollBack`. C'est pour cela que la règle du projet est : **jamais de `DB::beginTransaction()` écrit à la main**, toujours la forme avec une fonction. Il est alors impossible d'oublier le `rollBack`.

### 3.4 Quand une opération touche DEUX mondes : la base et le disque

Une transaction protège **la base**. Elle ne sait rien du **disque**. Prenons l'envoi d'une pièce d'identité dans les RH (`HrAdminController::storeDocument`) :

1. le fichier est écrit sur le disque ;
2. la fiche est créée en base.

Si l'étape 2 échoue, le `rollBack` annule la fiche, mais **le fichier reste sur le disque**. Il faut donc écrire soi-même l'annulation de l'étape 1. On appelle cela une **compensation** :

```php
$path = $file->storeAs('hr/'.$employee->id, Str::random(32).'.'.$file->extension(), self::DISK);
if ($path === false) {
    throw new RuntimeException('La pièce n’a pas pu être enregistrée sur le disque.');
}
try {
    DB::transaction(function () use (...) {
        $employee->documents()->create([...]);
        // + signature du contrat + journal d'activité : tout ou rien
    });
} catch (Throwable $e) {
    Files::deleteOrReport(self::DISK, $path);   // compensation : on défait l'étape 1 (échec signalé, §3.5 bis)
    throw $e;                                   // puis on laisse l'erreur remonter
}
```

Pour la **suppression**, l'ordre s'inverse : **d'abord la base, ensuite le disque**.

| Ordre | Si la 2e étape échoue | Gravité |
|---|---|---|
| Disque puis base (ancien code) | La fiche existe mais pointe vers un fichier disparu : « Ressource introuvable » au téléchargement, et impossible de réessayer proprement | Données incohérentes |
| **Base puis disque** (nouveau code) | La fiche a disparu, le fichier reste : un fichier en trop, signalé à l'équipe par `Files::deleteOrReport` (§3.5 bis) | Un fichier à nettoyer, rien de cassé |

**Règle :** on ordonne les étapes pour que l'échec le plus probable laisse l'état le **moins grave**.

### 3.5 Le tampon de sortie : un `finally` indispensable

GD, la bibliothèque d'images de PHP, n'écrit pas une image dans une variable. Elle l'écrit sur la **sortie**, comme `echo`. Pour la récupérer, on ouvre un **tampon** (`ob_start`). Tout ce qui est écrit ensuite y est gardé au lieu de partir vers le navigateur :

```php
$level = ob_get_level();
ob_start();
try {
    $ok = imagewebp($square, null, 82);
    $webp = (string) ob_get_contents();
} finally {
    while (ob_get_level() > $level) {   // on referme TOUT ce qu'on a ouvert, et seulement ça
        ob_end_clean();
    }
}
if (! $ok || $webp === '') {
    throw new RuntimeException('La conversion de la photo en WebP a échoué.');
}
```

Sans le `finally`, une erreur dans `imagewebp` laisse le tampon ouvert. Laravel transforme un simple avertissement PHP en `ErrorException`, donc cela arrive vraiment. Les octets de l'image se retrouvent alors dans la réponse HTTP.

La boucle `while` compare au **niveau de départ** et non à zéro, pour deux raisons :

- PHPUnit et certains serveurs ouvrent eux-mêmes un tampon. On ne referme que le nôtre.
- Si `imagewebp` a ouvert un tampon supplémentaire, il est refermé aussi.

### 3.5 bis Le piège trouvé par la QA : l'échec qui ne lève PAS d'exception

La première version de cette passe écrivait, après la suppression d'une fiche :

```php
try {
    Storage::disk('local')->delete($document->path);
} catch (Throwable $e) {
    report($e);     // ← cette ligne ne s'exécutait JAMAIS
}
```

L'agent QA a lu `config/filesystems.php` : nos disques ont `'throw' => false`. Avec ce réglage, un échec de `delete()` **ne lève pas d'exception**, il **renvoie `false`**. Le `catch` n'avait donc rien à attraper. Une pièce d'identité pouvait rester sur le disque sans que personne le sache.

La leçon : **un `try/catch` ne protège que des fonctions qui lèvent.** Beaucoup de fonctions PHP signalent un échec par leur **valeur de retour** : `fopen`, `file_get_contents`, `Storage::put`, `storeAs`, `imagewebp`, et `Storage::delete` avec ce réglage. Il faut tester les deux formes. C'est le rôle de `backend/app/Support/Files.php` :

```php
public static function deleteOrReport(string $disk, string $path): bool
{
    try {
        $deleted = Storage::disk($disk)->delete($path);
    } catch (Throwable $e) {          // forme 1 : une exception
        report($e);
        return false;
    }
    if (! $deleted) {                  // forme 2 : un simple « false »
        report(new RuntimeException("Fichier non supprimé du disque « {$disk} » : {$path}"));
    }
    return $deleted;
}
```

Le test `LastResortHandlerTest::test_piece_rh_un_echec_du_disque_apres_suppression_est_signale` remplace le disque par un faux qui renvoie `false`. Il vérifie qu'une ligne apparaît dans `error_reports`. Sur l'ancien code, il échoue (« 0 is greater than 0 »).

### 3.6 Signaler, traduire, relancer : que faire dans un `catch` ?

Un `catch` n'a que **quatre** bonnes réponses :

| Réponse | Quand | Exemple du projet |
|---|---|---|
| **Corriger et continuer** | On sait réparer la situation | `safeRedirect` (`RequireAuth.tsx`) : une adresse de retour illisible renvoie vers `/compte` ; `GenerateDemoHistoryCommand` : un créneau pris entre-temps est simplement sauté |
| **Traduire** (envelopper) | L'erreur technique a un sens métier | `CreateBookingAction` : la violation d'unicité SQL devient `SlotUnavailableException` (« Ce créneau vient d'être réservé »). Voir aussi `StylistAdminController::reassign` |
| **Compenser puis relancer** | Défaire une étape hors de la base | `storeDocument`, `ProductImageService::add` (§3.4) |
| **Signaler et continuer** | L'erreur ne doit pas faire échouer l'action principale | `Notify::send` : un SMS en panne n'annule pas une réservation, mais `report($e)` prévient l'équipe |

La **mauvaise** réponse est le `catch` vide qui ne fait rien. Il transforme une panne visible en panne silencieuse, qu'on découvrira des semaines plus tard.

### 3.7 Le dernier filet : `bootstrap/app.php`

Toutes les erreurs qui n'ont été attrapées nulle part arrivent dans le gestionnaire global de Laravel. Il fait **deux** choses distinctes :

1. **Signaler** (`report`), pour l'équipe : chaque erreur imprévue est enregistrée par `ErrorReporter` et envoyée par e-mail à la propriétaire. Les 404, 422, 401, 403, 419 et 429 ne sont pas des pannes et ne sont pas signalées. Les refus métier (`SlotUnavailableException`, `InsufficientStockException`, réponse 409) non plus : ils sont listés dans `dontReport`. Avant la QA du 21 décembre 2026, un créneau déjà pris créait à tort un rapport d'erreur et pouvait envoyer un e-mail à Awa.
2. **Répondre** (`render`), pour l'utilisateur :

| Erreur | Code HTTP | Message montré |
|---|---|---|
| `ValidationException` (formulaire) | 422 | Le message du champ, en français (`lang/fr/validation.php`) |
| `SlotUnavailableException`, `InsufficientStockException` | 409 | Le message métier (« Stock insuffisant… ») |
| Non connecté | 401 | « Non authentifié. » |
| Permission manquante (spatie) | 403 | « Vous n'avez pas la permission d'effectuer cette action. » (événement journalisé : OWASP A09) |
| Refus d'une Policy (la commande d'une autre cliente) | 403 | « Accès refusé. » (événement journalisé) |
| Introuvable | 404 | « Ressource introuvable. » |
| Trop de requêtes | 429 | « Trop de requêtes. Réessayez dans un instant. » |
| **Toute autre erreur (nouveau)** | 500 | « Une erreur inattendue est survenue. L'équipe est prévenue ; réessayez dans un instant. » |

En **développement** (`APP_DEBUG=true`), la dernière ligne garde le détail technique : il faut pouvoir corriger. En **production** (`APP_DEBUG=false`), on ne montre jamais la trace, la requête SQL ni un chemin de fichier. Le test `ResourceCleanupTest` vérifie les deux cas.

> C'est l'équivalent du `catch (Exception e)` tout en haut d'un `main` Java. On ne cherche pas à réparer à cet endroit. On cherche à **ne rien laisser fuiter** et à **prévenir quelqu'un**.

---

## 4. La même idée en TypeScript (frontend React)

### 4.1 `try / catch / finally` avec `async / await`

```ts
async function envoyer() {
  setEnvoi(true)
  try {
    await http.post('/admin/products', donnees)
    setMessage('Produit créé')
  } catch (e) {
    setErreur(apiErrorMessage(e))   // message lisible (lib/http.ts), jamais l'objet brut
  } finally {
    setEnvoi(false)                 // le bouton redevient cliquable même si l'envoi a échoué
  }
}
```

Sans ce `finally`, une erreur réseau laisserait le bouton « Envoi en cours… » bloqué pour toujours. Voir `NewProductPage.tsx`, `DeliveryPage.tsx` et `CatalogPages.tsx`.

En TypeScript, `catch (e)` reçoit un `unknown`. N'importe quoi peut être lancé, même une chaîne. C'est pourquoi `apiErrorMessage(e, …)` vérifie la forme de l'erreur avant de lire un message, et donne un repli :

- `'Connexion impossible. Vérifiez votre réseau.'` quand le serveur n'a pas répondu du tout ;
- le `message` envoyé par l'API sinon.

### 4.2 Exemple du projet : télécharger un fichier (`lib/downloadFile.ts`)

Enregistrer un PDF reçu de l'API ouvre deux ressources :

- une **adresse `blob:`**, qui garde le fichier en mémoire jusqu'à `URL.revokeObjectURL` ;
- un **lien `<a>`** ajouté à la page pour déclencher le téléchargement.

```ts
export function saveBlob(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  try {
    a.href = objectUrl
    a.download = fileName
    document.body.append(a)
    a.click()                 // ← peut lever si le navigateur bloque le téléchargement
  } finally {
    a.remove()
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000)
  }
}
```

L'adresse est libérée **10 secondes plus tard** et non tout de suite. Certains navigateurs lisent le fichier juste _après_ le clic : on attend un peu, mais on libère quoi qu'il arrive. Le même code servait en double dans `lib/resserrage.ts` (fichier d'agenda `.ics`). Il n'y a plus qu'une seule fonction, et donc un seul endroit à protéger.

### 4.3 Exemple du projet : réduire une photo (`lib/resizeImage.ts`)

Une photo de téléphone de 12 mégapixels décodée occupe environ **48 Mo** en mémoire (4 000 × 3 000 pixels × 4 octets). Le `canvas` qui la redessine en occupe autant. Les deux sont libérés dans un `finally` :

```ts
const canvas = document.createElement('canvas')
try {
  // … dessin et conversion en JPEG, qui peuvent échouer (mémoire insuffisante)
  return blob
} finally {
  bitmap.close()      // rend l'image décodée
  canvas.width = 0    // rend la mémoire du canvas tout de suite (Safari sur iPhone la garde sinon)
  canvas.height = 0
}
```

Le `return blob` est **dans** le `try`, et le `finally` s'exécute quand même avant que la fonction rende la main. C'est la ligne « un `return` dans le `try` » du tableau du §2.1.

### 4.4 Le `finally` de React : la fonction de nettoyage de `useEffect`

Un composant React « ouvre » des choses quand il s'affiche : une minuterie, un écouteur d'événement, un abonnement. Il doit les « fermer » quand il disparaît. La fonction **renvoyée** par `useEffect` joue ce rôle :

```tsx
useEffect(() => {
  if (!added) return
  const timer = window.setTimeout(() => setAdded(false), 2500)   // ouvrir
  return () => window.clearTimeout(timer)                       // fermer (au démontage ou au changement)
}, [added])
```

C'est la correction faite dans `ProductPage.tsx`. Avant, la minuterie de « Ajouté au panier » continuait de tourner quand la cliente quittait la page. Le carrousel de l'accueil (`AdCarousel.tsx`) suit déjà cette règle pour ses écouteurs (`addEventListener` / `removeEventListener`). Les pages de création de produit aussi, pour leurs aperçus de photos (`URL.revokeObjectURL` au démontage).

### 4.5 Le dernier filet côté navigateur

- `app/RouteError.tsx` : si un composant plante, la visiteuse voit « Un incident est survenu » et un bouton de retour, pas une page blanche. L'erreur est signalée.
- `lib/errorReporter.ts` : les erreurs JavaScript non attrapées (`window.onerror`) et les promesses rejetées sans traitement (`unhandledrejection`) sont envoyées au serveur. Au plus 10 par visite. Seul le chemin de la page est envoyé, jamais ce qui suit le `?`.

---

## 5. Les exceptions légitimes à la règle « ne jamais avaler une erreur »

Une règle sans exception n'existe pas. Le projet en a **trois**, et chacune est commentée dans le code :

| Où | Pourquoi l'erreur n'est pas relancée |
|---|---|
| `lib/errorReporter.ts`, `.catch(() => {})` | Si l'envoi d'un signalement échoue, le signaler à son tour provoquerait une nouvelle erreur à envoyer… sans fin. On abandonne en silence |
| `ErrorReporter::record` (PHP), `catch (Throwable)` + `finally { self::$busy = false; }` | Même raison côté serveur : le suivi des erreurs ne doit jamais faire planter le site. Le `finally` remet le drapeau `$busy` à zéro, sinon plus aucune erreur ne serait jamais enregistrée |
| `Notify::send`, `catch (Throwable)` + `report($e)` | Une panne du fournisseur de SMS ne doit pas annuler la réservation. Elle est **signalée** (`report`), pas cachée |

Remarquez que même ces exceptions laissent une **trace**, sauf la première, qui ne peut pas en laisser par construction. « Avaler » veut dire ne **rien** faire. « Signaler et continuer » est une décision.

À l'inverse, le `catch` muet de `HrPages.tsx` (copie du mot de passe provisoire) n'était **pas** légitime. Il a été corrigé. Si le navigateur refuse l'accès au presse-papiers, la gérante voit maintenant : « La copie automatique n'a pas marché : recopiez le mot de passe à la main. » Avant, elle pouvait croire le mot de passe copié alors qu'il ne l'était pas.

---

## 6. Le tour du projet : ce qui a été corrigé le 21 décembre 2026

| # | Fichier | Ressource ou erreur | Avant | Après | Test qui le prouve |
|---|---|---|---|---|---|
| 1 | `backend/app/Services/Analytics/CsvExporter.php` | Flux `php://output` | Fermé seulement si tout réussissait ; ouverture non vérifiée | Ouverture vérifiée, `fclose` dans `finally` | `AnalyticsApiTest` (export inchangé) |
| 2 | `backend/app/Services/Catalog/ProductImageService.php` | Tampon de sortie GD | Laissé ouvert si `imagewebp` échouait ; résultat non vérifié | Refermé dans `finally`, résultat vérifié | `ResourceCleanupTest` (niveau du tampon identique avant et après) |
| 3 | idem, `add()` | Fichier WebP | Orphelin si la base échouait | Supprimé (compensation), puis l'erreur remonte | `ResourceCleanupTest::test_photo_si_la_base_echoue…` |
| 4 | idem, `remove()` | Suppression du fichier | Un échec du disque passait inaperçu | Signalé par `Files::deleteOrReport`, la réponse reste correcte | `ResourceCleanupTest::test_photo_un_echec_du_disque…` |
| 5 | `backend/app/Http/Controllers/Api/V1/Admin/HrAdminController.php`, `storeDocument` | Pièce d'identité sur le disque | Orpheline si la base échouait ; fiche, signature et journal sans transaction | Transaction (fiche + signature + journal) et compensation | `ResourceCleanupTest::test_piece_rh_si_la_base_echoue…` |
| 6 | idem, `destroyDocument` | Ordre disque / base | Fichier supprimé **avant** la fiche ; échec du disque jamais vu | Fiche (et journal) d'abord en transaction, fichier ensuite ; échec signalé (`Files::deleteOrReport`) | `ResourceCleanupTest::test_piece_rh_si_la_suppression…`, `LastResortHandlerTest::test_piece_rh_un_echec_du_disque…` |
| 7 | `backend/bootstrap/app.php` | Erreur imprévue | « Server Error » en anglais | Message français, aucun détail en production | `ResourceCleanupTest` (3 tests), `LastResortHandlerTest` (toutes les réponses prévues inchangées) |
| 7 bis | idem, `dontReport` | Refus métier 409 | Signalé comme une panne (e-mail possible à Awa) | Plus signalé | `ResourceCleanupTest::test_un_refus_metier…` |
| 8 | `frontend/src/lib/downloadFile.ts`, `lib/resserrage.ts` | Adresse `blob:` et lien `<a>` | Non libérés si `click()` levait ; code en double | Une seule fonction `saveBlob` avec `finally` | `resourceCleanup.test.tsx` |
| 9 | `frontend/src/lib/resizeImage.ts` | `ImageBitmap` et `canvas` | `close()` sauté si le dessin échouait ; canvas jamais vidé | Les deux libérés dans `finally` | `resourceCleanup.test.tsx` (2 tests) |
| 10 | `frontend/src/features/catalog/pages/ProductPage.tsx` | Minuterie « Ajouté au panier » | Jamais annulée | Annulée par le nettoyage de `useEffect` | `resourceCleanup.test.tsx` |
| 11 | `frontend/src/features/admin/pages/HrPages.tsx` | Erreur du presse-papiers | Avalée en silence | Message à la gérante, annoncé aux lecteurs d'écran (`role="alert"`) | — |
| 12 | `frontend/src/lib/errorReporter.ts` | `catch` vide | Non expliqué | Commenté comme exception légitime (§5) | `errorReporter.test.ts` |

Ce qui était **déjà correct** et sert d'exemple :

- toutes les transactions (`DB::transaction` avec une fonction, aucun `beginTransaction` à la main) ;
- les verrous `lockForUpdate`, toujours dans une transaction ;
- les PDF (dompdf renvoie une réponse, il ne laisse aucun flux ouvert) ;
- les aperçus de photos de `NewProductPage.tsx` et `NewBundlePage.tsx` ;
- les écouteurs de `AdCarousel.tsx` ;
- `Notify` et `ErrorReporter`.

Les objets d'image GD de PHP (`GdImage`) n'ont pas besoin d'être fermés à la main. Depuis PHP 8.0, ce sont des objets libérés automatiquement quand plus aucune variable ne les référence, et `imagedestroy()` ne fait plus rien (il est même déclaré obsolète en PHP 8.5).

---

## 7. Comment PROUVER qu'un `finally` fonctionne : simuler la panne

Un `finally` ne sert qu'en cas d'erreur. Un test qui ne provoque pas d'erreur ne prouve donc rien. La technique utilisée dans `backend/tests/Feature/ResourceCleanupTest.php` consiste à **faire échouer la base exprès**, au pire moment :

```php
public function test_piece_rh_si_la_base_echoue_aucune_piece_d_identite_ne_reste_sur_le_disque(): void
{
    Storage::fake('local');                         // un faux disque, vide, propre à ce test
    $employee = $this->employee();
    // Juste avant l'INSERT de la fiche, Eloquent déclenche l'événement « creating » : on y lève une erreur
    EmployeeDocument::creating(fn () => throw new RuntimeException('SQLSTATE[HY000] base coupée'));

    $res = $this->post("/api/v1/admin/hr/employees/{$employee->id}/documents", [...])->assertStatus(500);

    $this->assertSame([], Storage::disk('local')->allFiles());   // le fichier a bien été supprimé
    $this->assertSame(0, DB::table('employee_documents')->count());
    $res->assertExactJson(['message' => 'Une erreur inattendue est survenue. …']);
}
```

La dernière étape est la plus importante : **lancer le test sur l'ANCIEN code et le voir échouer**. C'est ce qui a été fait :

```
failed 4 / 7
- test_photo_si_la_base_echoue…            aucun fichier orphelin sur le disque
  +Array [ 0 => 'produits/serum-activ-pousse-30-ml-l3ulqfat.webp' ]
- test_piece_rh_si_la_base_echoue…         loi 2008-12 : pas de pièce d'identité orpheline
  +Array [ 0 => 'hr/1/LMmGd09P0YkJdlKCl3LJOvbzTZ5IlbNl.pdf' ]
```

Sans correctif, le fichier orphelin est bien là. Avec le correctif, il n'y est plus. Un test qui passe sur l'ancien code comme sur le nouveau ne protège de rien.

Côté navigateur (`frontend/src/lib/resourceCleanup.test.tsx`), on remplace une fonction du navigateur par une fausse qui lève une erreur, puis on vérifie que la ressource a été rendue :

```ts
vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { throw new Error('téléchargement bloqué') })
expect(() => saveBlob(new Blob(['x']), 'contrat.pdf')).toThrow('téléchargement bloqué') // l'erreur n'est pas avalée
expect(document.querySelectorAll('a[download]')).toHaveLength(0)                          // le lien est retiré
vi.runAllTimers()
expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test')                              // la mémoire est rendue
```

---

## 8. Les pièges classiques (Java, PHP et TypeScript)

1. **Un `return` dans le `finally` écrase tout.** Il remplace la valeur du `try` et fait **disparaître** l'exception en cours. Ne mettez jamais de `return` dans un `finally`, dans aucun des trois langages.
2. **Une erreur levée dans le `finally` masque l'erreur d'origine.** Si `fclose` levait, on perdrait la vraie cause. Le `finally` doit contenir du code **simple, qui ne peut presque pas échouer** (fermer, remettre un drapeau, retirer un élément).
3. **`catch (Exception $e)` en PHP ne voit pas les `Error`.** Pour un filet, utilisez `Throwable`.
4. **Ouvrir dans le `try` oblige à tester dans le `finally`.** Ouvrez **juste avant** le `try` : si l'ouverture échoue, il n'y a rien à fermer (§3.2).
5. **`finally` ne survit pas à tout.** Un `exit()` ou `die()` en PHP, un `System.exit()` en Java, un processus tué (`kill -9`) ou une limite mémoire dépassée l'empêchent de s'exécuter. Pour ces cas, il faut un nettoyage **à part**. Par exemple, `php artisan errors:purge` (`PurgeErrorReportsCommand`, planifiée chaque nuit à 3 h 15) efface les rapports d'erreur plus vus depuis 90 jours, quoi qu'il soit arrivé avant.
6. **Une promesse oubliée n'est pas attrapée.** En TypeScript, `fetchX()` sans `await` ni `.catch` produit un « unhandled rejection ». Le projet le signale (`errorReporter.ts`), mais la bonne pratique est de toujours écrire `await` ou `.catch(...)`. Exemple : `downloadFile(...).catch((e) => setDocError(apiErrorMessage(e, …)))` dans `HrPages.tsx`.
7. **Un `catch` autour d'une fonction qui ne lève pas.** Il donne une fausse impression de sécurité (§3.5 bis). Lisez la documentation ou la configuration : la fonction lève-t-elle, ou renvoie-t-elle `false` ?
8. **Un message d'erreur technique montré à l'utilisateur.** Il ne l'aide pas, et il aide un attaquant. Montrez un message clair, et mettez le détail dans le journal.

---

## 9. Liste de contrôle pour chaque relecture de code

Avant de valider une modification, posez ces questions sur chaque fichier :

- [ ] Ce code **ouvre**-t-il quelque chose (fichier, flux, tampon, verrou, transaction, adresse `blob:`, image, canvas, minuterie, écouteur) ? Si oui, où est-ce **fermé**, et est-ce fermé **même en cas d'erreur** (`finally`, `DB::transaction`, nettoyage de `useEffect`) ?
- [ ] L'opération touche-t-elle **deux mondes** (base et disque, base et service externe) ? Si oui, que se passe-t-il si la deuxième étape échoue ? Faut-il une compensation, ou changer l'ordre ?
- [ ] Chaque `catch` fait-il l'une des quatre choses du §3.6 ? Aucun `catch` vide sans commentaire qui le justifie ?
- [ ] La valeur de retour des fonctions qui peuvent échouer **sans lever d'exception** est-elle vérifiée (`fopen`, `file_get_contents`, `storeAs`, `Storage::put`, `Storage::delete`, `imagewebp`, `canvas.toBlob`) ? Pour supprimer un fichier : `Files::deleteOrReport`.
- [ ] L'utilisateur voit-il un **message clair en français**, sans détail technique ?
- [ ] Un **test simule-t-il la panne**, et échoue-t-il sur l'ancien code ?

---

## 10. Exercices

**Exercice 1 (Java, à faire de tête).** Qu'affiche ce programme ?

```java
static int f() {
    try { System.out.println("A"); return 1; }
    finally { System.out.println("B"); }
}
public static void main(String[] a) { System.out.println(f()); }
```

**Exercice 2 (PHP).** Ce code d'export a deux défauts. Lesquels ?

```php
try {
    $f = fopen($chemin, 'w');
    foreach ($lignes as $l) { fputcsv($f, $l); }
} catch (Exception $e) {
} finally {
    fclose($f);
}
```

**Exercice 3 (Laravel).** On ajoute l'envoi d'une photo de profil des coiffeuses : fichier sur le disque public, puis `Stylist::update(['photo' => $path])`. Écrivez la méthode sans fichier orphelin possible. Écrivez aussi le test qui le prouve.

**Exercice 4 (React).** Ce composant affiche l'heure et a une fuite. Corrigez-le.

```tsx
function Horloge() {
  const [now, setNow] = useState(new Date())
  useEffect(() => { setInterval(() => setNow(new Date()), 1000) }, [])
  return <span>{now.toLocaleTimeString('fr-SN')}</span>
}
```

**Exercice 5 (analyse).** Dans `ErrorReporter::record`, que se passerait-il si l'on retirait le `finally { self::$busy = false; }` et qu'une seule erreur de base de données survenait ?

<details>
<summary><strong>Corrigés</strong></summary>

**1.** `A`, puis `B`, puis `1`. Le `finally` s'exécute après le `return` du `try`, mais avant que `f()` rende la main.

**2.**
- (a) `fopen` est dans le `try`. S'il échoue, `$f` vaut `false` (ou n'existe pas), et `fclose($f)` lève à son tour une erreur qui masque la première (piège 2 et 4).
- (b) Le `catch` vide avale l'erreur : l'export semble réussi alors que le fichier est incomplet. Il attrape aussi `Exception` au lieu de `Throwable`.

Correction :

```php
$f = fopen($chemin, 'w');
if ($f === false) { throw new RuntimeException('Fichier impossible à ouvrir'); }
try {
    foreach ($lignes as $l) { fputcsv($f, $l); }
} finally {
    fclose($f);
}
```

**3.**

```php
$path = $file->store('coiffeuses', 'public');
if ($path === false) { throw new RuntimeException('Photo non enregistrée.'); }
try {
    $old = $stylist->photo;
    DB::transaction(fn () => $stylist->update(['photo' => $path]));
} catch (Throwable $e) {
    Files::deleteOrReport('public', $path);   // compensation
    throw $e;
}
if ($old) {                                   // l'ancienne photo : APRÈS la base, et sans casser la réponse
    Files::deleteOrReport('public', $old);   // un try/catch ne suffirait pas : voir §3.5 bis
}
```

Le test : `Storage::fake('public')`, puis `Stylist::updating(fn () => throw new RuntimeException('panne'))`, l'envoi doit répondre 500, et `Storage::disk('public')->allFiles()` doit être vide. Lancez-le sur l'ancien code pour le voir échouer.

**4.** La minuterie n'est jamais arrêtée. À chaque affichage du composant, une nouvelle s'ajoute (en développement, React monte deux fois les composants pour révéler ce genre de fuite).

```tsx
useEffect(() => {
  const id = setInterval(() => setNow(new Date()), 1000)
  return () => clearInterval(id)
}, [])
```

**5.** `$busy` resterait à `true` pour toute la durée de vie du processus PHP. Chaque erreur suivante sortirait par le `if (self::$busy) return null;` du début de la méthode : **plus aucune erreur ne serait jamais enregistrée ni signalée**, sans que personne s'en aperçoive. C'est exactement le genre de panne silencieuse que le `finally` empêche.

</details>

---

## 11. Pour aller plus loin

- Java : [The try-with-resources Statement](https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html) (tutoriel officiel d'Oracle).
- PHP : [Les exceptions](https://www.php.net/manual/fr/language.exceptions.php) et [la hiérarchie des erreurs de PHP 7](https://www.php.net/manual/fr/language.errors.php7.php) (manuel officiel, en français).
- Laravel : [Error Handling](https://laravel.com/docs/13.x/errors) et [Database Transactions](https://laravel.com/docs/13.x/database#database-transactions).
- React : [Synchronizing with Effects, « How to handle the Effect firing twice in development »](https://react.dev/learn/synchronizing-with-effects).
- OWASP : [Error Handling Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html).
- Dans ce dépôt : `docs/10_SECURITE.md` (audit OWASP, §9 pour cette passe) et `DEVELOPER_GUIDE.md` (règle d'or n° 7).
