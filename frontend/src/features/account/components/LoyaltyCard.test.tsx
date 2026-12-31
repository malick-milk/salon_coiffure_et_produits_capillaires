/** Carte de fidélité de l'espace client (maquettes validées le 31 décembre 2026) et rappel « offert » */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { LoyaltyCardData } from '@/types/api'
import { LoyaltyCard } from './LoyaltyCard'
import { ResserrageCard } from './ResserrageCard'

let card: LoyaltyCardData
vi.mock('@/lib/http', async (orig) => ({
  ...(await orig<typeof import('@/lib/http')>()),
  http: { get: (url: string) => Promise.resolve({ data: { data: url === '/auth/me' ? { id: 3, first_name: 'Mariama', permissions: [] } : card } }) },
}))

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>)
const base: LoyaltyCardData = { stamps: 2, goal: 3, reward_available: false, reward_booking: null, expires_on: '2027-12-17', history: [
  { date: '2026-12-17', kind: 'earned', delta: 1, service_name: 'Resserrage twist simple' },
  { date: '2026-11-12', kind: 'earned', delta: 1, service_name: 'Resserrage twist simple' },
] }

describe('Carte de fidélité', () => {
  it('en cours : 2 / 3, ce qu’il reste, la date de validité et l’historique à la demande', async () => {
    card = base
    wrap(<LoyaltyCard />)
    expect(await screen.findByRole('heading', { name: '2 / 3 resserrages' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: '2 tampons sur 3' })).toBeInTheDocument()
    expect(screen.getByText(/Encore 1 resserrage terminé au salon, et le suivant est offert\. Vos tampons sont valables jusqu’au vendredi 17 décembre 2027/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /offert/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Voir mes tampons' }))
    expect(screen.getAllByText('Tampon gagné')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Masquer mes tampons' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('pleine : le prochain resserrage est offert, appliqué par le salon (jamais un prix promis en ligne)', async () => {
    card = { ...base, stamps: 3, reward_available: true }
    wrap(<LoyaltyCard />)
    expect(await screen.findByRole('heading', { name: 'Votre prochain resserrage est offert' })).toBeInTheDocument()
    expect(screen.getByText(/le salon applique l’offert sur votre rendez-vous/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Réserver mon resserrage offert' })).toHaveAttribute('href', '/reserver')
  })

  it('offert déjà appliqué sur un rendez-vous : la carte le dit et ne propose pas d’en réserver un autre', async () => {
    card = { ...base, stamps: 3, reward_available: false, reward_booking: 'RDV-2027-000012' }
    wrap(<LoyaltyCard />)
    expect(await screen.findByRole('heading', { name: 'Votre resserrage offert est réservé' })).toBeInTheDocument()
    expect(screen.getByText(/RDV-2027-000012/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Réserver mon resserrage offert' })).not.toBeInTheDocument()
  })

  it('le rappel de resserrage dit « offert » au lieu du prix quand la carte est pleine', async () => {
    card = { ...base, stamps: 3, reward_available: true }
    const notification = { id: 'n1', kind: 'resserrage', title: 'Votre resserrage approche', text: 'Bientôt.', url: '/reserver', read: true, created_at: '2026-12-20T09:00:00Z',
      resserrage: { slug: 'resserrage-twist', name: 'Resserrage twist simple', price: 5000, duration_minutes: 90 } }
    wrap(<ResserrageCard notification={notification as never} />)
    const link = await screen.findByRole('link', { name: 'Réserver mon resserrage · offert' })
    // Sur téléphone, le libellé passe à la ligne au lieu de dépasser de la carte
    expect(link.className).toMatch(/whitespace-normal/)
  })
})
