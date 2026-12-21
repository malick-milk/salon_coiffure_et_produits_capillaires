/**
 * Menu de l'ERP au téléphone (maquette « A · menu replié », validée le 21 décembre 2026).
 *
 * jsdom (le navigateur simulé des tests) ne connaît pas `showModal()` ni `close()` du <dialog> :
 * on les simule ici, et on ne teste que NOTRE logique (état, aria-expanded, fermetures, rôles).
 * Ce que fait le vrai navigateur (Échap, focus enfermé puis rendu, fond inerte) est vérifié
 * dans un vrai Chromium par le parcours e2e/parcours-menu-telephone.cjs.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { User } from '@/types/api'
import { AdminLayout } from './AdminLayout'

let currentUser: User
vi.mock('@/features/auth/hooks', () => ({
  useMe: () => ({ data: currentUser, isPending: false }),
  // La « déconnexion » simulée vide l'utilisateur tout de suite, comme le fait setQueryData(ME_KEY, null)
  useLogout: () => ({ isPending: false, mutate: () => { currentUser = null as unknown as User } }),
}))

const ALL = ['orders.view', 'analytics.view', 'bookings.view', 'customers.view', 'partners.manage', 'reviews.manage', 'products.view', 'stock.view', 'users.manage', 'stylists.manage', 'hr.manage', 'audit.view']
const owner: User = { id: 1, first_name: 'Awa', last_name: 'Ndiaye', email: null, phone: null, roles: ['super_admin'], permissions: ALL }
const cashier: User = { id: 2, first_name: 'Khady', last_name: 'Caisse', email: null, phone: null, roles: ['cashier'], permissions: ['orders.view', 'bookings.view', 'customers.view', 'products.view', 'stock.view'] }

beforeAll(() => {
  // Simulation minimale du <dialog> : `open` reflète l'état, `close()` émet l'événement « close »
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute('open')) return
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
})
afterEach(() => { document.documentElement.style.overflow = '' })

function renderAt(path: string, user: User = owner) {
  currentUser = user
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<p>Page accueil</p>} />
        <Route path="/connexion" element={<p>Page connexion</p>} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<p>Page tableau</p>} />
          <Route path="planning" element={<p>Page planning</p>} />
          <Route path="commandes" element={<p>Page commandes</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const menuButton = () => screen.getByRole('button', { name: 'Menu' })
// Le panneau est retrouvé par l'id que désigne « Menu » (aria-controls) : fermé, il n'a pas de rôle visible
const panel = () => document.getElementById(menuButton().getAttribute('aria-controls') ?? '') as HTMLDialogElement

describe('menu de l’ERP au téléphone', () => {
  it('« Menu » ouvre le panneau, annonce son état et bloque le défilement de la page', () => {
    renderAt('/admin')
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false')
    expect(panel()).toHaveAttribute('aria-label', 'Menu')
    fireEvent.click(menuButton())
    expect(panel().open).toBe(true)
    expect(menuButton()).toHaveAttribute('aria-expanded', 'true')
    expect(document.documentElement.style.overflow).toBe('hidden')
    // Le panneau contient le repère « Menu ERP », comme sur ordinateur
    expect(within(panel()).getByRole('navigation', { name: 'Menu ERP' })).toBeInTheDocument()
  })

  it('« Fermer » referme et rend le défilement', () => {
    renderAt('/admin')
    fireEvent.click(menuButton())
    fireEvent.click(within(panel()).getByRole('button', { name: 'Fermer' }))
    expect(panel().open).toBe(false)
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false')
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('toucher une rubrique ouvre la page et referme le panneau', () => {
    renderAt('/admin')
    fireEvent.click(menuButton())
    fireEvent.click(within(panel()).getByRole('link', { name: 'Commandes' }))
    expect(screen.getByText('Page commandes')).toBeInTheDocument()
    expect(panel().open).toBe(false)
  })

  it('toucher la rubrique DÉJÀ ouverte referme aussi le panneau (l’adresse ne change pas)', () => {
    renderAt('/admin/planning')
    fireEvent.click(menuButton())
    fireEvent.click(within(panel()).getByRole('link', { name: 'Planning' }))
    expect(panel().open).toBe(false)
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false')
  })

  it('une fermeture par le navigateur (Échap, geste « retour ») remet l’état à « fermé »', () => {
    renderAt('/admin')
    fireEvent.click(menuButton())
    act(() => panel().close()) // ce que fait le navigateur à l'appui sur Échap
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false')
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('toucher le fond sombre referme ; toucher le panneau lui-même ne referme pas', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    renderAt('/admin')
    fireEvent.click(menuButton())
    now.mockReturnValue(2000) // une seconde plus tard
    fireEvent.click(within(panel()).getByText('Awa Ndiaye'))
    expect(panel().open).toBe(true)
    fireEvent.click(panel()) // la cible est le <dialog> : c'est le fond
    expect(panel().open).toBe(false)
    now.mockRestore()
  })

  it('double toucher sur « Menu » : le 2e toucher (sur le fond) ne referme pas aussitôt le panneau', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    renderAt('/admin')
    fireEvent.click(menuButton())
    now.mockReturnValue(1200) // 200 ms après : c'est le même geste
    fireEvent.click(panel())
    expect(panel().open).toBe(true)
    now.mockRestore()
  })

  it('quitter l’ERP le panneau ouvert ne laisse pas la page bloquée (nettoyage, comme un finally)', () => {
    const { unmount } = renderAt('/admin')
    fireEvent.click(menuButton())
    expect(document.documentElement.style.overflow).toBe('hidden')
    unmount()
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('le panneau ne montre que les rubriques du rôle', () => {
    renderAt('/admin', cashier)
    fireEvent.click(menuButton())
    const nav = within(panel()).getByRole('navigation', { name: 'Menu ERP' })
    expect(within(nav).getByRole('link', { name: 'Commandes' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Contrats et RH' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Journal d’audit' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Analyses' })).toBeNull()
  })
})

/*
 * Ajouts QA (21 décembre 2026). Une mutation (effet `[pathname]` supprimé) passait les 8 tests ci-dessus ET le
 * parcours e2e : le « filet de sécurité » du bouton « retour » n'était vérifié nulle part.
 */
