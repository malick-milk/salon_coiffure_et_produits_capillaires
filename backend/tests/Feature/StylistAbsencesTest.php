<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\Service;
use App\Models\Stylist;
use App\Models\StylistTimeOff;
use App\Models\User;
use App\Notifications\BookingCancelledBySalon;
use App\Notifications\BookingReassigned;
use Database\Seeders\SalonTestScenarioSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Coiffeuses : visible ou masquée, absences, rendez-vous à confier ou annuler (maquettes validées le 20 décembre 2026) */
class StylistAbsencesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-19 10:00:00', 'UTC')); // samedi
        parent::setUp();
        $this->seed(SalonTestScenarioSeeder::class); // Fatou et Bineta ; Bineta ne fait pas les nattes collées
        $this->travelTo(Carbon::parse('2026-12-19 10:00:00', 'UTC'));
    }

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

    private function stylist(string $name): Stylist
    {
        return Stylist::where('display_name', $name)->firstOrFail();
    }

    private function booking(Stylist $s, string $at, string $slug = 'soin-profond-karite'): Booking
    {
        $service = Service::where('slug', $slug)->firstOrFail();
        $start = Carbon::parse($at, 'UTC');

        return Booking::create([
            'reference' => 'RDV-T-'.uniqid(), 'customer_id' => Customer::create(['first_name' => 'Ndèye', 'last_name' => 'Faye', 'phone' => '77'.random_int(1000000, 9999999), 'email' => 'ndeye'.uniqid().'@example.test'])->id,
            'service_id' => $service->id, 'stylist_id' => $s->id, 'source' => 'online', 'status' => BookingStatus::Confirmed,
            'starts_at' => $start, 'ends_at' => $start->copy()->addMinutes($service->duration_minutes + $service->buffer_minutes),
            'service_name' => $service->name, 'duration_minutes' => $service->duration_minutes, 'price' => $service->price,
        ]);
    }

    private function publicNames(): array
    {
        $this->flushSession();
        $this->app['auth']->forgetGuards();

        return collect($this->getJson('/api/v1/stylists')->assertOk()->json('data'))->pluck('display_name')->all();
    }

    public function test_seules_la_gerante_et_le_manager_gerent_les_coiffeuses(): void
    {
        foreach (['cashier', 'stylist', 'stock_keeper', 'analyst', 'customer'] as $role) {
            $this->actingAsRole($role);
            $this->getJson('/api/v1/admin/stylists')->assertForbidden();
            $this->postJson('/api/v1/admin/stylists/'.$this->stylist('Fatou')->id.'/absences', [])->assertForbidden();
        }
        foreach (['super_admin', 'manager'] as $role) {
            $this->actingAsRole($role);
            $this->getJson('/api/v1/admin/stylists')->assertOk()->assertJsonFragment(['display_name' => 'Fatou']);
        }
    }

    public function test_une_coiffeuse_masquee_disparait_du_site_et_de_la_premiere_libre(): void
    {
        $this->actingAsRole('manager');
        $this->patchJson('/api/v1/admin/stylists/'.$this->stylist('Bineta')->id, ['is_active' => false])->assertOk();

        $this->assertNotContains('Bineta', $this->publicNames());
        $this->assertContains('Fatou', $this->publicNames());
    }

    public function test_absente_aujourdhui_elle_est_cachee_puis_revient_seule_apres_la_date_de_fin(): void
    {
        $this->actingAsRole('super_admin');
        $fatou = $this->stylist('Fatou');
        $this->postJson("/api/v1/admin/stylists/{$fatou->id}/absences", ['reason' => 'sick', 'from' => '2026-12-19', 'to' => '2026-12-23', 'all_day' => true])
            ->assertCreated()->assertJsonPath('data.0.to', '2026-12-23')->assertJsonPath('data.0.all_day', true);

        $this->assertNotContains('Fatou', $this->publicNames());
        // Le motif reste dans l'ERP : rien sur le site public
        $this->assertStringNotContainsString('sick', $this->getJson('/api/v1/stylists')->getContent());

        $this->travelTo(Carbon::parse('2026-12-24 08:00:00', 'UTC'));
        $this->assertContains('Fatou', $this->publicNames());
    }

    public function test_pendant_labsence_aucun_creneau_meme_avec_premiere_coiffeuse_libre(): void
    {
        $this->actingAsRole('manager');
        $fatou = $this->stylist('Fatou');
        $this->postJson("/api/v1/admin/stylists/{$fatou->id}/absences", ['reason' => 'leave', 'from' => '2026-12-21', 'to' => '2026-12-23', 'all_day' => true])->assertCreated();

        // Nattes collées : seule Fatou les fait. Lundi 21 : aucun créneau, même en « peu importe »
        $nattes = Service::where('slug', 'nattes-collees')->value('id');
        $this->flushSession();
        $this->app['auth']->forgetGuards();
        $day = $this->getJson("/api/v1/availability?service_id={$nattes}&date=2026-12-21")->assertOk()->json('data');
        $this->assertSame([], array_values(array_filter($day['slots'] ?? [], fn ($s) => $s['available'])));

        // Et une réservation forcée est refusée
        $this->postJson('/api/v1/bookings', [
            'service_id' => $nattes, 'stylist_id' => null, 'date' => '2026-12-21', 'time' => '10:00', 'consent' => true, 'notes' => null,
            'customer' => ['first_name' => 'Khady', 'last_name' => 'Fall', 'phone' => '76 111 22 33', 'email' => null],
        ])->assertStatus(409);
    }

    public function test_absence_de_quelques_heures_bloque_ces_heures_chaque_jour_sans_cacher_la_coiffeuse(): void
    {
        $this->actingAsRole('manager');
        $fatou = $this->stylist('Fatou');
        $this->postJson("/api/v1/admin/stylists/{$fatou->id}/absences", ['reason' => 'training', 'from' => '2026-12-19', 'to' => '2026-12-21', 'all_day' => false, 'start_time' => '09:00', 'end_time' => '12:00'])
            ->assertCreated()->assertJsonCount(3, 'data');
        $this->assertSame(3, StylistTimeOff::where('stylist_id', $fatou->id)->count());
        $this->assertContains('Fatou', $this->publicNames()); // quelques heures : toujours proposée

        $this->actingAsRole('manager');
        $this->postJson("/api/v1/admin/stylists/{$fatou->id}/absences", ['reason' => 'training', 'from' => '2026-12-22', 'to' => '2026-12-22', 'all_day' => false, 'start_time' => '12:00', 'end_time' => '09:00'])
            ->assertUnprocessable()->assertJsonValidationErrors('end_time');
        $this->postJson("/api/v1/admin/stylists/{$fatou->id}/absences", ['reason' => 'vacances', 'from' => '2026-12-10', 'to' => '2026-12-11', 'all_day' => true])
            ->assertUnprocessable()->assertJsonValidationErrors('reason');
    }

    public function test_les_rendez_vous_pendant_labsence_sont_listes_avec_les_coiffeuses_libres(): void
    {
        $fatou = $this->stylist('Fatou');
        $bineta = $this->stylist('Bineta');
        $soin = $this->booking($fatou, '2026-12-21 10:00');                       // Bineta fait les soins : elle peut reprendre
        $nattes = $this->booking($fatou, '2026-12-22 15:00', 'nattes-collees');   // personne d'autre ne fait les nattes
        $this->booking($bineta, '2026-12-23 09:00');                              // Bineta occupée le 23 à 9 h
        $occupe = $this->booking($fatou, '2026-12-23 09:00');
        $this->booking($fatou, '2026-12-28 10:00');                               // après l'absence : pas listé

        $this->actingAsRole('manager');
        $this->postJson("/api/v1/admin/stylists/{$fatou->id}/absences", ['reason' => 'sick', 'from' => '2026-12-21', 'to' => '2026-12-23', 'all_day' => true])->assertCreated();

        $row = collect($this->getJson('/api/v1/admin/stylists')->assertOk()->json('data'))->firstWhere('id', $fatou->id);
        $this->assertSame([$soin->reference, $nattes->reference, $occupe->reference], array_column($row['bookings_to_handle'], 'reference'));
        $this->assertSame([['id' => $bineta->id, 'name' => 'Bineta']], $row['bookings_to_handle'][0]['free_stylists']);
        $this->assertSame([], $row['bookings_to_handle'][1]['free_stylists']);
        $this->assertSame([], $row['bookings_to_handle'][2]['free_stylists']);
        $this->assertSame('sick', $row['absences'][0]['reason']);
    }

    public function test_confier_un_rendez_vous_a_une_coiffeuse_libre_et_refus_si_elle_ne_lest_pas(): void
    {
        $fatou = $this->stylist('Fatou');
        $bineta = $this->stylist('Bineta');
        $soin = $this->booking($fatou, '2026-12-21 10:00');
        $nattes = $this->booking($fatou, '2026-12-22 15:00', 'nattes-collees');
        $this->actingAsRole('manager');

        Notification::fake();
        $this->postJson("/api/v1/admin/bookings/{$soin->reference}/reassign", ['stylist_id' => $bineta->id])->assertOk();
        $this->assertSame($bineta->id, $soin->fresh()->stylist_id);
        // La cliente est prévenue, avec le nom de la nouvelle coiffeuse et jamais le motif de l'absence
        Notification::assertSentTo($soin->customer, BookingReassigned::class, function (BookingReassigned $n) use ($soin) {
            $html = (string) $n->toMail($soin->customer)->render();

            return $n->stylist === 'Bineta' && str_contains($html, 'assuré par') && ! str_contains($html, 'sick') && ! str_contains($html, 'aladie');
        });
        $this->assertDatabaseHas('activity_log', ['log_name' => 'bookings', 'event' => 'reassigned', 'subject_id' => $soin->id]);

        // Bineta ne fait pas les nattes collées (refus : aucun message à la cliente)
        $this->postJson("/api/v1/admin/bookings/{$nattes->reference}/reassign", ['stylist_id' => $bineta->id])->assertUnprocessable()->assertJsonValidationErrors('stylist_id');
        // Bineta absente ce jour-là
        $other = $this->booking($fatou, '2026-12-24 10:00');
        $bineta->timeOff()->create(['starts_at' => '2026-12-24 00:00:00', 'ends_at' => '2026-12-25 00:00:00', 'reason' => 'leave']);
        $this->postJson("/api/v1/admin/bookings/{$other->reference}/reassign", ['stylist_id' => $bineta->id])->assertUnprocessable();
        $this->assertSame($fatou->id, $other->fresh()->stylist_id);
    }

    public function test_annuler_un_rendez_vous_previent_la_cliente_avec_le_motif(): void
    {
        Notification::fake();
        $soin = $this->booking($this->stylist('Fatou'), '2026-12-21 10:00');
        $this->actingAsRole('manager');

        $this->patchJson("/api/v1/admin/bookings/{$soin->reference}/status", ['status' => 'cancelled', 'reason' => 'Votre coiffeuse est indisponible ce jour-là.'])->assertOk();
        $this->assertSame(BookingStatus::Cancelled, $soin->fresh()->status);
        Notification::assertSentTo($soin->customer, BookingCancelledBySalon::class);
    }

    public function test_retirer_une_absence_rend_la_coiffeuse_disponible(): void
    {
        $fatou = $this->stylist('Fatou');
        $this->actingAsRole('manager');
        $id = $this->postJson("/api/v1/admin/stylists/{$fatou->id}/absences", ['reason' => 'other', 'from' => '2026-12-19', 'to' => '2026-12-20', 'all_day' => true])->json('data.0.id');
        $this->assertNotContains('Fatou', $this->publicNames());

        $this->actingAsRole('manager');
        $this->deleteJson("/api/v1/admin/stylist-absences/{$id}")->assertNoContent();
        $this->assertContains('Fatou', $this->publicNames());
    }

    public function test_une_declaration_sur_plusieurs_jours_saffiche_et_se_retire_en_une_fois(): void
    {
        $fatou = $this->stylist('Fatou');
        $this->actingAsRole('manager');
        $id = $this->postJson("/api/v1/admin/stylists/{$fatou->id}/absences", ['reason' => 'training', 'from' => '2026-12-21', 'to' => '2026-12-23', 'all_day' => false, 'start_time' => '09:00', 'end_time' => '12:00'])
            ->assertCreated()->json('data.0.id');

        $row = collect($this->getJson('/api/v1/admin/stylists')->json('data'))->firstWhere('id', $fatou->id);
        $this->assertSame([['id' => $id, 'reason' => 'training', 'all_day' => false, 'from' => '2026-12-21', 'to' => '2026-12-23', 'start_time' => '09:00', 'end_time' => '12:00']], $row['absences']);
        $this->assertFalse($row['absent_now']); // quelques heures : jamais « masquée sur le site »

        $this->deleteJson("/api/v1/admin/stylist-absences/{$id}")->assertNoContent();
        $this->assertSame(0, StylistTimeOff::where('stylist_id', $fatou->id)->count());
    }
}
