import { describe, expect, it } from 'vitest'
import { passwordProblem } from '../ChangePasswordScreen'
import { absenceText, CANCEL_REASON } from './StylistsPage'

describe('Coiffeuses : absences', () => {
  const a = (over: object) => ({ id: 1, reason: 'sick' as const, all_day: true, from: '2026-12-20', to: '2026-12-23', start_time: null, end_time: null, ...over })

  it('dit jusqu’à quand, sans jamais le motif', () => {
    expect(absenceText(a({}), '2026-12-20')).toBe('Absente jusqu’au 23 déc.')
    expect(absenceText(a({ from: '2027-01-02', to: '2027-01-04' }), '2026-12-20')).toBe('Absente du 2 janv. au 4 janv.')
    expect(absenceText(a({ from: '2026-12-20', to: '2026-12-20', all_day: false, start_time: '09:00', end_time: '12:00' }), '2026-12-20')).toBe('Absente aujourd’hui de 09:00 à 12:00')
  })

  it('le message d’annulation envoyé à la cliente ne contient pas le vrai motif', () => {
    expect(CANCEL_REASON).toContain('indisponible')
    expect(CANCEL_REASON.toLowerCase()).not.toMatch(/malad|congé|formation/)
  })
})

describe('Mot de passe provisoire', () => {
  it('applique les mêmes règles que le serveur', () => {
    expect(passwordProblem('court1', 'court1')).toHaveProperty('password')
    expect(passwordProblem('seulementdeslettres', 'seulementdeslettres')).toHaveProperty('password')
    expect(passwordProblem('Nouveau-mot2passe', 'autre')).toHaveProperty('password_confirmation')
    expect(passwordProblem('Nouveau-mot2passe', 'Nouveau-mot2passe')).toEqual({})
  })
})
