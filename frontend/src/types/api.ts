/**
 * CONTRAT DE L'API (version 1).
 *
 * Ces types décrivent exactement le JSON que l'API Laravel renverra (API Resources, étape 6).
 * Ils sont écrits AVANT le backend : c'est l'approche « contrat d'abord ».
 * Le frontend et le backend se mettent d'accord sur la forme des données, puis chacun avance.
 *
 * Convention (ADR-012) : les clés JSON sont en snake_case, comme les colonnes MySQL et la
 * convention Laravel. Aucune couche de traduction = moins de bugs.
 * Montants : entiers en XOF. Dates : chaînes ISO 8601.
 */

export type Money = number

export interface Paginated<T> {
  data: T[]
  meta: { current_page: number; last_page: number; per_page: number; total: number }
}

// ---------- Catalogue ----------
export interface CategoryRef {
  id: number
  name: string
  slug: string
}

export interface Category extends CategoryRef {
  parent_id: number | null
  product_count: number
}

export interface HairType {
  name: string
  slug: string
}

/** Le stock exact n'est jamais exposé au public : seulement un statut (et un indice si faible) */
export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock'

export interface ProductSummary {
  id: number
  slug: string
  sku: string
  name: string
  brand: { name: string; slug: string } | null
  unit_size: string | null
  price: Money
  compare_at_price: Money | null
  stock_status: StockStatus
  stock_left: number | null // renseigné seulement si low_stock ("Plus que 4 en stock")
  is_featured: boolean
  category: CategoryRef
  image_url: string | null
  is_bundle?: boolean // gamme : plusieurs soins vendus ensemble
  quiz_answer?: string | null // réponse du questionnaire qui propose cette gamme (choisie dans l'ERP)
  bundle_contents?: string[] | null // gamme : ce qu'il y a dedans (menu « Gammes » de l'en-tête)
  short_description?: string | null
  member_price?: Money | null // prix réservé aux clientes connectées (lancement du 15 décembre)
  member_offer?: MemberOffer | null
  promotion?: ProductPromotion | null // promotion en cours (le prix initial « price » ne change pas)
}

/** Promotion en cours sur un produit ; applies : vaut-elle pour CETTE visiteuse (« membres » : il faut un compte) */
export interface ProductPromotion {
  percent: number
  price: Money
  ends_on: string
  audience: 'all' | 'members'
  applies: boolean
}

/**
 * Prix membre, vu par la visiteuse : eligible (connectée, y a droit), sign_in (pas connectée),
 * already_used (déjà acheté à ce prix : un par compte), sold_out (les places sont parties), none (pas d'offre)
 */
export type MemberOfferStatus = 'eligible' | 'sign_in' | 'already_used' | 'sold_out' | 'none'
export interface MemberOffer {
  limit: number
  remaining: number
  status: MemberOfferStatus
}

export interface ProductVariant {
  slug: string
  unit_size: string | null
  price: Money
  stock_status: StockStatus
  is_current: boolean
}

export interface ProductDetail extends ProductSummary {
  short_description: string | null
  description: string | null
  hair_types: HairType[]
  images: { url: string; alt: string }[]
  variants: ProductVariant[] // autres contenances (products.variant_of_id)
  bundle_items?: { name: string; slug: string; quantity: number }[] // contenu d'une gamme
  /** « Mieux en routine » : LA gamme en vente qui contient ce produit (25 novembre 2026) */
  in_bundle?: { id: number; slug: string; name: string; unit_size: string | null; price: Money; member_price: Money | null; separate_price: Money; saving: Money; contents: string[] } | null
}

export type ProductSort = 'newest' | 'price_asc' | 'price_desc' | 'name'

export interface ProductFilters {
  category?: string
  hair_type?: string
  min_price?: number
  max_price?: number
  in_stock?: boolean
  featured?: boolean
  search?: string
  sort?: ProductSort
  page?: number
}

