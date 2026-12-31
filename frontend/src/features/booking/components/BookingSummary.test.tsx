/** Récapitulatif de réservation : l'offert de la carte de fidélité est annoncé, appliqué par le salon (31 décembre 2026) */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Service } from '@/types/api'
import { BookingSummary } from './BookingSteps'

const resserrage: Service = { id: 6, slug: 'resserrage-twist', name: 'Resserrage twist simple', category: 'Twists', description: null, duration_minutes: 90, price: 5000, loyalty_eligible: true }

describe('Récapitulatif', () => {
  it('sans carte pleine : total et paiement au salon, aucune ligne de fidélité', () => {
    render(<BookingSummary service={resserrage} stylistName="Awa D." date="2027-01-19" time="10:00" />)
    expect(screen.getByText('Total')).toBeInTheDocument()
    expect(screen.queryByText('Carte de fidélité')).not.toBeInTheDocument()
    expect(screen.getByText(/Paiement au salon après la prestation/)).toBeInTheDocument()
  })

  it('carte pleine : « Offert, appliqué au salon », le prix normal affiché, tampons gardés si annulation', () => {
    render(<BookingSummary service={resserrage} stylistName="Awa D." date="2027-01-19" time="10:00" loyaltyOffered />)
    expect(screen.getByText('Offert, appliqué au salon')).toBeInTheDocument()
    expect(screen.getByText('Prix normal')).toBeInTheDocument()
    expect(screen.queryByText('Total')).not.toBeInTheDocument() // jamais un « 0 F » que le site ne garantit pas seul
    expect(screen.getByText(/Si vous annulez, vos 3 tampons sont gardés/)).toBeInTheDocument()
  })
})
