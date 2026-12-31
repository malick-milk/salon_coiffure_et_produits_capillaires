<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * Revue QA du 29 décembre 2026 : vues « À traiter » (commandes) et « À confirmer » (planning),
 * ouvertes par la pastille du menu (maquette ErpListesFiltrees). Permissions, anonymisation,
 * validation des dates, pagination.
 */
class AdminListesATraiterTest extends TestCase
{
    use RefreshDatabase;

    private function staff(string $role): User
    {
        return tap(User::factory()->create())->assignRole($role);
    }

    private function admin(): User
    {
        return User::where('email', 'admin@dabohair.test')->first();
    }

    public function test_visiteur_401_cliente_403_sur_les_deux_vues(): void
    {
        $this->getJson('/api/v1/admin/orders?to_process=1')->assertUnauthorized();
        $this->getJson('/api/v1/admin/bookings?to_confirm=1')->assertUnauthorized();
        $client = User::where('email', 'mariama@client.test')->first();
        $this->actingAs($client)->getJson('/api/v1/admin/orders?to_process=1')->assertForbidden();
        $this->actingAs($client)->getJson('/api/v1/admin/bookings?to_confirm=1')->assertForbidden();
    }

    /** Depuis le 31 décembre 2026, la caisse voit le planning (elle applique le resserrage offert, décision d'Awa) */
    public function test_la_caissiere_voit_les_rendez_vous_et_le_magasinier_ni_l_un_ni_l_autre(): void
    {
        $this->actingAs($this->staff('cashier'))->getJson('/api/v1/admin/bookings?to_confirm=1')->assertOk();
        $this->actingAs($this->staff('cashier'))->getJson('/api/v1/admin/orders?to_process=1')->assertOk();
        $this->actingAs($this->staff('stock_keeper'))->getJson('/api/v1/admin/orders?to_process=1')->assertForbidden();
        $this->actingAs($this->staff('stock_keeper'))->getJson('/api/v1/admin/bookings?to_confirm=1')->assertForbidden();
    }

    public function test_l_analyste_voit_les_listes_a_traiter_sans_nom_ni_telephone_ni_note(): void
    {
        Carbon::setTestNow('2026-12-28 10:00:00');
        $model = Booking::query()->firstOrFail();
        $model->replicate(['active_slot'])->forceFill(['reference' => 'RDV-Q-1', 'status' => 'pending', 'starts_at' => '2027-01-05 10:00:00', 'ends_at' => '2027-01-05 11:00:00', 'customer_notes' => 'Note privée'])->saveQuietly();
        $analyst = $this->staff('analyst');

        $orders = $this->actingAs($analyst)->getJson('/api/v1/admin/orders?to_process=1')->assertOk()->json('data');
        foreach ($orders as $o) {
            $this->assertNull($o['customer_phone']);
            $this->assertStringStartsWith('Client', $o['customer_name']);
        }
        $bookings = $this->getJson('/api/v1/admin/bookings?to_confirm=1')->assertOk()->json('data');
        $this->assertNotEmpty($bookings);
        foreach ($bookings as $b) {
            $this->assertNull($b['customer_phone']);
            $this->assertNull($b['customer_notes']);
        }
        Carbon::setTestNow();
    }

    public function test_to_confirm_a_zero_garde_les_dates_obligatoires(): void
    {
        $this->actingAs($this->admin());
        $this->getJson('/api/v1/admin/bookings?to_confirm=0')->assertUnprocessable()->assertJsonValidationErrors(['from', 'to']);
        $this->getJson('/api/v1/admin/bookings?to_confirm=abc')->assertUnprocessable()->assertJsonValidationErrors(['to_confirm']);
        $this->getJson('/api/v1/admin/orders?to_process=abc')->assertUnprocessable()->assertJsonValidationErrors(['to_process']);
    }

    public function test_pagination_de_la_vue_a_traiter_sans_doublon_ni_oubli_meme_avec_des_heures_identiques(): void
    {
        Order::query()->update(['status' => 'delivered']);
        $model = Order::query()->firstOrFail();
        // 25 commandes reçues à la même seconde (import, commandes de caisse saisies d'un coup) : 2 pages
        for ($i = 1; $i <= 25; $i++) {
            $model->replicate()->forceFill(['reference' => sprintf('CMD-Q-%02d', $i), 'status' => 'pending', 'placed_at' => '2026-12-28 10:00:00'])->saveQuietly();
        }
        $this->actingAs($this->admin());
        $p1 = $this->getJson('/api/v1/admin/orders?to_process=1&page=1')->assertOk();
        $p2 = $this->getJson('/api/v1/admin/orders?to_process=1&page=2')->assertOk();
        $this->assertSame(25, $p1->json('meta.total'));
        $this->assertSame(2, $p1->json('meta.last_page'));
        $refs = array_merge(array_column($p1->json('data'), 'reference'), array_column($p2->json('data'), 'reference'));
        $this->assertCount(25, $refs);
        $this->assertCount(25, array_unique($refs), 'Une commande apparaît sur les deux pages (ou une autre manque) : ordre non déterministe');
        $this->assertSame($p1->json('meta.total'), $this->getJson('/api/v1/admin/counters')->json('data.orders_to_process'));
    }

    public function test_la_vue_a_traiter_se_combine_avec_paiement_et_recherche_mais_reste_dans_les_statuts_a_traiter(): void
    {
        Order::query()->update(['status' => 'delivered']);
        $model = Order::query()->firstOrFail();
        $model->replicate()->forceFill(['reference' => 'CMD-Q-PAYEE', 'status' => 'confirmed', 'payment_status' => 'paid'])->saveQuietly();
        $model->replicate()->forceFill(['reference' => 'CMD-Q-DUE', 'status' => 'pending', 'payment_status' => 'unpaid'])->saveQuietly();
        $this->actingAs($this->admin());
        $this->assertSame(['CMD-Q-DUE'], array_column($this->getJson('/api/v1/admin/orders?to_process=1&payment_status=unpaid')->json('data'), 'reference'));
        $this->assertSame(['CMD-Q-PAYEE'], array_column($this->getJson('/api/v1/admin/orders?to_process=1&search=PAYEE')->json('data'), 'reference'));
        // Un statut hors « à traiter » passé à la main dans l'adresse ne fait pas sortir de la vue
        $this->assertSame([], $this->getJson('/api/v1/admin/orders?to_process=1&status=delivered')->json('data'));
    }
}
