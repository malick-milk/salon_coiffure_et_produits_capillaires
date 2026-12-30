/**
 * BANNIÈRES (hero) du haut de l'ACCUEIL et de la page Boutique : maquettes validées le 29 décembre 2026.
 * Sur l'accueil, elles remplacent les publicités des gammes (choix du propriétaire, 29 décembre 2026).
 * Trois bannières en carrousel, une toutes les 10 s : l'accueil des clientes, la promotion de lancement à venir,
 * puis la carte de fidélité (ajoutée le 30 décembre 2026, voir docs/16_FIDELITE.md).
 *
 * Décisions d'Awa (rien n'est inventé) :
 * - `promoStartDate` : premier jour de la promotion de lancement, 'AAAA-MM-JJ' (15 janvier 2027, décidé le 30 décembre 2026).
 *   La bannière dit « à partir du vendredi 15 janvier », reste affichée jusqu'à la veille et disparaît seule le jour J :
 *   ce jour-là, c'est la promotion créée dans l'ERP (page Promotions) qui prend le relais.
 *   Vide ou mal tapée : la bannière dit « bientôt », sans date. Vérifier sur le site après chaque modification.
 * - `promoPercent` : pourcentage de réduction décidé par Awa. Vide = aucun chiffre affiché.
 */
import type { Ad } from './home'

export const shopLaunch: { promoStartDate: string | null; promoPercent: number | null } = {
  promoStartDate: '2027-01-15',
  promoPercent: null,
}

/**
 * Date lue avec tolérance : elle est tapée à la main, une faute ne doit PAS faire tomber la Boutique.
 * « 15/01/2027 », « 2027-1-15 » ou « 2027-02-30 » (n'existe pas) : ignorée, la bannière dit « bientôt », sans date.
 */
export function parseIsoDate(value: string | null): string | null {
  const v = value?.trim() ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null // le 30 février deviendrait le 2 mars
}

const addDays = (isoDate: string, days: number) => {
  const d = new Date(`${isoDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
/** « mardi 12 janvier », « lundi 1er mars » (Dakar est à l'heure UTC toute l'année) */
const longDate = (isoDate: string) => {
  const d = new Date(`${isoDate}T00:00:00Z`)
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'UTC' }).format(d)
  const day = d.getUTCDate()
  return `${part({ weekday: 'long' })} ${day === 1 ? '1er' : day} ${part({ month: 'long' })}`
}
/** « 12,5 % » : virgule française, espace insécable (le « % » ne part jamais seul à la ligne) */
const percent = (p: number) => `${p.toLocaleString('fr-FR')}\u00a0%`

/**
 * `page` : 'shop' = sur /boutique, le bouton fait défiler vers la liste (#produits) ;
 * 'home' = sur l'accueil, il ouvre la boutique (une ancre #produits n'y existe pas).
 */
export function shopHeroAds(launch = shopLaunch, page: 'shop' | 'home' = 'shop'): Ad[] {
  const products = page === 'shop' ? { label: 'Découvrir les produits', to: '#produits' } : { label: 'Découvrir la boutique', to: '/boutique' }
  const promoStart = parseIsoDate(launch.promoStartDate)
  return [
    {
      eyebrow: 'Salon & boutique · Dakar',
      title: 'Bienvenue chez Dabo Hair',
      text: 'Votre salon de coiffure s’ouvre en ligne. Commandez vos soins capillaires fabriqués à Dakar ou réservez votre prochaine prestation, en quelques clics.',
      tags: [],
      highlights: ['Retrait gratuit en boutique', 'Livraison à Dakar et environs', 'Paiement à la réception'],
      price: null,
      primary: products,
      secondary: { label: 'Réserver une prestation', to: '/reserver' },
      imageWide: '/images/produits/leave-in-1.webp',
      imageTall: '/images/produits/leave-in-1.webp',
      imageAlt: 'Flacon de Leave In Dabo Hair posé près d’une plante',
      badge: null,
    },
    {
      // Affichée jusqu'à la veille du début de la promotion incluse (endsAt), retirée le jour J ; sans date, reste affichée
      endsAt: promoStart ? addDays(promoStart, -1) : null,
      eyebrow: 'Bientôt sur la boutique',
      title: promoStart ? `Promotion de lancement : à partir du ${longDate(promoStart)}` : 'Promotion de lancement : bientôt',
      // « acceptez nos offres » : seules ces clientes peuvent être prévenues (loi 2008-12, accord décoché par défaut à l'inscription)
      text: 'Pour fêter l’ouverture du site, une promotion de lancement arrive. Créez votre compte et acceptez de recevoir nos offres : nous vous prévenons dès qu’elle commence.',
      tags: [],
      highlights: launch.promoPercent ? [`${percent(launch.promoPercent)} de réduction`] : [],
      price: null,
      primary: { label: 'Créer mon compte pour être prévenue', to: '/inscription' },
      secondary: page === 'shop' ? { label: 'Voir les produits', to: '#produits' } : { label: 'Voir la boutique', to: '/boutique' },
      imageWide: '/images/produits/masque-capillaire-1.webp',
      imageTall: '/images/produits/masque-capillaire-1.webp',
      imageAlt: 'Pot de masque capillaire Dabo Hair',
      badge: null,
    },
    {
      // Carte de fidélité (docs/16_FIDELITE.md, ajoutée à la version 1 le 30 décembre 2026) : seule la règle décidée
      // (3 resserrages, le 4e offert, décidée le 30 décembre 2026) est annoncée ; validité et cas particuliers attendent la décision d'Awa.
      eyebrow: 'Carte de fidélité',
      title: '3 resserrages, le 4e offert',
      text: 'À chaque resserrage au salon, un tampon s’ajoute sur votre compte. Au bout de trois, votre quatrième resserrage est gratuit. La carte démarre avec l’ouverture du site.',
      tags: [],
      highlights: ['1 resserrage = 1 tampon', 'Validé par le salon, rien à scanner', 'Votre carte dans votre espace'],
      price: null,
      primary: { label: 'Créer mon compte', to: '/inscription' },
      secondary: { label: 'Réserver un resserrage', to: '/reserver?prestation=resserrage-twist' },
      imageWide: '/images/publicites/carte-fidelite-horizontale.webp',
      imageTall: '/images/publicites/carte-fidelite-verticale.webp',
      imageAlt: 'Carte de fidélité Dabo Hair : trois tampons dorés et une quatrième case « offert »',
      badge: null,
    },
  ]
}
