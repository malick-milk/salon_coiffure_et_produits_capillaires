<?php

use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Database\Migrations\Migration;

/**
 * Remet les rôles et permissions de l'ERP à jour (bug du 29 décembre 2026 : « There is no role named `analyst` »).
 *
 * Les rôles n'étaient créés que par le seeder : une base installée avant l'ajout d'un rôle (analyste, 20 décembre)
 * ou d'une permission (customers.identity, stylists.manage) ne les recevait jamais avec `php artisan migrate`.
 * Le seeder est idempotent (findOrCreate + syncPermissions) : le relancer ne crée aucun doublon.
 *
 * À l'avenir : chaque ajout de rôle ou de permission dans RolesAndPermissionsSeeder s'accompagne d'une migration
 * comme celle-ci, pour que les bases existantes (dont la production) la reçoivent.
 */
return new class extends Migration
{
    public function up(): void
    {
        (new RolesAndPermissionsSeeder)->run();
    }

    public function down(): void
    {
        // Rien à défaire : retirer des rôles pourrait enlever des accès à des comptes existants
    }
};
