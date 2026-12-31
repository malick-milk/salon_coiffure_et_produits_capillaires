/**
 * CONTRAT DE L'API D'ADMINISTRATION (/api/v1/admin/*), produit par les contrôleurs Laravel
 * de app/Http/Controllers/Api/V1/Admin. Montants en XOF (entiers), coûts unitaires décimaux.
 */
import type { BookingStatus, FulfillmentMethod, Money, OrderDetail, OrderStatus, PaymentStatus } from './api'

export interface PageMeta {
  current_page: number
  last_page: number
  per_page: number
  total: number
}

/** Pastilles du menu (GET /admin/counters) : une clé ABSENTE veut dire « pas votre rubrique », pas zéro */
export interface AdminCounters {
  orders_to_process?: number
  bookings_to_confirm?: number
}

export interface Dashboard {
  date: string
  revenue_today: Money | null // null si l'utilisateur n'a pas la permission analytics.view
  revenue_month: Money | null
  revenue_prev_month_same_period: Money | null
  orders_today: number
  orders_to_process: number
  bookings_today: number
  bookings_to_confirm: number
  new_customers_month: number
  agenda: { reference: string; time: string; service_name: string; customer_name: string; stylist_name: string; status: BookingStatus }[]
  stock_alerts: { id: number; name: string; stock: number; threshold: number }[]
  top_products: { name: string; units: number; revenue: Money | null; margin: Money | null }[]
  recent_orders: { reference: string; customer_name: string; channel: string; fulfillment_method: FulfillmentMethod; status: OrderStatus; payment_status: PaymentStatus; total: Money }[]
}

export interface AdminOrderRow {
  reference: string
  customer_name: string
  customer_phone: string | null // null pour l’analyste (identité des clientes masquée)
  customer_type: 'individual' | 'reseller'
  channel: 'online' | 'store'
  fulfillment_method: FulfillmentMethod
  status: OrderStatus
  payment_status: PaymentStatus
  items_count: number
  total: Money
  placed_at: string
}

export type PaymentMethod = 'cash' | 'wave' | 'orange_money' | 'free_money' | 'card' | 'bank_transfer'

export interface AdminOrderDetail extends OrderDetail {
  customer: { name: string; phone: string | null; email: string | null; type: 'individual' | 'reseller' }
  channel: 'online' | 'store'
  customer_notes: string | null
  cancellation_reason: string | null
  picked_up_at?: string | null // étape 14 : remise confirmée par le partenaire
  payments: { method: PaymentMethod; amount: Money; paid_at: string | null; provider_reference: string | null }[]
  invoice_number: string | null
  allowed_transitions: OrderStatus[] // la machine à états du serveur dit quels boutons afficher
}

export interface AdminBooking {
  reference: string
  status: BookingStatus
  service_name: string
  stylist_id: number
  stylist_name: string
  customer_name: string
  customer_phone: string | null // null pour l’analyste (identité des clientes masquée)
  starts_at: string
  duration_minutes: number
  price: Money
  customer_notes: string | null
  allowed_transitions: BookingStatus[]
  loyalty_discount?: Money // resserrage offert appliqué par la caisse : prix normal (0 = payant)
  /** Carte de fidélité de la cliente ; null pour l'analyste (loi 2008-12) */
  loyalty?: { eligible: boolean; stamps: number; goal: number; reward_available: boolean } | null
}

export type ProductOrigin = 'made' | 'resold' // fabriqué par Dabo Hair, ou acheté et revendu

export interface AdminProductImage {
  id: number
  url: string
  alt: string | null
  is_primary: boolean
}

export interface AdminProduct {
  id: number
  sku: string
  origin: ProductOrigin
  brand_id: number | null
  category_id: number
  images: AdminProductImage[]
  name: string
  unit_size: string | null
  slug: string
  category: string
  brand: string | null
  price: Money
  compare_at_price: Money | null
  cost_price: number | null // coût de revient unitaire (décimal) ; null = pas encore calculé
  margin_rate: number | null
  stock_quantity: number
  low_stock_threshold: number
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock'
  stock_entries_locked: boolean
  is_bundle?: boolean // gamme : stock = gammes complètes formables avec le stock des soins
  quiz_answer?: string | null
  member_price?: Money | null
  member_price_limit?: number | null
  is_active: boolean
  is_featured: boolean
  short_description: string | null
  description: string | null
}

export interface StockMovementRow {
  type: string
  quantity: number
  stock_after: number
  reason: string | null
  reference: string | null
  created_at: string | null
}

export type CostCategory = 'ingredients' | 'packaging' | 'labels' | 'labor' | 'other'

