# QA : menu de l’ERP au téléphone, maquette « A · menu replié » (21 décembre 2026)

## Vérifié

**Tailles d’écran testées :** 320, 390, 768, 1023 et 1024 px, plus le format paysage.

**Navigateur :** Chromium. Les rôles testés sont gérante, caissière, coiffeuse et nouvel employé.

**Focus et accessibilité :**
- à l’ouverture, le focus va sur « Fermer » ;
- il reste ensuite enfermé dans le panneau ;
- Échap ferme le panneau et rend le focus à « Menu ».

**Repères pour les lecteurs d’écran :**
- `aria-expanded` passe bien de « replié » à « déplié » ;
- la page en cours est signalée par `aria-current` ;
- le contour de focus mesure 9,1:1 sur le noir.

**Rubriques filtrées selon le rôle :**
- la caissière n’a ni RH, ni audit, ni Analyses ;
- la coiffeuse arrive directement sur le Planning.

**Mise en page :** aucun débordement de côté, à aucune taille. À 320 px, la liste du panneau défile et « Se déconnecter » reste visible.

**Mutations attrapées :** on a retiré une à une `onClose`, `onNavigate`, le nettoyage du défilement, la fermeture par le fond, le filtre par rôle, `aria-expanded`, `showModal()` et `matchMedia`. Chaque retrait fait échouer un test.

## Problèmes trouvés et corrigés

| # | Problème | Correction | Test |
|---|---|---|---|
| 1 | La déconnexion menait à `/connexion?redirect=/admin` au lieu de l’accueil (bug qui existait déjà, toutes tailles d’écran). | État `leaving` : pendant la déconnexion, la redirection mène à `/`. | `parcours-menu-telephone-limites.cjs` |
| 2 | « Retour » après un filtre de Commandes : le panneau restait ouvert. | La fermeture écoute `location.key` au lieu de `pathname`. | Vitest et parcours des cas limites |
| 3 | Double toucher sur « Menu » : le panneau s’ouvrait puis se refermait aussitôt. | Le fond ignore les touchers pendant les 500 premières millisecondes. | Vitest et parcours des cas limites |
| 4 | Double toucher sur « Se déconnecter » : 2 requêtes partaient, la seconde recevait 401. | Bouton désactivé et appel ignoré pendant l’envoi. | Parcours des cas limites |
| 5 | Deux repères « banner » au téléphone. | La barre du téléphone est un `<div>`. | Relecture |
| 6 | Pastille d’initiales écrasée à 320 px quand le nom est long. | Ajout de `shrink-0`. | Relecture |

## Non testé

- **iOS Safari.** WebKit n’est pas installé ici. Il faut vérifier sur un vrai iPhone que la page derrière ne défile pas.
- **Geste « retour » d’Android.** Chrome ferme alors le dialog ; ce cas est couvert par l’événement `close`, mais le geste lui-même n’a pas pu être joué.
- **Vrai lecteur d’écran.** Seuls les rôles et les noms ont été vérifiés.
