# QA : couleurs de l’ERP, direction A « ivoire et or » (21 décembre 2026)

## Ce qui a été vérifié

- **Classes de couleur.** 1 028 classes de couleur ont été comparées au CSS compilé : aucune n’est absente, donc aucune n’est invisible.
- **Pages de l’ERP.** Les 17 pages ont été ouvertes à 1440 × 900 et à 390 × 844 :
  - 0 erreur JavaScript ;
  - 0 réponse 4xx ou 5xx ;
  - aucun débordement horizontal.
- **Boutons désactivés.** Ils sont mesurés beiges dans le navigateur, donc ils n’ont pas l’air actifs.
- **Contrastes WCAG des paires utilisées :**
  - textes ≥ 5:1 ;
  - bord des champs ≥ 3,17:1 ;
  - focus en or foncé environ 6:1 en zone claire, focus en or 9,1:1 dans la barre latérale.
- **Parcours e2e** admin, coiffeuses, RH et accord : verts, chacun lancé sur une base remise à zéro (`migrate:fresh --seed`).

## Problèmes trouvés et corrigés

| # | Problème | Correction | Test |
|---|---|---|---|
| 1 | Focus invisible sur des champs cachés (`sr-only`) dans une étiquette : régions servies, public d’une promotion, dépôt de photos. Le champ fichier caché du catalogue recevait le focus sans rien montrer. | Ajout de `has-[:focus-visible]:ring-2 ring-gold-text ring-offset-2` sur l’étiquette, et de `tabIndex={-1}` sur le champ fichier ouvert par un bouton. | `erpFocus.test.ts` |
| 2 | Anneau de focus en or vif `ring-gold` : 2,1:1 sur blanc, sous le minimum de 3:1. | Remplacé par `ring-gold-text` aux 5 endroits concernés. | `erpFocus.test.ts` |
| 3 | Le garde-fou ne voyait pas les fichiers `.ts`, `rgb()`, la palette par défaut de Tailwind ni les jetons non préfixés. | Le garde-fou est élargi. La couleur de survol `#e2c050` devient le jeton `gold-hover`. | `erpColors.test.ts` |
| 4 | Le badge « Rupture » de la boutique devenait beige. | Les badges lisent des jetons `badge-*`. Ces jetons gardent les valeurs de la boutique et sont redéfinis dans `.erp-light` : la boutique ne change pas. | Relecture et capture |
| 5 | Carte de chaleur « Affluence » : texte blanc sur un bleu moyen, contraste 3,64:1. Le défaut existait déjà avant ce changement. | Le texte blanc commence au palier 4 (5,39:1). Le palier 3 passe en texte encre (5,27:1). | Contraste calculé |

## Non testé

- `ChangePasswordScreen` en direct : il faut un compte en première connexion. Seul le diff a été relu.
- Le survol.
- Le mode contraste élevé de Windows.
- Un vrai lecteur d’écran : seuls les rôles et les noms ont été vérifiés dans le DOM.

## Limite connue du garde-fou

Une faute de frappe qui ne commence par aucune famille de jetons (par exemple `text-mute` au lieu de `text-muted`) n’est pas détectée.