export interface ProductionBatch {
  id: number
  batch_number: string
  product_id: number
  product_name: string
  quantity_produced: number
  total_cost: Money | null
  unit_cost: number | null
  produced_on: string
  expires_on: string | null
  days_before_expiry: number | null
  costs: { category: CostCategory; label: string; amount: Money }[]
  potential_revenue: Money
  potential_margin: Money | null
}

export interface AdminCustomer {
  id: number
  name: string
  phone: string
  email: string | null
  type: 'individual' | 'reseller'
  has_account: boolean
  orders_count: number
  bookings_count: number
  total_spent: Money | null // null pour la caisse (montants réservés à la gérante, 28 novembre 2026)
  since: string | null
  marketing: { status: 'yes' | 'no' | 'withdrawn'; source: string | null; at: string | null; by: string | null }
  /** Carte de fidélité (31 décembre 2026) ; null pour l'analyste */
  loyalty?: { stamps: number; goal: number; reward_available: boolean; reward_booking: string | null } | null
}

export type CustomersPage = { data: AdminCustomer[]; meta: PageMeta & { marketing_total: number; can_see_amounts: boolean; can_adjust_loyalty?: boolean } }

export type StaffRole = 'super_admin' | 'manager' | 'cashier' | 'stylist' | 'stock_keeper'

export interface StaffUser {
  id: number
  first_name: string
  last_name: string
  email: string
  phone: string | null
  role: StaffRole | null
  is_active: boolean
  last_login_at: string | null
}

export interface RoleWithPermissions {
  name: StaffRole
  permissions: string[]
}

export interface AuditEntry {
  id: number
  log: string | null
  event: string | null
  description: string
  subject: string | null
  /** Libellé lisible (nom du produit, référence…), null si l'objet a été supprimé */
  subject_label: string | null
  causer: string
  changes: { old?: Record<string, unknown>; attributes?: Record<string, unknown>; [key: string]: unknown } | []
  created_at: string | null
}

// ---------- Étape 13 : avis clients et satisfaction ----------
export type ReviewStatus = 'none' | 'pending' | 'approved' | 'rejected'
export type SurveyFilter = 'to_moderate' | 'follow_up' | 'answered' | 'published'
export const REJECT_REASONS = ['insultes', 'données personnelles', 'publicité', 'hors sujet'] as const

export interface AdminSurvey {
  id: number
  kind: 'booking' | 'order'
  subject_label: string
  customer_name: string | null
  customer_phone: string | null
  public_author: string
  stylist_name: string | null
  sent_at: string
  answered_at: string | null
  rating: number | null
  nps: number | null
  comment: string | null
  publish_consent: boolean
  review_status: ReviewStatus
  reject_reason: string | null
  reply: string | null
  needs_follow_up: boolean
  follow_up_done_at: string | null
  follow_up_note: string | null
}

export interface SurveyGroupStat { label: string; answered: number; average: number; nps: number | null }

export interface SurveyStats {
  period: { from: string; to: string }
  sent: number
  answered: number
  response_rate: number | null
  average_rating: number | null
  nps: number | null // de −100 à +100
  nps_answers: number
  by_service: SurveyGroupStat[]
  orders: { answered: number; average: number | null } | null
  by_stylist: SurveyGroupStat[]
  by_month: (Omit<SurveyGroupStat, 'label'> & { month: string })[]
  counts: { to_moderate: number; follow_up: number }
}

// ---------- Étape 14 : points de retrait partenaires ----------
export interface AdminPickupPoint {
  id: number
  name: string
  owner_name: string
  phone: string
  email: string | null
  regions: string[]
  city: string
  address: string
  opening_hours: string | null
  commission_rate: number
  is_active: boolean
  notes: string | null
}

export type StatementPaymentState = 'paid' | 'due' | 'overdue'

export interface ConsignmentStatementRow {
  id: number
  number: string
  period: string // AAAA-MM
  sold_qty: number
  damaged_qty: number
  counter_sales_total: number
  online_sales_total: number
  sales_total: number
  commission_gross: number
  damaged_value: number
  commission_net: number
  amount_due: number
  due_date: string
  payment_state: StatementPaymentState
  paid_at: string | null
  payment_method: string | null
  declared_sold: number | null
  gap_note: string | null
}

export interface PickupPointRow extends AdminPickupPoint {
  stock_units: number
  stock_value: number
  orders_to_hand_over: number
  last_statement: ConsignmentStatementRow | null
  needs_investigation: boolean
}

export interface PickupPointsIndex {
  data: PickupPointRow[]
  summary: { active: number; regions_covered: string[]; regions: string[]; amount_to_collect: number; overdue: number; investigations: number }
}

export interface PickupPointDetail extends AdminPickupPoint {
  needs_investigation: boolean
  stock: { product_id: number; name: string; price: number; quantity: number }[]
  orders_to_hand_over: { reference: string; customer_name: string; total: number; placed_at: string }[]
  deliveries: { id: number; number: string; delivered_on: string; total_quantity: number; total_value: number }[]
  statements: ConsignmentStatementRow[]
}

