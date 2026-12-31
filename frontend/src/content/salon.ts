/**
 * COORDONNÉES DU SALON — affichées sur l'accueil (horaires, adresse, téléphone) et dans les données
 * pour Google (référencement local). Les factures et les SMS lisent les mêmes informations côté serveur
 * (commande « php artisan app:company »).
 */
export const salon = {
  name: 'Dabo Hair',
  address: 'Cité Almadies 2, ZAC Mbao (Extension Jaxaay)',
  city: 'Dakar',
  country: 'Sénégal',
  phoneDisplay: '77 602 62 00',
  phoneE164: '+221776026200', // format international, pour le lien « appeler »
} as const

/** Lien Google Maps vers l'adresse (ouvre l'application Plans sur téléphone) */
export const salonMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${salon.address}, ${salon.city}, ${salon.country}`)}`

/** Pied de page : WhatsApp (même numéro, format international sans « + »), e-mail et moyens de paiement */
export const salonContact = {
  whatsappHref: `https://wa.me/${salon.phoneE164.slice(1)}`,
  email: 'contact@dabohair.com',
  payments: ['Espèces', 'Wave', 'Orange Money', 'Free Money'],
} as const

type Hours = { day_of_week: number; is_closed: boolean; opens_at: string | null; closes_at: string | null; break_start?: string | null; break_end?: string | null }
/** « 09:00 » ou « 09:00:00 » → « 9 h » ; « 09:30 » → « 9 h 30 » */
const h = (t: string) => `${Number(t.slice(0, 2))} h${t.slice(3, 5) === '00' ? '' : ` ${t.slice(3, 5)}`}`

/**
 * Horaires en une ligne pour le pied de page, quand tous les jours sont pareils :
 * « Tous les jours, 9 h – 19 h », ou avec la pause de midi « Tous les jours, 9 h – 13 h et 14 h – 19 h ».
 * Sinon null : le pied de page renvoie vers la section Horaires de l'accueil, qui détaille chaque jour
 * (jamais une ligne fausse, QA du 31 décembre 2026).
 */
export function hoursSummary(hours: Hours[] | undefined): string | null {
  if (!hours || hours.length !== 7) return null
  const first = hours[0]
  if (!first || !first.opens_at || !first.closes_at) return null
  const key = (d: Hours) => [d.is_closed, d.opens_at, d.closes_at, d.break_start ?? null, d.break_end ?? null].join('|')
  if (first.is_closed || !hours.every((d) => key(d) === key(first))) return null
  const { opens_at: o, closes_at: c, break_start: bs, break_end: be } = first
  return bs && be ? `Tous les jours, ${h(o)} – ${h(bs)} et ${h(be)} – ${h(c)}` : `Tous les jours, ${h(o)} – ${h(c)}`
}
