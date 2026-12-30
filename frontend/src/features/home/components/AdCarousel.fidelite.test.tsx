/**
 * Revue QA du 30 décembre 2026 : 3e annonce « Carte de fidélité » du carrousel (accueil et Boutique).
 * Cachée : ni lue, ni atteignable au clavier ; visible : image décrite, lien de réservation présélectionné.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shopHeroAds } from '@/content/shop'
import { AdCarousel } from './AdCarousel'

describe('Carrousel : annonce « Carte de fidélité »', () => {
  // Avant la promotion de lancement : les trois annonces sont là
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-30T10:00:00Z')) })
  afterEach(() => { vi.useRealTimers() })

  const fidelite = () => screen.getAllByRole('group', { hidden: true }).find((g) => g.getAttribute('aria-label')?.endsWith('Carte de fidélité'))!

  it('en attente de son tour : aria-hidden et inert, libellé « 3 sur 3 »', () => {
    render(<MemoryRouter><AdCarousel ads={shopHeroAds()} label="Bienvenue sur la boutique" headingLevel="h2" /></MemoryRouter>)
    const slide = fidelite()
    expect(slide).toHaveAttribute('aria-label', '3 sur 3 : Carte de fidélité')
    expect(slide).toHaveAttribute('aria-hidden', 'true')
    expect(slide).toHaveAttribute('inert')
    expect(screen.getByRole('button', { name: 'Publicité 3 : Carte de fidélité' })).toBeInTheDocument()
  })

  it('affichée : image décrite, boutons « Créer mon compte » et « Réserver un resserrage » (resserrage twist présélectionné)', () => {
    render(<MemoryRouter><AdCarousel ads={shopHeroAds()} label="Bienvenue sur la boutique" headingLevel="h2" /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Publicité 3 : Carte de fidélité' }))
    const slide = fidelite()
    expect(slide).toHaveAttribute('aria-hidden', 'false')
    expect(slide).not.toHaveAttribute('inert')
    const s = within(slide)
    expect(s.getByRole('heading', { level: 2, name: '3 resserrages, le 4e offert' })).toBeInTheDocument()
    expect(s.getByRole('img', { name: 'Carte de fidélité Dabo Hair : trois tampons dorés et une quatrième case « offert »' }))
      .toHaveAttribute('src', '/images/publicites/carte-fidelite-horizontale.webp')
    expect(s.getByRole('link', { name: /Créer mon compte/ })).toHaveAttribute('href', '/inscription')
    expect(s.getByRole('link', { name: 'Réserver un resserrage' })).toHaveAttribute('href', '/reserver?prestation=resserrage-twist')
  })

  it('masquée par `visible: false` (carte pas prête à l’ouverture) : le carrousel revient à deux annonces', () => {
    const ads = shopHeroAds().map((a) => (a.eyebrow === 'Carte de fidélité' ? { ...a, visible: false } : a))
    render(<MemoryRouter><AdCarousel ads={ads} label="Bienvenue sur la boutique" headingLevel="h2" /></MemoryRouter>)
    expect(screen.getByText('1 / 2')).toBeInTheDocument()
    expect(screen.queryByText('3 resserrages, le 4e offert')).toBeNull()
  })
})
