/**
 * QA du 31 décembre 2026 (docs/qa/2026-12-31-carte-fidelite.md) : un resserrage offert par la carte de fidélité
 * doit être présenté comme « offert » dans « Mes réservations », pas comme un rendez-vous à « 0 F ».
 * EN ÉCHEC tant que BookingRow (AccountPages.tsx) n'utilise pas loyalty_discount.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { CustomerBooking } from '@/types/api'
import { BookingsPage } from './AccountPages'

const offered: CustomerBooking = {
  reference: 'RDV-2027-0001', status: 'confirmed', service_name: 'Resserrage twist simple', stylist_name: 'Fatou N.',
  starts_at: '2027-01-05T10:00:00', duration_minutes: 60, price: 0, loyalty_discount: 5000,
  can_cancel: true, cancelled_by: null, cancellation_reason: null, resserrage: null,
}

vi.mock('@/lib/http', async (orig) => ({
  ...(await orig<typeof import('@/lib/http')>()),
  http: { get: (url: string) => Promise.resolve({ data: { data: url === '/auth/me' ? { id: 3, first_name: 'Mariama', permissions: [] } : [offered] } }) },
}))

describe('Mes réservations : resserrage offert', () => {
  it('affiche « offert » et le prix normal, jamais « 0 F » seul', async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><BookingsPage /></MemoryRouter></QueryClientProvider>)
    const line = (await screen.findByText(/RDV-2027-0001/)).textContent!.replace(/[\u00a0\u202f]/g, ' ')
    expect(line).toMatch(/offert/i)
    expect(line).not.toMatch(/(^|·)\s*0 F/)
  })
})
