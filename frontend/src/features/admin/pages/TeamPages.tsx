/** Clients, équipe et rôles, journal d'audit (EF-ERP-05, 07 à 09) */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { Seo } from '@/components/common/Seo'
import { QueryError } from '@/components/common/States'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe } from '@/features/auth/hooks'
import { ROLE_LABELS, useCan } from '@/features/auth/permissions'
import { formatPrice } from '@/lib/format'
import { apiErrorMessage } from '@/lib/http'
import type { AdminCustomer, StaffRole } from '@/types/admin'
import { useAdjustLoyalty, useAdminCustomers, useAudit, useRecordMarketingConsent, useCreateStaff, useRoles, useStaff, useUpdateStaff } from '../api'
import { AdminField, AdminInput, AdminSelect, Card, dateTime, Feedback, PageHeader, Table } from '../components/ui'
import { firstError } from './OrdersPages'

export function CustomersPage() {
  const [params, setParams] = useSearchParams()
  const filters = { search: params.get('search') ?? undefined, type: params.get('type') ?? undefined, page: Number(params.get('page') ?? 1), marketing: params.get('marketing') ?? undefined }
  const customers = useAdminCustomers(filters)
  const consent = useRecordMarketingConsent()
  const canConsent = useCan('customers.consent')
  const [confirming, setConfirming] = useState<AdminCustomer | null>(null)
  const panel = useRef<HTMLElement>(null)
  // Le panneau s'ouvre en haut de la page : on y amène le focus (clavier, lecteur d'écran), une seule fois à l'ouverture
  useEffect(() => { if (confirming) panel.current?.focus() }, [confirming])
  const amounts = customers.data?.meta.can_see_amounts ?? false
  // Carte de fidélité : colonne pour le personnel qui voit l'identité ; correction réservée à la propriétaire
  const loyaltyShown = customers.data?.data.some((c) => c.loyalty) ?? false
  const canAdjust = customers.data?.meta.can_adjust_loyalty ?? false
  const [adjusting, setAdjusting] = useState<AdminCustomer | null>(null)
  const [search, setSearch] = useState(filters.search ?? '')
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next)
  }

  return (
    <>
      <Seo title="ERP — Clients" />
      <PageHeader title="Clients" subtitle={amounts ? 'Inscrits et invités. « Dépensé » = commandes payées + prestations terminées (valeur vie client).' : 'Inscrits et invités.'} />
      <div role="group" aria-label="Filtrer les clients" className="flex flex-wrap gap-2">
        {[{ value: '', label: 'Toutes' }, { value: '1', label: `Acceptent les offres (${customers.data?.meta.marketing_total ?? '…'})` }].map((t) => (
          <button key={t.value} type="button" aria-pressed={(filters.marketing ?? '') === t.value} onClick={() => update('marketing', t.value)}
            className={(filters.marketing ?? '') === t.value ? 'min-h-10 rounded-full bg-ink px-4 text-sm font-semibold text-white' : 'min-h-10 rounded-full border border-erp-line-strong bg-white px-4 text-sm font-semibold'}>
            {t.label}
          </button>
        ))}
      </div>
      {consent.isError && <Feedback kind="error">{firstError(consent.error)}</Feedback>}
      {confirming && (
        <section aria-labelledby="consent-title" tabIndex={-1} ref={panel} className="flex max-w-2xl flex-col gap-2 rounded-2xl border border-warn-line bg-warn-tint p-4 text-sm outline-none">
          <h2 id="consent-title" className="font-semibold">Noter l’accord de {confirming.name}, donné au salon</h2>
          <p className="text-erp-muted">À cocher seulement si la cliente a dit oui, aujourd’hui, devant vous. Votre nom et la date sont enregistrés.</p>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="erpPrimary" size="sm" disabled={consent.isPending} onClick={() => consent.mutate(confirming.id, { onSuccess: () => setConfirming(null) })}>Elle accepte les offres par e-mail</Button>
            <Button variant="erpSubtle" size="sm" onClick={() => setConfirming(null)}>Annuler</Button>
          </div>
        </section>
      )}
      {adjusting && <LoyaltyAdjustDialog customer={adjusting} onClose={() => setAdjusting(null)} />}
      <Card>
        <form role="search" className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); update('search', search.trim()) }}>
          <div className="min-w-56 flex-1"><AdminField label="Rechercher (nom, téléphone, email)" htmlFor="c-search"><AdminInput id="c-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></AdminField></div>
          <AdminField label="Type" htmlFor="c-type">
            <AdminSelect id="c-type" value={filters.type ?? ''} onChange={(e) => update('type', e.target.value)}>
              <option value="">Tous</option><option value="individual">Particuliers</option><option value="reseller">Revendeurs</option>
            </AdminSelect>
          </AdminField>
          <Button type="submit" variant="erpPrimary" size="sm">Rechercher</Button>
        </form>
        {customers.isError ? <QueryError message={apiErrorMessage(customers.error)} onRetry={() => customers.refetch()} />
          : customers.isPending ? <Skeleton className="h-60 bg-erp-line" /> : (
            <Table head={['Client', 'Contact', 'Compte', 'Offres par e-mail', ...(loyaltyShown ? ['Fidélité'] : []), 'Commandes', 'RDV', ...(amounts ? ['Dépensé'] : []), 'Depuis']} minWidth={900}>
              {customers.data.data.map((c) => (
                <tr key={c.id}>
                  <td className="font-semibold">{c.name}{c.type === 'reseller' && <> <Badge tone="info">Revendeur</Badge></>}</td>
                  <td>{c.phone}{c.email && <><br /><span className="text-xs text-erp-muted">{c.email}</span></>}</td>
                  <td>{c.has_account ? 'Inscrit' : 'Invité'}</td>
                  <td><MarketingCell customer={c} onAsk={canConsent ? () => setConfirming(c) : undefined} /></td>
                  {loyaltyShown && <td><LoyaltyCell customer={c} onAdjust={canAdjust ? () => setAdjusting(c) : undefined} /></td>}
                  <td>{c.orders_count}</td>
                  <td>{c.bookings_count}</td>
                  {amounts && <td className="font-semibold whitespace-nowrap">{c.total_spent === null ? '—' : formatPrice(c.total_spent)}</td>}
                  <td>{c.since ?? '—'}</td>
                </tr>
              ))}
            </Table>
          )}
      </Card>
    </>
  )
}

