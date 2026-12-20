<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\Service;
use App\Models\Stylist;
use App\Models\StylistTimeOff;
use App\Models\User;
use Database\Seeders\SalonTestScenarioSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/**
 * QA (20 décembre 2026) : cas limites des absences et de « Confier à … ».
 * Les tests marqués « EN ÉCHEC VOLONTAIRE » décrivent un bug signalé par la revue QA du commit 1d85694 :
 * ils passeront quand la correction sera faite.
 */
class StylistAbsencesEdgeCasesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-19 15:00:00', 'UTC')); // samedi après-midi
        parent::setUp();
        $this->seed(SalonTestScenarioSeeder::class); // Fatou et Bineta
        $this->travelTo(Carbon::parse('2026-12-19 15:00:00', 'UTC'));
        $this->actingAs(tap(User::factory()->create())->assignRole('manager'));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function stylist(string $name): Stylist
    {
        return Stylist::where('display_name', $name)->firstOrFail();
    }

    private function absence(Stylist $s, array $over = [])
    {
        return $this->postJson("/api/v1/admin/stylists/{$s->id}/absences", ['reason' => 'leave', 'from' => '2026-12-28', 'to' => '2026-12-30', 'all_day' => true, ...$over]);
    }

    // ----- Comportements actuels validés (passent) -----

    public function test_absence_sur_plusieurs_jours_avec_heures_une_ligne_par_jour_meme_a_cheval_sur_lannee(): void
    {
        $fatou = $this->stylist('Fatou');
        $this->absence($fatou, ['from' => '2026-12-31', 'to' => '2027-01-02', 'all_day' => false, 'start_time' => '09:00', 'end_time' => '12:00'])
            ->assertCreated()->assertJsonCount(3, 'data');
        $this->assertSame(
            ['2026-12-31 09:00-12:00', '2027-01-01 09:00-12:00', '2027-01-02 09:00-12:00'],
            StylistTimeOff::where('stylist_id', $fatou->id)->orderBy('starts_at')->get()->map(fn ($t) => $t->starts_at->format('Y-m-d H:i').'-'.$t->ends_at->format('H:i'))->all(),
        );
    }

    public function test_absence_journee_entiere_au_31_decembre_finit_le_1er_janvier_a_minuit(): void
    {
        $fatou = $this->stylist('Fatou');
        $this->absence($fatou, ['from' => '2026-12-31', 'to' => '2026-12-31'])->assertCreated()
            ->assertJsonPath('data.0.from', '2026-12-31')->assertJsonPath('data.0.to', '2026-12-31')->assertJsonPath('data.0.all_day', true);
        $this->assertSame('2027-01-01 00:00:00', StylistTimeOff::where('stylist_id', $fatou->id)->value('ends_at')->format('Y-m-d H:i:s'));
    }

    public function test_deux_clics_simultanes_sur_confier_un_seul_changement(): void
    {
        $fatou = $this->stylist('Fatou');
        $bineta = $this->stylist('Bineta');
        $service = Service::where('slug', 'soin-profond-karite')->firstOrFail();
        $b = Booking::create([
            'reference' => 'RDV-QA-DOUBLE', 'customer_id' => Customer::create(['first_name' => 'Awa', 'last_name' => 'Test', 'phone' => '771234500'])->id,
            'service_id' => $service->id, 'stylist_id' => $fatou->id, 'source' => 'online', 'status' => BookingStatus::Confirmed,
            'starts_at' => '2026-12-29 10:00:00', 'ends_at' => Carbon::parse('2026-12-29 10:00:00')->addMinutes($service->duration_minutes + $service->buffer_minutes),
            'service_name' => $service->name, 'duration_minutes' => $service->duration_minutes, 'price' => $service->price,
        ]);
        $this->postJson('/api/v1/admin/bookings/RDV-QA-DOUBLE/reassign', ['stylist_id' => $bineta->id])->assertOk();
        $this->postJson('/api/v1/admin/bookings/RDV-QA-DOUBLE/reassign', ['stylist_id' => $bineta->id])->assertUnprocessable();
        $this->assertSame($bineta->id, $b->fresh()->stylist_id);
    }

    // ----- EN ÉCHEC VOLONTAIRE : bugs signalés -----

    /** Problème 2 : double envoi ou saisie qui recouvre une absence existante → doublons dans l'ERP */
    public function test_une_absence_qui_chevauche_une_absence_existante_est_refusee(): void
    {
        $fatou = $this->stylist('Fatou');
        $this->absence($fatou)->assertCreated();
        $this->absence($fatou)->assertUnprocessable();
        $this->absence($fatou, ['from' => '2026-12-30', 'to' => '2027-01-02'])->assertUnprocessable();
        $this->assertSame(1, StylistTimeOff::where('stylist_id', $fatou->id)->count());
    }

    /** Problème 6 : « de 8 h à 9 h aujourd'hui » à 15 h est déjà terminée, elle est pourtant enregistrée */
    public function test_une_absence_de_quelques_heures_deja_terminee_aujourdhui_est_refusee(): void
    {
        $this->absence($this->stylist('Fatou'), ['from' => '2026-12-19', 'to' => '2026-12-19', 'all_day' => false, 'start_time' => '08:00', 'end_time' => '09:00'])
            ->assertUnprocessable();
    }

    /** Problème 5 : message serveur en anglais « End time doit être postérieur à start time. » */
    public function test_les_messages_derreur_des_heures_sont_en_francais(): void
    {
        $response = $this->absence($this->stylist('Fatou'), ['all_day' => false, 'start_time' => '12:00', 'end_time' => '09:00'])->assertUnprocessable();
        $message = (string) $response->json('errors.end_time.0');
        $this->assertStringNotContainsString('End time', $message);
        $this->assertStringNotContainsString('start time', $message);
    }

    /** Problème 7 : un rendez-vous déjà passé (resté « confirmé ») peut être confié à une autre coiffeuse */
    public function test_on_ne_confie_pas_un_rendez_vous_deja_passe(): void
    {
        $fatou = $this->stylist('Fatou');
        $service = Service::where('slug', 'soin-profond-karite')->firstOrFail();
        Booking::create([
            'reference' => 'RDV-QA-PASSE', 'customer_id' => Customer::create(['first_name' => 'Awa', 'last_name' => 'Test', 'phone' => '771234501'])->id,
            'service_id' => $service->id, 'stylist_id' => $fatou->id, 'source' => 'online', 'status' => BookingStatus::Confirmed,
            'starts_at' => '2026-12-18 10:00:00', 'ends_at' => Carbon::parse('2026-12-18 10:00:00')->addMinutes($service->duration_minutes + $service->buffer_minutes),
            'service_name' => $service->name, 'duration_minutes' => $service->duration_minutes, 'price' => $service->price,
        ]);
        $this->postJson('/api/v1/admin/bookings/RDV-QA-PASSE/reassign', ['stylist_id' => $this->stylist('Bineta')->id])->assertStatus(422);
    }
}
