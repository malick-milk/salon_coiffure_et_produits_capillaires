<?php

use App\Http\Controllers\Api\V1\Admin\AnalyticsController;
use App\Http\Controllers\Api\V1\Admin\BookingAdminController;
use App\Http\Controllers\Api\V1\Admin\CatalogAdminController;
use App\Http\Controllers\Api\V1\Admin\CountersController;
use App\Http\Controllers\Api\V1\Admin\CustomerAdminController;
use App\Http\Controllers\Api\V1\Admin\DashboardController;
use App\Http\Controllers\Api\V1\Admin\DeliveryAdminController;
use App\Http\Controllers\Api\V1\Admin\HrAdminController;
use App\Http\Controllers\Api\V1\Admin\OrderAdminController;
use App\Http\Controllers\Api\V1\Admin\PickupPointAdminController;
use App\Http\Controllers\Api\V1\Admin\ProductAdminController;
use App\Http\Controllers\Api\V1\Admin\PromotionAdminController;
use App\Http\Controllers\Api\V1\Admin\PurchaseReceiptAdminController;
use App\Http\Controllers\Api\V1\Admin\StylistAdminController;
use App\Http\Controllers\Api\V1\Admin\SurveyAdminController;
use App\Http\Controllers\Api\V1\Admin\TeamAdminController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BookingController;
use App\Http\Controllers\Api\V1\CatalogController;
use App\Http\Controllers\Api\V1\ClientErrorController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\Me\AccountController;
use App\Http\Controllers\Api\V1\Me\NotificationController;
use App\Http\Controllers\Api\V1\OrderController;
use App\Http\Controllers\Api\V1\PickupPointController;
use App\Http\Controllers\Api\V1\ReviewController;
use App\Http\Controllers\Api\V1\SalonController;
use App\Http\Controllers\Api\V1\SurveyController;
use Illuminate\Support\Facades\Route;

