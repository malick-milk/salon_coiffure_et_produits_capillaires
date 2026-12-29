<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Bug signalé le 29 décembre 2026 : « There is no role named `analyst` for guard `web` » sur Équipe et rôles.
 * Cause : une base installée AVANT le 20 décembre (ajout du rôle analyste) n'a pas ce rôle, car les rôles ne
 * venaient que du seeder ; `php artisan migrate` ne les créait pas. On simule cette base en retirant le rôle.
 */
class RolesAJourTest extends TestCase
{
    use RefreshDatabase;

    /** Base « d'avant le 20 décembre » : sans rôle analyste ni les permissions ajoutées depuis */
    private function oldDatabase(): void
    {
        Role::findByName('analyst', 'web')->delete();
        Permission::whereIn('name', ['customers.identity', 'stylists.manage'])->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    private function admin(): User
    {
        return User::where('email', 'admin@dabohair.test')->firstOrFail();
    }

    public function test_equipe_et_roles_s_affichent_meme_si_un_role_manque_dans_la_base(): void
    {
        $this->oldDatabase();
        $this->actingAs($this->admin());
        $this->getJson('/api/v1/admin/users')->assertOk();
        $this->getJson('/api/v1/admin/roles')->assertOk();
        $employee = Employee::query()->firstOrFail();
        $this->getJson("/api/v1/admin/hr/employees/{$employee->id}")->assertOk();
    }

    public function test_la_migration_remet_les_roles_et_permissions_a_jour(): void
    {
        $this->oldDatabase();
        $migration = require database_path('migrations/2026_12_29_100000_sync_roles_and_permissions.php');
        $migration->up();
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $analyst = Role::findByName('analyst', 'web');
        $this->assertTrue($analyst->hasPermissionTo('analytics.view'));
        $this->assertFalse($analyst->hasPermissionTo('customers.identity')); // jamais l'identité des clientes
        $this->assertTrue(Role::findByName('super_admin', 'web')->hasPermissionTo('customers.identity'));
        $this->assertTrue($this->admin()->can('stylists.manage'));
        // Relancer la migration ne crée pas de doublon
        $migration->up();
        $this->assertSame(1, Role::where('name', 'analyst')->count());
    }
}
