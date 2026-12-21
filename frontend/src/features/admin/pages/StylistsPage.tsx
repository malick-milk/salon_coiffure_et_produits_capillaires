/**
 * COIFFEUSES (maquette validée le 20 décembre 2026), permission stylists.manage : gérante et manager.
 * - « Sur le site » : visible ou masquée. Masquée ou absente = jamais proposée à la réservation,
 *   ni prise comme « première coiffeuse libre ». Elle revient toute seule après la date de fin.
 * - « Déclarer une absence » : le motif reste dans l'ERP (les clientes voient seulement « pas disponible »).
 * - Les rendez-vous déjà pris pendant l'absence ne sont pas annulés tout seuls : « Confier à … » ou « Annuler ».
 */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Seo } from '@/components/common/Seo'
import { QueryError } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { apiErrorMessage } from '@/lib/http'
import { cn } from '@/lib/utils'
import type { AbsenceReason, StylistAbsence, StylistAdminRow } from '@/types/admin'
import { useAddAbsence, useAdminStylists, useCancelBookingForAbsence, useReassignBooking, useRemoveAbsence, useToggleStylist } from '../api'
import { AdminField, AdminInput, Card, Feedback, PageHeader, Table } from '../components/ui'
import { firstError } from './OrdersPages'

export const REASONS: { value: AbsenceReason; label: string }[] = [
  { value: 'sick', label: 'Maladie' },
  { value: 'leave', label: 'Congé' },
  { value: 'training', label: 'Formation' },
  { value: 'other', label: 'Autre' },
]
const REASON_LABEL = Object.fromEntries(REASONS.map((r) => [r.value, r.label])) as Record<AbsenceReason, string>
/** Envoyé à la cliente par e-mail : jamais le vrai motif (maladie…), qui reste dans l'ERP */
export const CANCEL_REASON = 'Votre coiffeuse est indisponible ce jour-là. Nous sommes désolées : reprenez rendez-vous quand vous voulez sur dabohair.com.'

const todayIso = () => new Date().toISOString().slice(0, 10)
const dayLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const slotLabel = (iso: string) => {
  const d = new Date(iso)
  return `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} ${iso.slice(11, 16)}`
}
const initials = (name: string) => name.split(/\s+/).map((w) => w.charAt(0)).join('').slice(0, 2).toUpperCase()

/** « Absente jusqu'au 23 déc. », « Absente du 2 au 4 janv. », « Absente le 5 janv. de 09:00 à 12:00 » */
export function absenceText(a: StylistAbsence, today = todayIso()): string {
  const hours = a.all_day ? '' : ` de ${a.start_time} à ${a.end_time}`
  if (a.from === a.to) return `${a.from <= today ? 'Absente aujourd’hui' : `Absente le ${dayLabel(a.from)}`}${hours}`
  return a.from <= today ? `Absente jusqu’au ${dayLabel(a.to)}${hours}` : `Absente du ${dayLabel(a.from)} au ${dayLabel(a.to)}${hours}`
}

