/**
 * Mise en page de l'ERP : menu latéral (filtré selon les permissions) + zone de travail claire.
 * Le menu caché n'est qu'un CONFORT : chaque route de l'API revérifie la permission.
 *
 * Téléphone et tablette en hauteur (sous `lg`) : barre compacte + bouton « Menu » qui ouvre un
 * panneau (maquette « A · menu replié », validée le 21 décembre 2026). Voir MobileMenu.
 */
import { CalendarDays, LogOut, Menu, Store, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { Logo } from '@/components/common/Logo'
import { Skeleton } from '@/components/ui/skeleton'
import { useLogout, useMe } from '@/features/auth/hooks'
import { can, isStaff, ROLE_LABELS } from '@/features/auth/permissions'
import { cn } from '@/lib/utils'
import { ADMIN_MENU, type AdminMenu, counterText } from './adminMenu'
import { useAdminCounters } from './api'
import { ChangePasswordScreen } from './ChangePasswordScreen'
import type { AdminCounters } from '@/types/admin'
import type { User } from '@/types/api'

export function AdminLayout() {
  const { data: user, isPending } = useMe()
  const location = useLocation()
  const navigate = useNavigate()
  const logout = useLogout(() => navigate('/', { replace: true }))
  // Déconnexion en cours : quand `user` devient null, on va à l'ACCUEIL et non à « Connexion ».
  // Bug corrigé le 21 décembre 2026 (revue QA) : la redirection « pas connecté → Connexion » passait
  // avant navigate('/'), et la personne qui venait de se déconnecter retombait sur l'écran de connexion.
  const [leaving, setLeaving] = useState(false)
  // Pastilles du menu : seulement pour qui voit Commandes ou Planning, et une fois le mot de passe provisoire changé
  const wantsCounters = Boolean(user && isStaff(user) && !user.must_change_credentials && (can(user, 'orders.view') || can(user, 'bookings.view')))
  const counters = useAdminCounters(wantsCounters).data ?? {}
  const total = (counters.orders_to_process ?? 0) + (counters.bookings_to_confirm ?? 0)
  useTabTitleCount(wantsCounters ? total : 0)
  const signOut = () => {
    if (logout.isPending) return // double toucher : une seule requête
    setLeaving(true)
    logout.mutate(undefined, { onError: () => setLeaving(false) })
  }

  if (isPending) return <div className="erp-light min-h-screen bg-erp-bg p-8"><Skeleton className="h-64 bg-erp-line" /></div>
  if (!user) return <Navigate to={leaving ? '/' : `/connexion?redirect=${encodeURIComponent(location.pathname)}`} replace />
  if (!isStaff(user)) return <Forbidden />
  if (user.must_change_credentials) return <ChangePasswordScreen user={user} onLogout={signOut} />

  const menu = ADMIN_MENU.map((g) => ({ ...g, items: g.items.filter((i) => can(user, i.permission)) })).filter((g) => g.items.length)
  // Un coiffeur n'a pas accès au tableau de bord : il arrive directement sur le planning
  if (location.pathname === '/admin' && !can(user, 'orders.view')) return <Navigate to={menu[0]?.items[0]?.to ?? '/'} replace />

  // Écran large : menu latéral et contenu côte à côte. Sous `lg` : barre compacte collante + panneau.
  return (
    <div className="flex min-h-screen flex-col bg-erp-bg text-ink [color-scheme:light] lg:flex-row">
      <MobileMenu user={user} menu={menu} counters={counters} total={total} onLogout={signOut} loggingOut={logout.isPending} />
      <nav aria-label="Menu ERP" className="hidden w-64 shrink-0 flex-col gap-5 bg-ink p-4 text-ivory lg:flex lg:min-h-screen">
        <Brand />
        <MenuGroups menu={menu} counters={counters} />
        <FooterLinks onLogout={signOut} loggingOut={logout.isPending} />
      </nav>
      <div className="erp-light flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-erp-line bg-white px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2 text-sm text-erp-muted"><CalendarDays className="size-4" aria-hidden="true" />{new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</span>
          <span className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-semibold text-gold" aria-hidden="true">{user.first_name.charAt(0)}{user.last_name?.charAt(0)}</span>
            <span className="flex flex-col text-sm leading-tight"><strong>{user.first_name} {user.last_name}</strong><span className="text-xs text-erp-muted">{ROLE_LABELS[user.roles[0] ?? ''] ?? user.roles[0]}</span></span>
          </span>
        </header>
        <main className="flex flex-col gap-6 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function Forbidden() {
  return (
    <div className="erp-light flex min-h-screen flex-col items-center justify-center gap-4 bg-erp-bg p-6 text-center text-ink">
      <h1 className="font-display text-3xl font-semibold">Accès réservé au personnel</h1>
      <p className="text-erp-muted">Votre compte n’a pas accès à l’espace d’administration.</p>
      <Link to="/compte" className="rounded-full bg-gold px-6 py-3 font-semibold text-ink">Aller à mon compte</Link>
    </div>
  )
}

type Menu = AdminMenu

function Brand() {
  return (
    <Link to="/admin" title="Tableau de bord" className="flex items-center gap-3 px-1"><Logo variant="icon" /><span className="flex flex-col leading-tight"><span className="font-display text-lg text-gold">Dabo Hair</span><span className="text-xs tracking-[0.2em] text-muted uppercase">ERP</span></span></Link>
  )
}

/** `onNavigate` : appelé au toucher d'une rubrique, MÊME celle déjà ouverte (l'adresse ne change pas alors) */
function MenuGroups({ menu, counters, onNavigate }: { menu: Menu; counters: AdminCounters; onNavigate?: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      {menu.map((g) => (
        <div key={g.group} className="flex flex-col gap-1">
          <p className="px-3 pb-1 text-[11px] tracking-[0.16em] text-muted uppercase">{g.group}</p>
          {g.items.map(({ to, label, Icon, end, counter, counterLabel, counterView }) => {
            const badge = counter ? counterText(counters[counter]) : null
            // Du travail en attente : la rubrique s'ouvre directement sur la liste à traiter
            const href = badge && counterView ? `${to}?vue=${counterView}` : to
            return (
              // Nom lu par le lecteur d'écran donné en entier (« Commandes, 4 à traiter ») : le nombre seul ne dirait pas ce qu'il compte
              <NavLink key={to} to={href} end={end} onClick={onNavigate} aria-label={badge ? `${label}, ${counters[counter!]} ${counterLabel}` : undefined} className={({ isActive }) => cn('flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-sm font-medium whitespace-nowrap', isActive ? 'bg-gold text-ink' : 'text-mist hover:bg-ink-soft')}>
                {({ isActive }) => (
                  <>
                    <Icon className="size-[18px]" aria-hidden="true" />
                    {label}
                    {badge && (
                      <span data-testid={`pastille-${counter}`} aria-hidden="true" className={cn('ml-auto grid h-[22px] min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold tabular-nums', isActive ? 'bg-ink text-gold' : 'bg-gold text-ink')}>
                        {badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function FooterLinks({ onLogout, onNavigate, loggingOut = false }: { onLogout: () => void; onNavigate?: () => void; loggingOut?: boolean }) {
  return (
    <div className="mt-auto flex flex-col gap-1 border-t border-ink-line pt-4">
      <Link to="/" onClick={onNavigate} className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-sm text-mist hover:bg-ink-soft"><Store className="size-[18px]" aria-hidden="true" />Voir le site</Link>
      <button type="button" onClick={onLogout} disabled={loggingOut} className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-left text-sm text-mist hover:bg-ink-soft disabled:opacity-60">
        <LogOut className="size-[18px]" aria-hidden="true" />Se déconnecter
      </button>
    </div>
  )
}

/** Largeur à partir de laquelle le menu latéral s'affiche (`lg` de Tailwind : 64rem = 1024 px) */
const DESKTOP_QUERY = '(min-width: 64rem)'

/**
 * Menu du téléphone : un `<dialog>` NATIF ouvert avec `showModal()`. Le navigateur fournit alors,
 * sans code à nous : le focus enfermé dans le panneau, la touche Échap, le reste de la page
 * rendu inerte (ni clic ni lecteur d'écran derrière) et le retour du focus sur « Menu » à la fermeture.
 * Il reste à notre charge : fermer au changement de page, au clic sur le fond, au passage en écran
 * large, et bloquer le défilement de la page derrière (avec un nettoyage, comme un `finally`).
 */
function MobileMenu({ user, menu, counters, total, onLogout, loggingOut }: { user: User; menu: Menu; counters: AdminCounters; total: number; onLogout: () => void; loggingOut: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  // `key` change à CHAQUE entrée d'historique, même si seuls les filtres (?status=…) diffèrent
  const { key: historyEntry } = useLocation()
  const openedAt = useRef(0)
  const close = () => setOpen(false)

  // Ouvrir / fermer le vrai <dialog> quand l'état change
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) { d.showModal(); openedAt.current = performance.now() }
    if (!open && d.open) d.close()
  }, [open])

  // Clic (ou doigt) sur le fond sombre : la cible est le <dialog> lui-même, le panneau étant un enfant.
  // Simple confort pour la souris et le tactile : au clavier, Échap et « Fermer » font la même chose.
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    // Un double toucher sur « Menu » ferait tomber le 2e toucher sur le fond : on l'ignore pendant 500 ms
    const onBackdrop = (e: MouseEvent) => { if (e.target === d && performance.now() - openedAt.current > 500) setOpen(false) }
    d.addEventListener('click', onBackdrop)
    return () => d.removeEventListener('click', onBackdrop)
  }, [])

  // Filet de sécurité : toute nouvelle page (lien interne, bouton « retour »…) referme le panneau
  useEffect(() => { setOpen(false) }, [historyEntry])

  // Pendant l'ouverture : la page derrière ne défile pas ; passage en écran large = on referme.
  useEffect(() => {
    if (!open) return
    const html = document.documentElement
    const previous = html.style.overflow
    html.style.overflow = 'hidden'
    const wide = window.matchMedia?.(DESKTOP_QUERY)
    const onWide = (e: MediaQueryListEvent) => { if (e.matches) setOpen(false) }
    wide?.addEventListener('change', onWide)
    return () => {
      // Toujours exécuté (fermeture, départ de la page, déconnexion) : rien ne reste bloqué
      html.style.overflow = previous
      wide?.removeEventListener('change', onWide)
    }
  }, [open])

  return (
    <>
      {/* <div> et non <header> : l'en-tête du contenu est déjà le repère « banner » (un seul par page) */}
      <div className="sticky top-0 z-30 flex h-15 items-center justify-between bg-ink pr-3 pl-4 text-ivory lg:hidden">
        <Brand />
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} aria-controls="menu-erp-telephone"
          aria-label={counterText(total) ? `Menu, ${total} élément${total > 1 ? 's' : ''} à traiter` : undefined}
          className="relative flex min-h-11 items-center gap-2 rounded-xl border border-ink-edge px-3.5 text-sm font-semibold">
          <Menu className="size-5" aria-hidden="true" />Menu
          {/* Le total sur le bouton : on sait qu'il y a du travail sans ouvrir le menu */}
          {counterText(total) && (
            <span data-testid="pastille-menu" aria-hidden="true" className="absolute -top-2 -right-2 grid h-[22px] min-w-[22px] place-items-center rounded-full border-2 border-ink bg-gold px-1 text-xs font-bold text-ink tabular-nums">
              {counterText(total)}
            </span>
          )}
        </button>
      </div>
      <dialog
        ref={dialog}
        id="menu-erp-telephone"
        aria-label="Menu"
        // Échap ou fermeture par le navigateur : on garde l'état React d'accord avec le <dialog>
        onClose={() => setOpen(false)}
        className="fixed inset-y-0 right-auto left-0 m-0 h-dvh max-h-none w-[min(316px,85vw)] max-w-none bg-ink p-0 text-ivory backdrop:bg-ink/55 lg:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-15 shrink-0 items-center justify-between gap-2 border-b border-ink-line pr-3 pl-4">
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold text-sm font-bold text-ink" aria-hidden="true">{user.first_name.charAt(0)}{user.last_name?.charAt(0)}</span>
              <span className="flex min-w-0 flex-col text-sm leading-tight"><strong className="truncate">{user.first_name} {user.last_name}</strong><span className="text-xs text-muted">{ROLE_LABELS[user.roles[0] ?? ''] ?? user.roles[0]}</span></span>
            </span>
            <button type="button" onClick={() => setOpen(false)} className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-ink-edge px-3 text-sm font-semibold">
              <X className="size-5" aria-hidden="true" />Fermer
            </button>
          </div>
          {/* Le même repère « navigation » que sur ordinateur : lecteurs d'écran et tests le retrouvent */}
          <nav aria-label="Menu ERP" className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto overscroll-contain px-2 py-3">
              <MenuGroups menu={menu} counters={counters} onNavigate={close} />
            </div>
            <div className="shrink-0 px-2 pb-3">
              <FooterLinks onLogout={onLogout} onNavigate={close} loggingOut={loggingOut} />
            </div>
          </nav>
        </div>
      </dialog>
    </>
  )
}

const TITLE_COUNT = /^\(\d+\+?\)\s*/
/**
 * « (6) Commandes — Dabo Hair » dans l'onglet du navigateur : le travail en attente se voit même depuis un autre onglet.
 * Chaque page de l'ERP pose son propre titre (<Seo>) ; on ajoute le nombre devant, on le remet si la page change
 * son titre ensuite, et on le retire en quittant l'ERP (nettoyage, comme un `finally`).
 */
function useTabTitleCount(total: number) {
  useEffect(() => {
    const text = counterText(total)
    const apply = () => {
      const base = document.title.replace(TITLE_COUNT, '')
      const wanted = text ? `(${text}) ${base}`.trim() : base
      if (document.title !== wanted) document.title = wanted // pas de boucle : on n'écrit que si le titre diffère
    }
    apply()
    // Une page peut poser son titre APRÈS nous (détail d'une commande chargé plus tard) : on surveille <head>
    // et on remet le nombre devant (bug relevé par la revue QA du 28 décembre 2026).
    const observer = new MutationObserver(apply)
    observer.observe(document.head, { childList: true, subtree: true, characterData: true })
    return () => { observer.disconnect(); document.title = document.title.replace(TITLE_COUNT, '') }
  }, [total])
}
