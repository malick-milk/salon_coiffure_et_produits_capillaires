<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\Employee;
use App\Models\Order;
use App\Models\Service;
use App\Models\Stylist;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Spatie\Activitylog\Models\Activity;
use Tests\TestCase;

/** « Nouvel employé » avec son métier, mot de passe provisoire, rôle « Analyste de données » sans identité des clientes (20 décembre 2026) */
class NewEmployeeAndAnalystTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function actingAsRole(string $role): User
    {
        $this->flushSession();
        $this->app['auth']->forgetGuards();
        $user = tap(User::factory()->create())->assignRole($role);
        $this->actingAs($user);

        return $user;
    }

    private function hire(array $over = []): TestResponse
    {
        return $this->postJson('/api/v1/admin/hr/employees', [
            'first_name' => 'Malick', 'last_name' => 'Sarr', 'phone' => '77 555 66 77', 'job' => 'analyst',
            'type' => 'cdi', 'position' => 'Analyste de données', 'starts_on' => '2027-01-04', 'base_salary' => 150000, 'pay_method' => 'wave',
            'create_account' => true, 'email' => 'Malick@DaboHair.test', 'role' => 'analyst', ...$over,
        ]);
    }

    public function test_nouvel_employe_analyste_avec_compte_et_mot_de_passe_provisoire(): void
    {
        $this->actingAsRole('super_admin');
        $response = $this->hire()->assertCreated()->assertJsonPath('data.employee.job', 'analyst');
        $password = $response->json('temporary_password');
        $this->assertMatchesRegularExpression('/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{12}$/', $password);

        $user = User::where('email', 'malick@dabohair.test')->firstOrFail();
        $this->assertTrue($user->hasRole('analyst'));
        $this->assertTrue($user->must_change_password);
        $this->assertTrue(Hash::check($password, $user->password));
        $this->assertSame($user->id, Employee::where('first_name', 'Malick')->value('user_id'));
        // Jamais en clair dans le journal
        $this->assertStringNotContainsString($password, Activity::all()->toJson());
    }

    public function test_une_coiffeuse_recoit_sa_fiche_masquee_et_le_livreur_na_pas_de_compte(): void
    {
        $this->actingAsRole('super_admin');
        $this->hire(['first_name' => 'Aïda', 'last_name' => 'Sy', 'phone' => null, 'job' => 'apprentice', 'position' => 'Apprentie coiffeuse', 'type' => 'apprentissage',
            'starts_on' => '2027-01-04', 'ends_on' => '2027-12-31', 'email' => 'aida@dabohair.test', 'role' => 'stylist'])->assertCreated();
        $stylist = Stylist::where('display_name', 'Aïda Sy')->firstOrFail();
        $this->assertFalse($stylist->is_active);
        $this->assertSame(User::where('email', 'aida@dabohair.test')->value('id'), $stylist->user_id);
        $this->assertSame($stylist->id, Employee::where('first_name', 'Aïda')->value('stylist_id'));

        $this->hire(['first_name' => 'Ousmane', 'last_name' => 'Ba', 'phone' => null, 'job' => 'delivery', 'type' => 'prestataire', 'position' => 'Livreur', 'email' => 'ousmane@dabohair.test', 'role' => 'cashier'])
            ->assertUnprocessable()->assertJsonValidationErrors('create_account');
        $this->hire(['first_name' => 'Ousmane', 'last_name' => 'Ba', 'phone' => null, 'job' => 'delivery', 'type' => 'prestataire', 'position' => 'Livreur', 'create_account' => false])
            ->assertCreated()->assertJsonPath('temporary_password', null);
        $this->assertNull(Employee::where('first_name', 'Ousmane')->value('user_id'));
    }

    public function test_on_ne_cree_pas_une_proprietaire_ni_un_compte_en_double(): void
    {
        $this->actingAsRole('super_admin');
        $this->hire(['role' => 'super_admin'])->assertUnprocessable()->assertJsonValidationErrors('role');
        $this->hire()->assertCreated();
        $this->hire(['first_name' => 'Awa', 'phone' => null])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertSame(0, Employee::where('first_name', 'Awa')->where('last_name', 'Sarr')->count()); // rien n'est créé à moitié
    }

    public function test_le_mot_de_passe_provisoire_bloque_lerp_jusqua_son_changement(): void
    {
        $this->actingAsRole('super_admin');
        $password = $this->hire()->json('temporary_password');

        $this->flushSession();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/auth/login', ['email' => 'malick@dabohair.test', 'password' => $password])->assertOk()->assertJsonPath('data.must_change_credentials', true);
        $this->getJson('/api/v1/admin/analytics')->assertForbidden()->assertJsonPath('code', 'password_change_required');

        $this->putJson('/api/v1/auth/password', ['current_password' => 'mauvais-123', 'password' => 'Nouveau-mot2passe', 'password_confirmation' => 'Nouveau-mot2passe'])
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->putJson('/api/v1/auth/password', ['current_password' => $password, 'password' => 'court1', 'password_confirmation' => 'court1'])
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->putJson('/api/v1/auth/password', ['current_password' => $password, 'password' => 'Nouveau-mot2passe', 'password_confirmation' => 'Nouveau-mot2passe'])
            ->assertOk()->assertJsonPath('data.must_change_credentials', false);
        $this->getJson('/api/v1/admin/analytics')->assertOk();
    }

    public function test_lanalyste_voit_les_chiffres_jamais_lidentite_des_clientes(): void
    {
        Carbon::setTestNow('2026-12-20 10:00:00');
        $customer = Customer::create(['first_name' => 'Aïssatou', 'last_name' => 'Diallo', 'phone' => '771112299', 'email' => 'aissatou@example.test']);
        $service = Service::query()->firstOrFail();
        $stylist = Stylist::query()->firstOrFail();
        Booking::create([
            'reference' => 'RDV-T-ANALYSTE', 'customer_id' => $customer->id, 'service_id' => $service->id, 'stylist_id' => $stylist->id, 'source' => 'online',
            'status' => BookingStatus::Confirmed, 'starts_at' => now()->setTime(15, 0), 'ends_at' => now()->setTime(16, 0),
            'service_name' => $service->name, 'duration_minutes' => 60, 'price' => 8000, 'customer_notes' => 'Allergie au henné',
        ]);
        $order = Order::query()->latest('placed_at')->first();

        $analyst = $this->actingAsRole('analyst');
        $this->assertEqualsCanonicalizing(RolesAndPermissionsSeeder::ANALYST, $analyst->getAllPermissions()->pluck('name')->all());

        $pages = [
            $this->getJson('/api/v1/admin/dashboard')->assertOk(),
            $this->getJson('/api/v1/admin/analytics')->assertOk(),
            $this->getJson('/api/v1/admin/bookings?from=2026-12-20&to=2026-12-20')->assertOk()->assertJsonPath('data.0.customer_name', "Cliente n°{$customer->id}"),
            $this->getJson('/api/v1/admin/orders')->assertOk(),
        ];
        if ($order) {
            $pages[] = $this->getJson("/api/v1/admin/orders/{$order->reference}")->assertOk()->assertJsonPath('data.customer.phone', null);
            $order->load('customer');
            foreach ($pages as $page) {
                $this->assertStringNotContainsString($order->customer->phone, $page->getContent());
            }
        }
        foreach ($pages as $page) {
            foreach (['Aïssatou', 'Diallo', '771112299', 'aissatou@example.test', 'henné'] as $pii) {
                $this->assertStringNotContainsString($pii, $page->getContent());
            }
        }
        foreach (Customer::query()->whereNotNull('email')->pluck('email') as $email) {
            foreach ($pages as $page) {
                $this->assertStringNotContainsString(json_encode($email), $page->getContent());
            }
        }

        // Rien à modifier, ni clientes, ni RH, ni comptes
        $this->getJson('/api/v1/admin/customers')->assertForbidden();
        $this->getJson('/api/v1/admin/hr/employees')->assertForbidden();
        $this->getJson('/api/v1/admin/users')->assertForbidden();
        $this->patchJson('/api/v1/admin/bookings/RDV-T-ANALYSTE/status', ['status' => 'cancelled', 'reason' => 'essai analyste'])->assertForbidden();
        $this->getJson('/api/v1/admin/stylists')->assertForbidden();
    }

    public function test_la_caisse_et_les_coiffeuses_voient_toujours_le_nom_des_clientes(): void
    {
        Carbon::setTestNow('2026-12-20 10:00:00');
        $customer = Customer::create(['first_name' => 'Aïssatou', 'last_name' => 'Diallo', 'phone' => '771112299']);
        $service = Service::query()->firstOrFail();
        Booking::create([
            'reference' => 'RDV-T-NOM', 'customer_id' => $customer->id, 'service_id' => $service->id, 'stylist_id' => Stylist::query()->value('id'), 'source' => 'online',
            'status' => BookingStatus::Confirmed, 'starts_at' => now()->setTime(15, 0), 'ends_at' => now()->setTime(16, 0),
            'service_name' => $service->name, 'duration_minutes' => 60, 'price' => 8000,
        ]);
        $this->actingAsRole('stylist');
        $this->getJson('/api/v1/admin/bookings?from=2026-12-20&to=2026-12-20')->assertOk()->assertJsonFragment(['customer_name' => 'Aïssatou Diallo']);
        $this->actingAsRole('cashier');
        $this->getJson('/api/v1/admin/dashboard')->assertOk()->assertJsonFragment(['customer_name' => 'Aïssatou Diallo']);
    }
}
