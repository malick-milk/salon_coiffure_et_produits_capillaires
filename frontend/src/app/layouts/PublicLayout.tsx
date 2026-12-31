import { Bell, CalendarDays, Clock, House, LayoutDashboard, Mail, MapPin, Phone, Search, ShoppingBag, Store, User } from 'lucide-react'
import { useEffect } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router'
import { Logo } from '@/components/common/Logo'
import { Button } from '@/components/ui/button'
import { hoursSummary, salon, salonContact, salonMapsUrl } from '@/content/salon'
import { useMyNotifications } from '@/features/account/hooks'
import { useMe } from '@/features/auth/hooks'
import { useBusinessHours } from '@/features/booking/hooks'
import { isStaff } from '@/features/auth/permissions'
import { useCart, useCartCount } from '@/features/cart/store'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/boutique', label: 'Boutique' },
  { to: '/#prestations', label: 'Prestations' },
  { to: '/reserver', label: 'Réserver' },
  { to: '/#salon', label: 'Le salon' },
]

/** Mise en page de la vitrine : bandeau, en-tête, contenu de la page, pied de page, navigation mobile */
export function PublicLayout() {
  const cartCount = useCartCount()
  const { data: user, isSuccess } = useMe()
  // Le panier (enregistré dans le navigateur) doit appartenir à la personne connectée : vérifié à chaque chargement
  useEffect(() => {
    if (isSuccess) useCart.getState().syncOwner(user?.id ?? null)
  }, [isSuccess, user?.id])

  return (
    <div className="flex min-h-screen flex-col">
      {/* Lien d'évitement : au clavier, Tab puis Entrée saute directement au contenu */}
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-gold focus:px-4 focus:py-2 focus:text-ink">
        Aller au contenu
      </a>

      <aside aria-label="Nos services" className="bg-gold px-4 py-2 text-center text-xs font-medium text-ink sm:text-sm">
        Retrait gratuit en boutique · Livraison à Dakar et environs · Paiement à la réception
      </aside>

      <header className="sticky top-0 z-40 border-b border-ink-line bg-ink/95 px-4 backdrop-blur sm:px-6">
        <div className="mx-auto flex min-h-[72px] max-w-7xl items-center justify-between gap-4">
          <Link to="/" aria-label="Dabo Hair, accueil">
            <Logo className="h-14" />
          </Link>

          <nav aria-label="Navigation principale" className="hidden items-center gap-8 text-[15px] font-medium md:flex">
            {/* « Gammes » : un simple lien vers la page des gammes (le panneau déroulant était encombrant, 27 novembre 2026) */}
            <NavLink to="/gammes" className={({ isActive }) => cn('py-2 font-semibold hover:text-gold', isActive && 'border-b-2 border-gold text-gold')}>Gammes</NavLink>
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => cn('py-2 hover:text-gold', isActive && !item.to.includes('#') && 'text-gold')}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1">
            <NavLink to="/gammes" className={({ isActive }) => cn('flex min-h-11 items-center rounded-full px-3.5 text-sm font-bold md:hidden', isActive ? 'bg-gold text-ink' : 'border border-gold text-gold')}>Gammes</NavLink>
            <Link to="/boutique" aria-label="Rechercher un produit" className="hidden size-11 items-center justify-center rounded-full hover:bg-ink-soft sm:flex">
              <Search className="size-[22px]" aria-hidden="true" />
            </Link>
            {user && isStaff(user) && (
              <Link to="/admin" className="flex min-h-11 items-center gap-2 rounded-full border border-gold/40 px-3 text-sm font-semibold text-gold hover:bg-ink-soft">
                <LayoutDashboard className="size-[18px]" aria-hidden="true" />ERP
              </Link>
            )}
            {user && <NotificationsBell />}
            <Link
              to={user ? '/compte' : '/connexion'}
              aria-label={user ? `${user.first_name}, mon compte` : 'Se connecter'}
              className="hidden min-h-11 items-center gap-2 rounded-full px-2.5 hover:bg-ink-soft sm:flex"
            >
              <User className="size-[22px]" aria-hidden="true" />
              {user && <span className="text-sm font-medium">{user.first_name}</span>}
            </Link>
            <Link to="/panier" aria-label={`Panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`} className="relative flex size-11 items-center justify-center rounded-full hover:bg-ink-soft">
              <ShoppingBag className="size-[22px]" aria-hidden="true" />
              {cartCount > 0 && (
                <span className="absolute top-1 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[11px] font-bold text-ink">
                  {cartCount}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>

      <main id="contenu" className="flex-1 pb-20 md:pb-0">
        <Outlet />
      </main>

      <Footer />

      {/* Barre du bas, accessible au pouce, uniquement sur mobile */}
      <nav aria-label="Navigation mobile" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-ink-line bg-ink-soft px-1 pt-1.5 pb-2.5 md:hidden">
        {[
          { to: '/', label: 'Accueil', Icon: House, end: true },
          { to: '/boutique', label: 'Boutique', Icon: Store, end: false },
          { to: '/reserver', label: 'Réserver', Icon: CalendarDays, end: false },
          { to: '/panier', label: 'Panier', Icon: ShoppingBag, end: false },
          { to: user ? '/compte' : '/connexion', label: user ? 'Compte' : 'Connexion', Icon: User, end: false },
        ].map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => cn('flex min-h-[52px] flex-col items-center justify-center gap-1 text-[11px]', isActive && 'text-gold')}>
            <Icon className="size-[22px]" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>

      <ScrollRestoration />
    </div>
  )
}

/**
 * Pied de page (maquette validée le 31 décembre 2026) : bandeau de contact, colonnes de liens, « Nous trouver »,
 * moyens de paiement, informations légales. Même largeur encadrée que le hero (1 152 px au plus).
 */
function Footer() {
  const hours = hoursSummary(useBusinessHours().data)
  return (
    <footer className="border-t border-ink-line px-4 pt-12 pb-28 sm:px-6 md:pb-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-9 text-[15px]">
        <section aria-labelledby="footer-question" className="flex flex-wrap items-center justify-between gap-5 rounded-3xl border border-ink-line bg-[#161616] p-5 sm:p-7">
          <div className="flex max-w-xl flex-col gap-1">
            <h2 id="footer-question" className="font-display text-2xl font-semibold text-ivory">Une question avant de réserver ?</h2>
            <p className="text-muted">Awa vous répond par téléphone ou WhatsApp{hours ? `, ${hours.charAt(0).toLowerCase()}${hours.slice(1)}` : ', aux horaires du salon'}.</p>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
            <Button asChild><Link to="/reserver">Réserver une prestation</Link></Button>
            <Button asChild variant="outline"><a href={salonContact.whatsappHref} target="_blank" rel="noopener noreferrer">Écrire sur WhatsApp<span className="sr-only"> (nouvel onglet)</span></a></Button>
          </div>
        </section>

        <div className="grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-[1.3fr_1fr_1fr_1.4fr] lg:gap-8">
          <div className="col-span-2 flex flex-col gap-3 lg:col-span-1">
            <Logo className="self-start" />
            {/* La devise de Dabo Hair, comme sur les étiquettes des produits (25 novembre 2026) */}
            <p className="flex flex-col gap-0.5">
              <span className="font-display text-xl text-ivory">Vos cheveux à l’état pur</span>
              <span lang="en" className="text-sm text-muted italic">Your hair in the pure state.</span>
            </p>
            <p className="max-w-72 leading-relaxed text-muted">Salon de twists sur cheveux naturels et soins capillaires fabriqués à Dakar.</p>
          </div>
          <FooterNav title="Boutique" links={[['Tous les produits', '/boutique'], ['Gammes', '/gammes'], ['Sérums', '/boutique?category=serums'], ['Hydratants et crèmes', '/boutique?category=hydratants-et-cremes'], ['Soins traitants', '/boutique?category=soins-traitants']]} />
          <FooterNav title="Salon" links={[['Prestations', '/#prestations'], ['Réserver', '/reserver'], ['Carte de fidélité', '/compte'], ['Mon compte', '/compte/profil']]} />
          <div className="col-span-2 flex flex-col gap-3 lg:col-span-1">
            <h2 className="text-[13px] font-semibold tracking-[0.14em] text-gold uppercase">Nous trouver</h2>
            {/* Chaque ligne est entièrement cliquable, icône comprise : cible d'au moins 44 px au doigt (QA du 31/12/2026) */}
            <address className="flex flex-col not-italic">
              <a href={salonMapsUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2.5 py-1 hover:text-gold"><MapPin className="size-[18px] shrink-0 text-gold" aria-hidden="true" /><span>{salon.address}, {salon.city}<span className="sr-only"> (Google Maps, nouvel onglet)</span></span></a>
              <p className="flex min-h-11 flex-wrap items-center gap-x-2.5"><a href={`tel:${salon.phoneE164}`} className="flex min-h-11 items-center gap-2.5 hover:text-gold"><Phone className="size-[18px] shrink-0 text-gold" aria-hidden="true" />{salon.phoneDisplay}</a><span className="text-muted">appel ou WhatsApp</span></p>
              {hours
                ? <p className="flex min-h-11 items-center gap-2.5"><Clock className="size-[18px] shrink-0 text-gold" aria-hidden="true" />{hours}</p>
                : <Link to="/#salon" className="flex min-h-11 items-center gap-2.5 hover:text-gold"><Clock className="size-[18px] shrink-0 text-gold" aria-hidden="true" />Voir les horaires du salon</Link>}
              <a href={`mailto:${salonContact.email}`} className="flex min-h-11 items-center gap-2.5 break-all hover:text-gold"><Mail className="size-[18px] shrink-0 text-gold" aria-hidden="true" />{salonContact.email}</a>
            </address>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <p className="mr-1 text-[13px] text-[#a3a3a3]">Paiement à la livraison ou au salon :</p>
          <ul aria-label="Moyens de paiement" className="flex flex-wrap gap-2">
            {salonContact.payments.map((m) => <li key={m} className="rounded-full border border-ink-edge px-3 py-1.5 text-[13px] text-[#e6e1d6]">{m}</li>)}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ink-line pt-6 text-[13px] text-[#a3a3a3]">
          <span>© {new Date().getFullYear()} Dabo Hair · Fabriqué à Dakar</span>
          <nav aria-label="Informations légales" className="flex flex-wrap gap-x-4">
            <Link to="/mentions-legales" className="inline-flex min-h-11 items-center hover:text-gold">Mentions légales</Link>
            <Link to="/confidentialite" className="inline-flex min-h-11 items-center hover:text-gold">Confidentialité</Link>
            <Link to="/conditions-de-vente" className="inline-flex min-h-11 items-center hover:text-gold">Conditions de vente</Link>
          </nav>
        </div>
      </div>
    </footer>
  )
}

function FooterNav({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <nav aria-label={title} className="flex flex-col items-start">
      <h2 className="mb-1 text-[13px] font-semibold tracking-[0.14em] text-gold uppercase">{title}</h2>
      {links.map(([label, to]) => (
        <Link key={to} to={to} className="inline-flex min-h-11 items-center hover:text-gold">
          {label}
        </Link>
      ))}
    </nav>
  )
}

/** Cloche des notifications (rappels de resserrage, messages du salon) : pastille = nombre de non lues */
function NotificationsBell() {
  const unread = useMyNotifications().data?.meta.unread ?? 0
  return (
    <Link
      to="/compte/notifications"
      aria-label={unread ? `Notifications, ${unread} non lue${unread > 1 ? 's' : ''}` : 'Notifications'}
      className="relative flex size-11 items-center justify-center rounded-full hover:bg-ink-soft"
    >
      <Bell className="size-[22px]" aria-hidden="true" />
      {unread > 0 && (
        <span className="absolute top-1 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[11px] font-bold text-ink">{unread}</span>
      )}
    </Link>
  )
}

