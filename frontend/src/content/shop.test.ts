/** Bannières de la Boutique (maquettes validées le 29 décembre 2026) : rien d'inventé, dates calculées depuis l'ouverture */
import { describe, expect, it } from 'vitest'
import { currentAds } from '@/features/home/currentAds'
import { shopHeroAds } from './shop'

describe('bannières de la Boutique', () => {
  it('avant la mise en ligne : « dans 2 semaines », aucun pourcentage, aucune gamme', () => {
    const [welcome, promo] = shopHeroAds({ launchDate: null, promoPercent: null })
    expect(welcome!.title).toBe('Bienvenue chez Dabo Hair')
    expect(`${welcome!.title} ${welcome!.text} ${welcome!.imageWide}`).not.toMatch(/gamme/i)
    expect(promo!.title).toBe('Promotion de lancement : dans 2 semaines')
    expect(promo!.highlights).toEqual([])
    expect(`${promo!.title} ${promo!.text}`).not.toMatch(/\d+\s?%/)
    expect(currentAds(shopHeroAds({ launchDate: null, promoPercent: null }), '2027-06-01')).toHaveLength(2)
  })

  it('date d’ouverture connue : la vraie date de début (ouverture + 14 j), et la bannière part la veille', () => {
    const ads = shopHeroAds({ launchDate: '2026-12-29', promoPercent: 15 })
    expect(ads[1]!.title).toBe('Promotion de lancement : à partir du mardi 12 janvier')
    expect(ads[1]!.highlights).toEqual(['15\u00a0% de réduction'])
    expect(currentAds(ads, '2027-01-11').map((a) => a.eyebrow)).toEqual(['Salon & boutique · Dakar', 'Bientôt sur la boutique'])
    // Le jour J, c'est la promotion de l'ERP qui prend le relais : plus de « bientôt »
    expect(currentAds(ads, '2027-01-12').map((a) => a.eyebrow)).toEqual(['Salon & boutique · Dakar'])
  })

  // Revue QA du 29 décembre 2026 : bornes du calendrier (Dakar = UTC, pas d'heure d'été)
  it.each([
    ['2027-01-25', 'lundi 8 février', '2027-02-07'], // changement de mois
    ['2027-12-20', 'lundi 3 janvier', '2028-01-02'], // changement d'année
    ['2027-12-31', 'vendredi 14 janvier', '2028-01-13'], // ouverture le dernier jour de l'année
    ['2027-02-15', 'lundi 1er mars', '2027-02-28'], // veille = 28 février (année normale)
    ['2028-02-16', 'mercredi 1er mars', '2028-02-29'], // veille = 29 février (année bissextile)
  ])('ouverture le %s : promotion « à partir du %s », bannière visible jusqu’au %s inclus', (launchDate, label, eve) => {
    const ads = shopHeroAds({ launchDate, promoPercent: null })
    expect(ads[1]!.endsAt).toBe(eve)
    expect(currentAds(ads, eve)).toHaveLength(2)
    expect(ads[1]!.title).toBe(`Promotion de lancement : à partir du ${label}`)
  })

  it('une date d’ouverture mal tapée dans shop.ts ne fait pas planter la Boutique', () => {
    // Le guide (§ 3 bis) fait remplir ce champ à la main : « 15/01/2027 » ou « 2027-1-15 » sont des fautes probables.
    // Attendu : la bannière retombe sur « dans 2 semaines » (ou une erreur claire au build), pas une page d'erreur.
    for (const launchDate of ['15/01/2027', '2027-1-15', ' 2027-01-15']) {
      expect(() => shopHeroAds({ launchDate, promoPercent: null })).not.toThrow()
    }
  })

  it('pourcentage décimal écrit à la française', () => {
    expect(shopHeroAds({ launchDate: null, promoPercent: 12.5 })[1]!.highlights).toEqual(['12,5\u00a0% de réduction'])
  })
})
