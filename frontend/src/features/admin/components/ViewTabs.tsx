/**
 * Onglets de vue d'une page de l'ERP (maquette « ErpListesFiltrees », validée le 29 décembre 2026) :
 * « À traiter / Toutes » sur les commandes, « À confirmer / Semaine » sur le planning.
 * Ce sont des LIENS (la vue est dans l'adresse) : lien partageable et bouton Précédent du navigateur.
 */
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

export interface ViewTab {
  label: string
  /** Adresse relative, ex. « ?vue=a-traiter » ; « ? » pour la vue par défaut */
  to: string
  active: boolean
  /** Nombre affiché dans l'onglet (pas de pastille à 0 ni pendant le chargement) */
  count?: number
}

export function ViewTabs({ tabs, label = 'Vue' }: { tabs: ViewTab[]; label?: string }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {tabs.map((t) => (
        <Link
          key={t.label}
          to={t.to}
          aria-current={t.active ? 'page' : undefined}
          aria-label={t.count ? `${t.label}, ${t.count}` : undefined}
          className={cn('flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold', t.active ? 'bg-gold text-ink' : 'border border-erp-line-strong bg-white text-ink hover:bg-erp-soft')}
        >
          {t.label}
          {!!t.count && <span aria-hidden="true" className={cn('grid h-5 min-w-[22px] place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums', t.active ? 'bg-ink text-gold' : 'bg-erp-soft text-gold-text')}>{t.count > 99 ? '99+' : t.count}</span>}
        </Link>
      ))}
    </nav>
  )
}