/** Fidélité : « 2 / 3 », « Offert à utiliser » (3 tampons), « Offert réservé », ou — ; lien « Corriger » pour la propriétaire */
function LoyaltyCell({ customer: c, onAdjust }: { customer: AdminCustomer; onAdjust?: () => void }) {
  const l = c.loyalty
  if (!l) return <>—</>
  return (
    <div className="flex flex-col items-start gap-1">
      {l.reward_booking ? <Badge tone="success" className="whitespace-nowrap">Offert réservé</Badge>
        : l.reward_available ? <Badge tone="gold" className="whitespace-nowrap">Offert à utiliser</Badge>
        : l.stamps > 0 ? <span className="font-semibold whitespace-nowrap">{l.stamps} / {l.goal}</span>
        : <span className="text-erp-muted">—</span>}
      {onAdjust && <button type="button" data-loyalty-adjust={c.id} onClick={onAdjust} className="min-h-11 text-xs font-semibold text-gold-text underline underline-offset-4">Corriger<span className="sr-only"> la carte de {c.name}</span></button>}
    </div>
  )
}

/** Correction d'une carte (maquette validée le 31 décembre 2026) : +1 ou −1 tampon, motif obligatoire, inscrit au journal d'audit */
function LoyaltyAdjustDialog({ customer, onClose }: { customer: AdminCustomer; onClose: () => void }) {
  const adjust = useAdjustLoyalty()
  const [delta, setDelta] = useState<1 | -1>(1)
  const [reason, setReason] = useState('')
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  // À la fermeture, le focus revient sur le lien « Corriger » de la cliente (clavier, lecteur d'écran)
  const close = () => {
    onClose()
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-loyalty-adjust="${customer.id}"]`)?.focus())
  }
  // Échap ferme le panneau (écouté sur la page : le focus peut être dans le champ du motif)
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    adjust.mutate({ customerId: customer.id, delta, reason: reason.trim() }, { onSuccess: close })
  }
  return (
    <section ref={ref} tabIndex={-1} aria-labelledby="loyalty-adjust-title" className="flex max-w-2xl flex-col gap-3 rounded-2xl border border-erp-line-strong bg-white p-4 text-sm outline-none">
      <h2 id="loyalty-adjust-title" className="font-semibold">Corriger la carte de fidélité de {customer.name}</h2>
      <p className="text-erp-muted">Carte actuelle : {customer.loyalty?.stamps ?? 0} / {customer.loyalty?.goal ?? 3}. La correction, votre nom et le motif sont inscrits au journal d’audit.</p>
      {adjust.isError && <Feedback kind="error">{firstError(adjust.error)}</Feedback>}
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-1 font-semibold">Correction</legend>
          {([[1, 'Ajouter 1 tampon'], [-1, 'Retirer 1 tampon']] as const).map(([d, label]) => (
            <label key={d} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-erp-line-strong px-4 has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold-text has-[:focus-visible]:ring-offset-2">
              <input type="radio" name="loyalty-delta" className="sr-only" checked={delta === d} onChange={() => setDelta(d)} />{label}
            </label>
          ))}
        </fieldset>
        <AdminField label="Motif (obligatoire)" htmlFor="loyalty-reason">
          <AdminInput id="loyalty-reason" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} maxLength={255} placeholder="Ex. : resserrage du 18 décembre oublié" />
        </AdminField>
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" variant="erpPrimary" size="sm" disabled={adjust.isPending || reason.trim().length < 5}>Enregistrer la correction</Button>
          <Button type="button" variant="erpSubtle" size="sm" onClick={close}>Annuler</Button>
        </div>
      </form>
    </section>
  )
}

const CONSENT_SOURCE: Record<string, string> = { register: 'inscription', order: 'commande', booking: 'réservation', salon: 'au salon', account: 'espace client', email_link: 'par e-mail' }
const shortDay = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

/** Accord aux offres : état + preuve (où, quand, qui à la caisse) ; « Noter son accord donné au salon » */
function MarketingCell({ customer: c, onAsk }: { customer: AdminCustomer; onAsk?: () => void }) {
  const m = c.marketing
  const where = m.source ? (m.source === 'salon' && m.by ? `au salon (${m.by.split(' ')[0]})` : CONSENT_SOURCE[m.source] ?? m.source) : null
  return (
    <span className="flex flex-col gap-1">
      <span>{m.status === 'yes' ? <Badge tone="success">Accepte</Badge> : m.status === 'withdrawn' ? <Badge tone="danger">Retiré</Badge> : <Badge tone="neutral">Non</Badge>}</span>
      {where && m.status !== 'no' && <span className="text-xs text-erp-muted">{where}{m.at ? `, ${shortDay(m.at)}` : ''}</span>}
      {m.status !== 'yes' && onAsk && (c.email
        ? <button type="button" onClick={onAsk} className="relative min-h-11 self-start text-left text-xs font-semibold text-gold-text underline">Noter son accord donné au salon<span className="sr-only"> : {c.name}</span></button>
        : <span className="text-xs text-erp-muted">Pas d’e-mail : pas d’offres possibles</span>)}
    </span>
  )
}

const STAFF_ROLES: StaffRole[] = ['super_admin', 'manager', 'cashier', 'stock_keeper', 'stylist']

export function TeamPage() {
  const staff = useStaff()
  const roles = useRoles()
  const create = useCreateStaff()
  const update = useUpdateStaff()
  const { data: me } = useMe()
  const empty = { first_name: '', last_name: '', email: '', phone: '', role: 'cashier' as StaffRole, password: '' }
  const [form, setForm] = useState(empty)
  const [created, setCreated] = useState<string | null>(null)
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setCreated(null)
    create.mutate({ ...form, phone: form.phone.replace(/\s/g, '') || null }, { onSuccess: () => { setCreated(`Compte créé pour ${form.first_name}. Communiquez-lui son mot de passe de vive voix.`); setForm(empty) } })
  }

  return (
    <>
      <Seo title="ERP — Équipe" />
      <PageHeader title="Équipe et rôles" subtitle="Le code vérifie des permissions, jamais des noms de rôle : un rôle n’est qu’un ensemble de permissions." />
      {update.isError && <Feedback kind="error">{firstError(update.error)}</Feedback>}
      <Card title="Membres du personnel">
        {staff.isError ? <QueryError message={apiErrorMessage(staff.error)} onRetry={() => staff.refetch()} />
          : staff.isPending ? <Skeleton className="h-40 bg-erp-line" /> : (
            <Table head={['Nom', 'Email', 'Rôle', 'Actif', 'Dernière connexion']} minWidth={720}>
              {staff.data.map((u) => (
                <tr key={u.id}>
                  <td className="font-semibold">{u.first_name} {u.last_name}{u.id === me?.id && <span className="text-xs text-erp-muted"> (vous)</span>}</td>
                  <td>{u.email}</td>
                  <td>
                    <label className="sr-only" htmlFor={`role-${u.id}`}>Rôle de {u.first_name}</label>
                    <AdminSelect id={`role-${u.id}`} className="min-h-9" value={u.role ?? ''} disabled={update.isPending} onChange={(e) => update.mutate({ id: u.id, role: e.target.value as StaffRole })}>
                      {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </AdminSelect>
                  </td>
                  <td><input type="checkbox" aria-label={`Compte de ${u.first_name} actif`} className="size-[18px] accent-ink" checked={u.is_active} disabled={update.isPending} onChange={(e) => update.mutate({ id: u.id, is_active: e.target.checked })} /></td>
                  <td>{dateTime(u.last_login_at)}</td>
                </tr>
              ))}
            </Table>
          )}
      </Card>

      <Card title="Ajouter un membre du personnel">
        <form onSubmit={submit} className="grid gap-3 md:grid-cols-3">
          <AdminField label="Prénom" htmlFor="s-first"><AdminInput id="s-first" value={form.first_name} onChange={set('first_name')} required /></AdminField>
          <AdminField label="Nom" htmlFor="s-last"><AdminInput id="s-last" value={form.last_name} onChange={set('last_name')} required /></AdminField>
          <AdminField label="Email" htmlFor="s-email"><AdminInput id="s-email" type="email" value={form.email} onChange={set('email')} required /></AdminField>
          <AdminField label="Téléphone mobile (facultatif)" htmlFor="s-phone"><AdminInput id="s-phone" type="tel" value={form.phone} onChange={set('phone')} /></AdminField>
          <AdminField label="Rôle" htmlFor="s-role">
            <AdminSelect id="s-role" value={form.role} onChange={set('role')}>{STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</AdminSelect>
          </AdminField>
          <AdminField label="Mot de passe initial (10 caractères, lettres et chiffres)" htmlFor="s-password"><AdminInput id="s-password" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} required minLength={10} /></AdminField>
          <div className="flex flex-col gap-3 md:col-span-3">
            {create.isError && <Feedback kind="error">{firstError(create.error)}</Feedback>}
            {created && <Feedback kind="success">{created}</Feedback>}
            <Button type="submit" variant="erpPrimary" className="w-fit" disabled={create.isPending}>Créer le compte</Button>
          </div>
        </form>
      </Card>

      <Card title="Ce que chaque rôle peut faire">
        {roles.data && (
          <Table head={['Rôle', 'Permissions']} minWidth={560}>
            {roles.data.map((r) => (
              <tr key={r.name}><td className="font-semibold whitespace-nowrap">{ROLE_LABELS[r.name]}</td><td className="text-xs leading-relaxed text-erp-strong">{r.permissions.join(' · ') || '—'}</td></tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  )
}

const LOGS: Record<string, string> = { products: 'Produits', orders: 'Commandes', bookings: 'Réservations', stock: 'Stock', production: 'Fabrication', users: 'Équipe' }

const EVENTS: Record<string, string> = { created: 'Création', updated: 'Modification', deleted: 'Suppression', adjusted: 'Mouvement de stock', role_changed: 'Changement de rôle' }

export function AuditPage() {
  const [log, setLog] = useState('')
  const [page, setPage] = useState(1)
  const audit = useAudit({ log: log || undefined, page })

  /** « price : 3000 → 3500 » à partir des valeurs avant / après enregistrées par activitylog */
  const describe = (changes: unknown) => {
    if (!changes || Array.isArray(changes)) return '—'
    const c = changes as { old?: Record<string, unknown>; attributes?: Record<string, unknown> }
    if (c.attributes) return Object.entries(c.attributes).map(([k, v]) => `${k} : ${c.old?.[k] !== undefined ? `${String(c.old[k])} → ` : ''}${String(v)}`).join(' · ')
    return Object.entries(changes as Record<string, unknown>).map(([k, v]) => `${k} : ${String(v)}`).join(' · ')
  }

  return (
    <>
      <Seo title="ERP — Journal d’audit" />
      <PageHeader title="Journal d’audit" subtitle="Qui a modifié quoi, quand, avec les valeurs avant et après (RG-SEC-01)." />
      <Card>
        <div className="w-60">
          <AdminField label="Domaine" htmlFor="a-log">
            <AdminSelect id="a-log" value={log} onChange={(e) => { setLog(e.target.value); setPage(1) }}>
              <option value="">Tous</option>{Object.entries(LOGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </AdminSelect>
          </AdminField>
        </div>
        {audit.isError ? <QueryError message={apiErrorMessage(audit.error)} onRetry={() => audit.refetch()} />
          : audit.isPending ? <Skeleton className="h-60 bg-erp-line" /> : (
            <Table head={['Date', 'Auteur', 'Domaine', 'Action', 'Objet', 'Modifications']} minWidth={860}>
              {audit.data.data.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap">{dateTime(a.created_at)}</td>
                  <td className="font-semibold">{a.causer}</td>
                  <td>{LOGS[a.log ?? ''] ?? a.log}</td>
                  <td>{EVENTS[a.event ?? ''] ?? a.event ?? a.description}</td>
                  <td>{a.subject_label ?? a.subject}{a.subject_label && <span className="block text-xs text-erp-subtle">{a.subject}</span>}</td>
                  <td className="text-xs">{describe(a.changes)}</td>
                </tr>
              ))}
            </Table>
          )}
        {audit.data && audit.data.meta.last_page > 1 && (
          <nav aria-label="Pagination" className="flex items-center justify-end gap-3 text-sm">
            <Button variant="erpSubtle" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</Button>
            Page {audit.data.meta.current_page} / {audit.data.meta.last_page}
            <Button variant="erpSubtle" size="sm" disabled={page >= audit.data.meta.last_page} onClick={() => setPage(page + 1)}>Suivant</Button>
          </nav>
        )}
      </Card>
    </>
  )
}
