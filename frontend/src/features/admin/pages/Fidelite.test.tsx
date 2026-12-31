/** Carte de fidélité dans l'ERP (31 décembre 2026) : offert appliqué par la caisse au planning, colonne et correction côté Clients */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminBooking, AdminCustomer } from '@/types/admin'
import type { User } from '@/types/api'
import { PlanningPage } from './PlanningPage'
import { CustomersPage } from './TeamPages'

const owner: User = { id: 1, first_name: 'Awa', last_name: 'Ndiaye', email: null, phone: null, roles: ['super_admin'], permissions: ['bookings.view', 'bookings.manage', 'customers.view', 'customers.identity', 'loyalty.adjust'] }
vi.mock('@/features/auth/hooks', () => ({ useMe: () => ({ data: owner, isPending: false }) }))

const booking = (over: Partial<AdminBooking> = {}): AdminBooking => ({
  reference: 'RDV-2027-000001', status: 'confirmed', service_name: 'Resserrage twist simple', stylist_id: 1, stylist_name: 'Awa D.', customer_name: 'Rokhaya Ndiaye',
  customer_phone: '776665544', starts_at: '2027-01-19T10:00:00', duration_minutes: 90, price: 5000, customer_notes: null, allowed_transitions: ['completed', 'no_show', 'cancelled'],
  loyalty_discount: 0, loyalty: { eligible: true, stamps: 3, goal: 3, reward_available: true }, ...over,
})
const customer = (over: Partial<AdminCustomer> = {}): AdminCustomer => ({
  id: 7, name: 'Mariama Sow', phone: '770001111', email: null, type: 'individual', has_account: true, orders_count: 0, bookings_count: 4, total_spent: null, since: '2026-11-02',
  marketing: { status: 'no', source: null, at: null, by: null }, loyalty: { stamps: 2, goal: 3, reward_available: false, reward_booking: null }, ...over,
})

let bookings: AdminBooking[] = []
let customers: AdminCustomer[] = []
let canAdjust = true
const post = vi.fn((_url: string, _body?: unknown) => Promise.resolve({ data: { data: {} } }))
const del = vi.fn((_url: string) => Promise.resolve({ data: { data: {} } }))
vi.mock('@/lib/http', async (orig) => ({
  ...(await orig<typeof import('@/lib/http')>()),
  http: {
    get: (url: string) => {
      if (url === '/admin/bookings') return Promise.resolve({ data: { data: bookings } })
      if (url === '/admin/customers') return Promise.resolve({ data: { data: customers, meta: { current_page: 1, last_page: 1, per_page: 25, total: customers.length, marketing_total: 0, can_see_amounts: false, can_adjust_loyalty: canAdjust } } })
      return Promise.resolve({ data: { data: { orders_to_process: 0, bookings_to_confirm: 0 } } })
    },
    post: (url: string, body?: unknown) => post(url, body),
    delete: (url: string) => del(url),
    patch: vi.fn(),
  },
}))

afterEach(() => { bookings = []; customers = []; canAdjust = true; post.mockClear(); del.mockClear() })
const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>)

describe('Fidélité au planning', () => {
  it('carte pleine sur un resserrage à venir : la caisse voit l’information et applique l’offert', async () => {
    bookings = [booking()]
    wrap(<PlanningPage />)
    expect(await screen.findByText(/Carte de fidélité pleine \(3 \/ 3\)/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Appliquer l’offert' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/admin/bookings/RDV-2027-000001/loyalty-reward', undefined))
  })

  it('offert appliqué : « Offert » avec le prix normal, badge, et « Retirer l’offert »', async () => {
    bookings = [booking({ price: 0, loyalty_discount: 5000, loyalty: { eligible: true, stamps: 3, goal: 3, reward_available: false } })]
    wrap(<PlanningPage />)
    expect(await screen.findByText(/prix normal 5\s000\sF CFA/)).toBeInTheDocument()
    expect(screen.getByText('Carte de fidélité')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Appliquer l’offert' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retirer l’offert' }))
    await waitFor(() => expect(del).toHaveBeenCalledWith('/admin/bookings/RDV-2027-000001/loyalty-reward'))
  })

  it('rien pour une autre prestation, un rendez-vous terminé ou l’analyste (loyalty = null)', async () => {
    bookings = [
      booking({ reference: 'RDV-A', service_name: 'Twist simple', loyalty: { eligible: false, stamps: 3, goal: 3, reward_available: true } }),
      booking({ reference: 'RDV-B', status: 'completed', allowed_transitions: [] }),
      booking({ reference: 'RDV-C', loyalty: null }),
    ]
    wrap(<PlanningPage />)
    await screen.findByText(/RDV-A/)
    expect(screen.queryByRole('button', { name: 'Appliquer l’offert' })).not.toBeInTheDocument()
  })
})

describe('Fidélité dans la liste Clients', () => {
  it('colonne Fidélité (2 / 3, Offert à utiliser) et correction avec motif obligatoire', async () => {
    customers = [customer(), customer({ id: 8, name: 'Awa Diop', loyalty: { stamps: 3, goal: 3, reward_available: true, reward_booking: null } })]
    wrap(<CustomersPage />)
    expect(await screen.findByRole('columnheader', { name: 'Fidélité' })).toBeInTheDocument()
    expect(screen.getByText('2 / 3')).toBeInTheDocument()
    expect(screen.getByText('Offert à utiliser')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Corriger la carte de Mariama Sow' }))
    const dialog = screen.getByRole('region', { name: 'Corriger la carte de fidélité de Mariama Sow' })
    const save = within(dialog).getByRole('button', { name: 'Enregistrer la correction' })
    expect(save).toBeDisabled() // motif obligatoire
    fireEvent.click(within(dialog).getByLabelText('Retirer 1 tampon'))
    fireEvent.change(within(dialog).getByLabelText('Motif (obligatoire)'), { target: { value: 'Erreur de saisie' } })
    fireEvent.click(save)
    await waitFor(() => expect(post).toHaveBeenCalledWith('/admin/customers/7/loyalty-adjustments', { delta: -1, reason: 'Erreur de saisie' }))
  })

  it('Échap ferme le panneau de correction et rend le focus au lien « Corriger » (QA du 31 décembre 2026)', async () => {
    customers = [customer()]
    wrap(<CustomersPage />)
    const link = await screen.findByRole('button', { name: 'Corriger la carte de Mariama Sow' })
    expect(link.className).toMatch(/min-h-11/) // cible tactile de 44 px
    fireEvent.click(link)
    const dialog = screen.getByRole('region', { name: 'Corriger la carte de fidélité de Mariama Sow' })
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('region', { name: /Corriger la carte de fidélité/ })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Corriger la carte de Mariama Sow' })).toHaveFocus())
  })

  it('pas de lien « Corriger » sans la permission ; pas de colonne pour l’analyste', async () => {
    canAdjust = false
    customers = [customer()]
    const { unmount } = wrap(<CustomersPage />)
    expect(await screen.findByText('2 / 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Corriger/ })).not.toBeInTheDocument()
    unmount()
    customers = [customer({ loyalty: null })]
    wrap(<CustomersPage />)
    await screen.findByText('Mariama Sow')
    expect(screen.queryByRole('columnheader', { name: 'Fidélité' })).not.toBeInTheDocument()
  })
})