export interface StatementPreviewLine {
  product_id: number
  product_name: string
  unit_price: number
  expected_qty: number
  counted_qty: number
  damaged_qty: number
  counter_sold_qty: number
  online_qty: number
  line_total: number
}

export interface StatementPreview {
  lines: StatementPreviewLine[]
  totals: {
    counter_sales_total: number; online_sales_total: number; sales_total: number; commission_rate: number
    commission_gross: number; damaged_value: number; commission_net: number; amount_due: number; sold_qty: number; damaged_qty: number
  }
}

// ---------- Nouveau produit et réceptions d'achat (16 novembre 2026) ----------
export interface BrandOption {
  id: number
  name: string
  is_house_brand: boolean
}

export interface CategoryOption {
  id: number
  name: string
}

/** Nouvelle gamme (24 novembre 2026) */
export interface NewBundle {
  name: string
  price: number
  member_price: number | null
  member_price_limit: number | null
  low_stock_threshold: number
  short_description: string | null
  description: string | null
  items: { product_id: number; quantity: number }[]
  quiz_answer?: string | null
  quiz_replace?: boolean
}

/** Une ligne du tableau « Le questionnaire aujourd'hui » (ERP) */
export interface QuizRow {
  answer: string
  label: string
  question: 'who' | 'goal'
  product: { id: number; name: string; is_active: boolean; in_stock: boolean } | null
  visible: boolean
}

export interface NewProduct {
  origin: ProductOrigin
  name: string
  brand_id: number
  category_id: number
  unit_size: string | null
  price: number
  purchase_price: number // prix d'achat (revendu) ou coût estimé (fabriqué) : coût de revient de départ
  low_stock_threshold: number
  short_description: string | null
  description: string | null
}

/** Ce que l'écran « Modifier un produit » peut envoyer (la référence et l'adresse n'en font jamais partie) */
export type ProductChanges = Partial<Pick<AdminProduct, 'origin' | 'name' | 'brand_id' | 'category_id' | 'unit_size' | 'price' | 'compare_at_price'
  | 'is_active' | 'is_featured' | 'low_stock_threshold' | 'short_description' | 'description'> & { cost_price: number; quiz_answer: string | null; quiz_replace: boolean }>

/** Une ligne de « Dernières modifications » (journal d'audit du produit) */
export interface ProductHistoryEntry {
  id: number
  event: string // created, updated, image_added, image_removed…
  causer: string
  created_at: string | null
  changes: { field: string; old: unknown; new: unknown }[]
}

export interface PurchaseReceipt {
  id: number
  product_id: number
  product_name: string
  brand: string | null
  supplier_name: string
  supplier_invoice: string | null
  received_on: string
  quantity: number
  unit_price: number
  extra_costs: number
  unit_cost: number
  total: number
  author: string | null
  notes: string | null
}

export interface NewPurchaseReceipt {
  product_id: number
  supplier_name: string
  supplier_invoice: string | null
  received_on: string
  quantity: number
  unit_price: number
  extra_costs: number | null
}


// ---------- Promotions en pourcentage (maquettes validées le 20 novembre 2026) ----------
export type PromotionStatus = 'current' | 'upcoming' | 'ended'
export type PromotionAudience = 'all' | 'members'

/** Par jour, sur une période : unités, chiffre d'affaires, marge, remise accordée */
export interface PromotionPeriod {
  units: number
  revenue: Money
  margin: Money
  margin_partial: boolean // des ventes sans coût connu : marge sous-estimée
  discount: Money
}

export interface PromotionComparison {
  before: PromotionPeriod
  during: PromotionPeriod | null // null tant que la promotion n'a pas commencé
  change: { units: number | null; revenue: number | null; margin: number | null } // en %
}

export interface AdminPromotion {
  id: number
  name: string
  percent: number
  audience: PromotionAudience
  status: PromotionStatus
  starts_on: string
  ends_on: string
  last_day: string
  stopped_at: string | null
  products: { id: number; name: string; price: Money; promo_price: Money; cost_price: number | null }[]
  min_margin_rate: number | null
  unknown_cost: boolean
  summary?: PromotionComparison & { units_sold: number }
}

export interface PromotionResults extends AdminPromotion {
  days_before: number
  days_during: number
  series: { date: string; units: number; during: boolean }[]
  totals: PromotionComparison & { units_sold: number }
  products: (AdminPromotion['products'][number] & PromotionComparison & { stock: number })[]
}

export interface PromotionInput {
  name: string
  percent?: number
  confirm_high_discount?: boolean
  starts_on?: string
  ends_on: string
  audience?: PromotionAudience
  product_ids?: number[]
}

