import { describe, expect, it } from 'vitest'
import { confirmSubtitle, waitingSince } from './waitingSince'

describe('vue « À traiter » : depuis combien de temps une commande attend', () => {
  const now = new Date('2026-12-29T12:00:00Z')
  it('minutes, heures puis jours (arrondi vers le bas)', () => {
    expect(waitingSince('2026-12-29T11:40:00', now)).toBe('depuis 20 min')
    expect(waitingSince('2026-12-29T11:59:50', now)).toBe('depuis 1 min') // jamais « 0 min »
    expect(waitingSince('2026-12-29T09:00:00', now)).toBe('depuis 3 h')
    expect(waitingSince('2026-12-27T11:00:00', now)).toBe('depuis 2 j')
  })
  it('l’heure sans fuseau est celle de Dakar (UTC), quel que soit le réglage de l’appareil', () => {
    expect(waitingSince('2026-12-29T11:40:00', now)).toBe(waitingSince('2026-12-29T11:40:00Z', now))
    expect(waitingSince('2026-12-29T12:40:00+01:00', now)).toBe('depuis 20 min')
  })
})

describe('vue « À confirmer » : liste coupée à 200 par le serveur', () => {
  it('le dit quand l’onglet en annonce plus que la liste n’en montre', () => {
    expect(confirmSubtitle(3, 3)).toBe('3 rendez-vous à confirmer · le site promet une réponse sous 2 h')
    expect(confirmSubtitle(200, 205)).toBe('200 premiers rendez-vous sur 205 à confirmer · le site promet une réponse sous 2 h')
    expect(confirmSubtitle(3, undefined)).toBe('3 rendez-vous à confirmer · le site promet une réponse sous 2 h')
  })
})
