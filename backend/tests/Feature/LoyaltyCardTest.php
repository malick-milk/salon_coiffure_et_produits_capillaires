<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Customer;
use App\Models\LoyaltyStamp;
use App\Models\Service;
use App\Models\User;
use App\Services\Loyalty\LoyaltyCard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Spatie\Activitylog\Models\Activity;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * CARTE DE FIDÉLITÉ (docs/16_FIDELITE.md) : 3 resserrages terminés, le 4e offert, appliqué par le salon.
 * Règles d'Awa du 30 décembre 2026, décisions du 31 décembre 2026 (offert appliqué par la caisse,
 * commission sur le prix normal, offert honoré même si le solde baisse ensuite).
 */
class LoyaltyCardTest extends TestCase
{
    use RefreshDatabase;

    private int $slot = 0;

    private function admin(): User
    {
        return User::where('email', 'admin@dabohair.test')->first();
    }

    private function staff(string $role): User
    {
        return tap(User::factory()->create())->assignRole($role);
    }

    /** Changer de personne connectée : session neuve (sinon la session du compte précédent est refusée) */
    private function as(User $user): static
    {
        $this->flushSession();
        $this->app['auth']->forgetGuards();

        return $this->actingAs($user);
    }

    private function customer(string $phone = '770001111'): Customer
    {
        return Customer::create(['first_name' => 'Awa', 'last_name' => 'Test', 'phone' => $phone]);
    }

    /** Rendez-vous de test : passé (on peut le terminer) ou à venir, chacun sur son propre créneau */
    private function booking(Customer $customer, string $slug = 'resserrage-twist', string $status = 'confirmed', bool $past = true): Booking
    {
        $service = Service::where('slug', $slug)->firstOrFail();
        $start = $past ? now()->subDays(2)->setTime(8, 0)->addMinutes(150 * $this->slot++) : now()->addDays(5)->setTime(8, 0)->addMinutes(150 * $this->slot++);
        $model = Booking::query()->firstOrFail();

        return tap($model->replicate(['active_slot'])->forceFill([
            'reference' => 'RDV-T-'.$this->slot.'-'.$customer->id, 'customer_id' => $customer->id, 'service_id' => $service->id,
            'status' => $status, 'starts_at' => $start, 'ends_at' => $start->copy()->addMinutes($service->duration_minutes),
            'service_name' => $service->name, 'price' => $service->price, 'loyalty_discount' => 0,
            'completed_at' => null, 'cancelled_at' => null,
        ]))->saveQuietly();
    }

    private function complete(Booking $b): TestResponse
    {
        return $this->as($this->admin())->patchJson("/api/v1/admin/bookings/{$b->reference}/status", ['status' => 'completed']);
    }

    private function card(Customer $c): array
    {
        return app(LoyaltyCard::class)->status($c->fresh());
    }

    public function test_un_resserrage_termine_donne_un_tampon_une_autre_prestation_non(): void
    {
        $c = $this->customer();
        $this->complete($this->booking($c))->assertOk();
        $this->complete($this->booking($c, 'twist-simple'))->assertOk();

        $this->assertSame(1, $this->card($c)['stamps']);
        $this->assertSame(now()->addMonthsNoOverflow(12)->toDateString(), $this->card($c)['expires_on']);
    }

    public function test_annule_ou_absent_ne_donne_pas_de_tampon(): void
    {
        $c = $this->customer();
        $this->as($this->admin())->patchJson('/api/v1/admin/bookings/'.$this->booking($c)->reference.'/status', ['status' => 'no_show'])->assertOk();
        $this->as($this->admin())->patchJson('/api/v1/admin/bookings/'.$this->booking($c)->reference.'/status', ['status' => 'cancelled', 'reason' => 'Cliente malade'])->assertOk();

        $this->assertSame(0, $this->card($c)['stamps']);
    }

    public function test_double_clic_sur_termine_un_seul_tampon_et_message_clair(): void
    {
        $c = $this->customer();
        $b = $this->booking($c);
        $this->complete($b)->assertOk();
        $this->complete($b)->assertUnprocessable()->assertJsonValidationErrors('status');

        $this->assertSame(1, LoyaltyStamp::where('customer_id', $c->id)->count());
        // Et même si le service était rappelé deux fois, l'index unique (rendez-vous, type) garde une seule ligne
        app(LoyaltyCard::class)->onCompleted($b->fresh());
        $this->assertSame(1, LoyaltyStamp::where('customer_id', $c->id)->count());
    }

