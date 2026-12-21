/**
 * QUESTIONNAIRE « QUELLE GAMME POUR MOI ? » DANS L'ERP (maquette validée le 2 décembre 2026).
 * - QuizAnswerPicker : la réponse qui propose cette gamme (une réponse = une seule gamme) ; une réponse déjà prise
 *   demande de cocher « proposer cette gamme à la place », sinon le serveur refuse.
 * - QuizOverview : le questionnaire tel que les clientes le voient (vert = proposée, gris = masquée).
 */
import { useId } from 'react'
import { quiz, type QuizChoice } from '@/content/quiz'
import { cn } from '@/lib/utils'
import type { QuizRow } from '@/types/admin'

export interface QuizValue { answer: string | null; replace: boolean }

export function QuizAnswerPicker({ productId, productName, rows, value, onChange }: {
  productId?: number; productName: string; rows: QuizRow[] | undefined; value: QuizValue; onChange: (v: QuizValue) => void
}) {
  const name = useId()
  const holder = (answer: string) => {
    const p = rows?.find((r) => r.answer === answer)?.product
    return p && p.id !== productId ? p : null
  }
  const taken = value.answer ? holder(value.answer) : null
  const option = (c: QuizChoice | { label: string; answer: null }) => {
    const answer = c.answer || null
    const other = answer ? holder(answer) : null
    const checked = value.answer === answer
    return (
      <label key={c.label} className={cn('flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold-text', checked ? 'border-2 border-ink bg-erp-tint font-semibold' : 'border-erp-line-strong font-medium')}>
        <input type="radio" name={name} checked={checked} onChange={() => onChange({ answer, replace: false })} className="mt-0.5 size-[18px] shrink-0 accent-ink" />
        <span>{c.label}{other && <span className="ml-1.5 inline-block rounded-full bg-warn-soft px-2 py-0.5 text-xs font-semibold text-gold-text">déjà : {other.name}</span>}</span>
      </label>
    )
  }
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">Réponse du questionnaire qui propose cette gamme</legend>
      <p className="text-sm text-erp-muted">À quelle réponse la cliente doit-elle tomber sur <strong className="text-ink">{productName || 'cette gamme'}</strong> ? Une réponse ne propose qu’une seule gamme.</p>
      {option({ label: 'Aucune : cette gamme n’est pas proposée par le questionnaire', answer: null })}
      <span className="mt-1 text-xs font-bold tracking-[0.08em] text-erp-muted uppercase">1. C’est pour qui ?</span>
      <div className="grid gap-2.5 sm:grid-cols-2">{quiz.who.filter((c) => c.answer).map(option)}</div>
      <span className="mt-1 text-xs font-bold tracking-[0.08em] text-erp-muted uppercase">2. Pour moi : ce que vous voulez</span>
      <div className="grid gap-2.5 sm:grid-cols-2">{quiz.goal.map(option)}</div>
      {taken && value.answer && (
        <div className="flex flex-col gap-2 rounded-xl border border-warn-line bg-warn-tint p-3.5 text-sm text-warn">
          <span>« {rows?.find((r) => r.answer === value.answer)?.label} » propose déjà <strong>{taken.name}</strong>. Si vous confirmez, elle proposera <strong>{productName || 'cette gamme'}</strong> à la place.</span>
          <label className="flex items-center gap-2.5 font-semibold">
            <input type="checkbox" checked={value.replace} onChange={(e) => onChange({ ...value, replace: e.target.checked })} className="size-[18px] shrink-0 accent-ink" />
            Oui, proposer cette gamme à la place de {taken.name}
          </label>
        </div>
      )}
      <p className="text-[13px] text-erp-muted">Une gamme en rupture ou en brouillon n’est jamais proposée : sa réponse disparaît du questionnaire jusqu’au retour du stock.</p>
    </fieldset>
  )
}

/** Le questionnaire aujourd'hui, avec la réponse en cours de choix pour cette gamme */
export function QuizOverview({ rows, productId, productName, answer }: { rows: QuizRow[] | undefined; productId?: number; productName: string; answer: string | null }) {
  if (!rows) return <p className="text-sm text-erp-muted">Chargement…</p>
  // Ce que montrera le questionnaire APRÈS l'enregistrement de cette fiche (aperçu du choix en cours)
  const view = rows.map((r) => {
    if (r.answer === answer) return { ...r, name: `${productName || 'Cette gamme'} (cette gamme)`, visible: null as boolean | null }
    if (r.product?.id === productId) return { ...r, name: 'aucune gamme', visible: false }
    return { ...r, name: r.product ? `${r.product.name}${r.product.in_stock ? '' : ' (rupture)'}${r.product.is_active ? '' : ' (brouillon)'}` : 'aucune gamme', visible: r.visible }
  })
  const visible = view.filter((r) => r.visible).length
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] text-erp-muted">En vert, les réponses vues par les clientes ; en gris, masquées (pas de gamme, rupture ou brouillon).</p>
      <ul className="flex flex-col">
        {view.map((r) => (
          <li key={r.answer} className="flex justify-between gap-2 border-b border-erp-soft py-1.5 text-[13px]">
            <span>{r.label}</span>
            <span className={cn('text-right font-semibold', r.visible ? 'text-ok-strong' : r.visible === null ? 'text-ink' : 'text-erp-subtle')}>{r.name}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm"><strong>{visible} réponse{visible > 1 ? 's' : ''} sur {view.length}</strong> propose{visible > 1 ? 'nt' : ''} une gamme aujourd’hui. Le questionnaire s’affiche dès qu’il y en a une.</p>
    </div>
  )
}