export function StylistsPage() {
  const stylists = useAdminStylists()
  const toggle = useToggleStylist()
  const [declaring, setDeclaring] = useState<StylistAdminRow | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const rows = stylists.data ?? []
  const current = declaring ? rows.find((r) => r.id === declaring.id) ?? declaring : null
  const toHandle = rows.flatMap((r) => r.bookings_to_handle.map((b) => ({ ...b, stylist: r.display_name })))
  const onToggle = (s: StylistAdminRow) => toggle.mutate({ id: s.id, is_active: !s.is_active }, {
    onSuccess: () => setDone(s.is_active ? `${s.display_name} est masquée sur le site.` : `${s.display_name} est de nouveau visible sur le site.`),
  })

  return (
    <>
      <Seo title="ERP — Coiffeuses" />
      <PageHeader title="Coiffeuses" subtitle="Qui les clientes peuvent choisir sur le site. Une coiffeuse absente ou masquée n’apparaît pas à la réservation, et n’est jamais prise comme « première coiffeuse libre »." />
      {done && <Feedback kind="success">{done}</Feedback>}
      {toggle.isError && <Feedback kind="error">{firstError(toggle.error)}</Feedback>}
      {stylists.isError ? <QueryError message={apiErrorMessage(stylists.error)} onRetry={() => stylists.refetch()} />
        : stylists.isPending ? <Skeleton className="h-64 bg-erp-line" /> : (
          <>
            <Card>
              {rows.length === 0 ? <p className="text-sm text-erp-muted">Aucune coiffeuse. Une coiffeuse est créée avec « Nouvel employé » dans Contrats et RH.</p> : (<>
                {/* Téléphone : une carte par coiffeuse, tout visible sans défiler de côté (rapport QA du 20 décembre 2026) */}
                <ul className="flex flex-col divide-y divide-erp-line lg:hidden">
                  {rows.map((s) => (
                    <li key={s.id} className="flex flex-col gap-3 py-4">
                      <span className="flex items-center gap-2.5">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-gold" aria-hidden="true">{initials(s.display_name)}</span>
                        <span className="flex flex-col"><strong>{s.display_name}</strong><span className="text-xs text-erp-muted">{servicesText(s)}</span></span>
                      </span>
                      <StateCell stylist={s} />
                      <span className="flex flex-wrap items-center gap-3">
                        <VisibilitySwitch stylist={s} busy={toggle.isPending} onToggle={() => onToggle(s)} />
                        <Button variant="erpSubtle" size="sm" onClick={() => { setDone(null); setDeclaring(s) }}>Déclarer une absence<span className="sr-only"> pour {s.display_name}</span></Button>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="hidden lg:block">
                <Table head={['Coiffeuse', 'Prestations', 'État', 'Sur le site', '']} minWidth={820}>
                  {rows.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <span className="flex items-center gap-2.5">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-gold" aria-hidden="true">{initials(s.display_name)}</span>
                          <strong>{s.display_name}</strong>
                        </span>
                      </td>
                      <td className="text-sm">{servicesText(s)}</td>
                      <td><StateCell stylist={s} /></td>
                      <td><VisibilitySwitch stylist={s} busy={toggle.isPending} onToggle={() => onToggle(s)} /></td>
                      <td className="text-right"><Button variant="erpSubtle" size="sm" onClick={() => { setDone(null); setDeclaring(s) }}>Déclarer une absence<span className="sr-only"> pour {s.display_name}</span></Button></td>
                    </tr>
                  ))}
                </Table>
                </div>
              </>)}
            </Card>
            <div className="grid items-start gap-6 xl:grid-cols-2">
              {current && <AbsenceForm key={current.id} stylist={current} onClose={() => setDeclaring(null)} onSaved={setDone} />}
              {toHandle.length > 0 && <BookingsToHandle bookings={toHandle} onDone={setDone} />}
            </div>
          </>
        )}
    </>
  )
}

const servicesText = (s: StylistAdminRow) => s.services.length === s.services_total && s.services_total > 0 ? `Toutes les prestations (${s.services_total})`
  : s.services.length === 0 ? 'Aucune prestation' : `${s.services.slice(0, 3).join(', ')}${s.services.length > 3 ? '…' : ''} (${s.services.length})`

function VisibilitySwitch({ stylist: s, busy, onToggle }: { stylist: StylistAdminRow; busy: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={s.is_active} disabled={busy} aria-label={`${s.display_name} visible sur le site`} onClick={onToggle}
      className="flex min-h-11 items-center gap-2 text-sm font-semibold">
      <span className={cn('relative h-6 w-11 rounded-full transition-colors', s.is_active ? 'bg-ok-strong' : 'bg-erp-field')}>
        <span className={cn('absolute top-0.5 size-5 rounded-full bg-white transition-all', s.is_active ? 'left-[22px]' : 'left-0.5')} />
      </span>
      {s.is_active ? 'Visible' : 'Masquée'}
    </button>
  )
}

function StateCell({ stylist: s }: { stylist: StylistAdminRow }) {
  const remove = useRemoveAbsence()
  const [confirming, setConfirming] = useState(false)
  const next = s.absences[0]
  return (
    <div className="flex flex-col gap-1 text-sm">
      {next ? <Badge tone={s.absent_now ? 'warning' : 'info'} className="self-start">{absenceText(next)}</Badge> : <Badge tone={s.is_active ? 'success' : 'neutral'} className="self-start">{s.is_active ? 'Disponible' : 'Pas réservable'}</Badge>}
      {next && <span className="text-xs text-erp-muted">{next.reason ? REASON_LABEL[next.reason] : 'Absence'}{s.absent_now ? ' · masquée sur le site pendant l’absence' : ''}</span>}
      {!next && !s.is_active && <span className="text-xs text-erp-muted">Masquée : pas encore réservable par les clientes</span>}
      {s.absences.length > 1 && <span className="text-xs text-erp-muted">+ {s.absences.length - 1} autre{s.absences.length > 2 ? 's' : ''} absence{s.absences.length > 2 ? 's' : ''} prévue{s.absences.length > 2 ? 's' : ''}</span>}
      {next && !confirming && (
        <button type="button" onClick={() => setConfirming(true)} className="min-h-11 self-start text-sm font-semibold text-gold-text underline">
          Retirer cette absence<span className="sr-only"> de {s.display_name}</span>
        </button>
      )}
      {next && confirming && (
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-xs">Elle redevient réservable ces jours-là.</span>
          <Button variant="erpDark" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(next.id, { onSettled: () => setConfirming(false) })}>Oui, retirer<span className="sr-only"> l’absence de {s.display_name}</span></Button>
          <Button variant="erpSubtle" size="sm" onClick={() => setConfirming(false)}>Non</Button>
        </span>
      )}
    </div>
  )
}

