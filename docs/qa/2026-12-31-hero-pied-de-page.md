# QA : hero encadré et pied de page (31 décembre 2026)

Maquettes « Hero A et footer » validées par la propriétaire le 31 décembre 2026 (canevas, planche HeroFooter).

## Périmètre
- `AdCarousel.tsx` : hero encadré (1 152 px au plus, marges), photo 440 px sur ordinateur, 4/3 sur téléphone.
- `PublicLayout.tsx` : nouveau pied de page (bandeau Réserver / WhatsApp, colonnes, « Nous trouver », paiements, liens légaux).
- `content/salon.ts` : `salonContact`, `hoursSummary`. `index.css` : `scroll-padding-bottom` sur téléphone.
- `content/legal.ts` : phrase des conditions de vente reformulée à la demande de la propriétaire.

## Problèmes relevés par qa-testing, et suite
| # | Problème | Suite |
|---|---|---|
| 1 | Les horaires résumés ignoraient la pause de midi | Corrigé : résumé seulement si les 7 jours sont identiques, pause comprise (« 9 h – 13 h et 14 h – 19 h ») ; sinon lien vers les horaires détaillés. Test `Footer.test.tsx` |
| 2 | Liens du pied de page de moins de 44 px sur téléphone | Corrigé : `min-h-11` partout, lignes « Nous trouver » entièrement cliquables. Parcours `parcours-pied-de-page.cjs` |
| 3 | Focus clavier caché sous la barre d'onglets du bas | Corrigé : `scroll-padding-bottom: 6rem` sous 768 px |
| 4 | Lien de l'adresse : nouvel onglet non annoncé | Corrigé : « (Google Maps, nouvel onglet) » |
| 5 | Espace vide sous les diapos courtes quand la promo est active | Accepté (déjà là avant) ; à revoir après la promo du 15 janvier |
| 6 | Hero plus haut que l'écran à 768 px avec la promo | Accepté (déjà là avant) |
| 7 | Une requête `/business-hours` par page | Accepté : cache 1 h, repli propre (lien) en cas d'erreur 429 |
| 8 | Captures PNG parasites dans `frontend/` | Supprimées avant le commit |

## Remarques du superviseur
- « Paiement au retrait » laissait croire qu'Orange Money et Free Money sont acceptés chez les partenaires de retrait (la commande dit : espèces ou Wave). Corrigé en « Paiement à la livraison ou au salon ». **À demander à Awa** : les moyens de paiement acceptés chez les partenaires, pour l'article 4 des conditions de vente.
- Le parcours ne dépend plus des horaires de la base de démonstration (résumé ou lien, les deux sont justes).

## Résultats
vitest 258/258, tsc OK, ESLint 0 erreur ; parcours pied de page 44/0, vitrine 32/0, bannières 25/0, menu téléphone 22/0. Aucun défilement de côté de 320 à 1 440 px.
