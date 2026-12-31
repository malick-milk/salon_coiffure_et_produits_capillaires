<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Admin\ChangeBookingStatusAction;
use App\Enums\BookingStatus;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Services\Loyalty\LoyaltyCard;
use App\Support\CustomerIdentity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Planning du salon (EF-RES-06, 07, 10) */
class BookingAdminController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            // Vue « À confirmer » (pastille du menu, maquette validée le 29 décembre 2026) : toutes les semaines à la fois
            'to_confirm' => ['nullable', 'boolean'],
            'from' => ['exclude_if:to_confirm,1', 'required', 'date_format:Y-m-d'],
            'to' => ['exclude_if:to_confirm,1', 'required', 'date_format:Y-m-d', 'after_or_equal:from'],
            'stylist_id' => ['nullable', 'integer'],
            'status' => ['nullable', Rule::enum(BookingStatus::class)],
        ]);
        $toConfirm = (bool) ($f['to_confirm'] ?? false);
        $bookings = Booking::query()->with(['customer', 'stylist', 'service:id,loyalty_eligible'])
            // Mêmes rendez-vous que la pastille (scope partagé), du plus proche au plus lointain ; garde-fou de 200 lignes
            ->when($toConfirm, fn ($q) => $q->toConfirm()->limit(200), fn ($q) => $q->whereBetween('starts_at', [$f['from'].' 00:00:00', $f['to'].' 23:59:59']))
            ->when($f['stylist_id'] ?? null, fn ($q, $id) => $q->where('stylist_id', $id))
            ->when($f['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->orderBy('starts_at')->get();

        $this->loyalty = CustomerIdentity::visible($request->user()) ? app(LoyaltyCard::class)->summaries($bookings->pluck('customer_id')->all()) : [];

        return response()->json(['data' => $bookings->map(fn (Booking $b) => $this->row($b, $request))]);
    }

    /** Cartes de fidélité des clientes affichées (une requête groupée), vide pour l'analyste */
    private array $loyalty = [];

    /** La caisse applique le resserrage offert sur le rendez-vous (décision d'Awa du 31 décembre 2026) */
    public function applyLoyaltyReward(Request $request, string $reference, LoyaltyCard $card): JsonResponse
    {
        $booking = $card->applyReward(Booking::query()->where('reference', $reference)->firstOrFail());

        return $this->fresh($booking, $request);
    }

    /** Retirer l'offert appliqué par erreur : le prix normal revient, la cliente garde ses tampons */
    public function removeLoyaltyReward(Request $request, string $reference, LoyaltyCard $card): JsonResponse
    {
        $booking = $card->removeReward(Booking::query()->where('reference', $reference)->firstOrFail());

        return $this->fresh($booking, $request);
    }

    private function fresh(Booking $booking, Request $request): JsonResponse
    {
        $booking = $booking->fresh(['customer', 'stylist', 'service:id,loyalty_eligible']);
        $this->loyalty = CustomerIdentity::visible($request->user()) ? app(LoyaltyCard::class)->summaries([$booking->customer_id]) : [];

        return response()->json(['data' => $this->row($booking, $request)]);
    }

    public function updateStatus(Request $request, string $reference, ChangeBookingStatusAction $change): JsonResponse
    {
        $data = $request->validate(['status' => ['required', Rule::enum(BookingStatus::class)], 'reason' => ['nullable', 'string', 'max:255']]);
        $booking = Booking::query()->where('reference', $reference)->with(['customer', 'stylist'])->firstOrFail();
        $booking = $change->execute($booking, BookingStatus::from($data['status']), $data['reason'] ?? null);

        return $this->fresh($booking, $request);
    }

    private function row(Booking $b, Request $request): array
    {
        $identity = CustomerIdentity::visible($request->user()); // l'analyste voit « Cliente n°42 », sans téléphone ni note

        return [
            'reference' => $b->reference, 'status' => $b->status->value, 'service_name' => $b->service_name,
            'stylist_id' => $b->stylist_id, 'stylist_name' => $b->stylist->display_name,
            'customer_name' => $identity ? $b->customer->fullName() : CustomerIdentity::anonymous($b->customer_id), 'customer_phone' => $identity ? $b->customer->phone : null,
            'starts_at' => $b->starts_at->format('Y-m-d\TH:i:s'), 'duration_minutes' => $b->duration_minutes,
            'price' => $b->price, 'customer_notes' => $identity ? $b->customer_notes : null,
            // Carte de fidélité : montant offert, et si la caisse peut appliquer l'offert (jamais pour l'analyste)
            'loyalty_discount' => $b->loyalty_discount,
            'loyalty' => $identity && isset($this->loyalty[$b->customer_id]) ? [
                'eligible' => (bool) $b->service?->loyalty_eligible,
                'stamps' => $this->loyalty[$b->customer_id]['stamps'], 'goal' => LoyaltyCard::GOAL,
                'reward_available' => $this->loyalty[$b->customer_id]['reward_available'],
            ] : null,
            'allowed_transitions' => array_map(fn (BookingStatus $s) => $s->value, $b->status->transitions()),
        ];
    }
}
