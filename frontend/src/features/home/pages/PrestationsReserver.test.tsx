/**
 * Bug signalé le 31 décembre 2026 : « Réserver » sur une carte de la section Prestations ouvrait la réservation
 * à l'étape 1, la cliente devait choisir à nouveau sa prestation. Le lien transmet maintenant la prestation,
 * et la réservation s'ouvre directement sur « Avec qui ? ».
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { BookingPage } from '@/features/booking/pages/BookingPage'
import { HomePage } from './HomePage'

const services = [
  { id: 1, slug: 'twist-simple', name: 'Twist simple', category: 'Twists', description: null, duration_minutes: 120, price: 5000 },
  { id: 6, slug: 'resserrage-twist', name: 'Resserrage twist simple', category: 'Twists', description: null, duration_minutes: 90, price: 5000, loyalty_eligible: true },
]
vi.mock('@/lib/http', async (orig) => ({
  ...(await orig<typeof import('@/lib/http')>()),
  http: {
    get: (url: string) => {
      if (url === '/services') return Promise.resolve({ data: { data: services } })
      if (url.startsWith('/services/') || url === '/stylists') return Promise.resolve({ data: { data: [{ id: 1, display_name: 'Awa Dabo', service_ids: [1, 6] }] } })
      if (url === '/business-hours') return Promise.resolve({ data: { data: [] } })
      return new Promise(() => {}) // le reste de l'accueil peut rester en chargement
    },
  },
}))

const renderAt = (path: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/reserver" element={<BookingPage />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
)

describe('Prestations : « Réserver » ouvre directement le choix de la coiffeuse', () => {
  it('chaque bouton transmet sa prestation', async () => {
    renderAt('/')
    expect(await screen.findByRole('link', { name: 'Réserver : Resserrage twist simple' })).toHaveAttribute('href', '/reserver?prestation=resserrage-twist')
    expect(screen.getByRole('link', { name: 'Réserver : Twist simple' })).toHaveAttribute('href', '/reserver?prestation=twist-simple')
  })

  it('après le clic, la réservation est à l’étape 2 « Avec qui ? », la prestation déjà dans le récapitulatif', async () => {
    renderAt('/')
    fireEvent.click(await screen.findByRole('link', { name: 'Réserver : Resserrage twist simple' }))
    expect(await screen.findByRole('heading', { name: /Étape 2 sur 4 : .*Avec qui \?/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Choisissez votre prestation/ })).not.toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Récapitulatif' })).toHaveTextContent('Resserrage twist simple')
  })
})

describe('Description Google de l’accueil (31 décembre 2026)', () => {
  it('ne dit plus « fabriqués par nos soins » (double sens du mot « soins »)', async () => {
    renderAt('/')
    await screen.findByRole('link', { name: 'Réserver : Twist simple' })
    const meta = document.querySelector('meta[name="description"]')
    expect(meta).toHaveAttribute('content', 'Soins capillaires Dabo Hair fabriqués à Dakar, et réservation en ligne au salon.')
  })
})
