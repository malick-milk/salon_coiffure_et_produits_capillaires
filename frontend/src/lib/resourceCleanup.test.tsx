/**
 * « Fermer le flux après chaque opération » (21 décembre 2026) : même quand une étape échoue, chaque ressource
 * ouverte est rendue (adresse blob:, lien <a>, image décodée, canvas, minuterie). Le cours :
 * docs/APPRENDRE_ERREURS_ET_RESSOURCES.md.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCart } from '@/features/cart/store'
import { catalogKeys } from '@/features/catalog/hooks'
import { ProductPage } from '@/features/catalog/pages/ProductPage'
import type { ProductDetail } from '@/types/api'
import { saveBlob } from './downloadFile'
import { resizeImage } from './resizeImage'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('saveBlob', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
  })

  it('retire le lien et libère la mémoire, même si le navigateur bloque le téléchargement', () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { throw new Error('téléchargement bloqué') })

    expect(() => saveBlob(new Blob(['x']), 'contrat.pdf')).toThrow('téléchargement bloqué') // l'erreur n'est pas avalée
    expect(document.querySelectorAll('a[download]')).toHaveLength(0)
    vi.runAllTimers()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test')
  })

  it('cas normal : un clic, puis lien retiré et mémoire libérée', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    saveBlob(new Blob(['x']), 'rdv.ics')
    expect(click).toHaveBeenCalledOnce()
    expect(document.querySelectorAll('a[download]')).toHaveLength(0)
    vi.runAllTimers()
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce()
  })
})

describe('resizeImage', () => {
  const bitmap = () => ({ width: 4000, height: 3000, close: vi.fn() })

  it('libère l’image et le canvas quand le dessin échoue', async () => {
    const bmp = bitmap()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => bmp))
    const canvases: HTMLCanvasElement[] = []
    const create = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = create(tag)
      if (tag === 'canvas') canvases.push(el as HTMLCanvasElement)
      return el
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(), drawImage: () => { throw new Error('mémoire insuffisante') },
    } as unknown as CanvasRenderingContext2D)

    await expect(resizeImage(new File(['x'], 'photo.jpg', { type: 'image/jpeg' }))).rejects.toThrow('mémoire insuffisante')
    expect(bmp.close).toHaveBeenCalledOnce()
    expect(canvases[0]?.width).toBe(0)
    expect(canvases[0]?.height).toBe(0)
  })

  it('libère l’image quand le navigateur n’a pas de canvas', async () => {
    const bmp = bitmap()
    vi.stubGlobal('createImageBitmap', vi.fn(async () => bmp))
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

    await expect(resizeImage(new File(['x'], 'photo.jpg'))).rejects.toThrow('Votre navigateur ne peut pas préparer la photo.')
    expect(bmp.close).toHaveBeenCalledOnce()
  })
})

describe('ProductPage, confirmation « Ajouté au panier »', () => {
  const product = {
    id: 1, slug: 'creme-coco', name: 'Crème coco', unit_size: '250 ml', price: 5000, member_price: null, member_offer: null, promotion: null,
    stock_status: 'in_stock', is_bundle: false, image_url: null, short_description: null, category: { id: 1, slug: 'soins', name: 'Soins' }, brand: null, description: null, hair_types: [], images: [], variants: [], in_bundle: null,
  } as unknown as ProductDetail

  const renderPage = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
    qc.setQueryData(catalogKeys.product('creme-coco'), product)
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/produits/creme-coco']}><Routes><Route path="/produits/:slug" element={<ProductPage />} /></Routes></MemoryRouter>
      </QueryClientProvider>,
    )
  }

  beforeEach(() => useCart.setState({ items: [] }))

  it('s’efface après 2,5 s, et la minuterie est annulée si la cliente quitte la page avant', () => {
    vi.useFakeTimers()
    const clear = vi.spyOn(window, 'clearTimeout')
    const page = renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter au panier' }))
    expect(screen.getByRole('button', { name: 'Ajouté au panier' })).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(2500) })
    expect(screen.getByRole('button', { name: 'Ajouter au panier' })).toBeInTheDocument()

    const set = vi.spyOn(window, 'setTimeout')
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter au panier' }))
    const call = set.mock.calls.findIndex(([, delay]) => delay === 2500)
    const timerId = set.mock.results[call]?.value
    expect(timerId).toBeDefined()
    page.unmount() // la cliente quitte la page pendant la confirmation
    expect(clear).toHaveBeenCalledWith(timerId) // la minuterie des 2,5 s est annulée, elle ne tournera pas dans le vide
  })
})
