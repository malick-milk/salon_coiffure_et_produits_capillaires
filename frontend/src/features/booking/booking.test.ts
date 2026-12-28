import { isGhostTap } from './autoAdvance'
import { bookingReducer, canContinue } from './pages/BookingPage'
import { contactSchema } from './schema'

const start = { step: 1 as const, serviceId: null, stylist: null, date: null, time: null, confirmation: null }

describe('tunnel de réservation (reducer)', () => {
  it('impossible de continuer sans avoir choisi de prestation', () => {
    expect(canContinue(start)).toBe(false)
    expect(bookingReducer(start, { type: 'next' }).step).toBe(1)
  })

  it('changer de prestation efface le coiffeur et l’heure déjà choisis', () => {
    const s = { ...start, step: 3 as const, serviceId: 1, stylist: 2 as const, date: '2026-11-14', time: '10:00' }
    const next = bookingReducer(s, { type: 'service', id: 2 })
    expect(next.stylist).toBeNull()
    expect(next.time).toBeNull()
    expect(next.date).toBe('2026-11-14')
  })

  it('un conflit (409) ramène au choix de l’heure', () => {
    const s = { ...start, step: 4 as const, serviceId: 1, stylist: 'any' as const, date: '2026-11-14', time: '10:00' }
    const next = bookingReducer(s, { type: 'slotTaken' })
    expect(next.step).toBe(3)
    expect(next.time).toBeNull()
  })
  it('réservation express (créneau touché sur l’accueil) : directement la dernière étape, « Retour » ramène au choix de l’heure', () => {
    const next = bookingReducer(start, { type: 'express', serviceId: 7, date: '2026-11-25', time: '09:00' })
    expect(next).toMatchObject({ step: 4, serviceId: 7, stylist: 'any', date: '2026-11-25', time: '09:00' })
    expect(bookingReducer(next, { type: 'back' }).step).toBe(3) // « Changer de créneau »
  })
})

describe('avance automatique : chaque réponse ouvre la question suivante (maquette validée le 28 décembre 2026)', () => {
  it('« advance » n’avance que depuis l’étape où la réponse a été donnée', () => {
    const s1 = bookingReducer(start, { type: 'service', id: 1 })
    const s2 = bookingReducer(s1, { type: 'advance', from: 1 })
    expect(s2.step).toBe(2)
    // Double toucher : le 2e minuteur arrive alors qu'on est déjà à l'étape 2 → il ne saute PAS l'étape 2
    expect(bookingReducer(s2, { type: 'advance', from: 1 }).step).toBe(2)
  })

  it('« Retour » pendant le délai : l’avance prévue est ignorée', () => {
    const s = { ...start, step: 2 as const, serviceId: 1, stylist: 'any' as const }
    const back = bookingReducer(s, { type: 'back' }) // la cliente revient à l'étape 1 avant la fin des 0,3 s
    expect(bookingReducer(back, { type: 'advance', from: 2 }).step).toBe(1)
  })

  it('pas d’avance sans réponse complète : une date seule ne suffit pas à l’étape 3', () => {
    const s = { ...start, step: 3 as const, serviceId: 1, stylist: 'any' as const, date: '2026-12-29' }
    expect(bookingReducer(s, { type: 'advance', from: 3 }).step).toBe(3)
    expect(bookingReducer({ ...s, time: '10:30' }, { type: 'advance', from: 3 }).step).toBe(4)
  })

  it('l’étape 4 n’avance jamais toute seule (le formulaire s’envoie par un geste clair)', () => {
    const s = { ...start, step: 4 as const, serviceId: 1, stylist: 'any' as const, date: '2026-12-29', time: '10:30' }
    expect(bookingReducer(s, { type: 'advance', from: 4 }).step).toBe(4)
  })

  it('toucher à nouveau la prestation déjà choisie garde la coiffeuse et l’heure (on peut repartir sans tout refaire)', () => {
    const s = { ...start, step: 1 as const, serviceId: 1, stylist: 2 as const, date: '2026-12-29', time: '10:30' }
    expect(bookingReducer(s, { type: 'service', id: 1 })).toMatchObject({ stylist: 2, time: '10:30' })
  })

  it('toucher fantôme : une réponse moins de 350 ms après l’ouverture d’une étape est ignorée', () => {
    expect(isGhostTap(1000, 1080)).toBe(true) // 2e toucher d'un double toucher : tombe sur l'étape suivante
    expect(isGhostTap(1000, 1349)).toBe(true)
    expect(isGhostTap(1000, 1400)).toBe(false) // vraie réponse
    expect(isGhostTap(-Infinity, 5)).toBe(false) // première étape à l'ouverture de la page
  })

  it('prestation déjà choisie par un lien (rappel de resserrage, bannière Twists) : on arrive sur l’étape 2', () => {
    expect(bookingReducer(start, { type: 'preselect', serviceId: 5 })).toMatchObject({ step: 2, serviceId: 5, stylist: null })
  })
})

describe('validation des coordonnées (Zod)', () => {
  const valid = { first_name: 'Awa', last_name: 'Ndiaye', phone: '77 123 45 67', email: '', notes: '', consent: true }

  it('accepte un mobile sénégalais avec ou sans indicatif, et le normalise', () => {
    expect(contactSchema.parse(valid).phone).toBe('771234567')
    expect(contactSchema.parse({ ...valid, phone: '+221 78 000 11 22' }).phone).toBe('+221780001122')
  })

  it('refuse un numéro invalide, un email invalide et l’absence de consentement', () => {
    expect(contactSchema.safeParse({ ...valid, phone: '33 821 00 00' }).success).toBe(false) // fixe, pas mobile
    expect(contactSchema.safeParse({ ...valid, email: 'awa@' }).success).toBe(false)
    expect(contactSchema.safeParse({ ...valid, consent: false }).success).toBe(false)
  })
})
