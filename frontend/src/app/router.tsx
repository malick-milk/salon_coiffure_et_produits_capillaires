import { createBrowserRouter } from 'react-router'
import { PublicLayout } from './layouts/PublicLayout'
import { RouteError } from './RouteError'
import { HomePage } from '@/features/home/pages/HomePage'
import { GammesPage } from '@/features/catalog/pages/GammesPage'
import { CatalogPage } from '@/features/catalog/pages/CatalogPage'
import { ProductPage } from '@/features/catalog/pages/ProductPage'
import { CartPage } from '@/features/cart/pages/CartPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

/**
 * Table des routes. Les URLs sont en français et lisibles (bon pour le SEO, ADR-009).
 *
 * CHARGEMENT À LA DEMANDE (code splitting) : la page Réserver utilise zod et react-hook-form,
 * deux bibliothèques lourdes. Avec « lazy », leur code n'est téléchargé que lorsque le visiteur
 * ouvre cette page. L'accueil et le catalogue se chargent donc plus vite, surtout en 4G.
 * Les zones /compte et /admin suivent le même principe : un client ne télécharge jamais le code de l'ERP.
 */
const admin = () => import('@/features/admin/pages/AdminPages')
export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'boutique', element: <CatalogPage /> },
      { path: 'gammes', element: <GammesPage /> },
      { path: 'produits/:slug', element: <ProductPage /> },
      { path: 'panier', element: <CartPage /> },
      {
        path: 'reserver',
        lazy: async () => ({ Component: (await import('@/features/booking/pages/BookingPage')).BookingPage }),
        hydrateFallbackElement: <p className="p-10 text-center text-muted">Chargement…</p>,
      },
      { path: 'commande', lazy: async () => ({ Component: (await import('@/features/checkout/pages/CheckoutPage')).CheckoutPage }) },
      { path: 'connexion', lazy: async () => ({ Component: (await import('@/features/auth/pages/LoginPage')).LoginPage }) },
      { path: 'inscription', lazy: async () => ({ Component: (await import('@/features/auth/pages/RegisterPage')).RegisterPage }) },
      {
        path: 'compte',
        lazy: async () => ({ Component: (await import('@/features/account/AccountLayout')).AccountLayout }),
        children: [
          { index: true, lazy: async () => ({ Component: (await import('@/features/account/pages/AccountPages')).AccountOverviewPage }) },
          { path: 'commandes', lazy: async () => ({ Component: (await import('@/features/account/pages/AccountPages')).OrdersPage }) },
          { path: 'commandes/:reference', lazy: async () => ({ Component: (await import('@/features/account/pages/AccountPages')).OrderDetailPage }) },
          { path: 'reservations', lazy: async () => ({ Component: (await import('@/features/account/pages/AccountPages')).BookingsPage }) },
          { path: 'profil', lazy: async () => ({ Component: (await import('@/features/account/pages/AccountPages')).ProfilePage }) },
          { path: 'notifications', lazy: async () => ({ Component: (await import('@/features/account/pages/AccountPages')).NotificationsPage }) },
        ],
      },
      // Étape 13 : avis clients publics et enquête de satisfaction (lien reçu par SMS)
      { path: 'avis', lazy: async () => ({ Component: (await import('@/features/reviews/pages/ReviewsPage')).ReviewsPage }) },
      { path: 'avis/:token', lazy: async () => ({ Component: (await import('@/features/reviews/pages/SurveyPage')).SurveyPage }) },
      // Étape 14 : page du partenaire pour remettre une commande (lien reçu par SMS)
      // Lien « Ne plus recevoir les rappels de resserrage » des e-mails (URL signée)
      { path: 'rappels/desinscription/:customer', lazy: async () => ({ Component: (await import('@/features/account/pages/UnsubscribePage')).UnsubscribePage }) },
      { path: 'offres/desinscription/:customer', lazy: async () => { const { UnsubscribePage } = await import('@/features/account/pages/UnsubscribePage'); return { Component: () => <UnsubscribePage kind="offers" /> } } },
      { path: 'retrait/:token', lazy: async () => ({ Component: (await import('@/features/pickup/pages/HandoverPage')).HandoverPage }) },
      // Pages légales (25 novembre 2026)
      ...['mentions-legales', 'conditions-de-vente', 'confidentialite'].map((path) => ({
        path, lazy: async () => ({ Component: (await import('@/features/legal/LegalPage')).LegalPage }),
      })),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    // L'ERP est HORS du PublicLayout : il a son propre gabarit (menu latéral, thème clair).
    path: 'admin',
    errorElement: <RouteError />,
    lazy: async () => ({ Component: (await import('@/features/admin/AdminLayout')).AdminLayout }),
    hydrateFallbackElement: <p className="p-10 text-center">Chargement…</p>,
    children: [
      { index: true, lazy: async () => ({ Component: (await admin()).DashboardPage }) },
      // Fichier à part : Recharts (≈ 110 Ko compressés) n'est téléchargé que par le propriétaire, sur cette page
      { path: 'analyses', lazy: async () => ({ Component: (await import('@/features/admin/pages/AnalyticsPage')).AnalyticsPage }) },
      { path: 'commandes', lazy: async () => ({ Component: (await admin()).OrdersPage }) },
      { path: 'commandes/:reference', lazy: async () => ({ Component: (await admin()).OrderDetailPage }) },
      { path: 'planning', lazy: async () => ({ Component: (await admin()).PlanningPage }) },
      { path: 'clients', lazy: async () => ({ Component: (await admin()).CustomersPage }) },
      { path: 'produits', lazy: async () => ({ Component: (await admin()).ProductsPage }) },
      { path: 'produits/nouveau', lazy: async () => ({ Component: (await admin()).NewProductPage }) },
      { path: 'produits/nouvelle-gamme', lazy: async () => ({ Component: (await admin()).NewBundlePage }) },
      { path: 'produits/:id/modifier', lazy: async () => ({ Component: (await admin()).EditProductPage }) },
      { path: 'receptions', lazy: async () => ({ Component: (await admin()).PurchaseReceiptsPage }) },
      { path: 'livraison', lazy: async () => ({ Component: (await admin()).DeliveryPage }) },
      { path: 'promotions', lazy: async () => ({ Component: (await admin()).PromotionsPage }) },
      { path: 'promotions/nouvelle', lazy: async () => ({ Component: (await admin()).PromotionFormPage }) },
      { path: 'promotions/:id/modifier', lazy: async () => ({ Component: (await admin()).PromotionFormPage }) },
      { path: 'promotions/:id', lazy: async () => ({ Component: (await admin()).PromotionResultsPage }) },
      { path: 'fabrication', lazy: async () => ({ Component: (await admin()).ProductionPage }) },
      { path: 'equipe', lazy: async () => ({ Component: (await admin()).TeamPage }) },
      { path: 'audit', lazy: async () => ({ Component: (await admin()).AuditPage }) },
      { path: 'coiffeuses', lazy: async () => ({ Component: (await admin()).StylistsPage }) },
      { path: 'contrats', lazy: async () => ({ Component: (await admin()).HrListPage }) },
      { path: 'contrats/nouveau', lazy: async () => ({ Component: (await admin()).HrSheetPage }) },
      { path: 'contrats/:id', lazy: async () => ({ Component: (await admin()).HrSheetPage }) },
      { path: 'avis', lazy: async () => ({ Component: (await admin()).ReviewsAdminPage }) },
      { path: 'points-de-retrait', lazy: async () => ({ Component: (await admin()).PickupPointsPage }) },
      { path: 'points-de-retrait/:id', lazy: async () => ({ Component: (await admin()).PickupPointDetailPage }) },
    ],
  },
])