    public function test_trois_tampons_la_caisse_applique_le_resserrage_offert(): void
    {
        $c = $this->customer();
        foreach (range(1, 3) as $i) {
            $this->complete($this->booking($c))->assertOk();
        }
        $this->assertTrue($this->card($c)['reward_available']);

        $next = $this->booking($c, 'resserrage-micro-twist', 'confirmed', past: false);
        $this->as($this->admin())->postJson("/api/v1/admin/bookings/{$next->reference}/loyalty-reward")
            ->assertOk()->assertJsonPath('data.price', 0)->assertJsonPath('data.loyalty_discount', 10000);
        // Réservée : plus disponible pour un autre rendez-vous, mais les 3 tampons restent jusqu'au resserrage
        $this->assertFalse($this->card($c)['reward_available']);
        $this->assertSame(3, $this->card($c)['stamps']);
        $this->assertSame($next->reference, $this->card($c)['reward_booking']);
        $other = $this->booking($c, 'resserrage-twist', 'confirmed', past: false);
        $this->as($this->admin())->postJson("/api/v1/admin/bookings/{$other->reference}/loyalty-reward")->assertUnprocessable();
        // Double clic sur le même rendez-vous : rien ne change
        $this->as($this->admin())->postJson("/api/v1/admin/bookings/{$next->reference}/loyalty-reward")->assertOk()->assertJsonPath('data.loyalty_discount', 10000);
    }

    public function test_pas_d_offert_avant_trois_tampons_ni_sur_une_autre_prestation(): void
    {
        $c = $this->customer();
        $this->complete($this->booking($c))->assertOk();
        $next = $this->booking($c, 'resserrage-twist', 'confirmed', past: false);
        $this->as($this->admin())->postJson("/api/v1/admin/bookings/{$next->reference}/loyalty-reward")->assertUnprocessable();

        foreach (range(1, 2) as $i) {
            $this->complete($this->booking($c))->assertOk();
        }
        $twist = $this->booking($c, 'twist-simple', 'confirmed', past: false);
        $this->as($this->admin())->postJson("/api/v1/admin/bookings/{$twist->reference}/loyalty-reward")->assertUnprocessable();
    }

    public function test_offert_termine_retire_les_trois_tampons_sans_en_donner(): void
    {
        $c = $this->customer();
        foreach (range(1, 3) as $i) {
            $this->complete($this->booking($c))->assertOk();
        }
        $reward = $this->booking($c);
        app(LoyaltyCard::class)->applyReward($reward);
        $this->complete($reward)->assertOk();

        $this->assertSame(0, $this->card($c)['stamps']);
        $this->assertSame(['earned', 'earned', 'earned', 'redeemed'], LoyaltyStamp::where('customer_id', $c->id)->orderBy('id')->pluck('kind')->all());
        // Chiffre d'affaires réel à 0, coût du programme gardé dans loyalty_discount
        $this->assertSame([0, 5000], [$reward->fresh()->price, $reward->fresh()->loyalty_discount]);
    }

    public function test_offert_annule_la_cliente_garde_ses_tampons(): void
    {
        $c = $this->customer();
        foreach (range(1, 3) as $i) {
            $this->complete($this->booking($c))->assertOk();
        }
        $reward = $this->booking($c, 'resserrage-twist', 'confirmed', past: false);
        app(LoyaltyCard::class)->applyReward($reward);
        $this->as($this->admin())->patchJson("/api/v1/admin/bookings/{$reward->reference}/status", ['status' => 'cancelled', 'reason' => 'Empêchement'])->assertOk();

        $this->assertSame(3, $this->card($c)['stamps']);
        $this->assertTrue($this->card($c)['reward_available']);
    }

    public function test_offert_honore_meme_si_le_solde_baisse_apres(): void
    {
        $c = $this->customer();
        foreach (range(1, 3) as $i) {
            $this->complete($this->booking($c))->assertOk();
        }
        $reward = $this->booking($c);
        app(LoyaltyCard::class)->applyReward($reward);
        app(LoyaltyCard::class)->adjust($c, -1, 'Erreur de saisie', $this->admin());
        $this->complete($reward)->assertOk();

        $this->assertSame(0, $reward->fresh()->price); // toujours offert
        $this->assertSame(0, $this->card($c)['stamps']); // jamais sous 0
    }

