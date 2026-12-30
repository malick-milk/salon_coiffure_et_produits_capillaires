/** Bannières de la Boutique (maquettes validées le 29 décembre 2026) : rien d'inventé, la date vient d'Awa */
import { describe, expect, it } from 'vitest'
import { currentAds } from '@/features/home/currentAds'
import { shopHeroAds, shopLaunch } from './shop'

describe('bannières de la Boutique', () => {
  it('décision du 30 décembre 2026 : promotion de lancement le vendredi 15 janvier, sans pourcentage inventé', () => {
    expect(shopLaunch).toEqual({ promoStartDate: '2027-01-15', promoPercent: null })
    const ads = shopHeroAds()
    expect(ads[1]!.title).toBe('Promotion de lancement : à partir du vendredi 15 janvier')
    expect(ads[1]!.highlights).toEqual([])
    expect(currentAds(ads, '2027-01-14')).toHaveLength(3)
    // Le jour J, c'est la promotion de l'ERP qui prend le relais : plus de « bientôt », la carte de fidélité reste
    expect(currentAds(ads, '2027-01-15').map((a) => a.title)).toEqual(['Bienvenue chez Dabo Hair', '3 resserrages, le 4e offert'])
  })

  it('sans date : « bientôt », aucun pourcentage, aucune gamme, toujours affichée', () => {
    const [welcome, promo] = shopHeroAds({ promoStartDate: null, promoPercent: null })
    expect(welcome!.title).toBe('Bienvenue chez Dabo Hair')
    expect(`${welcome!.title} ${welcome!.text} ${welcome!.imageWide}`).not.toMatch(/gamme/i)
    expect(promo!.title).toBe('Promotion de lancement : bientôt')
    expect(promo!.highlights).toEqual([])
    expect(`${promo!.title} ${promo!.text}`).not.toMatch(/\d+\s?%/)
    expect(currentAds(shopHeroAds({ promoStartDate: null, promoPercent: null }), '2027-06-01')).toHaveLength(3)
  })

  it('pourcentage connu : affiché en point fort', () => {
    expect(shopHeroAds({ promoStartDate: '2027-01-12', promoPercent: 15 })[1]!.highlights).toEqual(['15\u00a0% de réduction'])
  })

  // Revue QA du 29 décembre 2026 : bornes du calendrier (Dakar = UTC, pas d'heure d'été)
  it.each([
    ['2027-02-08', 'lundi 8 février', '2027-02-07'], // veille dans le mois précédent
    ['2028-01-03', 'lundi 3 janvier', '2028-01-02'], // veille l'année précédente
    ['2027-03-01', 'lundi 1er mars', '2027-02-28'], // veille = 28 février (année normale)
    ['2028-03-01', 'mercredi 1er mars', '2028-02-29'], // veille = 29 février (année bissextile)
  ])('promotion le %s : « à partir du %s », bannière visible jusqu’au %s inclus', (promoStartDate, label, eve) => {
    const ads = shopHeroAds({ promoStartDate, promoPercent: null })
    expect(ads[1]!.endsAt).toBe(eve)
    expect(currentAds(ads, eve)).toHaveLength(3)
    expect(ads[1]!.title).toBe(`Promotion de lancement : à partir du ${label}`)
  })

  it('une date mal tapée dans shop.ts ne fait pas planter la Boutique : « bientôt », sans date', () => {
    for (const promoStartDate of ['15/01/2027', '2027-1-15', ' 2027-01-15x', '2027-02-30']) {
      expect(shopHeroAds({ promoStartDate, promoPercent: null })[1]!.title).toBe('Promotion de lancement : bientôt')
    }
  })

  it('carte de fidélité (30 décembre 2026) : 3 resserrages, le 4e offert ; seule la règle décidée est annoncée', () => {
    const loyalty = shopHeroAds()[2]!
    expect(loyalty.eyebrow).toBe('Carte de fidélité')
    expect(loyalty.title).toBe('3 resserrages, le 4e offert')
    expect(loyalty.text).toContain('Au bout de trois, votre quatrième resserrage est gratuit.')
    // Ni durée de validité ni montant : Awa n'a pas encore tranché (docs/16_FIDELITE.md § 3)
    expect(`${loyalty.title} ${loyalty.text} ${loyalty.highlights!.join(' ')}`).not.toMatch(/mois|expir|valable|\d+\s?F\b|cinq|sixième/i)
    expect(loyalty.endsAt ?? null).toBeNull()
    expect(loyalty.primary).toEqual({ label: 'Créer mon compte', to: '/inscription' })
    expect(loyalty.secondary).toEqual({ label: 'Réserver un resserrage', to: '/reserver?prestation=resserrage-twist' })
    expect(shopHeroAds(undefined, 'home')[2]!.title).toBe('3 resserrages, le 4e offert')
  })

  it('pourcentage décimal écrit à la française', () => {
    expect(shopHeroAds({ promoStartDate: null, promoPercent: 12.5 })[1]!.highlights).toEqual(['12,5\u00a0% de réduction'])
  })
})