/*
| API v1 (contrat : frontend/src/types/api.ts, API_DOCUMENTATION.md).
| Toutes ces routes sont préfixées par /api : /api/v1/products…
| throttle:* = limitations de débit (anti-abus), définies dans AppServiceProvider.
*/
Route::prefix('v1')->middleware('throttle:api')->group(function () {
    // Catalogue
    Route::get('categories', [CatalogController::class, 'categories']);
    Route::get('products', [CatalogController::class, 'products']);
    Route::get('products/{slug}', [CatalogController::class, 'product']);

    // Salon
    Route::get('services', [SalonController::class, 'services']);
    Route::get('stylists', [SalonController::class, 'stylists']);
    Route::get('business-hours', [SalonController::class, 'businessHours']);
    Route::get('availability', [SalonController::class, 'availability']);
    Route::get('delivery-zones', [SalonController::class, 'deliveryZones']);

    // Réservations et commandes : avec ou sans compte, avec une limite anti-abus plus stricte (RG-RES-07)
    Route::post('bookings', [BookingController::class, 'store'])->middleware('throttle:checkout');
    Route::post('orders', [OrderController::class, 'store'])->middleware('throttle:checkout');

    // Étape 13 : avis clients publics et enquête de satisfaction (lien personnel, sans compte)
    Route::get('reviews', [ReviewController::class, 'index']);
    Route::get('surveys/{token}', [SurveyController::class, 'show'])->where('token', '[A-Za-z0-9]{40}');
    Route::post('surveys/{token}', [SurveyController::class, 'answer'])->where('token', '[A-Za-z0-9]{40}')->middleware('throttle:checkout');

    // Étape 14 : points de retrait (choix au panier) et remise par le partenaire (lien personnel + code de la cliente)
    Route::get('pickup-points', [PickupPointController::class, 'index']);
    Route::get('handover/{token}', [PickupPointController::class, 'handover'])->where('token', '[A-Za-z0-9]{40}');
    Route::post('handover/{token}', [PickupPointController::class, 'confirmHandover'])->where('token', '[A-Za-z0-9]{40}')->middleware('throttle:checkout');

    // Désinscription des rappels de resserrage : lien SIGNÉ reçu par e-mail (impossible de viser une autre cliente)
    Route::post('reminders/unsubscribe/{customer}', [NotificationController::class, 'unsubscribe'])
        ->middleware(['signed:relative', 'throttle:checkout'])->name('reminders.unsubscribe');
    // Lien en bas des e-mails d'offres (28 novembre 2026) : retrait de l'accord en un clic, sans connexion
    Route::post('offers/unsubscribe/{customer}', [NotificationController::class, 'unsubscribeOffers'])
        ->middleware(['signed:relative', 'throttle:checkout'])->name('offers.unsubscribe');

    // Authentification (la limite des 5 essais est gérée dans le contrôleur, par email + IP)
    Route::post('auth/login', [AuthController::class, 'login']);
    // Suivi des erreurs du navigateur (21 novembre 2026) : 20 envois par minute et par adresse IP
    Route::post('client-errors', [ClientErrorController::class, 'store'])->middleware('throttle:20,1');
    Route::post('auth/register', [AuthController::class, 'register'])->middleware('throttle:checkout');

    // Routes protégées : 401 si l'utilisateur n'est pas connecté
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::put('auth/password', [AuthController::class, 'updatePassword'])->middleware('throttle:10,1');
        Route::post('auth/logout', [AuthController::class, 'logout']);

        Route::get('me/orders', [AccountController::class, 'orders']);
        Route::get('me/orders/{reference}', [AccountController::class, 'order']);
        Route::get('me/bookings', [AccountController::class, 'bookings']);
        Route::get('me/loyalty', [AccountController::class, 'loyalty']); // carte de fidélité (31 décembre 2026)
        Route::post('me/bookings/{reference}/cancel', [AccountController::class, 'cancelBooking']);
        Route::patch('me/profile', [AccountController::class, 'updateProfile']);
        // Rappels de resserrage et messages du salon : rubrique « Notifications » du profil
        Route::get('me/notifications', [NotificationController::class, 'index']);
        Route::post('me/notifications/read', [NotificationController::class, 'markAllRead']);
        Route::post('me/notifications/{id}/snooze', [NotificationController::class, 'snooze'])->whereUuid('id');
        Route::get('me/preferences', [NotificationController::class, 'preferences']);
        Route::patch('me/preferences', [NotificationController::class, 'updatePreferences']);
        Route::get('me/orders/{reference}/invoice', [InvoiceController::class, 'forCustomer']);

        /*
        | ERP : chaque route exige une PERMISSION précise (jamais un nom de rôle, ADR-004).
        | Un client connecté reçoit 403 ; un caissier n'accède pas à la gestion des utilisateurs, etc.
        */
        Route::prefix('admin')->middleware('password.changed')->group(function () {
            Route::get('dashboard', DashboardController::class)->middleware('permission:orders.view|analytics.view');
            // Pastilles du menu : au moins une des deux rubriques ; le contrôleur filtre chaque compteur
            Route::get('counters', CountersController::class)->middleware('permission:orders.view|bookings.view');

            Route::middleware('permission:orders.view')->group(function () {
                Route::get('orders', [OrderAdminController::class, 'index']);
                Route::get('orders/{reference}', [OrderAdminController::class, 'show']);
            });
            Route::middleware('permission:orders.manage')->group(function () {
                Route::patch('orders/{reference}/status', [OrderAdminController::class, 'updateStatus']);
                Route::post('orders/{reference}/payments', [OrderAdminController::class, 'recordPayment']);
            });
            Route::get('invoices/{number}/pdf', [InvoiceController::class, 'forStaff'])->middleware('permission:invoices.view');

            Route::get('bookings', [BookingAdminController::class, 'index'])->middleware('permission:bookings.view');
            Route::patch('bookings/{reference}/status', [BookingAdminController::class, 'updateStatus'])->middleware('permission:bookings.manage');
            // Resserrage offert par la carte de fidélité : appliqué (ou retiré) par la caisse, jamais en ligne
            Route::post('bookings/{reference}/loyalty-reward', [BookingAdminController::class, 'applyLoyaltyReward'])->middleware('permission:bookings.manage');
            Route::delete('bookings/{reference}/loyalty-reward', [BookingAdminController::class, 'removeLoyaltyReward'])->middleware('permission:bookings.manage');

            Route::get('products', [CatalogAdminController::class, 'products'])->middleware('permission:products.view');
            Route::patch('products/{product}', [CatalogAdminController::class, 'updateProduct'])->middleware('permission:products.manage');
            Route::get('products/{product}/history', [CatalogAdminController::class, 'history'])->middleware('permission:products.view');
            Route::get('quiz', [CatalogAdminController::class, 'quiz'])->middleware('permission:products.view');
            // Tarifs de livraison (maquette validée le 21 novembre 2026)
            Route::get('delivery', [DeliveryAdminController::class, 'index'])->middleware('permission:products.view');
            Route::post('delivery-zones', [DeliveryAdminController::class, 'store'])->middleware('permission:products.manage');
            Route::patch('delivery-zones/{zone}', [DeliveryAdminController::class, 'update'])->middleware('permission:products.manage');
            Route::put('delivery-settings', [DeliveryAdminController::class, 'updateSettings'])->middleware('permission:products.manage');
            // Promotions en pourcentage (maquettes validées le 20 novembre 2026)
            Route::get('promotions', [PromotionAdminController::class, 'index'])->middleware('permission:products.view');
            Route::get('promotions/{promotion}/results', [PromotionAdminController::class, 'results'])->middleware('permission:products.view');
            Route::post('promotions', [PromotionAdminController::class, 'store'])->middleware('permission:products.manage');
            Route::patch('promotions/{promotion}', [PromotionAdminController::class, 'update'])->middleware('permission:products.manage');
            Route::post('promotions/{promotion}/stop', [PromotionAdminController::class, 'stop'])->middleware('permission:products.manage');
            Route::get('products/{product}/movements', [CatalogAdminController::class, 'movements'])->middleware('permission:stock.view');
            Route::post('products/{product}/stock-adjustments', [CatalogAdminController::class, 'adjustStock'])->middleware('permission:stock.adjust');
            Route::get('production-batches', [CatalogAdminController::class, 'batches'])->middleware('permission:stock.view');
            Route::post('production-batches', [CatalogAdminController::class, 'storeBatch'])->middleware('permission:production.manage');

            // Ajouter un produit depuis l'ERP : fiche, marque, photos (16 novembre 2026)
            Route::middleware('permission:products.manage')->group(function () {
                Route::post('products', [ProductAdminController::class, 'store']);
                Route::post('bundles', [ProductAdminController::class, 'storeBundle']); // créer une gamme (24 novembre 2026)
                Route::get('brands', [ProductAdminController::class, 'brands']);
                Route::post('brands', [ProductAdminController::class, 'storeBrand']);
                Route::get('categories', [ProductAdminController::class, 'categories']);
                Route::post('products/{product}/images', [ProductAdminController::class, 'storeImage'])->middleware('throttle:30,1');
                Route::delete('products/{product}/images/{image}', [ProductAdminController::class, 'destroyImage'])->scopeBindings();
                Route::patch('products/{product}/images/{image}/primary', [ProductAdminController::class, 'primaryImage'])->scopeBindings();
            });
            // Réceptions d'achat des produits revendus
            Route::get('purchase-receipts', [PurchaseReceiptAdminController::class, 'index'])->middleware('permission:stock.view');
            Route::post('purchase-receipts', [PurchaseReceiptAdminController::class, 'store'])->middleware('permission:purchases.manage');

            Route::get('customers', [CustomerAdminController::class, 'index'])->middleware('permission:customers.view');
            Route::post('customers/{customer}/marketing-consent', [CustomerAdminController::class, 'recordMarketingConsent'])->middleware('permission:customers.consent');
            Route::post('customers/{customer}/loyalty-adjustments', [CustomerAdminController::class, 'adjustLoyalty'])->middleware('permission:loyalty.adjust');

            Route::middleware('permission:users.manage')->group(function () {
                Route::get('users', [TeamAdminController::class, 'users']);
                Route::post('users', [TeamAdminController::class, 'storeUser']);
                Route::patch('users/{user}', [TeamAdminController::class, 'updateUser']);
                Route::get('roles', [TeamAdminController::class, 'roles']);
            });
            Route::get('audit', [TeamAdminController::class, 'audit'])->middleware('permission:audit.view');

            // Coiffeuses : visibles ou masquées, absences (20 décembre 2026) : gérante et manager
            Route::middleware('permission:stylists.manage')->group(function () {
                Route::get('stylists', [StylistAdminController::class, 'index']);
                Route::patch('stylists/{stylist}', [StylistAdminController::class, 'update']);
                Route::post('stylists/{stylist}/absences', [StylistAdminController::class, 'storeAbsence']);
                Route::delete('stylist-absences/{absence}', [StylistAdminController::class, 'destroyAbsence']);
                Route::post('bookings/{reference}/reassign', [StylistAdminController::class, 'reassign']);
            });

            // Contrats et RH (26 novembre 2026) : la propriétaire seulement (salaires, pièces d'identité)
            Route::middleware('permission:hr.manage')->prefix('hr')->group(function () {
                Route::get('employees', [HrAdminController::class, 'index']);
                Route::post('employees', [HrAdminController::class, 'store']);
                Route::get('employees/{employee}', [HrAdminController::class, 'show']);
                Route::patch('employees/{employee}', [HrAdminController::class, 'update']);
                Route::post('employees/{employee}/documents', [HrAdminController::class, 'storeDocument'])->middleware('throttle:30,1');
                Route::post('employees/{employee}/leaves', [HrAdminController::class, 'storeLeave']);
                Route::get('documents/{document}', [HrAdminController::class, 'downloadDocument']);
                Route::delete('documents/{document}', [HrAdminController::class, 'destroyDocument']);
                Route::post('contracts/{contract}/renew', [HrAdminController::class, 'renew']);
                Route::post('contracts/{contract}/convert', [HrAdminController::class, 'convert']);
                Route::post('contracts/{contract}/terminate', [HrAdminController::class, 'terminate']);
                Route::get('contracts/{contract}/pdf', [HrAdminController::class, 'pdf']);
            });

            // Étape 14 : points de retrait partenaires (dépôt-vente mensuel)
            Route::middleware('permission:partners.manage')->group(function () {
                Route::get('pickup-points', [PickupPointAdminController::class, 'index']);
                Route::post('pickup-points', [PickupPointAdminController::class, 'store']);
                Route::get('pickup-points/{pickupPoint}', [PickupPointAdminController::class, 'show']);
                Route::patch('pickup-points/{pickupPoint}', [PickupPointAdminController::class, 'update']);
                Route::post('pickup-points/{pickupPoint}/deliveries', [PickupPointAdminController::class, 'deliver']);
                Route::post('pickup-points/{pickupPoint}/statements/preview', [PickupPointAdminController::class, 'preview']);
                Route::post('pickup-points/{pickupPoint}/statements', [PickupPointAdminController::class, 'validateStatement']);
                Route::post('consignment-statements/{statement}/payment', [PickupPointAdminController::class, 'recordPayment']);
                Route::get('consignment-deliveries/{delivery}/pdf', [PickupPointAdminController::class, 'deliveryPdf']);
                Route::get('consignment-statements/{statement}/pdf', [PickupPointAdminController::class, 'statementPdf']);
            });

            // Étape 13 : avis clients et satisfaction
            Route::middleware('permission:reviews.manage')->group(function () {
                Route::get('surveys', [SurveyAdminController::class, 'index']);
                Route::get('surveys/stats', [SurveyAdminController::class, 'stats']);
                Route::patch('surveys/{survey}/review', [SurveyAdminController::class, 'review']);
                Route::patch('surveys/{survey}/follow-up', [SurveyAdminController::class, 'followUp']);
            });

            // Étape 8 : tableau de bord décisionnel (BI) et exports CSV, réservés au propriétaire
            Route::middleware('permission:analytics.view')->group(function () {
                Route::get('analytics', [AnalyticsController::class, 'overview']);
                Route::get('analytics/export/{dataset}', [AnalyticsController::class, 'export'])->middleware('throttle:20,1');
            });
        });
    });
});
