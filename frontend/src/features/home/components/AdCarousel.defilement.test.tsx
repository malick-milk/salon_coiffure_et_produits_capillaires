/**
 * Bug signalé le 1er janvier 2027 : « les publicités ne défilent pas après 10 secondes ».
 * Sur téléphone, un simple toucher sur le carrousel le figeait pour toujours :
 * - le navigateur imite un « mouseenter » après un toucher, mais n'envoie jamais de « mouseleave » ;
 * - toucher une flèche ou un point lui donne le focus, et le focus restait dans le carrousel.
 * La pause au survol ne vaut plus que pour une vraie souris, et la pause au focus que pour le clavier.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { type Ad, homeContent } from '@/content/home'
import { AdCarousel } from './AdCarousel'

// PointerEvent (absent de jsdom) est fourni par src/test/setup.ts
const ad = { ...structuredClone(homeContent.ads.find((a) => !a.promo)!), visible: true } as Ad
const renderCarousel = () => render(<MemoryRouter><AdCarousel ads={[{ ...ad, title: 'Pub A' }, { ...ad, title: 'Pub B' }]} /></MemoryRouter>)
const carousel = () => screen.getByRole('region', { name: 'Offres du moment' })
const paused = () => carousel().getAttribute('data-paused')

describe('Carrousel : le défilement automatique n’est plus figé par un toucher', () => {
  it('téléphone : toucher la photo puis une flèche ne met pas le carrousel en pause', () => {
    renderCarousel()
    expect(paused()).toBe('false')
    const next = screen.getByRole('button', { name: 'Publicité suivante' })
    // Ce qu'un vrai téléphone envoie pour un toucher : pointerdown (doigt), mouseenter d'imitation, focus, clic
    fireEvent.pointerDown(next, { pointerType: 'touch' })
    fireEvent.pointerEnter(carousel(), { pointerType: 'touch' })
    fireEvent.mouseEnter(carousel())
    act(() => next.focus())
    fireEvent.click(next)
    expect(paused()).toBe('false')
    expect(screen.getByText('2 / 2')).toBeInTheDocument()
  })

  it('ordinateur : la souris posée sur le carrousel le met en pause, et il repart quand elle s’en va', () => {
    renderCarousel()
    fireEvent.pointerEnter(carousel(), { pointerType: 'mouse' })
    expect(paused()).toBe('true')
    fireEvent.pointerLeave(carousel(), { pointerType: 'mouse' })
    expect(paused()).toBe('false')
  })

  it('clavier : le focus sur une commande met en pause (le temps de lire), et la sortie relance', () => {
    renderCarousel()
    const next = screen.getByRole('button', { name: 'Publicité suivante' })
    act(() => next.focus())
    expect(paused()).toBe('true')
    act(() => next.blur())
    expect(paused()).toBe('false')
  })
})
