<?php

namespace Tests\Feature;

use App\Actions\Admin\ChangeBookingStatusAction;
use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\LoyaltyStamp;
use App\Models\Service;
use App\Services\Loyalty\LoyaltyCard;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * QA du 31 décembre 2026 (docs/qa/2026-12-31-carte-fidelite.md) : CONCURRENCE réelle sur MySQL (REPEATABLE READ),
 * avec deux connexions et des données validées (pas de transaction de test). Reproduit, sans sleep, l'ordre exact de
 * deux postes : le poste 2 lit la base (instantané InnoDB) AVANT d'attendre le verrou de la fiche cliente, puis
 * vérifie le solde APRÈS la validation du poste 1, avec son ancien instantané.
 *
 * DatabaseMigrations : migrate:fresh avant, migrate:rollback de TOUTES les migrations après (teste aussi down()).
 */
class LoyaltyCardConcurrencyTest extends TestCase
{
    use DatabaseMigrations;

    protected bool $seed = false;

    private function secondConnection(): void
    {
        config(['database.connections.mysql_poste2' => config('database.connections.mysql')]);
    }

    /** Ce que fait le poste 2 avant de prendre le verrou de la cliente : verrou du rendez-vous + lectures simples */
    private function poste2Snapshot(Booking $b): void
    {
        DB::setDefaultConnection('mysql_poste2');
        DB::beginTransaction();
        Booking::query()->whereKey($b->id)->lockForUpdate()->with(['customer', 'service'])->firstOrFail();
        DB::setDefaultConnection('mysql');
    }

    private function poste2(callable $fn): void
    {
        DB::setDefaultConnection('mysql_poste2');
        try {
            $fn();
            DB::commit();
        } catch (ValidationException $e) {
            DB::rollBack(); // refus propre du poste 2 (« offert déjà appliqué ») : c'est le comportement attendu
        } finally {
            DB::setDefaultConnection('mysql');
        }
    }

    private function booking(Customer $c, int $n, bool $past): Booking
    {
        $s = Service::where('slug', 'resserrage-twist')->firstOrFail();
        $start = ($past ? now()->subDays(2) : now()->addDays(5))->setTime(8, 0)->addMinutes(150 * $n);

        return tap(Booking::query()->firstOrFail()->replicate(['active_slot'])->forceFill([
            'reference' => 'RDV-CC-'.$n, 'customer_id' => $c->id, 'service_id' => $s->id, 'status' => 'confirmed',
            'starts_at' => $start, 'ends_at' => $start->copy()->addHour(), 'service_name' => $s->name,
            'price' => $s->price, 'loyalty_discount' => 0, 'completed_at' => null, 'cancelled_at' => null,
        ]))->saveQuietly();
    }

    public function test_la_permission_loyalty_adjust_existe_sans_db_seed(): void
    {
        $this->assertTrue(Permission::where('name', 'loyalty.adjust')->exists());
        $this->assertTrue(Role::findByName('super_admin', 'web')->hasPermissionTo('loyalty.adjust'));
        $this->assertFalse(Role::findByName('manager', 'web')->hasPermissionTo('loyalty.adjust'));
    }

    public function test_deux_postes_ne_peuvent_pas_offrir_deux_resserrages_avec_la_meme_carte(): void
    {
        $this->seed();
        $this->secondConnection();
        $c = Customer::create(['first_name' => 'Awa', 'last_name' => 'Concurrence', 'phone' => '770009999']);
        foreach (range(1, 3) as $i) {
            LoyaltyStamp::create(['customer_id' => $c->id, 'kind' => 'adjust_add', 'delta' => 1, 'reason' => 'QA concurrence']);
        }
        $a = $this->booking($c, 1, false);
        $b = $this->booking($c, 2, false);

        $this->poste2Snapshot($b);                         // poste 2 : rendez-vous B verrouillé, base lue
        app(LoyaltyCard::class)->applyReward($a);          // poste 1 : offert sur A, validé
        $this->poste2(fn () => app(LoyaltyCard::class)->applyReward(Booking::on('mysql_poste2')->find($b->id)));

        $this->assertSame(1, Booking::query()->where('customer_id', $c->id)->where('loyalty_discount', '>', 0)->count(),
            'Double offert : les deux rendez-vous sont à 0 F avec une seule carte pleine');
    }

    public function test_deux_resserrages_termines_en_meme_temps_apres_expiration_un_seul_remise_a_zero(): void
    {
        $this->seed();
        $this->secondConnection();
        $c = Customer::create(['first_name' => 'Awa', 'last_name' => 'Expiration', 'phone' => '770008888']);
        Carbon::setTestNow(now()->subMonths(13));
        foreach (range(1, 3) as $i) {
            LoyaltyStamp::create(['customer_id' => $c->id, 'kind' => 'earned', 'delta' => 1]);
        }
        Carbon::setTestNow();
        $b1 = $this->booking($c, 3, true);
        $b2 = $this->booking($c, 4, true);

        $this->poste2Snapshot($b2);
        app(ChangeBookingStatusAction::class)->execute($b1, BookingStatus::Completed);
        try {
            $this->poste2(fn () => app(ChangeBookingStatusAction::class)->execute(Booking::on('mysql_poste2')->find($b2->id), BookingStatus::Completed));
        } catch (\Throwable $e) {
            // un refus propre serait acceptable ; un solde faux ne l'est pas
        }

        $this->assertSame(1, LoyaltyStamp::where('customer_id', $c->id)->where('kind', 'expired')->count(), 'Deux lignes « expired »');
        $this->assertSame(2, app(LoyaltyCard::class)->status($c->fresh())['stamps']);
    }
}