function renderRouter(entries: string[], user: User = owner) {
  currentUser = user
  const router = createMemoryRouter(
    [{ path: '/admin', element: <AdminLayout />, children: [
      { index: true, element: <p>Page tableau</p> },
      { path: 'commandes', element: <p>Page commandes</p> },
    ] }],
    { initialEntries: entries, initialIndex: entries.length - 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('menu de l’ERP au téléphone : bouton « retour » et écran large (QA)', () => {
  it('le bouton « retour » du navigateur, panneau ouvert, referme le panneau et rend le défilement', async () => {
    const router = renderRouter(['/admin', '/admin/commandes'])
    fireEvent.click(menuButton())
    expect(panel().open).toBe(true)
    await act(() => router.navigate(-1))
    expect(screen.getByText('Page tableau')).toBeInTheDocument()
    expect(panel().open).toBe(false)
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false')
    expect(document.documentElement.style.overflow).toBe('')
  })

  // EN ÉCHEC tant que la fermeture n'écoute que `pathname` : les filtres de Commandes et d'Équipe ajoutent
  // une entrée d'historique (?statut=…) ; « retour » change la page affichée mais laisse le panneau ouvert.
  it('« retour » vers la même page avec d’autres filtres (?statut=…) referme aussi le panneau', async () => {
    const router = renderRouter(['/admin/commandes', '/admin/commandes?status=pending'])
    fireEvent.click(menuButton())
    await act(() => router.navigate(-1))
    expect(router.state.location.search).toBe('')
    expect(panel().open).toBe(false)
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('passage en écran large panneau ouvert : le panneau se ferme et la page défile de nouveau', () => {
    const listeners = new Set<(e: MediaQueryListEvent) => void>()
    const original = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: false, media: query, onchange: null,
      addEventListener: (_: string, l: (e: MediaQueryListEvent) => void) => listeners.add(l),
      removeEventListener: (_: string, l: (e: MediaQueryListEvent) => void) => listeners.delete(l),
      addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia
    try {
      renderAt('/admin')
      fireEvent.click(menuButton())
      expect(listeners.size).toBe(1)
      act(() => listeners.forEach((l) => l({ matches: true } as MediaQueryListEvent)))
      expect(panel().open).toBe(false)
      expect(document.documentElement.style.overflow).toBe('')
      expect(listeners.size).toBe(0) // l'écouteur est retiré à la fermeture
    } finally {
      window.matchMedia = original
    }
  })

  it('se déconnecter mène à l’ACCUEIL, pas à l’écran de connexion (bug corrigé le 21 décembre 2026)', () => {
    renderAt('/admin')
    fireEvent.click(menuButton())
    fireEvent.click(within(panel()).getByRole('button', { name: 'Se déconnecter' }))
    expect(screen.getByText('Page accueil')).toBeInTheDocument()
    expect(screen.queryByText('Page connexion')).toBeNull()
  })
})