    public function test_retirer_l_offert_remet_le_prix_normal(): void
    {
        $c = $this->customer();
        foreach (range(1, 3) as $i) {
            $this->complete($this->booking($c))->assertOk();
        }
        $reward = $this->booking($c, 'resserrage-twist', 'confirmed', past: false);
        app(LoyaltyCard::class)->applyReward($reward);
        $this->as($this->admin())->deleteJson("/api/v1/admin/bookings/{$reward->reference}/loyalty-reward")
            ->assertOk()->assertJsonPath('data.price', 5000)->assertJsonPath('data.loyalty_discount', 0);
        $this->assertTrue($this->card($c)['reward_available']);
    }

    public function test_les_tampons_expirent_douze_mois_apres_le_dernier(): void
    {
        $c = $this->customer();
        Carbon::setTestNow(now()->subMonths(13));
        $this->complete($this->booking($c))->assertOk();
        $this->complete($this->booking($c))->assertOk();
        Carbon::setTestNow();

        $this->assertSame(0, $this->card($c)['stamps']);
        $this->complete($this->booking($c))->assertOk();
        // Une ligne « expired » remet à zéro avant le nouveau tampon : 1, pas 3
        $this->assertSame(1, $this->card($c)['stamps']);
        $this->assertSame(['earned', 'earned', 'expired', 'earned'], LoyaltyStamp::where('customer_id', $c->id)->orderBy('id')->pluck('kind')->all());
    }

    public function test_correction_reservee_a_la_proprietaire_avec_motif_et_journal(): void
    {
        $c = $this->customer();
        $url = "/api/v1/admin/customers/{$c->id}/loyalty-adjustments";
        $this->as($this->staff('manager'))->postJson($url, ['delta' => 1, 'reason' => 'Oubli du salon'])->assertForbidden();
        $this->as($this->staff('cashier'))->postJson($url, ['delta' => 1, 'reason' => 'Oubli du salon'])->assertForbidden();
        $this->as($this->admin())->postJson($url, ['delta' => 1, 'reason' => 'ok'])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->as($this->admin())->postJson($url, ['delta' => 2, 'reason' => 'Oubli du salon'])->assertUnprocessable()->assertJsonValidationErrors('delta');
        $this->as($this->admin())->postJson($url, ['delta' => -1, 'reason' => 'Erreur de saisie'])->assertUnprocessable()->assertJsonValidationErrors('delta');

        $this->as($this->admin())->postJson($url, ['delta' => 1, 'reason' => 'Resserrage du 18 oublié'])->assertOk()->assertJsonPath('data.loyalty.stamps', 1);
        $log = Activity::query()->where('log_name', 'loyalty')->latest('id')->firstOrFail();
        $this->assertSame('Resserrage du 18 oublié', $log->properties['attributes']['reason']);
        $this->assertSame($this->admin()->id, $log->causer_id);
    }

    public function test_espace_client_et_liste_erp_mais_rien_pour_l_analyste(): void
    {
        $mariama = User::where('email', 'mariama@client.test')->first();
        $c = $mariama->customer;
        $this->complete($this->booking($c))->assertOk();

        $this->as($mariama)->getJson('/api/v1/me/loyalty')->assertOk()
            ->assertJsonPath('data.stamps', 1)->assertJsonPath('data.goal', 3)->assertJsonPath('data.history.0.kind', 'earned')
            ->assertJsonPath('data.history.0.service_name', 'Resserrage twist simple');

        $row = collect($this->as($this->admin())->getJson('/api/v1/admin/customers?search=Mariama')->assertOk()->json('data'))->firstWhere('id', $c->id);
        $this->assertSame(['stamps' => 1, 'goal' => 3, 'reward_available' => false, 'reward_booking' => null], $row['loyalty']);

        $analyst = $this->staff('analyst');
        $week = ['from' => now()->subDays(3)->toDateString(), 'to' => now()->addDays(10)->toDateString()];
        foreach ($this->as($analyst)->getJson('/api/v1/admin/bookings?'.http_build_query($week))->assertOk()->json('data') as $b) {
            $this->assertNull($b['loyalty']);
        }
    }

    public function test_la_permission_existe_apres_migration_seule(): void
    {
        // La migration relance la synchronisation des rôles : la production la reçoit sans « db:seed »
        $this->assertTrue($this->admin()->can('loyalty.adjust'));
        $this->assertFalse(Role::findByName('manager', 'web')->hasPermissionTo('loyalty.adjust'));
        $this->assertTrue((bool) Service::where('slug', 'resserrage-micro-twist')->value('loyalty_eligible'));
        $this->assertFalse((bool) Service::where('slug', 'twist-simple')->value('loyalty_eligible'));
    }
}