// ---------- Salon ----------
export interface Service {
  id: number
  slug: string
  name: string
  category: string
  description: string | null
  duration_minutes: number
  price: Money
  loyalty_eligible?: boolean // donne un tampon sur la carte de fidélité (31 décembre 2026)
  resserrage_reminder?: boolean // un rappel de resserrage existe pour cette prestation (délai fixé par Awa)
  /** Délai conseillé et resserrage proposé (27 novembre 2026) ; null pour une prestation sans resserrage */
  resserrage?: { after_days: number; delay_label: string; slug: string; name: string; price: Money; duration_minutes: number } | null
}

export interface Stylist {
  id: number
  display_name: string
  service_ids: number[]
}

export interface BusinessHour {
  day_of_week: number // 1 = lundi … 7 = dimanche
  is_closed: boolean
  opens_at: string | null // "09:00"
  closes_at: string | null
  break_start: string | null
  break_end: string | null
}

export interface Slot {
  time: string // "10:30"
  available: boolean
}

export interface DayAvailability {
  date: string // "2026-11-14"
  is_open: boolean
  closed_reason: string | null
  slots: Slot[]
}

export interface BookingRequest {
  service_id: number
  stylist_id: number | null // null = « peu importe »
  date: string
  time: string
  customer: { first_name: string; last_name: string; phone: string; email: string | null }
  notes: string | null
  consent: boolean
  marketing_consent?: boolean // offres par e-mail : case facultative (28 novembre 2026)
}

export interface BookingConfirmation {
  reference: string
  status: 'pending'
  service_name: string
  stylist_name: string
  starts_at: string
  ends_at: string
  price: Money
}

// ---------- Authentification (Sanctum, cookie de session HttpOnly — ADR-003) ----------
export interface User {
  id: number
  first_name: string
  last_name: string | null // facultatifs depuis l'inscription rapide
  email: string | null
  phone: string | null
  must_change_credentials?: boolean // mot de passe provisoire (nouvel employé) : à changer avant d'entrer dans l'ERP
  roles: string[] // 'customer', 'manager'…
  permissions: string[] // sert à AFFICHER les menus de l'ERP ; chaque route de l'API revérifie (sécurité)
}

export interface LoginRequest {
  email: string // e-mail OU téléphone
  password: string
  remember: boolean
}

/** Inscription rapide (18 novembre 2026) : prénom, téléphone, mot de passe ; nom et e-mail facultatifs */
export interface RegisterRequest {
  first_name: string
  last_name?: string | null
  email?: string | null
  phone: string
  password: string
  password_confirmation: string
  consent: boolean
  marketing_consent?: boolean // offres par e-mail : case facultative (28 novembre 2026)
}

// ---------- Commandes ----------
export type OrderStatus = 'pending' | 'confirmed' | 'preparing' | 'ready' | 'shipped' | 'delivered' | 'cancelled'
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded'
export type FulfillmentMethod = 'pickup' | 'delivery' | 'pickup_point' // pickup_point : boutique partenaire (étape 14)

/** Point de retrait partenaire, dans une région (étape 14) */
export interface PickupPointPublic {
  id: number
  name: string
  regions: string[]
  city: string
  address: string
  opening_hours: string | null
}

export interface DeliveryZone {
  id: number
  name: string
  fee: Money
  delay_label?: string | null // délai annoncé (« 24 h », « Le jour même »), réglé dans l'ERP
}

export interface ShippingAddress {
  city: string
  district: string | null
  address_line: string
  landmark: string | null // point de repère, très utile pour le livreur
}

/** Ce que le navigateur envoie : des IDENTIFIANTS et des quantités, JAMAIS de prix (RG-COM-04) */
export interface CheckoutRequest {
  items: { product_id: number; quantity: number }[]
  fulfillment_method: FulfillmentMethod
  delivery_zone_id: number | null
  pickup_point_id?: number | null
  customer: { first_name: string; last_name: string; phone: string; email: string | null }
  shipping_address: ShippingAddress | null
  notes: string | null
  consent: boolean
  marketing_consent?: boolean // offres par e-mail : case facultative (28 novembre 2026)
}

/** Erreur 409 de stock : quels produits posent problème et combien il en reste */
export interface StockConflict {
  message: string
  items: { product_id: number; name: string; requested: number; available: number }[]
}

