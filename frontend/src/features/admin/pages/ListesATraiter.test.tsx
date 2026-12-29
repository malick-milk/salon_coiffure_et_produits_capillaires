/**
 * Revue QA du 29 décembre 2026 : vues « À traiter » (commandes) et « À confirmer » (planning),
 * ouvertes par la pastille du menu (maquette « ErpListesFiltrees »).
 * Les tests marqués « BUG QA » échouent tant que le défaut signalé dans docs/qa/2026-12-29-listes-a-traiter.md n'est pas corrigé.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminBooking, AdminOrderRow } from '@/types/admin'
import type { User } from '@/types/api'
import { OrdersPage } from './OrdersPages'
import { PlanningPage } from './PlanningPage'

const owner: User = { id: 1, first_name: 'Awa', last_name: 'Ndiaye', email: null, phone: null, roles: ['super_admin'], permissions: ['orders.view', 'orders.manage', 'bookings.view', 'bookings.manage'] }
let currentUser: User = owner
vi.mock('@/features/auth/hooks', () => ({ useMe: () => ({ data: currentUser, isPending: false }) }))

const order = (over: Partial<AdminOrderRow> = {}): AdminOrderRow => ({
  reference: 'CMD-2026-000201', customer_name: 'Aïssatou N’Diaye', customer_phone: '770000011', customer_type: 'retail', channel: 'web',
  fulfillment_method: 'pickup', status: 'pending', payment_status: 'unpaid', items_count: 2, total: 12000, placed_at: '2026-12-29T09:00:00', ...over,
} as AdminOrderRow)
const booking = (over: Partial<AdminBooking> = {}): AdminBooking => ({
  reference: 'RDV-2027-000001', status: 'pending', service_name: 'Twist simple', stylist_id: 1, stylist_name: 'Awa D.', customer_name: 'Rokhaya Ndiaye',
  customer_phone: '776665544', starts_at: '2027-01-19T10:00:00', duration_minutes: 120, price: 15000, customer_notes: null, allowed_transitions: ['confirmed', 'cancelled'], ...over,
} as AdminBooking)

let orders: AdminOrderRow[] = []
let pending: AdminBooking[] = []
const getCalls: { url: string; params?: Record<string, unknown> }[] = []
const patch = vi.fn()
vi.mock('@/lib/http', async (orig) => ({
  ...(await orig<typeof import('@/lib/http')>()),
  http: {
    get: (url: string, cfg?: { params?: Record<string, unknown> }) => {
      getCalls.push({ url, params: cfg?.params })
      if (url === '/admin/counters') return Promise.resolve({ data: { data: { orders_to_process: orders.length, bookings_to_confirm: pending.length } } })
      if (url === '/admin/orders') return Promise.resolve({ data: { data: orders, meta: { current_page: 1, last_page: 1, per_page: 20, total: orders.length } } })
      if (url === '/admin/bookings') return Promise.resolve({ data: { data: cfg?.params?.to_confirm ? pending : [] } })
      return Promise.resolve({ data: { data: [] } })
    },
    patch: (...args: unknown[]) => patch(...args),
    post: vi.fn(),
  },
}))

afterEach(() => { orders = []; pending = []; getCalls.length = 0; patch.mockReset(); currentUser = owner })

function Where() {
  const l = useLocation()
  return <output data-testid="url">{l.pathname + l.search}</output>
}
function renderAt(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/commandes" element={<><OrdersPage /><Where /></>} />
          <Route path="/admin/planning" element={<><PlanningPage /><Where /></>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Commandes : vue « À traiter »', () => {
  it('demande to_process=1, masque le filtre Statut, colonne « Reçue » avec « depuis … »', async () => {
    orders = [order()]
    renderAt('/admin/commandes?vue=a-traiter&status=delivered')
    expect(await screen.findByRole('columnheader', { name: 'Reçue' })).toBeInTheDocument()
    expect(screen.getByText(/^depuis \d+ (min|h|j)$/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Statut')).toBeNull()
    const call = getCalls.find((c) => c.url === '/admin/orders')!
    expect(call.params).toMatchObject({ to_process: 1 })
    // Un ?status= resté dans l'adresse n'est pas envoyé : pas de filtre contradictoire
    expect(call.params?.status).toBeUndefined()
    expect(screen.getByRole('link', { name: 'À traiter, 1' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Toutes' })).not.toHaveAttribute('aria-current')
  })

  it('liste vide : message clair et lien vers toutes les commandes (pas un tableau vide)', async () => {
    renderAt('/admin/commandes?vue=a-traiter')
    expect(await screen.findByText(/Rien à traiter pour l’instant\./)).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Voir toutes les commandes' }))
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent(/^\/admin\/commandes$/))
    expect(await screen.findByLabelText('Statut')).toBeInTheDocument()
  })

  it('BUG QA : changer d’onglet vide le filtre de recherche de l’adresse, le champ « Rechercher » doit suivre', async () => {
    orders = [order()]
    renderAt('/admin/commandes?search=CMD-2026-000201')
    const input = await screen.findByLabelText('Rechercher (référence, client, téléphone)')
    expect(input).toHaveValue('CMD-2026-000201')
    fireEvent.click(screen.getByRole('link', { name: /^À traiter/ }))
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('/admin/commandes?vue=a-traiter'))
    // La liste n'est plus filtrée : le champ ne doit pas afficher une recherche qui ne s'applique plus
    expect(screen.getByLabelText('Rechercher (référence, client, téléphone)')).toHaveValue('')
  })
})

describe('Planning : vue « À confirmer »', () => {
  it('liste les rendez-vous de toutes les semaines avec leur date, et « Confirmer » envoie le bon statut', async () => {
    pending = [booking(), booking({ reference: 'RDV-2027-000002', starts_at: '2027-02-02T15:30:00' })]
    patch.mockResolvedValue({ data: { data: {} } })
    renderAt('/admin/planning?vue=a-confirmer')
    const line = (await screen.findByText(/RDV-2027-000002/)).closest('li')!
    expect(within(line).getByText(/2 février 2027/i)).toBeInTheDocument()
    expect(within(line).getByText('15:30')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Semaine suivante' })).toBeNull()
    fireEvent.click(within(line).getByRole('button', { name: 'Confirmer' }))
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/admin/bookings/RDV-2027-000002/status', { status: 'confirmed', reason: undefined }))
  })

  it('aucun rendez-vous à confirmer : message et lien vers la semaine', async () => {
    renderAt('/admin/planning?vue=a-confirmer')
    expect(await screen.findByText(/Aucun rendez-vous à confirmer\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voir le planning de la semaine' })).toBeInTheDocument()
  })

  it('analyste (sans bookings.manage) : la liste sans aucun bouton d’action', async () => {
    currentUser = { ...owner, roles: ['analyst'], permissions: ['orders.view', 'bookings.view'] }
    pending = [booking()]
    renderAt('/admin/planning?vue=a-confirmer')
    await screen.findByText(/RDV-2027-000001/)
    expect(screen.queryByRole('button', { name: 'Confirmer' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Annuler…' })).toBeNull()
  })

  it('BUG QA : un double clic sur « Confirmer » n’envoie qu’une seule demande', async () => {
    pending = [booking()]
    // Réponse lente du serveur (réseau mobile) : le second clic arrive avant la fin de la première demande
    patch.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve({ data: { data: {} } }), 50)))
    renderAt('/admin/planning?vue=a-confirmer')
    const button = await screen.findByRole('button', { name: 'Confirmer' })
    fireEvent.click(button)
    fireEvent.click(button)
    await waitFor(() => expect(patch).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 100))
    expect(patch).toHaveBeenCalledTimes(1)
  })

  it('BUG QA (performance) : la vue « À confirmer » ne charge pas en plus la semaine en cours', async () => {
    pending = [booking()]
    renderAt('/admin/planning?vue=a-confirmer')
    await screen.findByText(/RDV-2027-000001/)
    expect(getCalls.filter((c) => c.url === '/admin/bookings' && c.params?.from)).toHaveLength(0)
  })
})
