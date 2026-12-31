<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/** Rôles et permissions (RBAC, ADR-004). Le code vérifie des PERMISSIONS, jamais des noms de rôle. */
class RolesAndPermissionsSeeder extends Seeder
{
    public const PERMISSIONS = [
        'products.view', 'products.manage', 'stock.view', 'stock.adjust', 'production.manage',
        'orders.view', 'orders.manage', 'bookings.view', 'bookings.manage', 'customers.view', 'customers.manage',
        'invoices.view', 'invoices.manage', 'analytics.view', 'users.manage', 'roles.manage', 'settings.manage', 'audit.view',
        'reviews.manage', // étape 13 : avis clients et satisfaction
        'partners.manage', // étape 14 : points de retrait partenaires
        'purchases.manage', // réceptions d'achat des produits revendus (16 novembre 2026)
        'hr.manage', // contrats et RH (26 novembre 2026) : la propriétaire seulement
        'customers.stats', // montants dépensés par cliente (28 novembre 2026) : pas la caisse
        'customers.consent', // noter l'accord aux offres donné au salon (28 novembre 2026)
        'stylists.manage', // coiffeuses visibles ou masquées, absences (20 décembre 2026) : gérante et manager
        'customers.identity', // voir le nom, le téléphone et l'e-mail des clientes dans l'ERP : tout le personnel SAUF l'analyste
        'loyalty.adjust', // corriger une carte de fidélité, avec motif (31 décembre 2026) : la propriétaire seulement
    ];

    /** L'analyste de données voit les chiffres, jamais l'identité des clientes (loi 2008-12 : minimisation) */
    public const ANALYST = ['analytics.view', 'products.view', 'stock.view', 'orders.view', 'bookings.view'];

    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (self::PERMISSIONS as $name) {
            Permission::findOrCreate($name, 'web');
        }

        $roles = [
            'super_admin' => self::PERMISSIONS, // propriétaire : tout
            'manager' => array_values(array_diff(self::PERMISSIONS, ['analytics.view', 'users.manage', 'roles.manage', 'audit.view', 'hr.manage', 'loyalty.adjust'])),
            'cashier' => ['products.view', 'stock.view', 'orders.view', 'orders.manage', 'bookings.view', 'bookings.manage', 'customers.view', 'customers.consent', 'customers.identity', 'invoices.view'],
            'stylist' => ['bookings.view', 'customers.identity'],
            'stock_keeper' => ['products.view', 'stock.view', 'stock.adjust', 'production.manage', 'purchases.manage'],
            'analyst' => self::ANALYST,
            'customer' => [],
        ];
        foreach ($roles as $role => $permissions) {
            Role::findOrCreate($role, 'web')->syncPermissions($permissions);
        }
    }
}
