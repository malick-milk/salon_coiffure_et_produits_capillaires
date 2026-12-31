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
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * QA du 31 décembre 2026 (docs/qa/2026-12-31-carte-fidelite.md) : cas limites et droits de la carte de fidélité,
 * en complément de LoyaltyCardTest.
 */
class LoyaltyCardEdgeCasesTest extends TestCase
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

    private function as(User $user): static
    {
        $this->flushSession();
        $this->app['auth']->forgetGuards();

        return $this->actingAs($user);
    }

    private function customer(string $phone = '770002222'): Customer
    {
        return Customer::create(['first_name' => 'Ndèye', 'last_name' => "N'Diaye", 'phone' => $phone]);
    }

    private function booking(Customer $customer, string $slug = 'resserrage-twist', string $status = 'confirmed', bool $past = true): Booking
    {
        $service = Service::where('slug', $slug)->firstOrFail();
        $start = $past ? now()->subDays(2)->setTime(8, 0)->addMinutes(150 * $this->slot++) : now()->addDays(5)->setTime(8, 0)->addMinutes(150 * $this->slot++);

        return tap(Booking::query()->firstOrFail()->replicate(['active_slot'])->forceFill([
            'reference' => 'RDV-QA-'.$this->slot.'-'.$customer->id, 'customer_id' => $customer->id, 'service_id' => $service->id,
            'status' => $status, 'starts_at' => $start, 'ends_at' => $start->copy()->addMinutes($service->duration_minutes),
            'service_name' => $service->name, 'price' => $service->price, 'loyalty_discount' => 0,
            'completed_at' => null, 'cancelled_at' => null,
        ]))->saveQuietly();
    }

    private function complete(Booking $b): TestResponse
    {
        return $this->as($this->admin())->patchJson("/api/v1/admin/bookings/{$b->reference}/status", ['status' => 'completed']);
    }

    private function fullCard(Customer $c): void
    {
        foreach (range(1, 3) as $i) {
            $this->complete($this->booking($c))->assertOk();
        }
    }

    private function card(Customer $c): array
    {
        return app(LoyaltyCard::class)->status($c->fresh());
    }

    public function test_seul_le_personnel_avec_bookings_manage_applique_ou_retire_l_offert(): void
    {
        $c = $this->customer();
        $this->fullCard($c);
        $next = $this->booking($c, 'resserrage-twist', 'confirmed', past: false);
        $url = "/api/v1/admin/bookings/{$next->reference}/loyalty-reward";

        foreach (['stylist', 'analyst', 'stock_keeper', 'customer'] as $role) {
            $this->as($this->staff($role))->postJson($url)->assertForbidden();
            $this->as($this->staff($role))->deleteJson($url)->assertForbidden();
        }
        $this->as(User::where('email', 'mariama@client.test')->first())->postJson($url)->assertForbidden();
        $this->flushSession();
        $this->app['auth']->forgetGuards();
        $this->postJson($url)->assertUnauthorized();

        $this->assertSame(0, $next->fresh()->loyalty_discount);
        // La caisse (décision d'Awa du 31 décembre 2026 : elle voit la cliente arriver) applique, et peut retirer
        $this->as($this->staff('cashier'))->postJson($url)->assertOk()->assertJsonPath('data.price', 0);
        $this->as($this->staff('cashier'))->deleteJson($url)->assertOk()->assertJsonPath('data.price', 5000);
        // Le manager (bookings.manage) aussi ; la correction des tampons reste à la propriétaire
        $this->as($this->staff('manager'))->postJson($url)->assertOk()->assertJsonPath('data.price', 0);
        $this->as($this->staff('cashier'))->postJson("/api/v1/admin/customers/{$c->id}/loyalty-adjustments", ['delta' => 1, 'reason' => 'Essai caisse'])->assertForbidden();
    }

    public function test_la_cliente_ne_voit_ni_le_motif_ni_l_auteur_d_une_correction(): void
    {
        $mariama = User::where('email', 'mariama@client.test')->first();
        app(LoyaltyCard::class)->adjust($mariama->customer, 1, 'Note interne : cliente difficile', $this->admin());

        $json = $this->as($mariama)->getJson('/api/v1/me/loyalty')->assertOk()->json('data');
        $this->assertSame(['date', 'kind', 'delta', 'service_name'], array_keys($json['history'][0]));
        $this->assertStringNotContainsString('cliente difficile', json_encode($json));
    }

    public function test_offert_impossible_sur_un_rendez_vous_termine_annule_ou_absent(): void
    {
        $c = $this->customer();
        $this->fullCard($c);
        foreach (['completed', 'cancelled', 'no_show'] as $status) {
            $b = $this->booking($c, 'resserrage-twist', $status);
            $this->as($this->admin())->postJson("/api/v1/admin/bookings/{$b->reference}/loyalty-reward")
                ->assertUnprocessable()->assertJsonValidationErrors('booking');
        }
        $this->assertTrue($this->card($c)['reward_available']);
    }

    public function test_offert_termine_ne_peut_plus_etre_retire(): void
    {
        $c = $this->customer();
        $this->fullCard($c);
        $reward = $this->booking($c);
        $this->as($this->admin())->postJson("/api/v1/admin/bookings/{$reward->reference}/loyalty-reward")->assertOk();
        $this->complete($reward)->assertOk();

        $this->as($this->admin())->deleteJson("/api/v1/admin/bookings/{$reward->reference}/loyalty-reward")
            ->assertUnprocessable()->assertJsonValidationErrors('booking');
        $this->assertSame([0, 5000], [$reward->fresh()->price, $reward->fresh()->loyalty_discount]);
    }

    public function test_offert_absent_la_cliente_garde_ses_tampons(): void
    {
        $c = $this->customer();
        $this->fullCard($c);
        $reward = $this->booking($c);
        app(LoyaltyCard::class)->applyReward($reward);
        $this->as($this->admin())->patchJson("/api/v1/admin/bookings/{$reward->reference}/status", ['status' => 'no_show'])->assertOk();

        $this->assertSame(3, $this->card($c)['stamps']);
        $this->assertTrue($this->card($c)['reward_available']);
        $this->assertSame(0, LoyaltyStamp::where('customer_id', $c->id)->where('kind', 'redeemed')->count());
    }

    public function test_resserrage_payant_termine_pendant_que_l_offert_attend_le_tampon_en_plus_reste(): void
    {
        $c = $this->customer();
        $this->fullCard($c);
        $reward = $this->booking($c);
        app(LoyaltyCard::class)->applyReward($reward);
        $this->complete($this->booking($c))->assertOk(); // 4e tampon gagné avant le resserrage offert
        $this->assertSame(4, $this->card($c)['stamps']);
        $this->complete($reward)->assertOk();

        $this->assertSame(1, $this->card($c)['stamps']);
        $this->assertFalse($this->card($c)['reward_available']);
    }

    public function test_tampons_expires_l_offert_ne_peut_pas_etre_applique(): void
    {
        $c = $this->customer();
        Carbon::setTestNow(now()->subMonths(13));
        $this->fullCard($c);
        Carbon::setTestNow();
        $next = $this->booking($c, 'resserrage-twist', 'confirmed', past: false);

        $this->assertSame(0, $this->card($c)['stamps']);
        $this->as($this->admin())->postJson("/api/v1/admin/bookings/{$next->reference}/loyalty-reward")->assertUnprocessable();
    }

    public function test_expiration_en_fin_de_mois_et_annee_bissextile(): void
    {
        $c = $this->customer();
        Carbon::setTestNow(Carbon::parse('2028-02-29 10:00:00'));
        LoyaltyStamp::create(['customer_id' => $c->id, 'kind' => 'adjust_add', 'delta' => 1, 'reason' => 'Test QA bissextile']);
        $this->assertSame('2029-02-28', $this->card($c)['expires_on']);

        Carbon::setTestNow(Carbon::parse('2029-02-28 09:59:59'));
        $this->assertSame(1, $this->card($c)['stamps']);
        Carbon::setTestNow(Carbon::parse('2029-02-28 10:00:01'));
        $this->assertSame(0, $this->card($c)['stamps']);
        Carbon::setTestNow();
    }

    public function test_correction_moins_un_apres_expiration_refusee_et_jamais_sous_zero(): void
    {
        $c = $this->customer();
        Carbon::setTestNow(now()->subMonths(13));
        $this->complete($this->booking($c))->assertOk();
        Carbon::setTestNow();

        $this->as($this->admin())->postJson("/api/v1/admin/customers/{$c->id}/loyalty-adjustments", ['delta' => -1, 'reason' => 'Erreur de saisie'])
            ->assertUnprocessable()->assertJsonValidationErrors('delta');
        $this->assertSame(0, LoyaltyStamp::where('customer_id', $c->id)->where('kind', 'adjust_remove')->count());
        $this->assertSame(0, $this->card($c)['stamps']);
        // Motif fait seulement d'espaces : refusé
        $this->as($this->admin())->postJson("/api/v1/admin/customers/{$c->id}/loyalty-adjustments", ['delta' => 1, 'reason' => '      '])
            ->assertUnprocessable()->assertJsonValidationErrors('reason');
    }

    public function test_l_espace_client_montre_le_rendez_vous_offert(): void
    {
        $mariama = User::where('email', 'mariama@client.test')->first();
        $c = $mariama->customer;
        $this->fullCard($c);
        $reward = $this->booking($c, 'resserrage-twist', 'confirmed', past: false);
        app(LoyaltyCard::class)->applyReward($reward);

        $this->as($mariama)->getJson('/api/v1/me/loyalty')->assertOk()
            ->assertJsonPath('data.reward_booking', $reward->reference)->assertJsonPath('data.reward_available', false);
        $row = collect($this->as($mariama)->getJson('/api/v1/me/bookings')->assertOk()->json('data'))->firstWhere('reference', $reward->reference);
        $this->assertSame([0, 5000], [$row['price'], $row['loyalty_discount']]);
    }
}
