import { describe, expect, it } from 'vitest'
import type { HrSheet } from '@/types/admin'
import { applyJob, daysUntil, EMPTY_FORM, historyLine, missingFields, nextDay, toCreatePayload, toPayload } from './hrForm'

describe('Contrats et RH : formulaire', () => {
  it('vide la date de fin pour un CDI, la garde pour un CDD', () => {
    const base = { ...EMPTY_FORM, first_name: 'Aïda', last_name: 'Sy', position: 'Coiffeuse', starts_on: '2026-12-01', ends_on: '2027-05-31', base_salary: '90 000', commission_rate: '10,5' }
    expect(toPayload({ ...base, type: 'cdi' }).ends_on).toBeNull()
    const cdd = toPayload({ ...base, type: 'cdd' })
    expect([cdd.ends_on, cdd.base_salary, cdd.commission_rate, cdd.phone]).toEqual(['2027-05-31', 90000, 10.5, null])
  })

  it('signale ce qui manque, dont la fin d’un CDD', () => {
    expect(Object.keys(missingFields({ ...EMPTY_FORM, type: 'cdd' }))).toEqual(['first_name', 'last_name', 'position', 'starts_on', 'ends_on'])
    expect(missingFields({ ...EMPTY_FORM, first_name: 'Aïda', last_name: 'Sy', position: 'Coiffeuse', starts_on: '2026-12-01' })).toEqual({})
  })

  it('compte les jours et le lendemain, sans décalage de fuseau', () => {
    expect(daysUntil('2026-12-14', new Date(2026, 10, 26, 23, 30))).toBe(18)
    expect(daysUntil('2026-11-20', new Date(2026, 10, 26))).toBe(-6)
    expect(nextDay('2026-12-31')).toBe('2027-01-01')
  })

  it('rend l’historique lisible', () => {
    const h = (changes: Record<string, unknown>, event = 'updated') => ({ event, subject: 'contract', changes, created_at: null, causer: 'Awa' }) as HrSheet['history'][number]
    expect(historyLine(h({ attributes: { commission_rate: '10.00' }, old: { commission_rate: '8.00' } }))).toBe('commission 8 % → 10 %')
    expect(historyLine(h({}, 'document_added'))).toBe('Document ajouté')
    expect(historyLine(h({}, 'created'))).toBe('Contrat créé')
  })

  it('le métier remplit le poste, le contrat et propose l’accès (nouvel employé)', () => {
    const analyst = applyJob(EMPTY_FORM, 'analyst')
    expect([analyst.position, analyst.role, analyst.create_account, analyst.type]).toEqual(['Analyste de données', 'analyst', '1', 'cdi'])
    const apprentice = applyJob(analyst, 'apprentice')
    expect([apprentice.position, apprentice.role, apprentice.type]).toEqual(['Apprentie coiffeuse', 'stylist', 'apprentissage'])
    // Revenir à un métier sans type imposé remet le CDI ; un poste tapé à la main est gardé
    expect(applyJob(apprentice, 'cashier').type).toBe('cdi')
    expect(applyJob({ ...analyst, position: 'Data analyst junior' }, 'cashier').position).toBe('Data analyst junior')
    const delivery = applyJob(analyst, 'delivery')
    expect([delivery.type, delivery.create_account]).toEqual(['prestataire', ''])
  })

  it('le livreur n’a jamais de compte ; un compte exige un e-mail et un accès', () => {
    const base = { ...EMPTY_FORM, first_name: 'Malick', last_name: 'Sarr', position: 'Analyste', starts_on: '2027-01-04' }
    expect(toCreatePayload({ ...base, job: 'delivery', create_account: '1', email: 'x@y.sn', role: 'cashier' })).toMatchObject({ create_account: false, email: null, role: null })
    expect(toCreatePayload({ ...base, job: 'analyst', create_account: '1', email: ' Malick@DaboHair.com ', role: 'analyst' })).toMatchObject({ job: 'analyst', create_account: true, email: 'malick@dabohair.com', role: 'analyst' })
    expect(Object.keys(missingFields({ ...base, job: 'analyst', create_account: '1', email: 'malick', role: '' }))).toEqual(['email', 'role'])
    expect(missingFields({ ...base, job: 'delivery', create_account: '1' })).toEqual({})
  })
})
