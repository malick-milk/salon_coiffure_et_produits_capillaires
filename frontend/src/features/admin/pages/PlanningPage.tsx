/** Planning du salon (EF-RES-10) : une semaine, regroupée par jour, avec les actions possibles */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Seo } from '@/components/common/Seo'
import { QueryError } from '@/components/common/States'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCan } from '@/features/auth/permissions'
import { formatDuration, formatLongDate, formatPrice } from '@/lib/format'
import { apiErrorMessage } from '@/lib/http'
import type { BookingStatus } from '@/types/api'
import type { AdminBooking } from '@/types/admin'
import { useAdminBookings, useAdminCounters, useBookingsToConfirm, useChangeBookingStatus, useLoyaltyReward } from '../api'
import { ViewTabs } from '../components/ViewTabs'
import { confirmSubtitle } from '../waitingSince'
import { AdminInput, Card, Feedback, PageHeader } from '../components/ui'
import { firstError } from './OrdersPages'

const ACTIONS: Record<BookingStatus, string> = { pending: '', confirmed: 'Confirmer', completed: 'Terminé', no_show: 'Absent', cancelled: 'Annuler' }

/** Lundi de la semaine contenant la date (semaine du lundi au dimanche) */
function mondayOf(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d
}
const iso = (d: Date) => d.toISOString().slice(0, 10)

export function PlanningPage() {
  // Vue « À confirmer » (lien de la pastille du menu, maquette validée le 29 décembre 2026) : toutes les semaines à la fois.
  // Avant, un rendez-vous demandé pour dans 3 semaines restait invisible dans la vue « Semaine », alors que la pastille le comptait.
  const [params] = useSearchParams()
  const toConfirm = params.get('vue') === 'a-confirmer'
  const [monday, setMonday] = useState(() => mondayOf(new Date()))
  const sunday = new Date(monday.getTime() + 6 * 86_400_000)
  const week = useAdminBookings(iso(monday), iso(sunday), !toConfirm) // la vue « À confirmer » ne charge pas la semaine
  const pending = useBookingsToConfirm(toConfirm)
  const waiting = useAdminCounters(true).data?.bookings_to_confirm
  const bookings = toConfirm ? pending : week
  const change = useChangeBookingStatus()
  const reward = useLoyaltyReward()
  const canManage = useCan('bookings.manage')
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [reason, setReason] = useState('')

  const byDay = new Map<string, AdminBooking[]>()
  for (const b of week.data ?? []) byDay.set(b.starts_at.slice(0, 10), [...(byDay.get(b.starts_at.slice(0, 10)) ?? []), b])

  // Double clic (ou réseau lent) : une seule demande ; la seconde échouait en 422 et laissait un faux message d'erreur
  // (verrou en useRef : deux clics dans la même fraction de seconde arrivent avant que React ait redessiné le bouton)
  const sending = useRef(false)
  const act = (b: AdminBooking, status: BookingStatus, why?: string) => {
    if (sending.current) return
    sending.current = true
    change.mutate({ reference: b.reference, status, reason: why }, { onSuccess: () => { setCancelling(null); setReason('') }, onSettled: () => { sending.current = false } })
  }
  const row = (b: AdminBooking, showDate: boolean) => (
    <BookingRow key={b.reference} b={b} showDate={showDate} canManage={canManage} busy={change.isPending || reward.isPending} act={act}
      onReward={(apply) => reward.mutate({ reference: b.reference, apply })}
      cancelling={cancelling === b.reference} onCancel={() => setCancelling(b.reference)} onCancelBack={() => setCancelling(null)} reason={reason} setReason={setReason} />
  )

  return (
    <>
      <Seo title="ERP — Planning" />
      <PageHeader
        title="Planning"
        subtitle={toConfirm
          ? (pending.data ? confirmSubtitle(pending.data.length, waiting) : undefined)
          : `Semaine du ${formatLongDate(iso(monday))} au ${formatLongDate(iso(sunday))}`}
        actions={toConfirm ? undefined : (
          <>
            <Button variant="erpSubtle" size="sm" aria-label="Semaine précédente" onClick={() => setMonday(new Date(monday.getTime() - 7 * 86_400_000))}><ChevronLeft aria-hidden="true" /></Button>
            <Button variant="erpSubtle" size="sm" onClick={() => setMonday(mondayOf(new Date()))}>Cette semaine</Button>
            <Button variant="erpSubtle" size="sm" aria-label="Semaine suivante" onClick={() => setMonday(new Date(monday.getTime() + 7 * 86_400_000))}><ChevronRight aria-hidden="true" /></Button>
          </>
        )}
      />
      <ViewTabs tabs={[
        { label: 'À confirmer', to: '?vue=a-confirmer', active: toConfirm, count: waiting },
        { label: 'Semaine', to: '?', active: !toConfirm },
      ]} />
      {change.isError && <Feedback kind="error">{firstError(change.error)}</Feedback>}
      {reward.isError && <Feedback kind="error">{firstError(reward.error)}</Feedback>}
      {bookings.isError ? <QueryError message={apiErrorMessage(bookings.error)} onRetry={() => bookings.refetch()} />
        : bookings.isPending ? <Skeleton className="h-80 bg-erp-line" />
        : toConfirm ? (
          pending.data!.length === 0
            ? <Card><p className="text-sm text-erp-muted">Aucun rendez-vous à confirmer. <Link to="?" className="font-semibold text-gold-text underline underline-offset-4">Voir le planning de la semaine</Link></p></Card>
            : <Card title="À confirmer, du plus proche au plus lointain"><ul className="flex flex-col gap-2.5">{pending.data!.map((b) => row(b, true))}</ul></Card>
        )
        : byDay.size === 0 ? <Card><p className="text-sm text-erp-muted">Aucun rendez-vous cette semaine.</p></Card>
        : [...byDay.entries()].map(([day, list]) => (
          <Card key={day} title={formatLongDate(day).replace(/^./, (c) => c.toUpperCase())}>
            <ul className="flex flex-col gap-2.5">{list.map((b) => row(b, false))}</ul>
          </Card>
        ))}
    </>
  )
}