function AbsenceForm({ stylist, onClose, onSaved }: { stylist: StylistAdminRow; onClose: () => void; onSaved: (m: string) => void }) {
  const add = useAddAbsence()
  const p = useId()
  const panel = useRef<HTMLElement>(null)
  useEffect(() => { panel.current?.focus() }, [])
  const [reason, setReason] = useState<AbsenceReason>('sick')
  const [from, setFrom] = useState(todayIso())
  const [to, setTo] = useState(todayIso())
  const [allDay, setAllDay] = useState(true)
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('12:00')
  const [error, setError] = useState<string | null>(null)
  const errorBox = useRef<HTMLDivElement>(null)
  // Le message d'erreur reçoit le focus (sinon il reste sur le bouton et l'erreur passe inaperçue)
  useEffect(() => { if (error) errorBox.current?.focus() }, [error])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (to < from) return setError('La date de fin est avant la date de début.')
    if (!allDay && end <= start) return setError('L’heure de fin est avant l’heure de début.')
    try {
      await add.mutateAsync({ stylistId: stylist.id, reason, from, to, all_day: allDay, ...(allDay ? {} : { start_time: start, end_time: end }) })
      onSaved(`Absence de ${stylist.display_name} enregistrée. Elle n’est plus proposée à la réservation ces jours-là.`)
      onClose()
    } catch (err) {
      setError(firstError(err))
    }
  }

  return (
    <section ref={panel} tabIndex={-1} aria-labelledby={`${p}-title`} className="outline-none">
      <Card title={`Déclarer une absence · ${stylist.display_name}`}>
        <span id={`${p}-title`} className="sr-only">Déclarer une absence pour {stylist.display_name}</span>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Motif</legend>
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => (
                <label key={r.value} className={cn('flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold-text',
                  reason === r.value ? 'border-ink bg-ink font-semibold text-white' : 'border-erp-line-strong bg-white')}>
                  <input type="radio" name={`${p}-reason`} value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="sr-only" />
                  {r.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <AdminField label="Du" htmlFor={`${p}-from`}><AdminInput id={`${p}-from`} type="date" value={from} min={todayIso()} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value) }} /></AdminField>
            <AdminField label="Au (inclus)" htmlFor={`${p}-to`}><AdminInput id={`${p}-to`} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></AdminField>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-5 accent-ink" />
            <span>Toute la journée</span>
          </label>
          {!allDay && (
            <div className="grid gap-3 sm:grid-cols-2">
              <AdminField label="De" htmlFor={`${p}-start`}><AdminInput id={`${p}-start`} type="time" step={900} value={start} onChange={(e) => setStart(e.target.value)} /></AdminField>
              <AdminField label="À" htmlFor={`${p}-end`}><AdminInput id={`${p}-end`} type="time" step={900} value={end} onChange={(e) => setEnd(e.target.value)} /></AdminField>
            </div>
          )}
          <p className="text-[13px] text-erp-muted">Le motif reste dans l’ERP : les clientes voient seulement que la coiffeuse n’est pas disponible ces jours-là. Elle revient toute seule dans la réservation après la date de fin.</p>
          {error && <div ref={errorBox} tabIndex={-1} className="outline-none"><Feedback kind="error">{error}</Feedback></div>}
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" variant="erpPrimary" size="sm" disabled={add.isPending}>{add.isPending ? 'Enregistrement…' : 'Enregistrer l’absence'}</Button>
            <Button type="button" variant="erpSubtle" size="sm" onClick={onClose}>Fermer</Button>
          </div>
        </form>
      </Card>
    </section>
  )
}

