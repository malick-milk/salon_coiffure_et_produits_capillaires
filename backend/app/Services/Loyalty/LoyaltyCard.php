<?php

namespace App\Services\Loyalty;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\LoyaltyStamp;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * CARTE DE FIDÉLITÉ DES RESSERRAGES (docs/16_FIDELITE.md, règles validées par Awa le 30 décembre 2026).
 *
 * 3 resserrages terminés : le 4e est offert (même type que celui réservé). Toutes les règles sont ICI, et le
 * navigateur ne décide jamais d'une réduction. L'offert est appliqué par le SALON dans l'ERP, jamais en ligne.
 *
 * Le solde est la somme des lignes du registre loyalty_stamps. Pour éviter que deux requêtes simultanées
 * (double clic, deux onglets) lisent le même solde, chaque écriture verrouille d'abord la fiche de la cliente.
 */
class LoyaltyCard
{
    /** Tampons nécessaires pour un resserrage offert */
    public const GOAL = 3;

    /** Les tampons expirent 12 mois après le DERNIER tampon gagné */
    public const VALIDITY_MONTHS = 12;

    /**
     * Interblocage MySQL (rare : deux clientes passées à « terminé » au même instant, verrous des « trous » d'index en
     * REPEATABLE READ) : Laravel relance la transaction jusqu'à 3 fois au lieu d'afficher une erreur 500.
     */
    public const ATTEMPTS = 3;

    /**
     * État de la carte, pour l'espace client et l'ERP.
     *
     * @return array{stamps:int, goal:int, reward_available:bool, reward_booking:?string, expires_on:?string}
     */
    public function status(Customer $customer): array
    {
        return self::compose($this->rawSum($customer), $this->lastGain($customer), $this->pendingReward($customer)?->reference);
    }

    /**
     * Même état pour toute une liste de clientes en 2 requêtes (liste Clients et planning de l'ERP), au lieu de 3 par ligne.
     *
     * @param  list<int>  $customerIds
     * @return array<int, array{stamps:int, goal:int, reward_available:bool, reward_booking:?string, expires_on:?string}>
     */
    public function summaries(array $customerIds): array
    {
        $ids = array_values(array_unique($customerIds));
        if ($ids === []) {
            return [];
        }
        $stamps = LoyaltyStamp::query()->whereIn('customer_id', $ids)->groupBy('customer_id')
            ->selectRaw('customer_id, SUM(delta) AS total, MAX(CASE WHEN delta > 0 THEN created_at END) AS last_gain')->get()->keyBy('customer_id');
        $pending = Booking::query()->active()->whereIn('customer_id', $ids)->where('loyalty_discount', '>', 0)
            ->orderBy('starts_at')->get(['customer_id', 'reference'])->unique('customer_id')->keyBy('customer_id');

        $out = [];
        foreach ($ids as $id) {
            $row = $stamps->get($id);
            $out[$id] = self::compose((int) ($row->total ?? 0), isset($row->last_gain) ? Carbon::parse($row->last_gain) : null, $pending->get($id)?->reference);
        }

        return $out;
    }

    /** @return array{stamps:int, goal:int, reward_available:bool, reward_booking:?string, expires_on:?string} */
    private static function compose(int $sum, ?Carbon $lastGain, ?string $pendingReference): array
    {
        $expired = $lastGain !== null && $lastGain->copy()->addMonthsNoOverflow(self::VALIDITY_MONTHS)->isPast();
        $stamps = $expired ? 0 : max(0, $sum);

        return [
            'stamps' => $stamps,
            'goal' => self::GOAL,
            'reward_available' => $stamps >= self::GOAL && $pendingReference === null,
            'reward_booking' => $pendingReference, // resserrage offert déjà appliqué sur un rendez-vous à venir
            'expires_on' => $stamps > 0 && $lastGain ? $lastGain->copy()->addMonthsNoOverflow(self::VALIDITY_MONTHS)->toDateString() : null,
        ];
    }