/** Un rendez-vous et ses actions ; `showDate` : la vue « À confirmer » mélange les semaines, la date est donc écrite sur la ligne */
function BookingRow({ b, showDate, canManage, busy, act, onReward, cancelling, onCancel, onCancelBack, reason, setReason }: {
  b: AdminBooking; showDate: boolean; canManage: boolean; busy: boolean; act: (b: AdminBooking, status: BookingStatus, why?: string) => void
  onReward: (apply: boolean) => void
  cancelling: boolean; onCancel: () => void; onCancelBack: () => void; reason: string; setReason: (v: string) => void
}) {
  // Carte de fidélité : offert déjà appliqué, ou cliente à 3 tampons sur un resserrage à venir (la caisse l'applique)
  const offered = (b.loyalty_discount ?? 0) > 0
  const open = b.status === 'pending' || b.status === 'confirmed'
  const canOffer = !offered && open && Boolean(b.loyalty?.eligible && b.loyalty.reward_available)
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-erp-line p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {showDate
          ? <span className="flex w-32 flex-col"><strong>{formatLongDate(b.starts_at.slice(0, 10)).replace(/^./, (c) => c.toUpperCase())}</strong><span className="text-sm text-erp-muted">{b.starts_at.slice(11, 16)}</span></span>
          : <strong className="w-14 text-lg">{b.starts_at.slice(11, 16)}</strong>}
        <span className="flex min-w-52 flex-1 flex-col text-sm">
          <span className="font-semibold">
            {b.service_name} · {formatDuration(b.duration_minutes)} · {offered ? <>Offert <span className="font-normal whitespace-nowrap text-erp-muted">(prix normal {formatPrice(b.loyalty_discount!)})</span></> : <span className="whitespace-nowrap">{formatPrice(b.price)}</span>}
            {offered && <> <Badge tone="success">Carte de fidélité</Badge></>}
          </span>
          {canOffer && <span className="font-semibold text-gold-text">Carte de fidélité pleine ({b.loyalty!.stamps} / {b.loyalty!.goal}) : ce resserrage peut être offert</span>}
          <span className="text-erp-muted">{b.customer_name}{b.customer_phone ? ` (${b.customer_phone})` : ''} · avec {b.stylist_name} · {b.reference}</span>
          {b.customer_notes && <span className="text-erp-muted">« {b.customer_notes} »</span>}
        </span>
        <StatusBadge kind="booking" status={b.status} />
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {b.allowed_transitions.filter((s) => s !== 'cancelled').map((s) => (
              <Button key={s} size="sm" variant={s === 'confirmed' ? 'erpPrimary' : 'erpDark'} disabled={busy} onClick={() => act(b, s)}>{ACTIONS[s]}</Button>
            ))}
            {canOffer && <Button size="sm" variant="erpPrimary" disabled={busy} onClick={() => onReward(true)}>Appliquer l’offert</Button>}
            {offered && open && <Button size="sm" variant="erpSubtle" disabled={busy} onClick={() => onReward(false)}>Retirer l’offert</Button>}
            {b.allowed_transitions.includes('cancelled') && <Button size="sm" variant="erpSubtle" disabled={busy} onClick={onCancel}>Annuler…</Button>}
          </div>
        )}
      </div>
      {cancelling && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); act(b, 'cancelled', reason) }}>
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm font-semibold">Motif (envoyé à la cliente par SMS et e-mail)<AdminInput value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} maxLength={255} placeholder="Ex. : coiffeuse absente, fermeture exceptionnelle" /></label>
          <Button type="submit" size="sm" variant="danger">Confirmer l’annulation</Button>
          <Button type="button" size="sm" variant="erpSubtle" onClick={onCancelBack}>Retour</Button>
        </form>
      )}
    </li>
  )
}