// ---------- Tarifs de livraison (maquette validée le 21 novembre 2026) ----------
export interface AdminDeliveryZone {
  id: number
  name: string
  fee: Money
  delay_label: string | null
  is_active: boolean // « proposée sur le site »
  updated_at: string | null
  orders_30d?: number
}

export interface DeliveryOverview {
  zones: AdminDeliveryZone[]
  free_delivery_threshold: Money | null
  history: { id: number; event: string | null; causer: string; subject: string | null; changes: { old?: Record<string, unknown>; attributes?: Record<string, unknown> }; created_at: string | null }[]
}

// ---------------------------------------------------------------- Contrats et RH (26 novembre 2026)
export type ContractType = 'cdi' | 'cdd' | 'apprentissage' | 'stage' | 'prestataire'
export type PayMethod = 'cash' | 'wave' | 'orange_money' | 'free_money' | 'bank'
export type HrState = 'active' | 'trial' | 'ending' | 'unsigned' | 'overdue' | 'ended'
export type HrEndReason = 'converted' | 'end_of_term' | 'resigned' | 'dismissed' | 'trial' | 'other'
export interface HrAlert { kind: 'ending' | 'overdue' | 'trial' | 'unsigned'; level: 'warning' | 'danger'; title: string; text: string; date: string | null; employee_id?: number }
export interface HrRow { id: number; name: string; position: string; type: ContractType; starts_on: string; ends_on: string | null; base_salary: number | null; commission_rate: number; state: HrState }
export interface HrIndex { data: HrRow[]; ended: HrRow[]; alerts: HrAlert[]; payroll: { month: string; base_total: number; commissions: number } }
/** Le métier (« Nouvel employé », 20 décembre 2026) ; le poste du contrat reste un texte libre */
export type HrJob = 'hairdresser' | 'apprentice' | 'cashier' | 'stock_keeper' | 'delivery' | 'analyst' | 'other'
export interface HrEmployeeFields {
  first_name: string; last_name: string; job: HrJob | null; phone: string | null; birth_date: string | null; address: string | null
  id_number: string | null; ipres_number: string | null; css_number: string | null; user_id: number | null; stylist_id: number | null
}
export interface HrContractFields {
  type: ContractType; position: string; starts_on: string; ends_on: string | null; trial_ends_on: string | null; weekly_hours: number | null
  work_days: string | null; base_salary: number | null; commission_rate: number; pay_method: PayMethod | null; signed_on: string | null
}
export interface HrContract extends HrContractFields {
  id: number; renewal_count: number; ended_on: string | null; end_reason: HrEndReason | null; end_note: string | null
  alerts: HrAlert[]; commission: { month: string; linked: boolean; revenue: number; rate: number; commission: number }
  can_renew: boolean; renew_max: string | null; end_indemnity_estimate: number | null
}
export interface HrSheet {
  id: number
  employee: HrEmployeeFields & { name: string }
  contract: HrContract | null
  contracts: { id: number; type: ContractType; starts_on: string; ended_on: string | null; end_reason: HrEndReason | null }[]
  documents: { id: number; kind: 'contract' | 'id_card' | 'other'; name: string; size: number; created_at: string | null }[]
  leaves: { id: number; kind: 'paid' | 'maternity' | 'sick' | 'other'; starts_on: string; ends_on: string; days: number; note: string | null }[]
  leave_balance: { acquired: number; taken: number; per_month: number } | null
  history: { event: string; subject: 'employee' | 'contract'; changes: Record<string, unknown>; created_at: string | null; causer: string }[]
}
export interface HrOptions { users: { id: number; name: string }[]; stylists: { id: number; name: string }[] }
export type HrInput = HrEmployeeFields & HrContractFields
/** Compte ERP créé avec la fiche : mot de passe PROVISOIRE renvoyé une seule fois par le serveur */
export interface HrAccountInput { create_account: boolean; email: string | null; role: string | null }
export type HrCreateInput = HrInput & HrAccountInput

/** ERP « Coiffeuses » (20 décembre 2026). Le motif d'absence reste dans l'ERP, jamais sur le site */
export type AbsenceReason = 'sick' | 'leave' | 'training' | 'other'
export interface StylistAbsence { id: number; reason: AbsenceReason | null; all_day: boolean; from: string; to: string; start_time: string | null; end_time: string | null }
export interface AbsenceInput { reason: AbsenceReason; from: string; to: string; all_day: boolean; start_time?: string; end_time?: string }
export interface StylistAdminRow {
  id: number
  display_name: string
  is_active: boolean
  services: string[]
  services_total: number
  absent_now: boolean
  absences: StylistAbsence[]
  bookings_to_handle: { reference: string; starts_at: string; service_name: string; customer_name: string; status: string; free_stylists: { id: number; name: string }[] }[]
}
