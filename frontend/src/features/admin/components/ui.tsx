/** Petits composants de l'ERP (zone claire) : cartes, tuiles KPI, champs, tableaux */
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold text-ink">{title}</h1>
        {subtitle && <p className="text-sm text-erp-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </div>
  )
}

export function Card({ title, actions, children, className }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    // min-w-0 : dans une grille, une carte peut être plus étroite que son tableau (qui défile alors, au lieu d'élargir la page)
    <section className={cn('flex min-w-0 flex-col gap-4 rounded-2xl border border-erp-line bg-white p-5', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-[17px] font-semibold text-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

/** Tuile KPI. `featured` : LE chiffre clé de la page (un seul), en noir et or comme la marque (maquette A, 21 décembre 2026) */
export function Kpi({ label, value, hint, tone = 'neutral', featured = false }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'neutral' | 'good' | 'warn'; featured?: boolean }) {
  if (featured) {
    return (
      <div className="flex flex-col gap-1.5 rounded-2xl border border-ink bg-ink p-5">
        <span className="text-[13px] font-medium text-mist">{label}</span>
        <strong className="text-[28px] leading-tight font-semibold text-gold">{value}</strong>
        {hint && <span className="text-[13px] font-medium text-mist">{hint}</span>}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl border border-erp-line bg-white p-5">
      <span className="text-[13px] font-medium text-erp-muted">{label}</span>
      <strong className="text-[28px] leading-tight font-semibold text-ink">{value}</strong>
      {hint && <span className={cn('text-[13px] font-medium', tone === 'good' ? 'text-ok' : tone === 'warn' ? 'text-gold-text' : 'text-erp-muted')}>{hint}</span>}
    </div>
  )
}

const fieldClass = 'min-h-11 w-full rounded-[10px] border border-erp-field bg-white px-3 text-[15px] text-ink aria-[invalid=true]:border-2 aria-[invalid=true]:border-bad-strong'

export const AdminInput = ({ className, ...p }: ComponentProps<'input'>) => <input className={cn(fieldClass, className)} {...p} />
export const AdminSelect = ({ className, ...p }: ComponentProps<'select'>) => <select className={cn(fieldClass, className)} {...p} />
export const AdminTextarea = ({ className, ...p }: ComponentProps<'textarea'>) => <textarea className={cn(fieldClass, 'min-h-24 py-2.5', className)} {...p} />

export function AdminField({ label, error, children, htmlFor }: { label: string; error?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">{label}</label>
      {children}
      {error && <p role="alert" className="text-sm font-medium text-bad-strong">{error}</p>}
    </div>
  )
}

/** Tableau : défile horizontalement sur mobile au lieu de casser la page */
export function Table({ head, children, minWidth = 640 }: { head: string[]; children: ReactNode; minWidth?: number }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse text-sm text-ink" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-erp-line bg-erp-head text-left text-xs text-erp-muted">
            {/* Colonne sans titre (boutons) : un titre lu par les lecteurs d'écran seulement */}
            {head.map((h, i) => <th key={i} scope="col" className="px-2 py-2.5 font-semibold">{h || <span className="sr-only">Actions</span>}</th>)}
          </tr>
        </thead>
        <tbody className="[&_tr]:border-b [&_tr]:border-erp-soft [&_td]:px-2 [&_td]:py-3">{children}</tbody>
      </table>
    </div>
  )
}

export function Feedback({ kind, children }: { kind: 'error' | 'success'; children: ReactNode }) {
  return (
    <p role={kind === 'error' ? 'alert' : 'status'} className={cn('rounded-xl px-4 py-3 text-sm font-medium', kind === 'error' ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok')}>
      {children}
    </p>
  )
}

export const dateTime = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 19)}Z`)) : '—'