    /**
     * Le SALON applique le resserrage offert sur un rendez-vous (décision d'Awa du 31 décembre 2026) : la caisse voit la
     * cliente, ce qui évite qu'une personne inscrite avec le numéro d'une autre utilise sa récompense (le numéro n'est pas
     * vérifié par SMS à l'inscription), et cela marche aussi pour les clientes qui réservent par téléphone.
     * Une fois appliqué, l'offert est honoré même si le solde baisse ensuite (décision du 31 décembre 2026).
     */
    public function applyReward(Booking $booking): Booking
    {
        return DB::transaction(function () use ($booking) {
            // ORDRE IMPORTANT (bug QA du 31 décembre 2026, double offert) : MySQL (REPEATABLE READ) fige sa « photo » de la
            // base à la PREMIÈRE lecture simple de la transaction. On verrouille donc le rendez-vous puis la cliente AVANT
            // toute lecture simple : le second poste attend, puis voit l'offert déjà appliqué par le premier.
            $booking = Booking::query()->whereKey($booking->getKey())->lockForUpdate()->firstOrFail();
            Customer::query()->whereKey($booking->customer_id)->lockForUpdate()->value('id');
            $booking->load(['customer', 'service']);
            if (! in_array($booking->status, [BookingStatus::Pending, BookingStatus::Confirmed], true)) {
                throw ValidationException::withMessages(['booking' => 'Le resserrage offert s’applique sur un rendez-vous en attente ou confirmé.']);
            }
            if ($booking->loyalty_discount > 0) {
                return $booking; // déjà appliqué (double clic, deux postes) : rien à refaire
            }
            if (! $booking->service?->loyalty_eligible) {
                throw ValidationException::withMessages(['booking' => 'Seul un resserrage peut être offert par la carte de fidélité.']);
            }
            if (! $this->status($booking->customer)['reward_available']) {
                throw ValidationException::withMessages(['booking' => 'Cette cliente n’a pas encore 3 tampons, ou son resserrage offert est déjà réservé.']);
            }
            $booking->update(['loyalty_discount' => $booking->price, 'price' => 0]);
            Customer::query()->whereKey($booking->customer_id)->update(['loyalty_reward_booking_id' => $booking->id]);

            return $booking;
        }, self::ATTEMPTS);
    }

    /** Retirer l'offert d'un rendez-vous pas encore fait (erreur de la caisse) : le prix normal revient, les tampons restent */
    public function removeReward(Booking $booking): Booking
    {
        return DB::transaction(function () use ($booking) {
            $booking = Booking::query()->whereKey($booking->getKey())->lockForUpdate()->firstOrFail();
            if ($booking->loyalty_discount === 0) {
                return $booking;
            }
            if (! in_array($booking->status, [BookingStatus::Pending, BookingStatus::Confirmed], true)) {
                throw ValidationException::withMessages(['booking' => 'Ce rendez-vous est terminé ou annulé : l’offert ne peut plus être retiré.']);
            }
            Customer::query()->whereKey($booking->customer_id)->lockForUpdate()->value('id');
            $booking->update(['price' => $booking->loyalty_discount, 'loyalty_discount' => 0]);
            Customer::query()->whereKey($booking->customer_id)->where('loyalty_reward_booking_id', $booking->id)->update(['loyalty_reward_booking_id' => null]);

            return $booking;
        }, self::ATTEMPTS);
    }

    /**
     * Rendez-vous passé à « terminé » : +1 tampon pour un resserrage payant, ou retrait des 3 tampons pour
     * le resserrage offert (qui ne donne pas de tampon). Sans effet sur une prestation non éligible.
     */
    public function onCompleted(Booking $booking): void
    {
        if ($booking->status !== BookingStatus::Completed) {
            return;
        }
        $rewarded = $booking->loyalty_discount > 0;
        if (! $rewarded && ! $booking->loadMissing('service')->service?->loyalty_eligible) {
            return;
        }

        DB::transaction(function () use ($booking, $rewarded) {
            $customer = $booking->loadMissing('customer')->customer;
            $this->lock($customer);

            if ($rewarded) {
                // Les tampons étaient réservés pour ce rendez-vous : on les retire maintenant (jamais sous 0)
                $remove = min(self::GOAL, max(0, $this->rawSum($customer)));
                LoyaltyStamp::query()->firstOrCreate(['booking_id' => $booking->id, 'kind' => 'redeemed'], ['customer_id' => $customer->id, 'delta' => -$remove]);

                return;
            }
            $this->expireIfNeeded($customer);
            LoyaltyStamp::query()->firstOrCreate(['booking_id' => $booking->id, 'kind' => 'earned'], ['customer_id' => $customer->id, 'delta' => 1]);
        }, self::ATTEMPTS);
    }