type ToHandle = StylistAdminRow['bookings_to_handle'][number] & { stylist: string }
// Le message de réussite remonte à la page : la liste disparaît quand le dernier rendez-vous est traité
function BookingsToHandle({ bookings, onDone }: { bookings: ToHandle[]; onDone: (m: string) => void }) {
  const reassign = useReassignBooking()
  const cancel = useCancelBookingForAbsence()
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null)
  const busy = reassign.isPending || cancel.isPending
  const error = reassign.error ?? cancel.error

  return (
    <Card title={`${bookings.length} rendez-vous pendant une absence`}>
      <p className="text-[13px] text-erp-muted">Ils ne sont pas annulés tout seuls. Pour chacun : le confier à une autre coiffeuse libre (la cliente reçoit le nom de sa nouvelle coiffeuse), ou l’annuler (elle est prévenue avec le motif « coiffeuse indisponible »). Le vrai motif n’est jamais envoyé.</p>
      {error && <Feedback kind="error">{firstError(error)}</Feedback>}
      <ul className="flex flex-col divide-y divide-erp-line">
        {bookings.map((b) => (
          <li key={b.reference} className="flex flex-col gap-2 py-3">
            <span className="text-sm"><strong className="first-letter:uppercase">{slotLabel(b.starts_at)}</strong> · {b.customer_name}<br /><span className="text-erp-muted">{b.service_name} · avec {b.stylist}</span></span>
            {confirmCancel === b.reference ? (
              <div className="flex flex-col gap-2 rounded-xl border border-bad-line bg-bad-tint p-3 text-sm">
                <span>La cliente recevra : « {CANCEL_REASON} »</span>
                <span className="flex flex-wrap gap-2">
                  <Button variant="danger" size="sm" disabled={busy} onClick={() => cancel.mutate({ reference: b.reference, reason: CANCEL_REASON }, { onSuccess: () => { setConfirmCancel(null); onDone(`Rendez-vous de ${b.customer_name} annulé, la cliente est prévenue.`) } })}>Annuler le rendez-vous</Button>
                  <Button variant="erpSubtle" size="sm" onClick={() => setConfirmCancel(null)}>Garder</Button>
                </span>
              </div>
            ) : (
              <span className="flex flex-wrap gap-2">
                {b.free_stylists.map((s) => (
                  <Button key={s.id} variant="erpDark" size="sm" disabled={busy}
                    onClick={() => reassign.mutate({ reference: b.reference, stylist_id: s.id }, { onSuccess: () => onDone(`Rendez-vous de ${b.customer_name} confié à ${s.name}, la cliente est prévenue.`) })}>
                    Confier à {s.name}
                  </Button>
                ))}
                {b.free_stylists.length === 0 && <span className="self-center text-xs text-erp-muted">Aucune autre coiffeuse libre à cette heure pour cette prestation.</span>}
                <Button variant="erpSubtle" size="sm" disabled={busy} onClick={() => { cancel.reset(); setConfirmCancel(b.reference) }}>Annuler<span className="sr-only"> le rendez-vous de {b.customer_name}</span></Button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}
