/** Questionnaire relié depuis l'ERP (maquette validée le 2 décembre 2026) */
import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { QuizRow } from '@/types/admin'
import { QuizAnswerPicker, QuizOverview, type QuizValue } from './QuizAnswerPicker'

const rows: QuizRow[] = [
  { answer: 'child', label: 'Mon enfant', question: 'who', product: null, visible: false },
  { answer: 'locs', label: 'Mes locs', question: 'who', product: { id: 7, name: 'Gamme Locs', is_active: true, in_stock: false }, visible: false },
  { answer: 'beginner', label: 'Débuter', question: 'goal', product: null, visible: false },
  { answer: 'length', label: 'Longueur et volume', question: 'goal', product: { id: 5, name: 'Gamme au coco', is_active: true, in_stock: true }, visible: true },
  { answer: 'repair', label: 'Réparer', question: 'goal', product: null, visible: false },
  { answer: 'growth', label: 'Faire pousser', question: 'goal', product: null, visible: false },
]

function Harness() {
  const [v, setV] = useState<QuizValue>({ answer: null, replace: false })
  return <><QuizAnswerPicker productName="Gamme à l’avocat" rows={rows} value={v} onChange={setV} /><output data-testid="v">{JSON.stringify(v)}</output></>
}

describe('QuizAnswerPicker', () => {
  it('montre les réponses déjà prises et demande une confirmation pour les reprendre', () => {
    render(<Harness />)
    expect(screen.getByRole('radio', { name: /Aucune/ })).toBeChecked()
    expect(screen.getByText('déjà : Gamme au coco')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /Longueur et volume/ }))
    const confirm = screen.getByRole('checkbox', { name: 'Oui, proposer cette gamme à la place de Gamme au coco' })
    expect(screen.getByTestId('v')).toHaveTextContent('{"answer":"length","replace":false}')
    fireEvent.click(confirm)
    expect(screen.getByTestId('v')).toHaveTextContent('{"answer":"length","replace":true}')
    fireEvent.click(screen.getByRole('radio', { name: 'Réparer' }))
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument() // réponse libre : rien à confirmer
  })
})

describe('QuizOverview', () => {
  it('dit ce que les clientes verront, avec le choix en cours', () => {
    render(<QuizOverview rows={rows} productName="Gamme à l’avocat" answer="repair" />)
    expect(screen.getByText('Gamme Locs (rupture)')).toBeInTheDocument()
    expect(screen.getByText('Gamme à l’avocat (cette gamme)')).toBeInTheDocument()
    expect(screen.getByText(/1 réponse sur 6/)).toBeInTheDocument()
  })
})
