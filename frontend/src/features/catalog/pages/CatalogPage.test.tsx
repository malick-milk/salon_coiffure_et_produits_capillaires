/** Boutique : les bannières en haut (maquettes validées le 29 décembre 2026), seulement sans filtre */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CatalogPage } from './CatalogPage'

vi.mock('@/lib/http', async (orig) => ({
  ...(await orig<typeof import('@/lib/http')>()),
  http: { get: vi.fn(async () => ({ data: { data: [], meta: { current_page: 1, last_page: 1, per_page: 12, total: 0 } } })) },
}))

const renderAt = (url: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[url]}><CatalogPage /></MemoryRouter>
  </QueryClientProvider>,
)

/** La bannière de la promotion disparaît le 15 janvier 2027 (content/shop.ts) : on fixe le jour du test */
const onDay = (day: string) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${day}T12:00:00Z`)) }

describe('CatalogPage, bannières', () => {
  afterEach(() => { vi.useRealTimers() })

  it('boutique sans filtre : accueil puis promotion, un seul h1 (« Boutique »), bouton vers la liste des produits', () => {
    onDay('2027-01-14')
    renderAt('/boutique')
    const hero = screen.getByRole('region', { name: 'Bienvenue sur la boutique' })
    expect(within(hero).getByRole('heading', { level: 2, name: 'Bienvenue chez Dabo Hair' })).toBeInTheDocument()
    // La promotion attend son tour (10 s) : présente mais cachée aux lecteurs d'écran tant qu'elle n'est pas affichée
    expect(within(hero).queryByRole('heading', { name: /Promotion de lancement/ })).toBeNull()
    expect(within(hero).getByRole('heading', { level: 2, name: 'Promotion de lancement : à partir du vendredi 15 janvier', hidden: true })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Boutique'])
    // Ancre vers la liste de cette page (et non un lien vers /boutique, la page où l'on est déjà)
    expect(within(hero).getByRole('link', { name: /Découvrir les produits/ })).toHaveAttribute('href', '#produits')
    expect(document.getElementById('produits')).not.toBeNull()
    expect(within(hero).getByRole('link', { name: /Créer mon compte pour être prévenue/, hidden: true })).toHaveAttribute('href', '/inscription')
    // 3e annonce : la carte de fidélité (maquette validée le 30 décembre 2026)
    expect(within(hero).getByRole('heading', { level: 2, name: '3 resserrages, le 4e offert', hidden: true })).toBeInTheDocument()
    expect(within(hero).getByRole('link', { name: /Réserver un resserrage/, hidden: true })).toHaveAttribute('href', '/reserver?prestation=resserrage-twist')
  })

  it('le 15 janvier 2027, jour de la promotion : la bannière « bientôt » est retirée, l’accueil reste', () => {
    onDay('2027-01-15')
    renderAt('/boutique')
    const hero = screen.getByRole('region', { name: 'Bienvenue sur la boutique' })
    expect(within(hero).getByRole('heading', { level: 2, name: 'Bienvenue chez Dabo Hair' })).toBeInTheDocument()
    expect(within(hero).queryByRole('heading', { name: /Promotion de lancement/, hidden: true })).toBeNull()
    expect(within(hero).getByRole('heading', { level: 2, name: '3 resserrages, le 4e offert', hidden: true })).toBeInTheDocument()
  })

  it('une cliente qui cherche ou filtre voit directement ses produits, sans bannière', () => {
    renderAt('/boutique?search=leave')
    expect(screen.queryByRole('region', { name: 'Bienvenue sur la boutique' })).toBeNull()
  })
})
