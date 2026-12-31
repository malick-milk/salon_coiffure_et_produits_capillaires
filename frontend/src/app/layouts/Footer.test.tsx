/**
 * Pied de page (maquette validée le 31 décembre 2026) : bandeau de contact, « Nous trouver »,
 * moyens de paiement, nouveaux liens (Gammes, Carte de fidélité, Mon compte).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { hoursSummary } from '@/content/salon'
import { PublicLayout } from './PublicLayout'

const day = (d: number, opens = '09:00:00', closes = '19:00:00', closed = false) => ({ day_of_week: d, is_closed: closed, opens_at: closed ? null : opens, closes_at: closed ? null : closes })
window.scrollTo = () => {} // jsdom ne fait pas défiler : ScrollRestoration appelle scrollTo
let hours = [0, 1, 2, 3, 4, 5, 6].map((d) => day(d))
vi.mock('@/lib/http', async (orig) => ({
  ...(await orig<typeof import('@/lib/http')>()),
  http: {
    get: (url: string) => {
      if (url === '/business-hours') return Promise.resolve({ data: { data: hours } })
      if (url === '/me') return Promise.reject(Object.assign(new Error('401'), { response: { status: 401 } }))
      return new Promise(() => {})
    },
  },
}))

const renderLayout = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {/* PublicLayout contient ScrollRestoration : il lui faut un « routeur de données » */}
    <RouterProvider router={createMemoryRouter([{ element: <PublicLayout />, children: [{ path: '/', element: <p>Accueil</p> }] }])} />
  </QueryClientProvider>,
)

describe('Pied de page', () => {
  it('affiche le bandeau de contact, avec Réserver et WhatsApp (nouvel onglet)', async () => {
    renderLayout()
    const band = screen.getByRole('region', { name: 'Une question avant de réserver ?' })
    expect(within(band).getByRole('link', { name: 'Réserver une prestation' })).toHaveAttribute('href', '/reserver')
    const wa = within(band).getByRole('link', { name: /Écrire sur WhatsApp/ })
    expect(wa).toHaveAttribute('href', 'https://wa.me/221776026200')
    expect(wa).toHaveAttribute('target', '_blank')
    expect(wa.getAttribute('rel')).toContain('noopener')
    expect(await within(band).findByText(/tous les jours, 9 h – 19 h/)).toBeInTheDocument()
  })

  it('« Nous trouver » : adresse (Google Maps), téléphone cliquable, horaires et e-mail', async () => {
    renderLayout()
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: /Cité Almadies 2, ZAC Mbao \(Extension Jaxaay\), Dakar/ })).toHaveAttribute('href', expect.stringContaining('google.com/maps'))
    expect(within(footer).getByRole('link', { name: '77 602 62 00' })).toHaveAttribute('href', 'tel:+221776026200')
    expect(within(footer).getByRole('link', { name: 'contact@dabohair.com' })).toHaveAttribute('href', 'mailto:contact@dabohair.com')
    expect(await within(footer).findByText('Tous les jours, 9 h – 19 h')).toBeInTheDocument()
  })

  it('liens Boutique et Salon, moyens de paiement, informations légales', () => {
    renderLayout()
    const boutique = screen.getByRole('navigation', { name: 'Boutique' })
    expect(within(boutique).getByRole('link', { name: 'Gammes' })).toHaveAttribute('href', '/gammes')
    const salon = screen.getByRole('navigation', { name: 'Salon' })
    expect(within(salon).getByRole('link', { name: 'Carte de fidélité' })).toHaveAttribute('href', '/compte')
    expect(within(salon).getByRole('link', { name: 'Mon compte' })).toHaveAttribute('href', '/compte/profil')
    const pay = screen.getByRole('list', { name: 'Moyens de paiement' })
    expect(within(pay).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Espèces', 'Wave', 'Orange Money', 'Free Money'])
    const legal = screen.getByRole('navigation', { name: 'Informations légales' })
    expect(within(legal).getAllByRole('link')).toHaveLength(3)
  })

  it('horaires différents selon les jours : lien vers les horaires détaillés au lieu d’une ligne fausse', async () => {
    hours = [day(0, '10:00:00', '14:00:00'), ...[1, 2, 3, 4, 5, 6].map((d) => day(d))]
    renderLayout()
    const footer = screen.getByRole('contentinfo')
    expect(await within(footer).findByRole('link', { name: 'Voir les horaires du salon' })).toHaveAttribute('href', '/#salon')
    expect(within(footer).queryByText(/Tous les jours/)).not.toBeInTheDocument()
    hours = [0, 1, 2, 3, 4, 5, 6].map((d) => day(d))
  })
})

describe('hoursSummary', () => {
  it('résume, ou renonce dès qu’un jour diffère ou est fermé', () => {
    expect(hoursSummary([0, 1, 2, 3, 4, 5, 6].map((d) => day(d)))).toBe('Tous les jours, 9 h – 19 h')
    expect(hoursSummary([0, 1, 2, 3, 4, 5, 6].map((d) => day(d, '09:30:00', '18:00:00')))).toBe('Tous les jours, 9 h 30 – 18 h')
    expect(hoursSummary([day(0, '', '', true), ...[1, 2, 3, 4, 5, 6].map((d) => day(d))])).toBeNull()
    expect(hoursSummary([])).toBeNull()
    expect(hoursSummary(undefined)).toBeNull()
  })
})

describe('hoursSummary : pause de midi (QA du 31 décembre 2026)', () => {
  // L'API renvoie aussi break_start / break_end ; l'accueil affiche « 09:00 – 13:00 · 14:00 – 19:00 ».
  // Le pied de page ne doit pas annoncer « 9 h – 19 h » sans pause : il renonce (lien vers les horaires détaillés).
  it('ne résume pas en « 9 h – 19 h » quand le salon ferme à midi', () => {
    const withBreak = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ ...day(d), break_start: '13:00', break_end: '14:00' }))
    expect(hoursSummary(withBreak)).not.toBe('Tous les jours, 9 h – 19 h')
    // Même pause tous les jours : elle est dite ; pause différente un seul jour : pas de résumé
    expect(hoursSummary(withBreak)).toBe('Tous les jours, 9 h – 13 h et 14 h – 19 h')
    expect(hoursSummary(withBreak.map((d, i) => (i === 6 ? { ...d, break_start: null, break_end: null } : d)))).toBeNull()
  })
  it('format réel de l’API : jours 1 à 7, heures « 09:00 » sans secondes', () => {
    const api = [1, 2, 3, 4, 5, 6, 7].map((d) => ({ ...day(d, '09:00', '19:00'), break_start: null, break_end: null }))
    expect(hoursSummary(api)).toBe('Tous les jours, 9 h – 19 h')
  })
})