export interface OrderLine {
  product_slug: string | null
  product_name: string
  unit_price: Money // prix FIGÉ au moment de la commande
  quantity: number
  line_total: Money
}

export interface OrderSummary {
  reference: string
  status: OrderStatus
  payment_status: PaymentStatus
  fulfillment_method: FulfillmentMethod
  total: Money
  items_count: number
  placed_at: string
}

export interface OrderDetail extends OrderSummary {
  items: OrderLine[]
  subtotal: Money
  discount_total: Money
  shipping_fee: Money
  delivery_zone: string | null
  shipping_address: ShippingAddress | null
  pickup_point: { name: string; address: string; city: string; opening_hours: string | null } | null
  pickup_code: string | null // code de retrait, affiché quand la commande est prête
  invoice_available: boolean // facture PDF disponible une fois la commande payée (RG-FAC-01)
  can_cancel: boolean // le client peut annuler tant que la commande est « en attente » (RG-COM-05)
}

// ---------- Réservations du client ----------
export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show'

export interface CustomerBooking {
  reference: string
  status: BookingStatus
  service_name: string
  stylist_name: string
  starts_at: string
  duration_minutes: number
  price: Money
  loyalty_discount?: Money // resserrage offert par la carte de fidélité : prix normal (0 = payant)
  can_cancel: boolean // jusqu'à 24 h avant (RG-RES-04)
  cancelled_by: 'customer' | 'staff' | 'system' | null
  cancellation_reason: string | null // motif donné par le salon (étape 13)
  /** Date conseillée du resserrage (twists, hors rendez-vous annulé ou manqué) */
  resserrage?: { advised_on: string; delay_label: string; slug: string; name: string; price: Money; duration_minutes: number } | null
}

// ---------- Carte de fidélité (docs/16_FIDELITE.md, 31 décembre 2026) ----------
export interface LoyaltyStatus {
  stamps: number
  goal: number // 3 : le 4e resserrage est offert
  reward_available: boolean // 3 tampons et aucun resserrage offert déjà réservé
  reward_booking: string | null // référence du rendez-vous sur lequel le salon a appliqué l'offert
  expires_on: string | null // AAAA-MM-JJ : 12 mois après le dernier tampon
}
export interface LoyaltyCardData extends LoyaltyStatus {
  history: { date: string; kind: 'earned' | 'redeemed' | 'expired' | 'adjust_add' | 'adjust_remove'; delta: number; service_name: string | null }[]
}

// ---------- Étape 13 : avis clients et enquête de satisfaction ----------
export interface PublicReview {
  id: number
  author: string // « Aïssatou D. » : jamais le nom complet
  kind: 'booking' | 'order'
  subject_label: string
  rating: number // 1 à 5
  comment: string | null
  reply: string | null // réponse publique du salon
  date: string // AAAA-MM-JJ
}

export interface ReviewsSummary {
  average: number | null // moyenne de TOUTES les réponses, publiées ou non
  answered_count: number
  published_count: number
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>
}

export interface ReviewsResponse {
  data: PublicReview[]
  summary: ReviewsSummary
  meta: { current_page: number; last_page: number; total: number }
}

export interface SurveyInfo {
  kind: 'booking' | 'order'
  subject_label: string
  first_name: string | null
  state: 'open' | 'answered' | 'expired'
}

export interface SurveyAnswer {
  rating: number
  nps: number | null
  comment: string | null
  publish_consent: boolean
}

// ---------- Notifications du profil (rappels de resserrage, messages du salon) ----------
export interface AccountNotification {
  id: string
  kind: 'resserrage' | 'message'
  title: string
  text: string
  url: string | null
  read: boolean
  created_at: string
  // Rappel de resserrage seulement
  booking_reference?: string
  twist?: string
  done_on?: string
  advised_on?: string
  resserrage?: { slug: string; name: string; price: Money; duration_minutes: number }
}

// ---------- Les messages que je reçois (28 novembre 2026) ----------
export interface Preferences {
  resserrage_reminders: boolean
  marketing_email: boolean
  marketing_text: string
  last_change: { granted: boolean; source: 'register' | 'order' | 'booking' | 'salon' | 'account' | 'email_link'; at: string | null } | null
}
