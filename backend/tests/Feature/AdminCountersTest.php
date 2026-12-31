<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Pastilles du menu de l'ERP : nombre de commandes à traiter et de rendez-vous à confirmer (28 décembre 2026) */
class AdminCountersTest extends TestCase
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

    public function test_visiteur_401_et_cliente_403(): void
    {
        $this->getJson('/api/v1/admin/counters')->assertUnauthorized();
        $this->actingAs(User::where('email', 'mariama@client.test')->first())->getJson('/api/v1/admin/counters')->assertForbidden();
    }

    public function test_un_role_sans_commandes_ni_planning_recoit_403(): void
    {
        $this->actingAs($this->staff('stock_keeper'))->getJson('/api/v1/admin/counters')->assertForbidden();
    }

    public function test_compte_les_commandes_recues_confirmees_ou_en_preparation_seulement(): void
    {
        Order::query()->update(['status' => 'delivered']);
        $model = Order::query()->firstOrFail();
        foreach (['pending', 'confirmed', 'preparing', 'ready', 'shipped', 'delivered', 'cancelled'] as $k => $status) {
            $model->replicate()->forceFill(['reference' => 'CMD-T-'.$k, 'status' => $status])->saveQuietly();
        }

        $this->actingAs($this->admin())->getJson('/api/v1/admin/counters')->assertOk()->assertJsonPath('data.orders_to_process', 3);
        // Même chiffre que la carte « À traiter » du tableau de bord
        $this->getJson('/api/v1/admin/dashboard')->assertJsonPath('data.orders_to_process', 3);
    }

    public function test_compte_les_rendez_vous_en_attente_a_venir_pas_ceux_deja_passes(): void
    {
        Carbon::setTestNow('2026-12-28 10:00:00');
        Booking::query()->update(['status' => 'completed']);
        $model = Booking::query()->firstOrFail();
        $add = fn (string $ref, string $status, string $start) => $model->replicate(['active_slot'])->forceFill(['reference' => $ref, 'status' => $status, 'starts_at' => $start, 'ends_at' => Carbon::parse($start)->addHour()])->saveQuietly();
        $add('RDV-T-1', 'pending', '2026-12-28 15:00:00');   // à confirmer
        $add('RDV-T-2', 'pending', '2027-01-04 09:00:00');   // à confirmer
        $add('RDV-T-3', 'pending', '2026-12-27 09:00:00');   // passé : trop tard pour confirmer
        $add('RDV-T-4', 'confirmed', '2026-12-29 09:00:00'); // déjà confirmé

        $this->actingAs($this->admin())->getJson('/api/v1/admin/counters')->assertOk()->assertJsonPath('data.bookings_to_confirm', 2);
        $this->getJson('/api/v1/admin/dashboard')->assertJsonPath('data.bookings_to_confirm', 2);
        Carbon::setTestNow();
    }

    public function test_chaque_role_ne_recoit_que_les_compteurs_de_ses_rubriques_et_uniquement_des_nombres(): void
    {
        // Coiffeuse : les rendez-vous, pas les commandes
        $stylist = $this->actingAs($this->staff('stylist'))->getJson('/api/v1/admin/counters')->assertOk()->json('data');
        $this->assertSame(['bookings_to_confirm'], array_keys($stylist));
        // Caissière : les commandes, pas les rendez-vous
        $cashier = $this->actingAs($this->staff('cashier'))->getJson('/api/v1/admin/counters')->assertOk()->json('data');
        $this->assertSame(['orders_to_process', 'bookings_to_confirm'], array_keys($cashier)); // la caisse voit le planning depuis le 31/12/2026 (carte de fidélité)
        // Analyste et propriétaire : les deux, des entiers et rien d'autre (aucun nom, aucun téléphone)
        foreach (['analyst', 'super_admin'] as $role) {
            $data = $this->actingAs($this->staff($role))->getJson('/api/v1/admin/counters')->assertOk()->json('data');
            $this->assertEqualsCanonicalizing(['orders_to_process', 'bookings_to_confirm'], array_keys($data));
            foreach ($data as $value) {
                $this->assertIsInt($value);
            }
        }
    }

    public function test_la_vue_a_traiter_liste_les_memes_commandes_que_la_pastille_la_plus_ancienne_en_premier(): void
    {
        Order::query()->update(['status' => 'delivered']);
        $model = Order::query()->firstOrFail();
        $add = fn (string $ref, string $status, $placed) => $model->replicate()->forceFill(['reference' => $ref, 'status' => $status, 'placed_at' => $placed])->saveQuietly();
        // Dates relatives : les commandes de démo le sont aussi (« il y a 2 jours »), des dates fixes finissaient plus anciennes qu'elles
        $add('CMD-T-RECENTE', 'pending', now()->subHour());
        $add('CMD-T-ANCIENNE', 'confirmed', now()->subDays(3));
        $add('CMD-T-PREPA', 'preparing', now()->subHours(5));
        $add('CMD-T-PRETE', 'ready', now()->subDays(4)); // attend la cliente : pas à traiter

        $this->actingAs($this->admin());
        $refs = collect($this->getJson('/api/v1/admin/orders?to_process=1')->assertOk()->json('data'))->pluck('reference')->all();
        $this->assertSame(['CMD-T-ANCIENNE', 'CMD-T-PREPA', 'CMD-T-RECENTE'], $refs);
        $this->assertSame(count($refs), $this->getJson('/api/v1/admin/counters')->json('data.orders_to_process'));
        // Sans le filtre : toutes les commandes, la plus récente en premier (inchangé)
        $this->assertSame('CMD-T-RECENTE', $this->getJson('/api/v1/admin/orders')->json('data.0.reference'));
    }

    public function test_la_vue_a_confirmer_liste_tous_les_rendez_vous_en_attente_toutes_semaines_confondues(): void
    {
        Carbon::setTestNow('2026-12-28 10:00:00');
        Booking::query()->update(['status' => 'completed']);
        $model = Booking::query()->firstOrFail();
        $add = fn (string $ref, string $status, string $start) => $model->replicate(['active_slot'])->forceFill(['reference' => $ref, 'status' => $status, 'starts_at' => $start, 'ends_at' => Carbon::parse($start)->addHour()])->saveQuietly();
        $add('RDV-T-LOIN', 'pending', '2027-01-11 14:00:00');   // une autre semaine : invisible dans la vue « Semaine »
        $add('RDV-T-PROCHE', 'pending', '2026-12-30 10:30:00');
        $add('RDV-T-PASSE', 'pending', '2026-12-27 09:00:00');  // passé : plus à confirmer
        $add('RDV-T-OK', 'confirmed', '2026-12-29 09:00:00');

        $this->actingAs($this->admin());
        $refs = collect($this->getJson('/api/v1/admin/bookings?to_confirm=1')->assertOk()->json('data'))->pluck('reference')->all();
        $this->assertSame(['RDV-T-PROCHE', 'RDV-T-LOIN'], $refs);
        // La vue « Semaine » exige toujours ses dates
        $this->getJson('/api/v1/admin/bookings')->assertUnprocessable();
        Carbon::setTestNow();
    }
}
