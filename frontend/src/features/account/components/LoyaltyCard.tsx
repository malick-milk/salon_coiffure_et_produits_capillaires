/**
 * Carte de fidélité des resserrages (maquettes validées le 31 décembre 2026, docs/16_FIDELITE.md).
 * 3 resserrages terminés : le 4e est offert. Le SALON applique l'offert sur le rendez-vous (décision d'Awa du
 * 31 décembre 2026) : la carte ne promet jamais un prix, elle dit à la cliente quoi faire.
 */
import { Check, Gift, Scissors } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatLongDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { LoyaltyCardData } from '@/types/api'
import { useMyLoyalty } from '../hooks'

const KIND_LABELS: Record<LoyaltyCardData['history'][number]['kind'], string> = {
  earned: 'Tampon gagné',
  redeemed: 'Resserrage offert utilisé',
  expired: 'Tampons expirés',
  adjust_add: 'Tampon ajouté par le salon',
  adjust_remove: 'Tampon retiré par le salon',
}

export function LoyaltyCard() {
  const loyalty = useMyLoyalty()
  const [open, setOpen] = useState(false)
  const historyId = useId()

  if (loyalty.isPending) return <Skeleton className="h-40" />
  if (loyalty.isError || !loyalty.data) return null // la carte n'empêche jamais d'afficher le reste du compte
  const card = loyalty.data
  const full = card.stamps >= card.goal
  const left = Math.max(0, card.goal - card.stamps)

  return (
    <section aria-labelledby="carte-fidelite" className={cn('flex flex-col gap-4 rounded-[20px] border p-5 sm:p-6', full ? 'border-2 border-gold bg-gradient-to-br from-[#1d1810] to-ink-soft' : 'border-ink-line bg-ink-soft')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-[0.14em] text-gold uppercase">Carte de fidélité</span>
          <h2 id="carte-fidelite" className="text-lg font-semibold sm:text-xl">
            {card.reward_booking ? 'Votre resserrage offert est réservé' : full ? 'Votre prochain resserrage est offert' : `${card.stamps} / ${card.goal} resserrages`}
          </h2>
        </div>
        {/* Les tampons : cercles pleins = gagnés, le dernier est le cadeau */}
        <ol aria-label={`${Math.min(card.stamps, card.goal)} tampon${card.stamps > 1 ? 's' : ''} sur ${card.goal}`} className="flex items-center gap-2">
          {Array.from({ length: card.goal }, (_, i) => (
            <li key={i} className={cn('grid size-10 place-items-center rounded-full border-2', i < card.stamps ? 'border-gold bg-gold text-ink' : 'border-[#3f3f46] text-[#71717a]')}>
              {i < card.stamps ? <Check className="size-5" aria-hidden="true" /> : <Scissors className="size-4" aria-hidden="true" />}
            </li>
          ))}
          <li className={cn('grid size-10 place-items-center rounded-full border-2 border-dashed', full ? 'border-gold text-gold' : 'border-[#3f3f46] text-[#71717a]')}>
            <Gift className="size-5" aria-hidden="true" />
          </li>
        </ol>
      </div>

      <p className="leading-relaxed text-[#c9c4b8]">
        {card.reward_booking
          ? `Le salon a appliqué votre resserrage offert sur le rendez-vous ${card.reward_booking}. Vos tampons seront utilisés le jour du resserrage.`
          : full
            ? 'Réservez votre resserrage comme d’habitude et dites-le en arrivant : le salon applique l’offert sur votre rendez-vous.'
            : `Encore ${left} resserrage${left > 1 ? 's' : ''} terminé${left > 1 ? 's' : ''} au salon, et le suivant est offert.`}
        {card.expires_on && !card.reward_booking && <> Vos tampons sont valables jusqu’au {formatLongDate(card.expires_on)}.</>}
      </p>

      <div className="flex flex-wrap items-center gap-2.5">
        {full && !card.reward_booking && (
          <Button asChild size="sm"><Link to="/reserver">Réserver mon resserrage offert</Link></Button>
        )}
        {card.history.length > 0 && (
          <Button variant="outline" size="sm" aria-expanded={open} aria-controls={historyId} onClick={() => setOpen((o) => !o)}>
            {open ? 'Masquer mes tampons' : 'Voir mes tampons'}
          </Button>
        )}
      </div>

      {open && (
        <ul id={historyId} className="flex flex-col divide-y divide-ink-line rounded-xl border border-ink-line">
          {card.history.map((h, i) => (
            <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[15px]">
              <span className="flex flex-col">
                <span className="font-semibold">{KIND_LABELS[h.kind]}</span>
                {h.service_name && <span className="text-sm text-muted">{h.service_name}</span>}
              </span>
              <span className="flex items-center gap-3 text-sm text-muted">
                <span className="first-letter:uppercase">{formatLongDate(h.date)}</span>
                <span className={cn('min-w-8 text-right font-semibold', h.delta > 0 ? 'text-gold' : 'text-[#d9d9d9]')}>{h.delta > 0 ? `+${h.delta}` : h.delta}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
