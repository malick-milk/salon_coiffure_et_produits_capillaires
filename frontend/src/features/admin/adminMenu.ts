/**
 * Rubriques du menu de l'ERP, groupées, chacune protégée par une permission.
 * (Fichier à part : un fichier de composants qui exporte aussi des données gêne le rechargement à chaud.)
 */
import { BadgePercent, BarChart3, Bike, CalendarDays, ClipboardList, Factory, FileSignature, LayoutDashboard, MapPin, MessageSquareHeart, Package, Scissors, ScrollText, Truck, Users, UsersRound, type LucideIcon } from 'lucide-react'

export type MenuItem = { to: string; label: string; Icon: LucideIcon; permission: string; end?: boolean }

export const ADMIN_MENU: { group: string; items: MenuItem[] }[] = [
  {
    group: 'Pilotage',
    items: [
      { to: '/admin', label: 'Tableau de bord', Icon: LayoutDashboard, permission: 'orders.view', end: true }, // analyste : orders.view, sans identité des clientes
      { to: '/admin/analyses', label: 'Analyses', Icon: BarChart3, permission: 'analytics.view' },
    ],
  },
  {
    group: 'Activité',
    items: [
      { to: '/admin/commandes', label: 'Commandes', Icon: ClipboardList, permission: 'orders.view' },
      { to: '/admin/planning', label: 'Planning', Icon: CalendarDays, permission: 'bookings.view' },
      { to: '/admin/clients', label: 'Clients', Icon: UsersRound, permission: 'customers.view' },
      { to: '/admin/points-de-retrait', label: 'Points de retrait', Icon: MapPin, permission: 'partners.manage' },
      { to: '/admin/avis', label: 'Avis clients', Icon: MessageSquareHeart, permission: 'reviews.manage' },
    ],
  },
  {
    group: 'Catalogue',
    items: [
      { to: '/admin/produits', label: 'Produits et stock', Icon: Package, permission: 'products.view' },
      { to: '/admin/promotions', label: 'Promotions', Icon: BadgePercent, permission: 'products.view' },
      { to: '/admin/fabrication', label: 'Fabrication', Icon: Factory, permission: 'stock.view' },
      { to: '/admin/receptions', label: 'Réceptions d’achat', Icon: Truck, permission: 'stock.view' },
      { to: '/admin/livraison', label: 'Livraison', Icon: Bike, permission: 'products.view' },
    ],
  },
  {
    group: 'Administration',
    items: [
      { to: '/admin/equipe', label: 'Équipe et rôles', Icon: Users, permission: 'users.manage' },
      { to: '/admin/coiffeuses', label: 'Coiffeuses', Icon: Scissors, permission: 'stylists.manage' },
      { to: '/admin/contrats', label: 'Contrats et RH', Icon: FileSignature, permission: 'hr.manage' },
      { to: '/admin/audit', label: 'Journal d’audit', Icon: ScrollText, permission: 'audit.view' },
    ],
  },
]

export type AdminMenu = typeof ADMIN_MENU
