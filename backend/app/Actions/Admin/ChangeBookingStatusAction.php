<?php

namespace App\Actions\Admin;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Customer;
use App\Notifications\BookingCancelledBySalon;
use App\Notifications\BookingConfirmed;
use App\Services\Loyalty\LoyaltyCard;
use App\Support\Notify;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Confirmer, terminer, marquer absent ou annuler une réservation (EF-RES-06, EF-RES-07).
 * Étape 13 : le motif d'annulation est OBLIGATOIRE et la cliente est prévenue (SMS + e-mail).
 * Carte de fidélité (31 décembre 2026) : « terminé » donne un tampon ou consomme le resserrage offert.
 * Le tout dans une transaction qui VERROUILLE le rendez-vous : un double clic sur « Terminé » lit l'état déjà
 * changé et reçoit un message clair, au lieu d'écrire deux fois.
 */
class ChangeBookingStatusAction
{
    public function __construct(private LoyaltyCard $loyalty) {}

    public function execute(Booking $booking, BookingStatus $next, ?string $reason = null): Booking
    {
        DB::transaction(function () use (&$booking, $next, $reason) {
            $booking = Booking::query()->whereKey($booking->getKey())->lockForUpdate()->firstOrFail()->setRelations($booking->getRelations());
            // Fiche de la cliente verrouillée AVANT toute lecture simple (MySQL fige sa « photo » à la première) : deux
            // rendez-vous terminés en même temps ne peuvent pas écrire deux remises à zéro (bug QA du 31 décembre 2026)
            Customer::query()->whereKey($booking->customer_id)->lockForUpdate()->value('id');
            $this->apply($booking, $next, $reason);
        }, LoyaltyCard::ATTEMPTS); // relancée en cas d'interblocage MySQL

        match ($next) {
            BookingStatus::Confirmed => Notify::customer($booking->loadMissing('customer')->customer, new BookingConfirmed($booking)),
            BookingStatus::Cancelled => Notify::customer($booking->loadMissing('customer')->customer, new BookingCancelledBySalon($booking)),
            default => null,
        };

        return $booking;
    }

    private function apply(Booking $booking, BookingStatus $next, ?string $reason): void
    {
        if (! $booking->status->canTransitionTo($next)) {
            throw ValidationException::withMessages(['status' => "Passage impossible de « {$booking->status->label()} » à « {$next->label()} »."]);
        }
        if (in_array($next, [BookingStatus::Completed, BookingStatus::NoShow], true) && $booking->starts_at->isFuture()) {
            throw ValidationException::withMessages(['status' => 'Ce rendez-vous n’a pas encore eu lieu.']);
        }
        $reason = trim((string) $reason);
        if ($next === BookingStatus::Cancelled && mb_strlen($reason) < 5) {
            throw ValidationException::withMessages(['reason' => 'Indiquez le motif de l’annulation : il est envoyé à la cliente.']);
        }

        $booking->update(['status' => $next, ...match ($next) {
            BookingStatus::Confirmed => ['confirmed_at' => now()],
            BookingStatus::Completed => ['completed_at' => now()],
            BookingStatus::Cancelled => ['cancelled_at' => now(), 'cancelled_by' => 'staff', 'cancellation_reason' => $reason],
            default => [],
        }]);

        if ($next === BookingStatus::Completed) {
            $this->loyalty->onCompleted($booking);
        }
    }
}