    /**
     * Correction par la propriétaire (permission loyalty.adjust) : +1 ou −1, motif obligatoire, inscrit au journal.
     *
     * @return array{stamps:int, goal:int, reward_available:bool, reward_booking:?string, expires_on:?string}
     */
    public function adjust(Customer $customer, int $delta, string $reason, User $by): array
    {
        $reason = trim($reason);
        if (mb_strlen($reason) < 5) {
            throw ValidationException::withMessages(['reason' => 'Indiquez le motif de la correction (5 caractères au moins).']);
        }

        DB::transaction(function () use ($customer, $delta, $reason, $by) {
            $this->lock($customer);
            $this->expireIfNeeded($customer);
            if ($delta < 0 && $this->rawSum($customer) <= 0) {
                throw ValidationException::withMessages(['delta' => 'Cette carte n’a aucun tampon à retirer.']);
            }
            LoyaltyStamp::query()->create([
                'customer_id' => $customer->id, 'kind' => $delta > 0 ? 'adjust_add' : 'adjust_remove',
                'delta' => $delta > 0 ? 1 : -1, 'reason' => $reason, 'recorded_by' => $by->id,
            ]);
        }, self::ATTEMPTS);

        return $this->status($customer);
    }

    /**
     * Historique pour « Voir mes tampons » : le plus récent en premier.
     *
     * @return list<array{date:string, kind:string, delta:int, service_name:?string}>
     */
    public function history(Customer $customer, int $limit = 20): array
    {
        return $customer->loyaltyStamps()->with('booking:id,service_name')->latest('id')->limit($limit)->get()
            ->map(fn (LoyaltyStamp $s) => [
                'date' => $s->created_at?->toDateString() ?? '', 'kind' => $s->kind, 'delta' => $s->delta,
                'service_name' => $s->booking?->service_name,
            ])->values()->all();
    }

    /** Solde affiché : 0 si les tampons ont expiré (dernier tampon gagné il y a plus de 12 mois) */
    private function balance(Customer $customer): int
    {
        return self::compose($this->rawSum($customer), $this->lastGain($customer), null)['stamps'];
    }

    /** Tampons expirés : une ligne « expired » remet le compteur à zéro AVANT le tampon suivant (l'historique reste juste) */
    private function expireIfNeeded(Customer $customer): void
    {
        $sum = $this->rawSum($customer);
        if ($sum > 0 && $this->balance($customer) === 0) {
            LoyaltyStamp::query()->create(['customer_id' => $customer->id, 'kind' => 'expired', 'delta' => -$sum]);
        }
    }

    /**
     * Dans une écriture (transaction ouverte), les lectures du solde se font avec FOR UPDATE : MySQL lit alors la
     * version À JOUR des lignes, et non la « photo » prise à la première lecture de la transaction. Sans cela, un
     * second poste qui avait déjà lu la base voyait encore la carte pleine (bug QA du 31 décembre 2026 : double offert,
     * double remise à zéro). Hors transaction (affichage), lecture simple.
     *
     * @template TQuery of \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Eloquent\Relations\Relation
     *
     * @param  TQuery  $query
     * @return TQuery
     */
    private function current($query)
    {
        return DB::transactionLevel() > 0 ? $query->lockForUpdate() : $query;
    }

    private function rawSum(Customer $customer): int
    {
        return (int) $this->current($customer->loyaltyStamps())->sum('delta');
    }

    private function lastGain(Customer $customer): ?Carbon
    {
        $at = $this->current($customer->loyaltyStamps()->where('delta', '>', 0))->max('created_at');

        return $at ? Carbon::parse($at) : null;
    }

    /** Resserrage offert réservé (en attente ou confirmé) : la récompense ne peut pas servir deux fois */
    private function pendingReward(Customer $customer): ?Booking
    {
        // La fiche (verrouillée dans une écriture) dit quel rendez-vous porte l'offert ; il compte tant qu'il est à venir.
        // Une fiche verrouillée se lit à jour ; le statut du rendez-vous, lui, ne change pas quand on applique l'offert.
        $id = $this->current(Customer::query()->whereKey($customer->getKey()))->value('loyalty_reward_booking_id');

        return $id ? Booking::query()->whereKey($id)->active()->first() : null;
    }

    private function lock(Customer $customer): void
    {
        Customer::query()->whereKey($customer->getKey())->lockForUpdate()->value('id');
    }
}
